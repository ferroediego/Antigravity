export type Vec3 = [number, number, number];

export type ClimbMode = 'solo' | 'chain';
export type DifficultyMode = 'raiz' | 'treino';
export type GraphicsQuality = 'ultra' | 'balanced';
export type GamePhase = 'menu' | 'playing' | 'paused' | 'victory';
export type InputDevice = 'touch' | 'gamepad' | 'keyboard';

export type BotState =
  | 'FOLLOW'
  | 'JUMP_TO_WAYPOINT'
  | 'WAIT_HAZARD'
  | 'ANCHOR_SAVE'
  | 'HANGING';

/**
 * Shared kinematic constants — single source of truth for PhysicsEngine,
 * BotAI jump solver, zone authoring, and mathematical reachability tests.
 */
export const PHYSICS_CONSTANTS = {
  FIXED_DT: 1 / 60,
  GRAVITY: 28.0, // m/s^2
  JUMP_VELOCITY: 11.8, // m/s -> H_max = 11.8^2 / (2 * 28) = 2.4864 m
  WALK_SPEED: 6.2, // m/s
  SPRINT_SPEED: 8.6, // m/s
  AIR_CONTROL: 0.72,
  GROUND_ACCEL: 42.0,
  GROUND_FRICTION: 26.0,
  COYOTE_TIME: 0.12, // 120 ms
  JUMP_BUFFER: 0.12, // 120 ms
  PLAYER_RADIUS: 0.35,
  PLAYER_HEIGHT: 1.65,
  LEDGE_GRAB_WINDOW_BELOW: 0.68,
  LEDGE_GRAB_WINDOW_ABOVE: 0.2,
  LEDGE_CLIMB_DURATION: 0.22,
  MAX_CHAIN_LENGTH: 5.0, // meters
  CHAIN_TENSION_START: 3.4, // meters
  ANCHOR_SAVE_DURATION: 4.0, // seconds
  CHAIN_PULL_SPEED: 6.2, // m/s
  TRAMPOLINE_STD_VY: 19.5, // m/s -> H_tramp = 6.79 m
  CULL_RADIUS_Y: 60.0, // ±60m altitude culling
  V1_GOAL_ALTITUDE: 200.0,
  TOWER_MAX_ALTITUDE: 1000.0,
} as const;

export type PlatformStyle =
  | 'container'
  | 'beam'
  | 'scaffold'
  | 'concrete'
  | 'catwalk'
  | 'pipe'
  | 'finish'
  | 'checkpoint'
  | 'bumper';

export interface MovingConfig {
  axis: 'x' | 'y' | 'z';
  amplitude: number;
  speed: number; // rad/s
  phase?: number;
}

export interface PlatformDef {
  id: string;
  pos: Vec3; // center [x, y, z]; top surface is pos[1] + size[1] / 2
  size: Vec3; // [width, height, depth]
  color: number;
  accentColor?: number;
  style: PlatformStyle;
  moving?: MovingConfig;
  solid?: boolean;
  isCheckpoint?: boolean;
  checkpointAltitude?: number;
  isFinish?: boolean;
}

export interface FakeFloorTrapDef {
  id: string;
  type: 'fake_floor';
  pos: Vec3;
  size: Vec3;
  color: number;
  collapseDelay?: number; // default 0.15s
  respawnDelay?: number; // default 4.0s
}

export interface TimedPlatformTrapDef {
  id: string;
  type: 'timed_platform';
  pos: Vec3;
  size: Vec3;
  color?: number;
  vanishDelay?: number; // default 1.2s
  respawnDelay?: number; // default 3.0s
}

export interface TrampolineTrapDef {
  id: string;
  type: 'trampoline';
  pos: Vec3;
  size: Vec3;
  launchVel: Vec3;
  isTroll?: boolean;
  tiltAngle?: number;
  tiltAxis?: 'x' | 'z';
}

export interface SpinnerTrapDef {
  id: string;
  type: 'spinner';
  pos: Vec3; // base/hub center
  armLength: number; // full diameter = 2 * armLength (each side = armLength)
  armRadius?: number;
  speed: number; // rad/s (positive or negative)
  knockback: number;
  phase?: number;
}

export interface ConveyorTrapDef {
  id: string;
  type: 'conveyor';
  pos: Vec3;
  size: Vec3;
  pushDir: Vec3; // normalized xz push vector
  pushSpeed: number;
}

