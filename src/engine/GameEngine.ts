import * as THREE from 'three';
import {
  BotState,
  ClimbMode,
  DifficultyMode,
  GamePhase,
  GameRecords,
  GameSettings,
  HUDState,
  PHYSICS_CONSTANTS,
} from '../world/types';
import { ZoneManager } from '../world/ZoneManager';
import { createZone1Sucata } from '../world/zones/Zone1_Sucata';
import { createZone2Fabrica } from '../world/zones/Zone2_Fabrica';
import { AudioSynth } from './AudioSynth';
import { BotAI } from './BotAI';
import { InputManager } from './InputManager';
import {
  ChainVerlet,
  KinematicBody,
  createKinematicBody,
  solveChainConstraint,
  stepKinematicBody,
  teleportBody,
} from './PhysicsEngine';

interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  visorMat?: THREE.MeshBasicMaterial;
}

function createBlobShadowMesh(): THREE.Mesh {
  let map: THREE.CanvasTexture | undefined;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(5, 10, 22, 0.72)');
      grad.addColorStop(0.55, 'rgba(5, 10, 22, 0.36)');
      grad.addColorStop(1, 'rgba(5, 10, 22, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      map = new THREE.CanvasTexture(canvas);
    }
  }

  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    ...(map ? { map } : {}),
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function createClimberRig(isBot: boolean): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primary = isBot ? 0x06b6d4 : 0xf97316;
  const secondary = isBot ? 0x1e293b : 0x1d4ed8;
  const accent = isBot ? 0xfacc15 : 0xfef08a;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: primary,
    flatShading: true,
    roughness: 0.55,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondary,
    flatShading: true,
    roughness: 0.65,
  });
  const accentMat = new THREE.MeshLambertMaterial({ color: accent });

  // Legs (pivot at hip y = 0.68)
  const legGeo = new THREE.BoxGeometry(0.22, 0.64, 0.24);
  legGeo.translate(0, -0.32, 0);
  const leftLeg = new THREE.Mesh(legGeo, secondaryMat);
  leftLeg.position.set(-0.14, 0.66, 0);
  const rightLeg = new THREE.Mesh(legGeo, secondaryMat);
  rightLeg.position.set(0.14, 0.66, 0);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.58, 0.32), primaryMat);
  torso.position.y = 0.96;
  bodyGroup.add(torso);

  // Chain harness belt / backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.18), accentMat);
  pack.position.set(0, 0.98, -0.22);
  bodyGroup.add(pack);

  // Arms (pivot at shoulder y = 1.2)
  const armGeo = new THREE.BoxGeometry(0.16, 0.52, 0.18);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, primaryMat);
  leftArm.position.set(-0.36, 1.2, 0);
  const rightArm = new THREE.Mesh(armGeo, primaryMat);
  rightArm.position.set(0.36, 1.2, 0);
  bodyGroup.add(leftArm, rightArm);

  // Head
  const headMat = new THREE.MeshStandardMaterial({
    color: isBot ? 0xe2e8f0 : 0xffdbac,
    flatShading: true,
    roughness: 0.6,
  });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), headMat);
  head.position.y = 1.44;
  bodyGroup.add(head);

  // Helmet / Visor
  let visorMat: THREE.MeshBasicMaterial | undefined;
  if (isBot) {
    visorMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), visorMat);
    visor.position.set(0, 1.45, 0.19);
    bodyGroup.add(visor);
    // Antenna
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6), accentMat);
    ant.position.set(0, 1.72, 0);
    bodyGroup.add(ant);
  } else {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.44), secondaryMat);
    cap.position.set(0, 1.62, 0.04);
    bodyGroup.add(cap);
  }

  return { root, bodyGroup, leftLeg, rightLeg, leftArm, rightArm, visorMat };
}

function createSkyDome(): {
  mesh: THREE.Mesh;
  updateGradient: (bottom: THREE.Color, top: THREE.Color) => void;
} {
  const geo = new THREE.SphereGeometry(260, 12, 8);
  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const tmp = new THREE.Color();
  const updateGradient = (bottom: THREE.Color, top: THREE.Color) => {
    const colAttr = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const ny = posAttr.getY(i) / 260;
      const t = Math.max(0, Math.min(1, ny * 0.7 + 0.35));
      tmp.copy(bottom).lerp(top, t);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
  };

  return { mesh, updateGradient };
}

const RECORDS_STORAGE_KEY = 'chained_up_records_v1';
const SETTINGS_STORAGE_KEY = 'chained_up_settings_v1';

