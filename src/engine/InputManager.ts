import { InputDevice } from '../world/types';

export interface UnifiedInputFrame {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  camDeltaX: number; // yaw delta radians this tick
  camDeltaY: number; // pitch delta radians this tick
  jumpPressed: boolean; // rising edge
  jumpHeld: boolean;
  sprintHeld: boolean;
  pullHeld: boolean;
  pausePressed: boolean; // rising edge
  checkpointPressed: boolean; // rising edge (Training quick return)
  activeDevice: InputDevice;
}

const GAMEPAD_DEADZONE = 0.15;

function applyRadialDeadzone(x: number, y: number, deadzone: number): [number, number] {
  const mag = Math.hypot(x, y);
  if (mag < deadzone) return [0, 0];
  const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

/**
 * Unified InputManager:
 * - Mobile Touch (floating virtual joystick + right-side drag camera + action buttons)
 * - Native Bluetooth Gamepad API (Xbox / generic, 0.15 deadzone, auto-hides touch UI)
 * - Transparent Desktop Keyboard + Mouse fallback
 */
export class InputManager {
  public activeDevice: InputDevice = 'touch';

  // Touch virtual controls state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchCamAccumX = 0;
  private touchCamAccumY = 0;
  private touchJumpHeld = false;
  private touchJumpEdge = false;
  private touchSprintHeld = false;
  private touchPullHeld = false;

  // Keyboard & Mouse fallback state
  private keys = new Set<string>();
  private keyJumpEdge = false;
  private keyPauseEdge = false;
  private keyCheckpointEdge = false;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private mouseCamAccumX = 0;
  private mouseCamAccumY = 0;

  // Gamepad previous button states for edge detection
  private prevGpJump = false;
  private prevGpPause = false;
  private prevGpCheckpoint = false;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseUp: () => void;
  private boundGamepadConnected: () => void;

  private attachedElement: HTMLElement | null = null;

  constructor() {
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      this.keys.add(code);
      if (code === 'Space') {
        this.keyJumpEdge = true;
        this.activeDevice = 'keyboard';
      } else if (code === 'Escape' || code === 'KeyP') {
        this.keyPauseEdge = true;
      } else if (code === 'KeyR') {
        this.keyCheckpointEdge = true;
      } else if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code.startsWith('Arrow')
      ) {
        this.activeDevice = 'keyboard';
      }
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.boundMouseDown = (e: MouseEvent) => {
      if (e.button === 0 || e.button === 2) {
        this.mouseDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    };

    this.boundMouseMove = (e: MouseEvent) => {
      if (!this.mouseDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.mouseCamAccumX += dx * 0.0065;
      this.mouseCamAccumY += dy * 0.0055;
    };

    this.boundMouseUp = () => {
      this.mouseDragging = false;
    };

    this.boundGamepadConnected = () => {
      this.activeDevice = 'gamepad';
    };
  }

  public attach(canvasContainer: HTMLElement): void {
    this.attachedElement = canvasContainer;
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    window.addEventListener('gamepadconnected', this.boundGamepadConnected);
    canvasContainer.addEventListener('mousedown', this.boundMouseDown);

    // Detect if touch device on startup
    const hasTouch =
      'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
    this.activeDevice = hasTouch ? 'touch' : 'keyboard';
  }

  public detach(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    window.removeEventListener('gamepadconnected', this.boundGamepadConnected);
    if (this.attachedElement) {
      this.attachedElement.removeEventListener('mousedown', this.boundMouseDown);
      this.attachedElement = null;
    }
  }

  // --- Touch bindings called from HUD touch controls ---
  public setTouchJoystick(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
    if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05) {
      this.activeDevice = 'touch';
    }
  }

  public addTouchCameraDelta(dxPx: number, dyPx: number): void {
    this.touchCamAccumX += dxPx * 0.0085;
    this.touchCamAccumY += dyPx * 0.007;
    this.activeDevice = 'touch';
  }

  public setTouchJump(down: boolean): void {
    if (down && !this.touchJumpHeld) {
      this.touchJumpEdge = true;
    }
    this.touchJumpHeld = down;
    if (down) this.activeDevice = 'touch';
  }

  public setTouchSprint(down: boolean): void {
    this.touchSprintHeld = down;
    if (down) this.activeDevice = 'touch';
  }

  public setTouchPull(down: boolean): void {
    this.touchPullHeld = down;
    if (down) this.activeDevice = 'touch';
  }

  /**
   * Polls Gamepad + combines Touch + Keyboard into one clean frame snapshot.
   */
  public poll(dt: number, cameraSensitivity: number): UnifiedInputFrame {
    // 1. Keyboard axes
    let kbX = 0;
    let kbY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;
    const kbMag = Math.hypot(kbX, kbY);
    if (kbMag > 1) {
      kbX /= kbMag;
      kbY /= kbMag;
    }
    let kbCamX = 0;
    if (this.keys.has('KeyQ')) kbCamX -= 2.2 * dt;
    if (this.keys.has('KeyE')) kbCamX += 2.2 * dt;

    const kbJumpHeld = this.keys.has('Space');
    const kbSprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const kbPullHeld = this.keys.has('KeyF') || this.keys.has('KeyC');

    // 2. Gamepad API polling (Xbox / generic Bluetooth)
    let gpX = 0;
    let gpY = 0;
    let gpCamX = 0;
    let gpCamY = 0;
    let gpJumpHeld = false;
    let gpJumpEdge = false;
    let gpSprintHeld = false;
    let gpPullHeld = false;
    let gpPauseEdge = false;
    let gpCheckpointEdge = false;

    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      let pad: Gamepad | null = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i]!.connected) {
          pad = pads[i];
          break;
        }
      }

      if (pad) {
        const [lx, ly] = applyRadialDeadzone(
          pad.axes[0] ?? 0,
          pad.axes[1] ?? 0,
          GAMEPAD_DEADZONE
        );
        const [rx, ry] = applyRadialDeadzone(
          pad.axes[2] ?? 0,
          pad.axes[3] ?? 0,
          GAMEPAD_DEADZONE
        );

        gpX = lx;
        gpY = -ly; // Up on stick is negative Y -> forward positive
        gpCamX = rx * 2.6 * dt;
        gpCamY = ry * 1.9 * dt;

        const btnA = Boolean(pad.buttons[0]?.pressed);
        const btnX = Boolean(pad.buttons[2]?.pressed);
        const btnY = Boolean(pad.buttons[3]?.pressed);
        const btnLB = Boolean(pad.buttons[4]?.pressed);
        const btnRB = Boolean(pad.buttons[5]?.pressed);
        const btnRT = (pad.buttons[7]?.value ?? 0) > 0.35;
        const btnStart = Boolean(pad.buttons[9]?.pressed);
        const btnL3 = Boolean(pad.buttons[10]?.pressed);

        gpJumpHeld = btnA;
        gpJumpEdge = btnA && !this.prevGpJump;
        gpPullHeld = btnX || btnRB;
        gpSprintHeld = btnLB || btnRT || btnL3;
        gpPauseEdge = btnStart && !this.prevGpPause;
        gpCheckpointEdge = btnY && !this.prevGpCheckpoint;

        this.prevGpJump = btnA;
        this.prevGpPause = btnStart;
        this.prevGpCheckpoint = btnY;

        // Auto-detect Gamepad activity and hide touch overlay
        const anyGpActivity =
          Math.abs(lx) > 0.1 ||
          Math.abs(ly) > 0.1 ||
          Math.abs(rx) > 0.1 ||
          Math.abs(ry) > 0.1 ||
          pad.buttons.some((b) => b.pressed);
        if (anyGpActivity) {
          this.activeDevice = 'gamepad';
        }
      } else {
        this.prevGpJump = false;
        this.prevGpPause = false;
        this.prevGpCheckpoint = false;
      }
    }

    // 3. Combine sources smoothly
    const moveX = Math.max(-1, Math.min(1, this.touchMoveX + kbX + gpX));
    const moveY = Math.max(-1, Math.min(1, this.touchMoveY + kbY + gpY));

    const camDeltaX =
      (this.touchCamAccumX + this.mouseCamAccumX + kbCamX + gpCamX) * cameraSensitivity;
    const camDeltaY =
      (this.touchCamAccumY + this.mouseCamAccumY + gpCamY) * cameraSensitivity;

    const frame: UnifiedInputFrame = {
      moveX,
      moveY,
      camDeltaX,
      camDeltaY,
      jumpPressed: this.touchJumpEdge || this.keyJumpEdge || gpJumpEdge,
      jumpHeld: this.touchJumpHeld || kbJumpHeld || gpJumpHeld,
      sprintHeld: this.touchSprintHeld || kbSprintHeld || gpSprintHeld,
      pullHeld: this.touchPullHeld || kbPullHeld || gpPullHeld,
      pausePressed: this.keyPauseEdge || gpPauseEdge,
      checkpointPressed: this.keyCheckpointEdge || gpCheckpointEdge,
      activeDevice: this.activeDevice,
    };

    // Consume one-shot accumulators & edges
    this.touchCamAccumX = 0;
    this.touchCamAccumY = 0;
    this.mouseCamAccumX = 0;
    this.mouseCamAccumY = 0;
    this.touchJumpEdge = false;
    this.keyJumpEdge = false;
    this.keyPauseEdge = false;
    this.keyCheckpointEdge = false;

    return frame;
  }

  public clearTouchState(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchJumpHeld = false;
    this.touchJumpEdge = false;
    this.touchSprintHeld = false;
    this.touchPullHeld = false;
  }
}