export interface WindZoneTrapDef {
  id: string;
  type: 'wind_zone';
  pos: Vec3;
  size: Vec3;
  forceDir: Vec3; // normalized xz force direction
  forceStrength: number;
  calmDuration?: number; // default 2.2s
  warnDuration?: number; // default 0.9s
  gustDuration?: number; // default 2.1s
  phase?: number;
}

export interface SeesawTrapDef {
  id: string;
  type: 'seesaw';
  pos: Vec3;
  size: Vec3;
  tiltAxis: 'x' | 'z'; // 'z' tilts along X offset; 'x' tilts along Z offset
  maxAngle?: number; // radians, default ~0.46 (~26 deg)
  stiffness?: number;
}

export interface FallingBlockTrapDef {
  id: string;
  type: 'falling_block';
  pos: Vec3; // impact surface center [x, surfaceY, z]
  size: Vec3; // crate size [w, h, d]
  dropHeight?: number; // default 9m
  warnDuration?: number; // default 1.0s
  cooldown?: number; // default 2.6s
}

export type TrapDef =
  | FakeFloorTrapDef
  | TimedPlatformTrapDef
  | TrampolineTrapDef
  | SpinnerTrapDef
  | ConveyorTrapDef
  | WindZoneTrapDef
  | SeesawTrapDef
  | FallingBlockTrapDef;

export interface WaypointDef {
  id: string;
  pos: Vec3; // exact standing feet coordinates on top of platform
  platformId: string;
  viaTrampoline?: boolean;
  trampolineLaunchVel?: Vec3;
  requiresSprint?: boolean;
  hazardTrapId?: string;
  isCheckpoint?: boolean;
}

export type DecorationKind =
  | 'crate'
  | 'beam'
  | 'pillar'
  | 'gear'
  | 'pipe'
  | 'sign'
  | 'container_bg'
  | 'barrel';

export interface DecorationDef {
  kind: DecorationKind;
  pos: Vec3;
  scale: Vec3;
  rot?: Vec3;
  color: number;
}

export interface CheckpointDef {
  altitude: number;
  name: string;
  spawnPos: Vec3;
  waypointIndex: number;
}

export interface ZoneDef {
  id: string;
  name: string;
  minY: number;
  maxY: number;
  fogColor: number;
  fogDensity: number;
  skyBottomColor: number;
  skyTopColor: number;
  platforms: PlatformDef[];
  traps: TrapDef[];
  waypoints: WaypointDef[];
  checkpoints: CheckpointDef[];
  decorations: DecorationDef[];
}

export interface SeesawSurfaceInfo {
  centerX: number;
  centerY: number;
  centerZ: number;
  halfWidth: number;
  halfHeight: number;
  halfDepth: number;
  tiltAxis: 'x' | 'z';
  angle: number;
  trapId: string;
}

export interface TrampolineSurfaceInfo {
  launchVel: Vec3;
  isTroll: boolean;
  trapId: string;
}

export interface SolidCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  deltaX: number;
  deltaY: number;
  deltaZ: number;
  velX: number;
  velY: number;
  velZ: number;
  active: boolean;
  allowLedgeGrab: boolean;
  surfaceType:
    | 'normal'
    | 'fake_floor'
    | 'timed_platform'
    | 'conveyor'
    | 'seesaw'
    | 'trampoline';
  conveyorVel?: { x: number; z: number };
  seesawInfo?: SeesawSurfaceInfo;
  trampolineInfo?: TrampolineSurfaceInfo;
  trapId?: string;
}

export interface ExternalForceResult {
  accelX: number;
  accelZ: number;
  impulseX: number;
  impulseY: number;
  impulseZ: number;
  hitTrapType?: TrapDef['type'];
}

export interface GameSettings {
  cameraSensitivity: number; // 0.4 to 2.0
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  forceShowTouch: boolean;
}

export interface GameRecords {
  bestAltitude: number;
  bestTimeSoloRaiz: number | null;
  bestTimeSoloTreino: number | null;
  bestTimeChainRaiz: number | null;
  bestTimeChainTreino: number | null;
}

export interface HUDState {
  phase: GamePhase;
  climbMode: ClimbMode;
  difficulty: DifficultyMode;
  altitude: number;
  maxSessionAltitude: number;
  bestAltitude: number;
  elapsedTime: number;
  falls: number;
  zoneName: string;
  currentCheckpointAlt: number;
  currentCheckpointName: string;
  chainTension: number; // 0..1
  botState: BotState;
  anchorTimer: number; // remaining seconds in ANCHOR_SAVE
  activeDevice: InputDevice;
  fps: number;
  activeCollidersCount: number;
  isNewBestTime: boolean;
  checkpointFlash: string | null;
  trapAlert: string | null;
}