export function loadRecords(): GameRecords {
  const fallback: GameRecords = {
    bestAltitude: 0,
    bestTimeSoloRaiz: null,
    bestTimeSoloTreino: null,
    bestTimeChainRaiz: null,
    bestTimeChainTreino: null,
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveRecords(records: GameRecords): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSettings(): GameSettings {
  const fallback: GameSettings = {
    cameraSensitivity: 1.0,
    graphicsQuality: 'balanced',
    muted: false,
    forceShowTouch: false,
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly fallbackCanvas: HTMLCanvasElement | null = null;
  private readonly fallbackCtx: CanvasRenderingContext2D | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly fog: THREE.FogExp2;
  private readonly skyDome: ReturnType<typeof createSkyDome>;

  public readonly zoneManager: ZoneManager;
  public readonly inputManager: InputManager;
  public readonly audioSynth: AudioSynth;

  private readonly playerRig: CharacterRig;
  private readonly botRig: CharacterRig;
  private readonly playerShadow: THREE.Mesh;
  private readonly botShadow: THREE.Mesh;

  // Instanced visual chain (ONLY rendered & updated in Chain mode!)
  private readonly chainLinkCount = 18;
  private readonly chainLinksMesh: THREE.InstancedMesh;
  private readonly chainLinkMat: THREE.MeshStandardMaterial;
  private readonly chainVerlet: ChainVerlet;
  private readonly chainDummy = new THREE.Object3D();
  private readonly chainVecA = new THREE.Vector3();
  private readonly chainVecB = new THREE.Vector3();
  private readonly chainDir = new THREE.Vector3();
  private readonly chainUp = new THREE.Vector3(0, 1, 0);
  private readonly chainQuat = new THREE.Quaternion();
  private readonly chainColorLow = new THREE.Color(0x94a3b8);
  private readonly chainColorMid = new THREE.Color(0xf59e0b);
  private readonly chainColorHigh = new THREE.Color(0xef4444);

  // Physics bodies & Bot AI
  private readonly playerBody: KinematicBody;
  private readonly botBody: KinematicBody;
  private readonly botAI: BotAI;

  // Game state
  private phase: GamePhase = 'menu';
  private climbMode: ClimbMode = 'solo';
  private difficulty: DifficultyMode = 'treino';
  private settings: GameSettings;
  private records: GameRecords;

  private elapsedTime = 0; // active run speedrun timer
  private worldTime = 0; // continuous animation clock
  private falls = 0;
  private maxSessionAltitude = 0;
  private currentCheckpointIndex = 0;
  private chainTension = 0;
  private isNewBestTime = false;
  private checkpointFlash: string | null = null;
  private checkpointFlashTimer = 0;
  private trapAlert: string | null = null;
  private trapAlertTimer = 0;

  // Camera state (camYaw = 0 puts camera at +Z looking toward -Z at the ascending tower)
  private camYaw = 0;
  private camPitch = 0.24;
  private camCurrentPos = new THREE.Vector3(0, 4, 8);
  private camLookTarget = new THREE.Vector3(0, 1.5, 0);

  // Atmosphere scratch colors
  private readonly skyBottomColor = new THREE.Color();
  private readonly skyTopColor = new THREE.Color();
  private lastAtmoAltitude = -999;

  // Loop & HUD throttling
  private rafId = 0;
  private lastFrameTime = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private walkAnimTime = 0;
  private botWalkAnimTime = 0;

  private readonly onHUDUpdate: (state: HUDState) => void;
  private readonly boundResize: () => void;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHUDUpdate: (state: HUDState) => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.records = loadRecords();
    this.onHUDUpdate = onHUDUpdate;

    // 1. Mobile-optimized WebGLRenderer: NO dynamic shadow maps, capped pixelRatio, resilient fallback
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    let glRenderer: THREE.WebGLRenderer | null = null;
    const attempts: THREE.WebGLRendererParameters[] = [
      {
        antialias: true,
        powerPreference: 'high-performance',
        stencil: false,
        failIfMajorPerformanceCaveat: false,
      },
      {
        antialias: false,
        powerPreference: 'default',
        stencil: false,
        failIfMajorPerformanceCaveat: false,
      },
    ];
    for (const opts of attempts) {
      try {
        glRenderer = new THREE.WebGLRenderer(opts);
        break;
      } catch {
        glRenderer = null;
      }
    }

    this.renderer = glRenderer;
    if (this.renderer) {
      this.renderer.shadowMap.enabled = false;
      this.applyPixelRatio();
      this.renderer.setSize(w, h);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(this.renderer.domElement);
    } else {
      // Graceful 2D Canvas 3D-projection fallback if environment completely lacks WebGL
      const canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.appendChild(canvas);
      this.fallbackCanvas = canvas;
      this.fallbackCtx = canvas.getContext('2d');
      this.applyPixelRatio();
    }

    // 2. Scene, FogExp2 & Procedural Sky Dome
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xd99b66, 0.0085);
    this.scene.fog = this.fog;

    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    // 3. Lightweight lighting: HemisphereLight + DirectionalLight (no shadow map!)
    const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x7c2d12, 1.1);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    dirLight.position.set(22, 46, 18);
    this.scene.add(dirLight);

    // 4. Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.15, 320);

    // 5. Modular World Zones (0m–100m Sucata + 100m–200m Fábrica; easily extendable to 1000m)
    this.zoneManager = new ZoneManager([createZone1Sucata(), createZone2Fabrica()]);
    this.scene.add(this.zoneManager.rootGroup);

    // 6. Characters & Contact Blob Shadows
    this.playerRig = createClimberRig(false);
    this.scene.add(this.playerRig.root);
    this.playerShadow = createBlobShadowMesh();
    this.scene.add(this.playerShadow);

    this.botRig = createClimberRig(true);
    this.botRig.root.visible = false;
    this.scene.add(this.botRig.root);
    this.botShadow = createBlobShadowMesh();
    this.botShadow.visible = false;
    this.scene.add(this.botShadow);

    // 7. Instanced Chain Links (18 stylized low-poly links)
    const linkGeo = new THREE.TorusGeometry(0.11, 0.038, 5, 8);
    this.chainLinkMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: new THREE.Color(0x000000),
      metalness: 0.65,
      roughness: 0.35,
      flatShading: true,
    });
    this.chainLinksMesh = new THREE.InstancedMesh(
      linkGeo,
      this.chainLinkMat,
      this.chainLinkCount
    );
    this.chainLinksMesh.frustumCulled = false;
    this.chainLinksMesh.visible = false;
    this.scene.add(this.chainLinksMesh);

    this.chainVerlet = new ChainVerlet(10, PHYSICS_CONSTANTS.MAX_CHAIN_LENGTH);

    // 8. Kinematic Bodies, BotAI, Input, Audio
    this.playerBody = createKinematicBody('player', 0, 0.05, 1.5);
    this.botBody = createKinematicBody('bot', 1.4, 0.05, 2.2);
    this.botAI = new BotAI();
    this.inputManager = new InputManager();
    this.inputManager.attach(container);
    this.audioSynth = new AudioSynth(this.settings.muted);

    // Initial atmosphere + culling pass
    this.zoneManager.update(0, 0, 0);
    this.updateAtmosphere(0);

    this.boundResize = () => this.handleResize();
    window.addEventListener('resize', this.boundResize);

    // Start RAF loop
    this.lastFrameTime = performance.now();
    this.emitHUD();
    this.loop(this.lastFrameTime);
  }

  private applyPixelRatio(): void {
    const maxPr = this.settings.graphicsQuality === 'ultra' ? 1.0 : 1.5;
    const pr = Math.min(window.devicePixelRatio || 1, maxPr);
    if (this.renderer) {
      this.renderer.setPixelRatio(pr);
    } else if (this.fallbackCanvas) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.fallbackCanvas.width = Math.round(w * pr);
      this.fallbackCanvas.height = Math.round(h * pr);
    }
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyPixelRatio();
    if (this.renderer) {
      this.renderer.setSize(w, h);
    }
  }

  public startGame(climbMode: ClimbMode, difficulty: DifficultyMode): void {
    this.audioSynth.unlock();
    this.climbMode = climbMode;
    this.difficulty = difficulty;
    this.phase = 'playing';
    this.elapsedTime = 0;
    this.falls = 0;
    this.maxSessionAltitude = 0;
    this.currentCheckpointIndex = 0;
    this.chainTension = 0;
    this.isNewBestTime = false;
    this.checkpointFlash = null;
    this.trapAlert = null;

    this.zoneManager.resetAllTraps();

    const startCp = this.zoneManager.getCheckpoints()[0];
    const [sx, sy, sz] = startCp ? startCp.spawnPos : [0, 0.05, 1.5];
    teleportBody(this.playerBody, sx, sy, sz);
    this.playerBody.facingYaw = Math.PI;

    // Strictly toggle Bot & Chain visibility based on ClimbMode
    const isChain = climbMode === 'chain';
    this.botRig.root.visible = isChain;
    this.botShadow.visible = isChain;
    this.chainLinksMesh.visible = isChain;

    if (isChain) {
      teleportBody(this.botBody, sx + 1.5, sy, sz + 0.8);
      this.botBody.facingYaw = Math.PI;
      this.botAI.reset(0);
      this.chainVerlet.reset(sx, sy + 0.9, sz, sx + 1.5, sy + 0.9, sz + 0.8);
    }

    this.camYaw = 0; // camera behind player (+Z), looking straight toward -Z first container
    this.camPitch = 0.24;
    this.camCurrentPos.set(sx, sy + 3.8, sz + 7.2);
    this.camLookTarget.set(sx, sy + 1.5, sz);

    this.zoneManager.update(0, this.worldTime, this.playerBody.y);
    this.updateAtmosphere(this.playerBody.y);
    this.emitHUD();
  }

  public restartRun(): void {
    this.startGame(this.climbMode, this.difficulty);
  }

  public returnToCheckpoint(): void {
    if (this.phase !== 'playing' || this.difficulty !== 'treino') return;
    const cps = this.zoneManager.getCheckpoints();
    const cp = cps[this.currentCheckpointIndex] ?? cps[0];
    if (!cp) return;

    const [sx, sy, sz] = cp.spawnPos;
    teleportBody(this.playerBody, sx, sy, sz);

    if (this.climbMode === 'chain') {
      teleportBody(this.botBody, sx + 1.4, sy, sz + 0.6);
      this.botAI.reset(cp.waypointIndex);
      this.chainVerlet.reset(sx, sy + 0.9, sz, sx + 1.4, sy + 0.9, sz + 0.6);
      this.chainTension = 0;
    }

    this.audioSynth.playCheckpoint();
    this.showFlash(`Retornou ao Checkpoint: ${cp.name}`);
    this.emitHUD();
  }

  public setPaused(paused: boolean): void {
    if (this.phase === 'menu' || this.phase === 'victory') return;
    this.phase = paused ? 'paused' : 'playing';
    if (paused) {
      this.inputManager.clearTouchState();
    }
    this.emitHUD();
  }

  public goToMenu(): void {
    this.phase = 'menu';
    this.inputManager.clearTouchState();
    this.botRig.root.visible = false;
    this.botShadow.visible = false;
    this.chainLinksMesh.visible = false;
    this.emitHUD();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    saveSettings(this.settings);
    if (partial.graphicsQuality !== undefined) {
      this.applyPixelRatio();
    }
    if (partial.muted !== undefined) {
      this.audioSynth.setMuted(partial.muted);
    }
    this.emitHUD();
  }

  public getRecords(): GameRecords {
    return this.records;
  }

  private showFlash(msg: string): void {
    this.checkpointFlash = msg;
    this.checkpointFlashTimer = 2.6;
  }

  private showTrapAlert(msg: string): void {
    this.trapAlert = msg;
    this.trapAlertTimer = 1.6;
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    // FPS measurement
    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    const input = this.inputManager.poll(rawDt, this.settings.cameraSensitivity);

    // Handle Start/Esc pause edge
    if (input.pausePressed) {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    }

    if (this.phase === 'playing') {
      if (input.checkpointPressed && this.difficulty === 'treino') {
        this.returnToCheckpoint();
      }

      // Camera rotation from touch drag / right stick / mouse
      this.camYaw -= input.camDeltaX;
      this.camPitch = Math.max(-0.25, Math.min(1.08, this.camPitch + input.camDeltaY));

      // Fixed 60Hz physics step with accumulator
      this.accumulator += rawDt;
      const fixedDt = PHYSICS_CONSTANTS.FIXED_DT;
      let steps = 0;
      let jumpEdgeRemaining = input.jumpPressed;

      while (this.accumulator >= fixedDt && steps < 4) {
        this.stepSimulation(fixedDt, {
          ...input,
          jumpPressed: jumpEdgeRemaining,
        });
        jumpEdgeRemaining = false;
        this.accumulator -= fixedDt;
        steps++;
      }

      this.updateVisuals(rawDt);
      this.updateThirdPersonCamera(rawDt);
    } else if (this.phase === 'menu') {
      // Live scenic orbital preview of the tower behind the Main Menu
      this.worldTime += rawDt;
      const orbitY = 26 + Math.sin(this.worldTime * 0.14) * 18;
      this.zoneManager.update(rawDt, this.worldTime, orbitY);
      this.updateAtmosphere(orbitY);

      const angle = this.worldTime * 0.22;
      this.camera.position.set(Math.cos(angle) * 21, orbitY + 8, Math.sin(angle) * 21);
      this.camera.lookAt(0, orbitY + 2, 0);
      this.skyDome.mesh.position.copy(this.camera.position);
    } else if (this.phase === 'victory') {
      // Celebratory orbit around the 200m finish summit!
      this.worldTime += rawDt;
      this.zoneManager.update(rawDt, this.worldTime, 200);
      const fin = this.zoneManager.getFinishPosition();
      const angle = this.worldTime * 0.45;
      this.camera.position.set(
        fin.x + Math.cos(angle) * 10.5,
        fin.y + 4.2,
        fin.z + Math.sin(angle) * 10.5
      );
      this.camera.lookAt(fin.x, fin.y + 1.6, fin.z);
      this.skyDome.mesh.position.copy(this.camera.position);
    }

    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderFallback2D();
    }

    // Throttled HUD updates (~15Hz) so React UI stays ultra-light on mobile
    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.066) {
      this.hudEmitTimer = 0;
      this.emitHUD();
    }
  };

  private stepSimulation(
    dt: number,
    input: ReturnType<InputManager['poll']>
  ): void {
    this.worldTime += dt;
    this.elapsedTime += dt;

    if (this.checkpointFlashTimer > 0) {
      this.checkpointFlashTimer -= dt;
      if (this.checkpointFlashTimer <= 0) this.checkpointFlash = null;
    }
    if (this.trapAlertTimer > 0) {
      this.trapAlertTimer -= dt;
      if (this.trapAlertTimer <= 0) this.trapAlert = null;
    }

    const trapAudio = {
      onFakeCrack: () => {
        this.audioSynth.playFakeFloorCrack();
        this.showTrapAlert('Piso Falso!');
      },
      onTimedWarn: () => this.audioSynth.playTimedWarn(),
      onTimedVanish: () => this.audioSynth.playTimedVanish(),
      onTrampoline: (isTroll: boolean) => this.audioSynth.playSpring(isTroll),
      onSpinnerHit: () => this.audioSynth.playSpinnerHit(),
      onWindGust: () => this.audioSynth.playWindGust(),
      onFallingWarn: () => {
        this.audioSynth.playFallingWarn();
        this.showTrapAlert('Cuidado acima! Bloco cadente!');
      },
      onFallingImpact: () => this.audioSynth.playFallImpact(true),
    };

    // 1. Update ±60m altitude culling, moving platforms & active traps
    this.zoneManager.update(dt, this.worldTime, this.playerBody.y, trapAudio);
    const activeColliders = this.zoneManager.getActiveColliders();
    const activeTraps = this.zoneManager.getActiveTraps();
    const trapLookup = (id: string) => this.zoneManager.getTrapById(id);

    // 2. Transform camera-relative joystick/keyboard move input into world XZ
    // Camera forward in XZ is (-sin(camYaw), -cos(camYaw)); right is (cos(camYaw), -sin(camYaw))
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const worldMoveX = rightX * input.moveX + fwdX * input.moveY;
    const worldMoveZ = rightZ * input.moveX + fwdZ * input.moveY;

    // 3. Step Player kinematic physics
    stepKinematicBody(
      this.playerBody,
      {
        moveX: worldMoveX,
        moveZ: worldMoveZ,
        sprint: input.sprintHeld,
        jumpPressed: input.jumpPressed,
        jumpHeld: input.jumpHeld,
        pullHeld: input.pullHeld,
      },
      dt,
      activeColliders,
      activeTraps,
      trapLookup,
      {
        onJump: () => this.audioSynth.playJump(),
        onLedgeGrab: () => this.audioSynth.playLedgeGrab(),
        onTrapAlert: (msg) => this.showTrapAlert(msg),
        onLand: (fallDist) => {
          if (fallDist >= 6.0) {
            this.falls++;
            this.audioSynth.playFallImpact(true);
          } else if (fallDist >= 1.2) {
            this.audioSynth.playFallImpact(false);
          }
        },
        trapAudio,
      }
    );

    // 4. CHAIN + BOT MODE ONLY — 100% disabled in Solo mode to save CPU!
    if (this.climbMode === 'chain') {
      const botIntent = this.botAI.update(
        dt,
        this.botBody,
        this.playerBody,
        this.zoneManager
      );

      stepKinematicBody(
        this.botBody,
        botIntent,
        dt,
        activeColliders,
        activeTraps,
        trapLookup,
        { trapAudio }
      );

      const chainRes = solveChainConstraint(
        this.playerBody,
        this.botBody,
        this.botAI.state,
        input.pullHeld,
        dt
      );
      this.chainTension = chainRes.tension;

      if (chainRes.tension > 0.85) {
        this.audioSynth.playTensionAlert();
      } else if (chainRes.playerReeledUp || chainRes.botReeledUp) {
        this.audioSynth.playChainClink();
      }

      // Update lightweight 10-node Verlet catenary curve
      this.chainVerlet.update(
        dt,
        this.playerBody.x,
        this.playerBody.y + 0.92,
        this.playerBody.z,
        this.botBody.x,
        this.botBody.y + 0.92,
        this.botBody.z
      );

      // If Bot somehow fell way into the void while Player is safe, pull back to chain radius
      if (this.botBody.y < -16) {
        teleportBody(
          this.botBody,
          this.playerBody.x + 1.0,
          Math.max(0.2, this.playerBody.y + 0.2),
          this.playerBody.z + 1.0
        );
        this.botAI.state = 'FOLLOW';
      }
    }

    // 5. Altitude records, Checkpoints & Void Rescue
    const alt = Math.max(0, this.playerBody.y);
    if (alt > this.maxSessionAltitude) {
      this.maxSessionAltitude = alt;
    }
    if (alt > this.records.bestAltitude) {
      this.records.bestAltitude = Math.round(alt * 10) / 10;
      saveRecords(this.records);
    }

    // Auto-unlock checkpoints every 50m (Training mode)
    if (this.difficulty === 'treino' && this.playerBody.grounded) {
      const cps = this.zoneManager.getCheckpoints();
      for (let i = this.currentCheckpointIndex + 1; i < cps.length; i++) {
        if (alt >= cps[i].altitude - 0.35 && cps[i].altitude < PHYSICS_CONSTANTS.V1_GOAL_ALTITUDE) {
          this.currentCheckpointIndex = i;
          this.audioSynth.playCheckpoint();
          this.showFlash(`Checkpoint alcançado: ${cps[i].name}`);
        }
      }
    }

    // Void safety net below 0m
    if (this.playerBody.y < -14) {
      this.falls++;
      this.audioSynth.playFallImpact(true);
      const cps = this.zoneManager.getCheckpoints();
      const targetCp =
        this.difficulty === 'treino' ? cps[this.currentCheckpointIndex] ?? cps[0] : cps[0];
      const [rx, ry, rz] = targetCp ? targetCp.spawnPos : [0, 0.05, 1.5];
      teleportBody(this.playerBody, rx, ry, rz);
      if (this.climbMode === 'chain') {
        teleportBody(this.botBody, rx + 1.4, ry, rz + 0.6);
        this.botAI.reset(targetCp?.waypointIndex ?? 0);
        this.chainVerlet.reset(rx, ry + 0.9, rz, rx + 1.4, ry + 0.9, rz + 0.6);
      }
    }

    // 6. Victory condition at 200m finish summit!
    if (
      this.playerBody.grounded &&
      this.playerBody.groundCollider?.id === 'z2_finish_200' &&
      this.playerBody.y >= PHYSICS_CONSTANTS.V1_GOAL_ALTITUDE - 0.3
    ) {
      this.triggerVictory();
    }
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.inputManager.clearTouchState();
    this.audioSynth.playVictory();

    const recordKey =
      this.climbMode === 'solo'
        ? this.difficulty === 'raiz'
          ? 'bestTimeSoloRaiz'
          : 'bestTimeSoloTreino'
        : this.difficulty === 'raiz'
          ? 'bestTimeChainRaiz'
          : 'bestTimeChainTreino';

    const prevBest = this.records[recordKey];
    if (prevBest === null || this.elapsedTime < prevBest) {
      this.records[recordKey] = this.elapsedTime;
      this.isNewBestTime = true;
    }
    if (PHYSICS_CONSTANTS.V1_GOAL_ALTITUDE > this.records.bestAltitude) {
      this.records.bestAltitude = PHYSICS_CONSTANTS.V1_GOAL_ALTITUDE;
    }
    saveRecords(this.records);
    this.emitHUD();
  }

  private updateVisuals(dt: number): void {
    // 1. Player mesh + procedural animation
    this.playerRig.root.position.set(
      this.playerBody.x,
      this.playerBody.y,
      this.playerBody.z
    );
    this.playerRig.root.rotation.y = this.playerBody.facingYaw;
    this.animateRig(this.playerRig, this.playerBody, dt, false);

    // 2. Player Blob Shadow via fast analytical downward raycast
    this.updateBlobShadow(this.playerShadow, this.playerBody);

    // 3. Atmosphere & sky dome
    this.updateAtmosphere(this.playerBody.y);

    // 4. Bot + Chain visuals ONLY in Chain mode (zero work in Solo mode!)
    if (this.climbMode === 'chain') {
      this.botRig.root.position.set(this.botBody.x, this.botBody.y, this.botBody.z);
      this.botRig.root.rotation.y = this.botBody.facingYaw;
      this.animateRig(this.botRig, this.botBody, dt, true, this.botAI.state);
      this.updateBlobShadow(this.botShadow, this.botBody);
      this.updateChainInstancedMesh();
    }
  }

  private animateRig(
    rig: CharacterRig,
    body: KinematicBody,
    dt: number,
    isBot: boolean,
    botState?: BotState
  ): void {
    const horizSpeed = Math.hypot(body.vx, body.vz);

    if (isBot && rig.visorMat && botState) {
      const visorHex =
        botState === 'ANCHOR_SAVE'
          ? 0xf97316
          : botState === 'HANGING'
            ? 0xef4444
            : botState === 'WAIT_HAZARD'
              ? 0xfacc15
              : botState === 'JUMP_TO_WAYPOINT'
                ? 0x4ade80
                : 0x22d3ee;
      rig.visorMat.color.setHex(visorHex);
    }

    if (body.ledgeGrab.active) {
      rig.leftArm.rotation.x = -2.4;
      rig.rightArm.rotation.x = -2.4;
      rig.leftLeg.rotation.x = 0.4;
      rig.rightLeg.rotation.x = -0.3;
      rig.bodyGroup.rotation.x = 0.25;
      return;
    }

    if (isBot && botState === 'ANCHOR_SAVE') {
      // Braced anchor pose!
      rig.bodyGroup.rotation.x = -0.35;
      rig.leftLeg.rotation.x = -0.5;
      rig.rightLeg.rotation.x = 0.45;
      rig.leftArm.rotation.x = -1.1;
      rig.rightArm.rotation.x = -1.1;
      return;
    }

    if (isBot && botState === 'HANGING') {
      const kick = Math.sin(this.worldTime * 11) * 0.65;
      rig.bodyGroup.rotation.x = 0.15;
      rig.leftArm.rotation.x = -2.7;
      rig.rightArm.rotation.x = -2.7;
      rig.leftLeg.rotation.x = kick;
      rig.rightLeg.rotation.x = -kick;
      return;
    }

    rig.bodyGroup.rotation.x = 0;

    if (!body.grounded) {
      rig.leftLeg.rotation.x = 0.42;
      rig.rightLeg.rotation.x = -0.36;
      rig.leftArm.rotation.x = -0.95;
      rig.rightArm.rotation.x = -0.7;
      return;
    }

    if (horizSpeed > 0.35) {
      if (isBot) this.botWalkAnimTime += dt * horizSpeed * 1.9;
      else this.walkAnimTime += dt * horizSpeed * 1.9;
      const t = isBot ? this.botWalkAnimTime : this.walkAnimTime;
      const swing = Math.sin(t) * 0.78;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.85;
      rig.rightArm.rotation.x = swing * 0.85;
      rig.bodyGroup.position.y = Math.abs(Math.cos(t)) * 0.05;
    } else {
      rig.leftLeg.rotation.x *= 0.8;
      rig.rightLeg.rotation.x *= 0.8;
      rig.leftArm.rotation.x *= 0.8;
      rig.rightArm.rotation.x *= 0.8;
      rig.bodyGroup.position.y = 0;
    }
  }

  private updateBlobShadow(shadow: THREE.Mesh, body: KinematicBody): void {
    const groundY = this.zoneManager.findGroundBelow(body.x, body.y + 0.1, body.z, 22);
    if (groundY === null) {
      shadow.visible = false;
      return;
    }
    const heightAbove = Math.max(0, body.y - groundY);
    shadow.visible = true;
    shadow.position.set(body.x, groundY + 0.03, body.z);
    const scale = Math.max(0.32, 1.0 - heightAbove * 0.075);
    shadow.scale.set(scale, scale, 1);
    (shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.16,
      0.76 - heightAbove * 0.065
    );
  }

  private updateChainInstancedMesh(): void {
    const nodes = this.chainVerlet.nodes;
    const totalSegments = nodes.length - 1;

    // Color transitions steel -> amber -> vibrant red under tension!
    const t = this.chainTension;
    if (t < 0.5) {
      this.chainLinkMat.color
        .copy(this.chainColorLow)
        .lerp(this.chainColorMid, t * 2);
      this.chainLinkMat.emissive.setHex(0x000000);
    } else {
      const highT = (t - 0.5) * 2;
      this.chainLinkMat.color
        .copy(this.chainColorMid)
        .lerp(this.chainColorHigh, highT);
      this.chainLinkMat.emissive.setRGB(highT * 0.75, highT * 0.06, 0);
    }

    for (let i = 0; i < this.chainLinkCount; i++) {
      const frac = (i + 0.5) / this.chainLinkCount;
      const segF = frac * totalSegments;
      const idx = Math.min(totalSegments - 1, Math.floor(segF));
      const localT = segF - idx;

      const a = nodes[idx];
      const b = nodes[idx + 1];
      this.chainVecA.set(a.x, a.y, a.z);
      this.chainVecB.set(b.x, b.y, b.z);

      this.chainDummy.position.lerpVectors(this.chainVecA, this.chainVecB, localT);
      this.chainDir.subVectors(this.chainVecB, this.chainVecA);
      if (this.chainDir.lengthSq() > 0.00001) {
        this.chainDir.normalize();
        this.chainQuat.setFromUnitVectors(this.chainUp, this.chainDir);
        this.chainDummy.quaternion.copy(this.chainQuat);
        // Alternate 90 deg twist per link like a real forged chain
        if (i % 2 === 1) {
          this.chainDummy.rotateY(Math.PI / 2);
        }
      }
      this.chainDummy.scale.set(1, 1.35, 1);
      this.chainDummy.updateMatrix();
      this.chainLinksMesh.setMatrixAt(i, this.chainDummy.matrix);
    }
    this.chainLinksMesh.instanceMatrix.needsUpdate = true;
  }

  private updateAtmosphere(altitude: number): void {
    if (Math.abs(altitude - this.lastAtmoAltitude) < 0.35) return;
    this.lastAtmoAltitude = altitude;
    this.zoneManager.applyAtmosphere(
      altitude,
      this.fog,
      this.skyBottomColor,
      this.skyTopColor
    );
    this.skyDome.updateGradient(this.skyBottomColor, this.skyTopColor);
  }

  private updateThirdPersonCamera(dt: number): void {
    const headX = this.playerBody.x;
    const headY = this.playerBody.y + 1.45;
    const headZ = this.playerBody.z;

    const desiredDist = 7.4;
    const cosPitch = Math.cos(this.camPitch);
    const offsetX = Math.sin(this.camYaw) * cosPitch * desiredDist;
    const offsetY = Math.sin(this.camPitch) * desiredDist + 0.9;
    const offsetZ = Math.cos(this.camYaw) * cosPitch * desiredDist;

    const idealX = headX + offsetX;
    const idealY = headY + offsetY;
    const idealZ = headZ + offsetZ;

    // Wall collision protection: pull camera closer if any active platform obstructs view
    const safeFraction = this.zoneManager.raycastCamera(
      headX,
      headY,
      headZ,
      idealX,
      idealY,
      idealZ
    );

    const targetCamX = headX + (idealX - headX) * safeFraction;
    const targetCamY = headY + (idealY - headY) * safeFraction;
    const targetCamZ = headZ + (idealZ - headZ) * safeFraction;

    const smooth = 1 - Math.exp(-12 * dt);
    this.camCurrentPos.x += (targetCamX - this.camCurrentPos.x) * smooth;
    this.camCurrentPos.y += (targetCamY - this.camCurrentPos.y) * smooth;
    this.camCurrentPos.z += (targetCamZ - this.camCurrentPos.z) * smooth;

    this.camLookTarget.x += (headX - this.camLookTarget.x) * smooth;
    this.camLookTarget.y += (headY - this.camLookTarget.y) * smooth;
    this.camLookTarget.z += (headZ - this.camLookTarget.z) * smooth;

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);
    this.skyDome.mesh.position.copy(this.camCurrentPos);
  }

  private emitHUD(): void {
    const cps = this.zoneManager.getCheckpoints();
    const curCp = cps[this.currentCheckpointIndex] ?? cps[0];
    const alt = Math.max(0, this.playerBody.y);

    this.onHUDUpdate({
      phase: this.phase,
      climbMode: this.climbMode,
      difficulty: this.difficulty,
      altitude: alt,
      maxSessionAltitude: this.maxSessionAltitude,
      bestAltitude: this.records.bestAltitude,
      elapsedTime: this.elapsedTime,
      falls: this.falls,
      zoneName: this.zoneManager.getZoneNameAt(alt),
      currentCheckpointAlt: curCp?.altitude ?? 0,
      currentCheckpointName: curCp?.name ?? 'Base (0m)',
      chainTension: this.climbMode === 'chain' ? this.chainTension : 0,
      botState: this.climbMode === 'chain' ? this.botAI.state : 'FOLLOW',
      anchorTimer: this.climbMode === 'chain' ? Math.max(0, this.botAI.anchorTimer) : 0,
      activeDevice: this.inputManager.activeDevice,
      fps: this.currentFps,
      activeCollidersCount: this.zoneManager.getActiveColliders().length,
      isNewBestTime: this.isNewBestTime,
      checkpointFlash: this.checkpointFlash,
      trapAlert: this.trapAlert,
    });
  }

  private renderFallback2D(): void {
    const ctx = this.fallbackCtx;
    const canvas = this.fallbackCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();

    // Sky gradient matching current altitude atmosphere
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `#${this.skyTopColor.getHexString()}`);
    grad.addColorStop(1, `#${this.skyBottomColor.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const tmp = new THREE.Vector3();
    const project = (x: number, y: number, z: number): { sx: number; sy: number; depth: number } | null => {
      tmp.set(x, y, z).project(this.camera);
      if (tmp.z < -1 || tmp.z > 1) return null;
      return {
        sx: (tmp.x * 0.5 + 0.5) * w,
        sy: (-tmp.y * 0.5 + 0.5) * h,
        depth: tmp.z,
      };
    };

    // Draw active colliders sorted back-to-front
    const colliders = this.zoneManager.getActiveColliders();
    const items: Array<{ sx: number; sy: number; rw: number; rh: number; depth: number; color: string }> = [];
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cy = (c.minY + c.maxY) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const p = project(cx, cy, cz);
      if (!p) continue;
      const dist = Math.max(1.5, Math.hypot(cx - this.camera.position.x, cy - this.camera.position.y, cz - this.camera.position.z));
      const scale = (h * 0.65) / dist;
      const rw = Math.max(8, (c.maxX - c.minX) * scale);
      const rh = Math.max(5, (c.maxY - c.minY) * scale);
      const color =
        c.surfaceType === 'trampoline'
          ? '#10b981'
          : c.surfaceType === 'timed_platform'
            ? '#f59e0b'
            : c.surfaceType === 'conveyor'
              ? '#38bdf8'
              : c.surfaceType === 'seesaw'
                ? '#eab308'
                : '#475569';
      items.push({ sx: p.sx, sy: p.sy, rw, rh, depth: p.depth, color });
    }
    items.sort((a, b) => b.depth - a.depth);
    for (const it of items) {
      ctx.fillStyle = it.color;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(it.sx - it.rw * 0.5, it.sy - it.rh * 0.5, it.rw, it.rh);
      ctx.strokeRect(it.sx - it.rw * 0.5, it.sy - it.rh * 0.5, it.rw, it.rh);
    }

    if (this.phase === 'playing') {
      const pPos = project(this.playerBody.x, this.playerBody.y + 0.85, this.playerBody.z);
      if (pPos) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(pPos.sx, pPos.sy, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.climbMode === 'chain') {
        const bPos = project(this.botBody.x, this.botBody.y + 0.85, this.botBody.z);
        if (pPos && bPos) {
          ctx.strokeStyle = this.chainTension > 0.7 ? '#ef4444' : '#cbd5e1';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(pPos.sx, pPos.sy);
          for (let i = 1; i < this.chainVerlet.nodes.length; i++) {
            const n = this.chainVerlet.nodes[i];
            const np = project(n.x, n.y, n.z);
            if (np) ctx.lineTo(np.sx, np.sy);
          }
          ctx.stroke();
        }
        if (bPos) {
          ctx.fillStyle = '#06b6d4';
          ctx.beginPath();
          ctx.arc(bPos.sx, bPos.sy, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
    this.inputManager.detach();
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
    if (this.fallbackCanvas && this.fallbackCanvas.parentElement === this.container) {
      this.container.removeChild(this.fallbackCanvas);
    }
  }
}
