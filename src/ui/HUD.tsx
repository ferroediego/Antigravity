import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Flag,
  Gamepad2,
  Link2,
  Pause,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { InputManager } from '../engine/InputManager';
import {
  BotState,
  GameSettings,
  HUDState,
  PHYSICS_CONSTANTS,
} from '../world/types';

interface HUDProps {
  hud: HUDState;
  settings: GameSettings;
  inputManager: InputManager;
  onPause: () => void;
  onToggleMute: () => void;
  onReturnCheckpoint: () => void;
}

export function formatSpeedrunTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const cs = Math.floor((seconds % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function getBotStateLabel(state: BotState): { text: string; colorClass: string } {
  switch (state) {
    case 'FOLLOW':
      return { text: 'Bot: Seguindo', colorClass: 'text-cyan-300' };
    case 'JUMP_TO_WAYPOINT':
      return { text: 'Bot: Saltando', colorClass: 'text-emerald-300' };
    case 'WAIT_HAZARD':
      return { text: 'Bot: Aguardando armadilha', colorClass: 'text-amber-300' };
    case 'ANCHOR_SAVE':
      return { text: 'BOT ANCORADO!', colorClass: 'text-orange-300 font-bold' };
    case 'HANGING':
      return { text: 'BOT PENDURADO!', colorClass: 'text-red-300 font-bold' };
  }
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  settings,
  inputManager,
  onPause,
  onToggleMute,
  onReturnCheckpoint,
}) => {
  // Floating left joystick tracking
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const [joyVisual, setJoyVisual] = useState<{
    active: boolean;
    ox: number;
    oy: number;
    dx: number;
    dy: number;
  }>({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });

  // Right-half camera drag tracking
  const camPointerId = useRef<number | null>(null);
  const camLast = useRef({ x: 0, y: 0 });

  // Button visual press feedback
  const [jumpActive, setJumpActive] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);
  const [pullActive, setPullActive] = useState(false);

  const showTouchControls =
    settings.forceShowTouch || hud.activeDevice !== 'gamepad';

  const panelBg =
    settings.graphicsQuality === 'ultra'
      ? 'bg-slate-950/85 border-slate-700/80'
      : 'bg-slate-950/70 backdrop-blur-sm border-white/15';

  const v1Percent = Math.min(
    100,
    (hud.altitude / PHYSICS_CONSTANTS.V1_GOAL_ALTITUDE) * 100
  );

  // Left half pointer handlers for floating virtual joystick
  const handleLeftPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    joyOrigin.current = { x: e.clientX, y: e.clientY };
    setJoyVisual({ active: true, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
    inputManager.setTouchJoystick(0, 0);
  };

  const handleLeftPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    const maxRadius = 52;
    let dx = e.clientX - joyOrigin.current.x;
    let dy = e.clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setJoyVisual({
      active: true,
      ox: joyOrigin.current.x,
      oy: joyOrigin.current.y,
      dx,
      dy,
    });
    const normX = Math.abs(dx) < 5 ? 0 : dx / maxRadius;
    const normY = Math.abs(dy) < 5 ? 0 : -dy / maxRadius;
    inputManager.setTouchJoystick(normX, normY);
  };

  const handleLeftPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyVisual((prev) => ({ ...prev, active: false, dx: 0, dy: 0 }));
    inputManager.setTouchJoystick(0, 0);
  };

  // Right half pointer handlers for camera rotation
  const handleRightPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointerId.current = e.pointerId;
    camLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleRightPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== e.pointerId) return;
    const dx = e.clientX - camLast.current.x;
    const dy = e.clientY - camLast.current.y;
    camLast.current = { x: e.clientX, y: e.clientY };
    inputManager.addTouchCameraDelta(dx, dy);
  };

  const handleRightPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== e.pointerId) return;
    camPointerId.current = null;
  };

  const botLabel = getBotStateLabel(hud.botState);
  const tensionPct = Math.round(hud.chainTension * 100);
  const tensionColor =
    hud.chainTension > 0.78
      ? 'bg-red-500'
      : hud.chainTension > 0.45
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const urgentPull =
    hud.climbMode === 'chain' &&
    (hud.botState === 'ANCHOR_SAVE' || hud.botState === 'HANGING');

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Touch Gesture Zones (Behind HUD buttons, active when playing) */}
      {showTouchControls && (
        <>
          <div
            onPointerDown={handleLeftPointerDown}
            onPointerMove={handleLeftPointerMove}
            onPointerUp={handleLeftPointerEnd}
            onPointerCancel={handleLeftPointerEnd}
            className="fixed inset-y-0 left-0 w-1/2 pointer-events-auto touch-none"
            aria-label="Área do joystick"
          />
          <div
            onPointerDown={handleRightPointerDown}
            onPointerMove={handleRightPointerMove}
            onPointerUp={handleRightPointerEnd}
            onPointerCancel={handleRightPointerEnd}
            className="fixed inset-y-0 right-0 w-1/2 pointer-events-auto touch-none"
            aria-label="Área de rotação da câmera"
          />
        </>
      )}

      {/* TOP BAR: Altitude, Goal 200m, Record, Speedrun Timer & Pause */}
      <div className="relative z-30 safe-top safe-x flex items-start justify-between gap-2 pointer-events-none">
        {/* Altitude & Progress Block */}
        <div
          className={`pointer-events-auto rounded-2xl border px-3 py-2 shadow-lg min-w-[162px] sm:min-w-[210px] ${panelBg}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1">
              <span className="text-xl sm:text-2xl font-black tracking-tight text-white tabular-nums">
                {hud.altitude.toFixed(1)}m
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                / {PHYSICS_CONSTANTS.TOWER_MAX_ALTITUDE}m
              </span>
            </div>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
              V1: 200m
            </span>
          </div>

          {/* Progress toward 200m V1 Goal */}
          <div className="mt-1.5 h-2 w-full rounded-full bg-slate-800 overflow-hidden relative">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400 transition-[width] duration-100"
              style={{ width: `${v1Percent}%` }}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300 gap-2">
            <span className="truncate max-w-[130px] sm:max-w-[160px] font-medium">
              {hud.zoneName}
            </span>
            <span className="flex items-center gap-0.5 text-amber-300 shrink-0 tabular-nums">
              <Trophy className="w-3 h-3" />
              {hud.bestAltitude.toFixed(1)}m
            </span>
          </div>
        </div>

        {/* Center/Right: Timer, Checkpoint, Audio & Pause */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            {/* Speedrun Timer & FPS */}
            <div
              className={`rounded-xl border px-2.5 py-1.5 shadow-lg flex items-center gap-2 ${panelBg}`}
            >
              <span className="font-mono text-sm sm:text-base font-bold text-sky-300 tabular-nums">
                {formatSpeedrunTime(hud.elapsedTime)}
              </span>
              <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                {hud.fps} FPS
              </span>
            </div>

            {hud.activeDevice === 'gamepad' && (
              <div
                className={`rounded-xl border px-2 py-1.5 text-emerald-300 flex items-center gap-1 text-xs font-semibold ${panelBg}`}
                title="Controle Bluetooth ativo"
              >
                <Gamepad2 className="w-4 h-4" />
              </div>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              className={`rounded-xl border p-2 text-slate-200 active:scale-95 transition ${panelBg}`}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
            >
              {settings.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-300" />
              )}
            </button>

            <button
              type="button"
              onClick={onPause}
              className={`rounded-xl border p-2 text-white active:scale-95 transition ${panelBg}`}
              aria-label="Pausar jogo"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Training Mode Quick Checkpoint Return */}
          {hud.difficulty === 'treino' && (
            <button
              type="button"
              onClick={onReturnCheckpoint}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 active:scale-95 transition shadow ${panelBg}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>CP {hud.currentCheckpointAlt}m</span>
            </button>
          )}
        </div>
      </div>

      {/* CHAIN MODE: Discreet Chain Tension Bar & Bot Status */}
      {hud.climbMode === 'chain' && (
        <div className="relative z-30 mt-2 flex flex-col items-center px-4 pointer-events-none">
          <div
            className={`rounded-full border px-3 py-1.5 flex items-center gap-2.5 shadow-lg ${panelBg}`}
          >
            <Link2
              className={`w-3.5 h-3.5 ${hud.chainTension > 0.78 ? 'text-red-400 animate-pulse-fast' : 'text-slate-300'}`}
            />
            <div className="w-24 sm:w-32 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${tensionColor}`}
                style={{ width: `${Math.max(6, tensionPct)}%` }}
              />
            </div>
            <span className={`text-[11px] ${botLabel.colorClass}`}>
              {botLabel.text}
            </span>
          </div>

          {hud.botState === 'ANCHOR_SAVE' && (
            <div className="mt-2 rounded-xl bg-orange-600/95 border border-orange-300 px-4 py-1.5 text-xs sm:text-sm font-black text-white shadow-xl animate-pulse-fast">
              BOT SEGURANDO ({hud.anchorTimer.toFixed(1)}s) — SEGURE PUXAR PARA SUBIR!
            </div>
          )}

          {hud.botState === 'HANGING' && (
            <div className="mt-2 rounded-xl bg-red-600/95 border border-red-300 px-4 py-1.5 text-xs sm:text-sm font-black text-white shadow-xl animate-pulse-fast">
              BOT PENDURADO! SEGURE PUXAR EM SOLO FIRME!
            </div>
          )}
        </div>
      )}

      {/* FLASH BANNERS: Checkpoint & Trap Alerts */}
      {hud.checkpointFlash && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 rounded-full bg-emerald-600/95 border border-emerald-300 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-white shadow-xl flex items-center gap-1.5">
          <Flag className="w-4 h-4" />
          <span>{hud.checkpointFlash}</span>
        </div>
      )}

      {hud.trapAlert && !hud.checkpointFlash && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 rounded-full bg-rose-600/90 border border-rose-300 px-3.5 py-1 text-xs font-bold text-white shadow-lg">
          {hud.trapAlert}
        </div>
      )}

      {/* FLOATING VIRTUAL JOYSTICK VISUAL */}
      {showTouchControls && joyVisual.active && (
        <div
          className="fixed z-25 pointer-events-none"
          style={{
            left: joyVisual.ox - 54,
            top: joyVisual.oy - 54,
            width: 108,
            height: 108,
          }}
        >
          <div className="w-full h-full rounded-full border-2 border-white/35 bg-slate-900/35 flex items-center justify-center">
            <div
              className="w-11 h-11 rounded-full bg-white/80 shadow-lg"
              style={{
                transform: `translate(${joyVisual.dx}px, ${joyVisual.dy}px)`,
              }}
            />
          </div>
        </div>
      )}

      {/* Subtle Idle Touch Hint on Bottom-Left */}
      {showTouchControls && !joyVisual.active && (
        <div className="fixed bottom-6 left-6 z-20 pointer-events-none safe-bottom opacity-45">
          <div className="w-20 h-20 rounded-full border-2 border-dashed border-white/50 bg-slate-900/20 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-white/40" />
          </div>
        </div>
      )}

      {/* RIGHT-SIDE TOUCH ACTION BUTTONS */}
      {showTouchControls && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30 safe-bottom flex items-end gap-3 pointer-events-auto">
          {/* Left column: Sprint + Pull Chain (Chain mode only) */}
          <div className="flex flex-col gap-3 items-center">
            {hud.climbMode === 'chain' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setPullActive(true);
                  inputManager.setTouchPull(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setPullActive(false);
                  inputManager.setTouchPull(false);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setPullActive(false);
                  inputManager.setTouchPull(false);
                }}
                className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full border-2 flex flex-col items-center justify-center font-black text-[10px] tracking-wide shadow-xl touch-none transition ${
                  urgentPull
                    ? 'bg-orange-500 border-yellow-200 text-white animate-pulse-fast'
                    : pullActive
                      ? 'bg-amber-500 border-white text-slate-950 scale-95'
                      : 'bg-slate-900/75 border-amber-400/70 text-amber-300'
                }`}
              >
                <Link2 className="w-5 h-5 mb-0.5" />
                <span>PUXAR</span>
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setSprintActive(true);
                inputManager.setTouchSprint(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setSprintActive(false);
                inputManager.setTouchSprint(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                setSprintActive(false);
                inputManager.setTouchSprint(false);
              }}
              className={`w-15 h-15 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center font-bold text-[10px] shadow-xl touch-none transition ${
                sprintActive
                  ? 'bg-sky-400 border-white text-slate-950 scale-95'
                  : 'bg-slate-900/75 border-sky-400/60 text-sky-300'
              }`}
            >
              <Zap className="w-5 h-5 mb-0.5" />
              <span>CORRER</span>
            </button>
          </div>

          {/* Primary Large JUMP Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setJumpActive(true);
              inputManager.setTouchJump(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setJumpActive(false);
              inputManager.setTouchJump(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              setJumpActive(false);
              inputManager.setTouchJump(false);
            }}
            className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full border-3 flex flex-col items-center justify-center font-black text-xs tracking-wider shadow-2xl touch-none transition ${
              jumpActive
                ? 'bg-emerald-400 border-white text-slate-950 scale-95'
                : 'bg-emerald-500/90 border-emerald-200/80 text-white'
            }`}
          >
            <ArrowUp className="w-7 h-7 stroke-[3]" />
            <span>PULAR</span>
          </button>
        </div>
      )}
    </div>
  );
};
