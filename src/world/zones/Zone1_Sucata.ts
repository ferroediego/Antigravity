import {
  CheckpointDef,
  DecorationDef,
  PlatformDef,
  PlatformStyle,
  TrapDef,
  Vec3,
  WaypointDef,
  ZoneDef,
} from '../types';

/**
 * Zona 1 (0m a 100m): Ferro-velho / Cidade Suspensa
 * Containers coloridos, vigas metálicas, andaimes e placas.
 * Todos os saltos consecutivos são projetados com margem >= 20% sobre a cinemática base.
 */
export function createZone1Sucata(): ZoneDef {
  const platforms: PlatformDef[] = [];
  const traps: TrapDef[] = [];
  const waypoints: WaypointDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const decorations: DecorationDef[] = [];

  let stepIdx = 0;

  // Helper: add a solid platform specified by its TOP surface Y
  const addPlat = (
    id: string,
    x: number,
    topY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    style: PlatformStyle,
    opts?: Partial<PlatformDef>
  ) => {
    platforms.push({
      id,
      pos: [x, topY - h * 0.5, z],
      size: [w, h, d],
      color,
      style,
      ...opts,
    });
  };

  const addWp = (
    x: number,
    topY: number,
    z: number,
    platformId: string,
    extra?: Partial<WaypointDef>
  ) => {
    waypoints.push({
      id: `z1_wp_${stepIdx++}`,
      pos: [x, topY, z],
      platformId,
      ...extra,
    });
  };

  // =========================================================================
  // 0m — START PLAZA (Ferro-Velho Base)
  // =========================================================================
  addPlat('z1_start', 0, 0, 0, 10, 1.4, 10, 0x64748b, 'concrete', {
    accentColor: 0xf59e0b,
    isCheckpoint: true,
    checkpointAltitude: 0,
  });
  addWp(0, 0, 1.5, 'z1_start', { isCheckpoint: true });
  checkpoints.push({
    altitude: 0,
    name: 'Base da Sucata (0m)',
    spawnPos: [0, 0.05, 1.5],
    waypointIndex: 0,
  });

  // =========================================================================
  // 0m -> 24m: Spiral Ascent of Shipping Containers & Steel Beams
  // =========================================================================
  const spiral1: Array<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: number;
    style: PlatformStyle;
    accent?: number;
  }> = [
    { x: 0, y: 1.5, z: -4.8, w: 4.2, h: 1.4, d: 3.4, color: 0xea580c, style: 'container', accent: 0xfdba74 },
    { x: 3.8, y: 3.1, z: -5.2, w: 3.6, h: 1.2, d: 3.4, color: 0x0284c7, style: 'container', accent: 0x7dd3fc },
    { x: 6.4, y: 4.7, z: -2.4, w: 3.4, h: 0.9, d: 3.6, color: 0xd97706, style: 'scaffold', accent: 0xfef08a },
    { x: 6.6, y: 6.3, z: 1.4, w: 3.2, h: 0.7, d: 3.4, color: 0x475569, style: 'beam', accent: 0x94a3b8 },
    { x: 4.0, y: 7.9, z: 4.4, w: 4.0, h: 1.5, d: 3.2, color: 0x16a34a, style: 'container', accent: 0x86efac },
    { x: 0.2, y: 9.5, z: 5.4, w: 3.6, h: 0.8, d: 3.2, color: 0xea580c, style: 'container', accent: 0xfed7aa },
    { x: -3.6, y: 11.1, z: 4.6, w: 3.4, h: 0.8, d: 3.4, color: 0x0f766e, style: 'container', accent: 0x5eead4 },
    { x: -6.2, y: 12.7, z: 1.6, w: 3.4, h: 0.7, d: 3.2, color: 0xca8a04, style: 'scaffold', accent: 0xfef08a },
  ];

  spiral1.forEach((p, idx) => {
    const id = `z1_s1_${idx}`;
    addPlat(id, p.x, p.y, p.z, p.w, p.h, p.d, p.color, p.style, {
      accentColor: p.accent,
    });
    addWp(p.x, p.y, p.z, id);
  });

  // 14.3m — TRAP #1 INTRO: Piso Falso decoy right beside safe steel beam!
  addPlat('z1_safe_14', -5.4, 14.3, -2.0, 2.8, 0.7, 3.2, 0x3b82f6, 'beam', {
    accentColor: 0x93c5fd,
  });
  addWp(-5.4, 14.3, -2.0, 'z1_safe_14');
  // Tempting fake floor right in front (with subtle crack + sheen)
  traps.push({
    id: 'z1_fake_1',
    type: 'fake_floor',
    pos: [-8.4, 14.3 - 0.35, -2.0],
    size: [2.8, 0.7, 3.2],
    color: 0x3b82f6,
  });

  addPlat('z1_s1_9', -3.0, 15.9, -5.0, 3.8, 1.3, 3.4, 0xdc2626, 'container', {
    accentColor: 0xfca5a5,
  });
  addWp(-3.0, 15.9, -5.0, 'z1_s1_9');

  addPlat('z1_s1_10', 0.8, 17.5, -5.8, 3.6, 0.9, 3.2, 0x64748b, 'scaffold', {
    accentColor: 0xfacc15,
  });
  addWp(0.8, 17.5, -5.8, 'z1_s1_10');

  addPlat('z1_s1_11', 4.4, 19.1, -4.4, 3.6, 1.2, 3.2, 0x0284c7, 'container', {
    accentColor: 0x7dd3fc,
  });
  addWp(4.4, 19.1, -4.4, 'z1_s1_11');

  addPlat('z1_s1_12', 6.4, 20.7, -1.0, 3.4, 0.8, 3.4, 0xea580c, 'container', {
    accentColor: 0xfdba74,
  });
  addWp(6.4, 20.7, -1.0, 'z1_s1_12');

  addPlat('z1_s1_13', 5.6, 22.3, 2.6, 3.6, 0.9, 3.2, 0x475569, 'beam', {
    accentColor: 0xfacc15,
  });
  addWp(5.6, 22.3, 2.6, 'z1_s1_13');

  // =========================================================================
  // 24m -> 50m: Timed Platforms, Trampolines (Helpful + Troll!), Moving Beam
  // =========================================================================
  // 23.9m — TRAP #2 INTRO: Plataforma Temporizada
  traps.push({
    id: 'z1_timed_1',
    type: 'timed_platform',
    pos: [2.4, 23.9 - 0.35, 4.6],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(2.4, 23.9, 4.6, 'z1_timed_1', { hazardTrapId: 'z1_timed_1' });

  // 25.5m — Timed #2
  traps.push({
    id: 'z1_timed_2',
    type: 'timed_platform',
    pos: [-1.4, 25.5 - 0.35, 5.2],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(-1.4, 25.5, 5.2, 'z1_timed_2', { hazardTrapId: 'z1_timed_2' });

  // 27.1m — Safe landing container
  addPlat('z1_rest_27', -4.8, 27.1, 3.6, 4.2, 1.4, 3.8, 0x16a34a, 'container', {
    accentColor: 0x86efac,
  });
  addWp(-4.8, 27.1, 3.6, 'z1_rest_27');

  // 28.7m -> 35.1m climbing girders
  addPlat('z1_g_28', -6.4, 28.7, 0.0, 3.4, 0.7, 3.4, 0xd97706, 'scaffold', { accentColor: 0xfef08a });
  addWp(-6.4, 28.7, 0.0, 'z1_g_28');

  addPlat('z1_g_30', -5.4, 30.3, -3.6, 3.4, 0.8, 3.4, 0x0f766e, 'container', { accentColor: 0x5eead4 });
  addWp(-5.4, 30.3, -3.6, 'z1_g_30');

  // Fake floor decoy beside 31.9m
  addPlat('z1_g_32', -2.0, 31.9, -5.2, 3.0, 0.8, 3.2, 0xea580c, 'container', { accentColor: 0xfdba74 });
  addWp(-2.0, 31.9, -5.2, 'z1_g_32');
  traps.push({
    id: 'z1_fake_2',
    type: 'fake_floor',
    pos: [-2.0, 31.9 - 0.4, -8.5],
    size: [3.0, 0.8, 2.8],
    color: 0xea580c,
  });

  addPlat('z1_g_33', 1.8, 33.5, -5.0, 3.6, 0.8, 3.4, 0x475569, 'beam', { accentColor: 0xfacc15 });
  addWp(1.8, 33.5, -5.0, 'z1_g_33');

  // 35.1m — Trampoline deck: Helpful Emerald Trampoline + Troll Tilted Trampoline side-by-side!
  addPlat('z1_tramp_deck', 5.2, 35.1, -2.8, 5.2, 1.0, 5.2, 0x334155, 'scaffold', {
    accentColor: 0x38bdf8,
  });
  addWp(5.2, 35.1, -2.8, 'z1_tramp_deck');

  // Helpful Emerald Trampoline -> launches +4.6m up (well within 6.79m * 0.8 = 5.43m!)
  const tramp1Vel: Vec3 = [0, 19.5, 4.2];
  traps.push({
    id: 'z1_tramp_good_1',
    type: 'trampoline',
    pos: [5.2, 35.1 + 0.3, -1.6],
    size: [2.2, 0.6, 2.2],
    launchVel: tramp1Vel,
    isTroll: false,
  });
  addWp(5.2, 35.7, -1.6, 'z1_tramp_good_1', {
    viaTrampoline: true,
    trampolineLaunchVel: tramp1Vel,
  });

  // TRAP #3 TROLL: Angled red/orange spring right beside it launching sideways into a troll bumper wall!
  traps.push({
    id: 'z1_tramp_troll_1',
    type: 'trampoline',
    pos: [7.0, 35.1 + 0.3, -3.6],
    size: [2.0, 0.6, 2.0],
    launchVel: [12.5, 11.0, -3.0],
    isTroll: true,
    tiltAngle: -0.22,
    tiltAxis: 'z',
  });
  // Troll bumper wall to bounce careless players
  addPlat('z1_troll_wall_1', 11.5, 39.0, -4.5, 1.0, 5.0, 4.2, 0xef4444, 'bumper', {
    accentColor: 0xfacc15,
  });

  // 40.2m — High landing deck from emerald trampoline (Δy = 4.5m, easily reached!)
  addPlat('z1_high_40', 5.2, 40.2, 2.0, 4.8, 1.2, 4.8, 0x0284c7, 'container', {
    accentColor: 0x7dd3fc,
  });
  addWp(5.2, 40.2, 2.0, 'z1_high_40');

  addPlat('z1_g_41', 1.6, 41.8, 4.4, 3.6, 0.8, 3.4, 0xd97706, 'scaffold', { accentColor: 0xfef08a });
  addWp(1.6, 41.8, 4.4, 'z1_g_41');

  // 43.4m — Moving horizontal platform (modest amplitude so always safely reachable)
  addPlat('z1_move_1', -2.0, 43.4, 4.6, 3.8, 0.8, 3.4, 0x06b6d4, 'beam', {
    accentColor: 0xecfeff,
    moving: { axis: 'z', amplitude: 1.1, speed: 1.4, phase: 0 },
  });
  addWp(-2.0, 43.4, 4.6, 'z1_move_1');

  addPlat('z1_g_45', -5.2, 45.0, 2.4, 3.6, 0.9, 3.4, 0xea580c, 'container', { accentColor: 0xfdba74 });
  addWp(-5.2, 45.0, 2.4, 'z1_g_45');

  addPlat('z1_g_46', -5.6, 46.6, -1.2, 3.4, 0.8, 3.4, 0x475569, 'beam', { accentColor: 0x94a3b8 });
  addWp(-5.6, 46.6, -1.2, 'z1_g_46');

  addPlat('z1_g_48', -3.2, 48.3, -4.0, 3.8, 0.9, 3.4, 0x16a34a, 'container', { accentColor: 0x86efac });
  addWp(-3.2, 48.3, -4.0, 'z1_g_48');

  // =========================================================================
  // 50m — CHECKPOINT 1: Pátio dos Containers
  // =========================================================================
  const cp50WpIdx = stepIdx;
  addPlat('z1_cp_50', 0.8, 50.0, -4.8, 7.2, 1.2, 6.4, 0x1e293b, 'checkpoint', {
    accentColor: 0x22c55e,
    isCheckpoint: true,
    checkpointAltitude: 50,
  });
  addWp(0.8, 50.0, -4.8, 'z1_cp_50', { isCheckpoint: true });
  checkpoints.push({
    altitude: 50,
    name: 'Pátio dos Containers (50m)',
    spawnPos: [0.8, 50.05, -4.8],
    waypointIndex: cp50WpIdx,
  });

  // =========================================================================
  // 50m -> 76m: Esteiras Rolantes (Trap #5), Barra Giratória (Trap #4)
  // =========================================================================
  addPlat('z1_c_51', 5.2, 51.6, -2.6, 3.6, 0.9, 3.4, 0xd97706, 'container', { accentColor: 0xfef08a });
  addWp(5.2, 51.6, -2.6, 'z1_c_51');

  // 53.2m — TRAP #5 INTRO: Esteira Rolante pushing back toward -Z while player climbs +Z!
  traps.push({
    id: 'z1_conv_1',
    type: 'conveyor',
    pos: [5.6, 53.2 - 0.35, 1.8],
    size: [3.2, 0.7, 5.2],
    pushDir: [0, 0, -1],
    pushSpeed: 2.8,
  });
  addWp(5.6, 53.2, 1.8, 'z1_conv_1');

  addPlat('z1_c_54', 3.4, 54.8, 5.4, 3.8, 1.0, 3.4, 0x0284c7, 'container', { accentColor: 0x7dd3fc });
  addWp(3.4, 54.8, 5.4, 'z1_c_54');

  // 56.4m — Conveyor #2 pushing sideways (-X) toward the edge
  traps.push({
    id: 'z1_conv_2',
    type: 'conveyor',
    pos: [-0.8, 56.4 - 0.35, 5.6],
    size: [4.8, 0.7, 3.2],
    pushDir: [1, 0, 0],
    pushSpeed: 2.9,
  });
  addWp(-0.8, 56.4, 5.6, 'z1_conv_2');

  addPlat('z1_c_58', -4.8, 58.0, 4.0, 3.8, 1.1, 3.4, 0xea580c, 'container', { accentColor: 0xfdba74 });
  addWp(-4.8, 58.0, 4.0, 'z1_c_58');

  addPlat('z1_c_59', -6.2, 59.6, 0.4, 3.4, 0.8, 3.4, 0x475569, 'scaffold', { accentColor: 0xfacc15 });
  addWp(-6.2, 59.6, 0.4, 'z1_c_59');

  // 61.2m — TRAP #4 INTRO: Martelo / Barra Giratória on wide crane platform
  addPlat('z1_spin_deck_1', -4.8, 61.2, -4.0, 6.2, 1.0, 6.2, 0x334155, 'concrete', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z1_spinner_1',
    type: 'spinner',
    pos: [-4.8, 61.2, -4.0],
    armLength: 2.9,
    speed: 1.65,
    knockback: 12.0,
    phase: 0.4,
  });
  addWp(-4.8, 61.2, -4.0, 'z1_spin_deck_1', { hazardTrapId: 'z1_spinner_1' });

  // 62.8m -> 70.8m switchback
  addPlat('z1_c_62', -0.4, 62.8, -5.6, 3.6, 0.9, 3.4, 0x16a34a, 'container', { accentColor: 0x86efac });
  addWp(-0.4, 62.8, -5.6, 'z1_c_62');

  traps.push({
    id: 'z1_timed_3',
    type: 'timed_platform',
    pos: [3.4, 64.4 - 0.35, -4.6],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(3.4, 64.4, -4.6, 'z1_timed_3', { hazardTrapId: 'z1_timed_3' });

  addPlat('z1_c_66', 6.0, 66.0, -1.6, 3.6, 1.0, 3.4, 0x0284c7, 'container', { accentColor: 0x7dd3fc });
  addWp(6.0, 66.0, -1.6, 'z1_c_66');

  addPlat('z1_c_67', 5.8, 67.6, 2.2, 3.4, 0.8, 3.4, 0xca8a04, 'scaffold', { accentColor: 0xfef08a });
  addWp(5.8, 67.6, 2.2, 'z1_c_67');

  // Fake floor decoy beside 69.2m
  addPlat('z1_c_69', 2.8, 69.2, 4.8, 3.2, 0.8, 3.2, 0x0f766e, 'container', { accentColor: 0x5eead4 });
  addWp(2.8, 69.2, 4.8, 'z1_c_69');
  traps.push({
    id: 'z1_fake_3',
    type: 'fake_floor',
    pos: [6.2, 69.2 - 0.4, 5.2],
    size: [2.8, 0.8, 2.8],
    color: 0x0f766e,
  });

  addPlat('z1_c_71', -1.0, 70.8, 5.4, 3.8, 1.0, 3.4, 0xea580c, 'container', { accentColor: 0xfdba74 });
  addWp(-1.0, 70.8, 5.4, 'z1_c_71');

  addPlat('z1_c_72', -4.6, 72.4, 3.6, 3.6, 0.9, 3.4, 0x475569, 'beam', { accentColor: 0x94a3b8 });
  addWp(-4.6, 72.4, 3.6, 'z1_c_72');

  // =========================================================================
  // 74m -> 100m: Gangorras (Trap #7), Moving Girder & Boost to Factory Gate
  // =========================================================================
  // 74.0m — TRAP #7 INTRO: Plataforma Gangorra along Z
  traps.push({
    id: 'z1_seesaw_1',
    type: 'seesaw',
    pos: [-6.0, 74.0 - 0.25, -0.8],
    size: [3.2, 0.5, 5.4],
    tiltAxis: 'x',
    maxAngle: 0.4,
  });
  addWp(-6.0, 74.0, -0.8, 'z1_seesaw_1', { hazardTrapId: 'z1_seesaw_1' });

  addPlat('z1_s2_75', -4.2, 75.6, -4.8, 3.8, 1.0, 3.4, 0x16a34a, 'container', { accentColor: 0x86efac });
  addWp(-4.2, 75.6, -4.8, 'z1_s2_75');

  addPlat('z1_s2_77', -0.4, 77.2, -5.6, 3.6, 0.9, 3.2, 0xd97706, 'scaffold', { accentColor: 0xfef08a });
  addWp(-0.4, 77.2, -5.6, 'z1_s2_77');

  // 78.8m — Moving steel beam
  addPlat('z1_move_2', 3.4, 78.8, -4.4, 3.6, 0.8, 3.4, 0x06b6d4, 'beam', {
    accentColor: 0xecfeff,
    moving: { axis: 'x', amplitude: 1.0, speed: 1.5, phase: 1.2 },
  });
  addWp(3.4, 78.8, -4.4, 'z1_move_2');

  addPlat('z1_s2_80', 6.0, 80.4, -1.2, 3.8, 1.0, 3.4, 0xea580c, 'container', { accentColor: 0xfdba74 });
  addWp(6.0, 80.4, -1.2, 'z1_s2_80');

  // 82.0m — Seesaw #2 along X
  traps.push({
    id: 'z1_seesaw_2',
    type: 'seesaw',
    pos: [4.2, 82.0 - 0.25, 3.2],
    size: [5.4, 0.5, 3.2],
    tiltAxis: 'z',
    maxAngle: 0.42,
  });
  addWp(4.2, 82.0, 3.2, 'z1_seesaw_2', { hazardTrapId: 'z1_seesaw_2' });

  addPlat('z1_s2_83', 0.2, 83.6, 5.2, 3.8, 1.0, 3.4, 0x0284c7, 'container', { accentColor: 0x7dd3fc });
  addWp(0.2, 83.6, 5.2, 'z1_s2_83');

  addPlat('z1_s2_85', -3.6, 85.2, 4.4, 3.4, 0.8, 3.4, 0x475569, 'beam', { accentColor: 0xfacc15 });
  addWp(-3.6, 85.2, 4.4, 'z1_s2_85');

  traps.push({
    id: 'z1_timed_4',
    type: 'timed_platform',
    pos: [-6.0, 86.8 - 0.35, 1.2],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(-6.0, 86.8, 1.2, 'z1_timed_4', { hazardTrapId: 'z1_timed_4' });

  addPlat('z1_s2_88', -5.4, 88.4, -2.4, 3.8, 1.0, 3.4, 0xdc2626, 'container', { accentColor: 0xfca5a5 });
  addWp(-5.4, 88.4, -2.4, 'z1_s2_88');

  addPlat('z1_s2_90', -2.4, 90.0, -5.0, 3.6, 0.9, 3.4, 0x0f766e, 'container', { accentColor: 0x5eead4 });
  addWp(-2.4, 90.0, -5.0, 'z1_s2_90');

  // 91.6m — Pre-gate Trampoline launch pad
  addPlat('z1_tramp_deck_2', 1.4, 91.6, -5.0, 4.4, 1.0, 4.4, 0x334155, 'scaffold', {
    accentColor: 0x38bdf8,
  });
  addWp(1.4, 91.6, -5.0, 'z1_tramp_deck_2');

  const tramp2Vel: Vec3 = [4.0, 19.5, 1.2];
  traps.push({
    id: 'z1_tramp_good_2',
    type: 'trampoline',
    pos: [2.2, 91.6 + 0.3, -4.6],
    size: [2.2, 0.6, 2.2],
    launchVel: tramp2Vel,
    isTroll: false,
  });
  addWp(2.2, 92.2, -4.6, 'z1_tramp_good_2', {
    viaTrampoline: true,
    trampolineLaunchVel: tramp2Vel,
  });

  // 96.7m — Landing platform after trampoline (Δy = 4.5m!)
  addPlat('z1_pre100', 5.2, 96.7, -2.6, 4.6, 1.0, 4.6, 0xd97706, 'container', {
    accentColor: 0xfef08a,
  });
  addWp(5.2, 96.7, -2.6, 'z1_pre100');

  addPlat('z1_pre100_b', 3.4, 98.4, 1.0, 3.8, 0.9, 3.6, 0x475569, 'beam', {
    accentColor: 0x94a3b8,
  });
  addWp(3.4, 98.4, 1.0, 'z1_pre100_b');

  // =========================================================================
  // 100m — CHECKPOINT 2: Portão da Fábrica (Transition to Zone 2)
  // =========================================================================
  const cp100WpIdx = stepIdx;
  addPlat('z1_cp_100', 0.0, 100.0, 3.4, 8.0, 1.2, 7.0, 0x1e293b, 'checkpoint', {
    accentColor: 0x22c55e,
    isCheckpoint: true,
    checkpointAltitude: 100,
  });
  addWp(0.0, 100.0, 3.4, 'z1_cp_100', { isCheckpoint: true });
  checkpoints.push({
    altitude: 100,
    name: 'Portão da Fábrica (100m)',
    spawnPos: [0.0, 100.05, 3.4],
    waypointIndex: cp100WpIdx,
  });

  // =========================================================================
  // INSTANCED DECORATIONS (0m -> 100m): Towering Scaffolding, Containers & Signs
  // =========================================================================
  const containerColors = [0xc2410c, 0x0369a1, 0x15803d, 0xb45309, 0x475569];
  for (let y = 4; y < 100; y += 8) {
    // 4 vertical perimeter scaffolding columns forming the tower skeleton
    const radius = 12.5;
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) / 2 + Math.PI / 4;
      decorations.push({
        kind: 'pillar',
        pos: [Math.cos(a) * radius, y, Math.sin(a) * radius],
        scale: [0.65, 8.2, 0.65],
        color: 0x334155,
      });
    }
    // Diagonal rusted girders & distant stacked junkyard containers
    const angle = (y * 0.24) % (Math.PI * 2);
    const bgDist = 15.5 + (y % 3) * 2.5;
    decorations.push({
      kind: 'container_bg',
      pos: [Math.cos(angle) * bgDist, y, Math.sin(angle) * bgDist],
      scale: [5.5, 2.4, 2.4],
      rot: [0, angle + 0.4, ((y % 5) - 2) * 0.03],
      color: containerColors[(y / 8) % containerColors.length | 0],
    });
    // Cross beams
    decorations.push({
      kind: 'beam',
      pos: [Math.cos(angle + 1.5) * 11.8, y + 2, Math.sin(angle + 1.5) * 11.8],
      scale: [8.5, 0.6, 0.6],
      rot: [0, angle, 0.12],
      color: 0x78716c,
    });
    // Tilted warning/highway signs & scrap barrels
    if (y % 16 === 4) {
      decorations.push({
        kind: 'sign',
        pos: [Math.cos(angle + 3.1) * 10.5, y + 1.5, Math.sin(angle + 3.1) * 10.5],
        scale: [2.6, 1.4, 0.18],
        rot: [0, -angle, 0.08],
        color: 0xfacc15,
      });
      decorations.push({
        kind: 'barrel',
        pos: [Math.cos(angle + 2.2) * 13.0, y, Math.sin(angle + 2.2) * 13.0],
        scale: [0.9, 1.3, 0.9],
        color: 0xdc2626,
      });
    }
  }

  return {
    id: 'zone1_sucata',
    name: 'Zona 1: Ferro-Velho Suspenso',
    minY: 0,
    maxY: 100,
    fogColor: 0xd99b66,
    fogDensity: 0.0085,
    skyBottomColor: 0xf6b97a,
    skyTopColor: 0x3b82f6,
    platforms,
    traps,
    waypoints,
    checkpoints,
    decorations,
  };
}
