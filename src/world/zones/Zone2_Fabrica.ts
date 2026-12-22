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
 * Zona 2 (100m a 200m): Fábrica de Armadilhas
 * Engrenagens gigantes, tubulações, passarelas industriais, todas as 8 pegadinhas
 * e plataforma de chegada da V1 aos 200m com bandeira/troféu.
 */
export function createZone2Fabrica(): ZoneDef {
  const platforms: PlatformDef[] = [];
  const traps: TrapDef[] = [];
  const waypoints: WaypointDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const decorations: DecorationDef[] = [];

  let stepIdx = 0;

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
      id: `z2_wp_${stepIdx++}`,
      pos: [x, topY, z],
      platformId,
      ...extra,
    });
  };

  // =========================================================================
  // 100m -> 126m: Catwalks, Steam Pipes & TRAP #6 (Zona de Vento Intermitente)
  // =========================================================================
  // Starts seamlessly from Zone 1's 100m platform at (0, 100, 3.4)
  addPlat('z2_p1', -4.2, 101.6, 3.8, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(-4.2, 101.6, 3.8, 'z2_p1');

  addPlat('z2_p2', -6.2, 103.2, 0.4, 3.6, 0.8, 3.4, 0x334155, 'catwalk', { accentColor: 0xf97316 });
  addWp(-6.2, 103.2, 0.4, 'z2_p2');

  addPlat('z2_p3', -5.0, 104.8, -3.2, 3.8, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0x38bdf8 });
  addWp(-5.0, 104.8, -3.2, 'z2_p3');

  // 106.4m — TRAP #6 INTRO: Zona de Vento Intermitente across industrial catwalk!
  addPlat('z2_wind_bridge_1', -1.2, 106.4, -5.2, 5.4, 0.7, 3.2, 0x334155, 'catwalk', {
    accentColor: 0x7dd3fc,
  });
  traps.push({
    id: 'z2_wind_1',
    type: 'wind_zone',
    pos: [-1.2, 108.0, -5.2],
    size: [5.6, 3.2, 4.4],
    forceDir: [0, 0, -1],
    forceStrength: 13.5,
    calmDuration: 2.2,
    warnDuration: 0.9,
    gustDuration: 2.0,
    phase: 0,
  });
  addWp(-1.2, 106.4, -5.2, 'z2_wind_bridge_1', { hazardTrapId: 'z2_wind_1' });

  addPlat('z2_p5', 3.4, 108.0, -4.4, 3.8, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf59e0b });
  addWp(3.4, 108.0, -4.4, 'z2_p5');

  // 109.6m — Timed catwalk sequence
  traps.push({
    id: 'z2_timed_1',
    type: 'timed_platform',
    pos: [5.8, 109.6 - 0.35, -1.2],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(5.8, 109.6, -1.2, 'z2_timed_1', { hazardTrapId: 'z2_timed_1' });

  traps.push({
    id: 'z2_timed_2',
    type: 'timed_platform',
    pos: [5.6, 111.2 - 0.35, 2.6],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(5.6, 111.2, 2.6, 'z2_timed_2', { hazardTrapId: 'z2_timed_2' });

  addPlat('z2_p8', 2.4, 112.8, 5.2, 4.0, 0.9, 3.4, 0x1e293b, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(2.4, 112.8, 5.2, 'z2_p8');

  // 114.4m — Industrial conveyor pushing backward (+X) while crossing toward -X
  traps.push({
    id: 'z2_conv_1',
    type: 'conveyor',
    pos: [-2.0, 114.4 - 0.35, 5.2],
    size: [5.0, 0.7, 3.2],
    pushDir: [1, 0, 0],
    pushSpeed: 3.2,
  });
  addWp(-2.0, 114.4, 5.2, 'z2_conv_1');

  addPlat('z2_p10', -5.8, 116.0, 3.2, 3.8, 0.9, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(-5.8, 116.0, 3.2, 'z2_p10');

  // 117.6m — Wind Zone #2 blowing along +X
  addPlat('z2_wind_bridge_2', -6.0, 117.6, -1.2, 3.4, 0.7, 5.4, 0x334155, 'catwalk', {
    accentColor: 0x7dd3fc,
  });
  traps.push({
    id: 'z2_wind_2',
    type: 'wind_zone',
    pos: [-6.0, 119.2, -1.2],
    size: [4.6, 3.2, 5.6],
    forceDir: [-1, 0, 0],
    forceStrength: 14.0,
    calmDuration: 2.0,
    warnDuration: 0.9,
    gustDuration: 2.0,
    phase: 1.5,
  });
  addWp(-6.0, 117.6, -1.2, 'z2_wind_bridge_2', { hazardTrapId: 'z2_wind_2' });

  addPlat('z2_p12', -3.4, 119.2, -5.0, 3.8, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0xf59e0b });
  addWp(-3.4, 119.2, -5.0, 'z2_p12');

  addPlat('z2_p13', 0.4, 120.8, -5.6, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(0.4, 120.8, -5.6, 'z2_p13');

  // =========================================================================
  // 122m -> 150m: TRAP #8 INTRO (Bloco Cadente), Troll Spring & Turbine Climb
  // =========================================================================
  // 122.4m — Falling Block #1 on wide industrial platform
  addPlat('z2_fall_deck_1', 4.6, 122.4, -3.4, 5.2, 0.9, 5.2, 0x334155, 'catwalk', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z2_fall_1',
    type: 'falling_block',
    pos: [4.6, 122.4, -3.4],
    size: [2.2, 2.0, 2.2],
    dropHeight: 9.5,
    warnDuration: 1.0,
    cooldown: 2.5,
  });
  addWp(4.6, 122.4, -3.4, 'z2_fall_deck_1', { hazardTrapId: 'z2_fall_1' });

  addPlat('z2_p15', 6.2, 124.0, 1.0, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(6.2, 124.0, 1.0, 'z2_p15');

  // 125.6m — Seesaw with fake floor shortcut bait
  traps.push({
    id: 'z2_seesaw_1',
    type: 'seesaw',
    pos: [3.2, 125.6 - 0.25, 4.4],
    size: [5.2, 0.5, 3.2],
    tiltAxis: 'z',
    maxAngle: 0.44,
  });
  addWp(3.2, 125.6, 4.4, 'z2_seesaw_1', { hazardTrapId: 'z2_seesaw_1' });
  traps.push({
    id: 'z2_fake_1',
    type: 'fake_floor',
    pos: [6.4, 125.6 - 0.35, 4.4],
    size: [2.6, 0.7, 2.6],
    color: 0x475569,
  });

  addPlat('z2_p17', -1.2, 127.2, 5.4, 3.8, 0.9, 3.4, 0x1e293b, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(-1.2, 127.2, 5.4, 'z2_p17');

  // 128.8m — Spinner #1 in Factory (faster!)
  addPlat('z2_spin_deck_1', -5.4, 128.8, 2.6, 6.2, 0.9, 6.2, 0x334155, 'catwalk', {
    accentColor: 0xfacc15,
  });
  traps.push({
    id: 'z2_spinner_1',
    type: 'spinner',
    pos: [-5.4, 128.8, 2.6],
    armLength: 2.9,
    speed: -1.95,
    knockback: 13.0,
    phase: 0.9,
  });
  addWp(-5.4, 128.8, 2.6, 'z2_spin_deck_1', { hazardTrapId: 'z2_spinner_1' });

  addPlat('z2_p19', -5.4, 130.4, -2.0, 3.6, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0x38bdf8 });
  addWp(-5.4, 130.4, -2.0, 'z2_p19');

  // 132.0m — Moving vertical/horizontal piston bridge
  addPlat('z2_move_1', -2.2, 132.0, -4.8, 3.8, 0.8, 3.4, 0x0ea5e9, 'beam', {
    accentColor: 0xe0f2fe,
    moving: { axis: 'x', amplitude: 1.15, speed: 1.65, phase: 0.5 },
  });
  addWp(-2.2, 132.0, -4.8, 'z2_move_1');

  // 133.6m — Falling Block #2
  addPlat('z2_fall_deck_2', 2.0, 133.6, -5.0, 4.8, 0.9, 4.6, 0x334155, 'catwalk', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z2_fall_2',
    type: 'falling_block',
    pos: [2.0, 133.6, -5.0],
    size: [2.2, 2.0, 2.2],
    dropHeight: 9.5,
    warnDuration: 1.0,
    cooldown: 2.4,
  });
  addWp(2.0, 133.6, -5.0, 'z2_fall_deck_2', { hazardTrapId: 'z2_fall_2' });

  addPlat('z2_p22', 5.6, 135.2, -2.6, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(5.6, 135.2, -2.6, 'z2_p22');

  // 136.8m — Trampoline Deck (Helpful + Angled Troll Trap!)
  addPlat('z2_tramp_deck_1', 5.6, 136.8, 1.4, 5.2, 0.9, 5.2, 0x1e293b, 'catwalk', {
    accentColor: 0x10b981,
  });
  addWp(5.6, 136.8, 1.4, 'z2_tramp_deck_1');

  const z2Tramp1Vel: Vec3 = [-3.8, 19.5, 3.2];
  traps.push({
    id: 'z2_tramp_good_1',
    type: 'trampoline',
    pos: [4.8, 136.8 + 0.3, 2.4],
    size: [2.2, 0.6, 2.2],
    launchVel: z2Tramp1Vel,
    isTroll: false,
  });
  addWp(4.8, 137.4, 2.4, 'z2_tramp_good_1', {
    viaTrampoline: true,
    trampolineLaunchVel: z2Tramp1Vel,
  });

  // Troll trampoline angled outward into a red factory bumper
  traps.push({
    id: 'z2_tramp_troll_1',
    type: 'trampoline',
    pos: [7.0, 136.8 + 0.3, 0.2],
    size: [2.0, 0.6, 2.0],
    launchVel: [13.0, 10.5, 2.0],
    isTroll: true,
    tiltAngle: -0.24,
    tiltAxis: 'z',
  });
  addPlat('z2_troll_bumper', 11.8, 140.5, 1.0, 1.0, 5.2, 4.4, 0xef4444, 'bumper', {
    accentColor: 0xfacc15,
  });

  // 141.9m — Landing after boost (Δy = 4.5m!)
  addPlat('z2_post_tramp_1', 1.4, 141.9, 5.0, 5.0, 1.0, 4.8, 0x475569, 'catwalk', {
    accentColor: 0x38bdf8,
  });
  addWp(1.4, 141.9, 5.0, 'z2_post_tramp_1');

  addPlat('z2_p25', -2.6, 143.5, 4.8, 3.6, 0.8, 3.4, 0x334155, 'catwalk', { accentColor: 0xf59e0b });
  addWp(-2.6, 143.5, 4.8, 'z2_p25');

  traps.push({
    id: 'z2_timed_3',
    type: 'timed_platform',
    pos: [-5.6, 145.1 - 0.35, 2.0],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(-5.6, 145.1, 2.0, 'z2_timed_3', { hazardTrapId: 'z2_timed_3' });

  addPlat('z2_p27', -5.4, 146.7, -1.8, 3.6, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0x38bdf8 });
  addWp(-5.4, 146.7, -1.8, 'z2_p27');

  addPlat('z2_p28', -2.8, 148.3, -4.6, 3.8, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(-2.8, 148.3, -4.6, 'z2_p28');

  // =========================================================================
  // 150m — CHECKPOINT 3: Deck das Turbinas
  // =========================================================================
  const cp150WpIdx = stepIdx;
  addPlat('z2_cp_150', 1.2, 150.0, -5.0, 7.6, 1.2, 6.8, 0x1e293b, 'checkpoint', {
    accentColor: 0x22c55e,
    isCheckpoint: true,
    checkpointAltitude: 150,
  });
  addWp(1.2, 150.0, -5.0, 'z2_cp_150', { isCheckpoint: true });
  checkpoints.push({
    altitude: 150,
    name: 'Deck das Turbinas (150m)',
    spawnPos: [1.2, 150.05, -5.0],
    waypointIndex: cp150WpIdx,
  });

  // =========================================================================
  // 150m -> 182m: Full 8-Trap Factory Gauntlet
  // =========================================================================
  addPlat('z2_g_151', 5.6, 151.6, -2.4, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(5.6, 151.6, -2.4, 'z2_g_151');

  // 153.2m — Spinner #2 on steel catwalk hub
  addPlat('z2_spin_deck_2', 5.6, 153.2, 2.2, 6.0, 0.9, 6.0, 0x334155, 'catwalk', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z2_spinner_2',
    type: 'spinner',
    pos: [5.6, 153.2, 2.2],
    armLength: 2.8,
    speed: 2.05,
    knockback: 13.5,
    phase: 0.2,
  });
  addWp(5.6, 153.2, 2.2, 'z2_spin_deck_2', { hazardTrapId: 'z2_spinner_2' });

  // 154.8m — Wind-blown catwalk
  addPlat('z2_wind_bridge_3', 1.4, 154.8, 5.2, 5.2, 0.7, 3.2, 0x334155, 'catwalk', {
    accentColor: 0x7dd3fc,
  });
  traps.push({
    id: 'z2_wind_3',
    type: 'wind_zone',
    pos: [1.4, 156.4, 5.2],
    size: [5.4, 3.2, 4.4],
    forceDir: [0, 0, 1],
    forceStrength: 14.5,
    calmDuration: 2.0,
    warnDuration: 0.85,
    gustDuration: 2.0,
    phase: 0.7,
  });
  addWp(1.4, 154.8, 5.2, 'z2_wind_bridge_3', { hazardTrapId: 'z2_wind_3' });

  // 156.4m — Seesaw #2
  traps.push({
    id: 'z2_seesaw_2',
    type: 'seesaw',
    pos: [-3.2, 156.4 - 0.25, 4.4],
    size: [5.2, 0.5, 3.2],
    tiltAxis: 'z',
    maxAngle: 0.44,
  });
  addWp(-3.2, 156.4, 4.4, 'z2_seesaw_2', { hazardTrapId: 'z2_seesaw_2' });

  addPlat('z2_g_158', -6.0, 158.0, 1.4, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(-6.0, 158.0, 1.4, 'z2_g_158');

  // 159.6m — Conveyor + Falling Block ambush!
  traps.push({
    id: 'z2_conv_2',
    type: 'conveyor',
    pos: [-5.6, 159.6 - 0.35, -3.0],
    size: [3.4, 0.7, 5.2],
    pushDir: [0, 0, 1],
    pushSpeed: 3.1,
  });
  traps.push({
    id: 'z2_fall_3',
    type: 'falling_block',
    pos: [-5.6, 159.6, -3.0],
    size: [2.1, 2.0, 2.1],
    dropHeight: 9.5,
    warnDuration: 1.0,
    cooldown: 2.4,
  });
  addWp(-5.6, 159.6, -3.0, 'z2_conv_2', { hazardTrapId: 'z2_fall_3' });

  addPlat('z2_g_161', -2.0, 161.2, -5.4, 3.8, 0.8, 3.4, 0x1e293b, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(-2.0, 161.2, -5.4, 'z2_g_161');

  // 162.8m — Fake floor twin choice
  addPlat('z2_safe_162', 1.8, 162.8, -5.2, 3.0, 0.8, 3.2, 0x0ea5e9, 'catwalk', {
    accentColor: 0xbae6fd,
  });
  addWp(1.8, 162.8, -5.2, 'z2_safe_162');
  traps.push({
    id: 'z2_fake_2',
    type: 'fake_floor',
    pos: [1.8, 162.8 - 0.4, -8.5],
    size: [3.0, 0.8, 2.8],
    color: 0x0ea5e9,
  });

  // 164.4m -> 170.8m Timed & Moving gauntlet
  traps.push({
    id: 'z2_timed_4',
    type: 'timed_platform',
    pos: [5.2, 164.4 - 0.35, -3.0],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(5.2, 164.4, -3.0, 'z2_timed_4', { hazardTrapId: 'z2_timed_4' });

  addPlat('z2_move_2', 6.2, 166.0, 0.8, 3.6, 0.8, 3.4, 0x06b6d4, 'beam', {
    accentColor: 0xecfeff,
    moving: { axis: 'z', amplitude: 1.0, speed: 1.7, phase: 0.4 },
  });
  addWp(6.2, 166.0, 0.8, 'z2_move_2');

  addPlat('z2_g_167', 4.2, 167.6, 4.4, 3.8, 0.9, 3.4, 0x475569, 'catwalk', { accentColor: 0xf59e0b });
  addWp(4.2, 167.6, 4.4, 'z2_g_167');

  // 169.2m — Spinner #3
  addPlat('z2_spin_deck_3', -0.2, 169.2, 5.4, 6.0, 0.9, 5.8, 0x334155, 'catwalk', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z2_spinner_3',
    type: 'spinner',
    pos: [-0.2, 169.2, 5.4],
    armLength: 2.75,
    speed: -2.15,
    knockback: 13.5,
    phase: 1.1,
  });
  addWp(-0.2, 169.2, 5.4, 'z2_spin_deck_3', { hazardTrapId: 'z2_spinner_3' });

  addPlat('z2_g_170', -4.6, 170.8, 3.6, 3.6, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0x38bdf8 });
  addWp(-4.6, 170.8, 3.6, 'z2_g_170');

  traps.push({
    id: 'z2_timed_5',
    type: 'timed_platform',
    pos: [-6.0, 172.4 - 0.35, -0.2],
    size: [3.2, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(-6.0, 172.4, -0.2, 'z2_timed_5', { hazardTrapId: 'z2_timed_5' });

  addPlat('z2_g_174', -4.6, 174.0, -3.8, 3.8, 0.9, 3.4, 0x475569, 'catwalk', { accentColor: 0xf97316 });
  addWp(-4.6, 174.0, -3.8, 'z2_g_174');

  // 175.6m — Falling Block #4
  addPlat('z2_fall_deck_4', -0.8, 175.6, -5.4, 4.8, 0.9, 4.6, 0x334155, 'catwalk', {
    accentColor: 0xef4444,
  });
  traps.push({
    id: 'z2_fall_4',
    type: 'falling_block',
    pos: [-0.8, 175.6, -5.4],
    size: [2.2, 2.0, 2.2],
    dropHeight: 9.5,
    warnDuration: 1.0,
    cooldown: 2.3,
  });
  addWp(-0.8, 175.6, -5.4, 'z2_fall_deck_4', { hazardTrapId: 'z2_fall_4' });

  addPlat('z2_g_177', 3.4, 177.2, -4.6, 3.6, 0.8, 3.4, 0x1e293b, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(3.4, 177.2, -4.6, 'z2_g_177');

  addPlat('z2_g_178', 5.8, 178.8, -1.4, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0xf59e0b });
  addWp(5.8, 178.8, -1.4, 'z2_g_178');

  // 180.4m — Moving Elevator Horizontal
  addPlat('z2_move_3', 5.4, 180.4, 2.4, 3.8, 0.8, 3.6, 0x0ea5e9, 'beam', {
    accentColor: 0xe0f2fe,
    moving: { axis: 'x', amplitude: 1.0, speed: 1.6, phase: 0.9 },
  });
  addWp(5.4, 180.4, 2.4, 'z2_move_3');

  // =========================================================================
  // 182m -> 200m: Final Ascent + Grand V1 Finish Summit at 200.0m!
  // =========================================================================
  addPlat('z2_tramp_deck_final', 2.2, 182.0, 5.2, 4.8, 1.0, 4.8, 0x1e293b, 'catwalk', {
    accentColor: 0x10b981,
  });
  addWp(2.2, 182.0, 5.2, 'z2_tramp_deck_final');

  const z2TrampFinalVel: Vec3 = [-4.2, 19.5, -1.0];
  traps.push({
    id: 'z2_tramp_good_final',
    type: 'trampoline',
    pos: [1.4, 182.0 + 0.3, 4.8],
    size: [2.2, 0.6, 2.2],
    launchVel: z2TrampFinalVel,
    isTroll: false,
  });
  addWp(1.4, 182.6, 4.8, 'z2_tramp_good_final', {
    viaTrampoline: true,
    trampolineLaunchVel: z2TrampFinalVel,
  });

  // 187.1m — Post-trampoline deck (Δy = 4.5m!)
  addPlat('z2_fin_187', -2.6, 187.1, 4.0, 4.8, 1.0, 4.6, 0x475569, 'catwalk', {
    accentColor: 0x38bdf8,
  });
  addWp(-2.6, 187.1, 4.0, 'z2_fin_187');

  // 188.8m — Wind bridge #4
  addPlat('z2_wind_bridge_4', -5.4, 188.8, 0.4, 3.4, 0.7, 5.0, 0x334155, 'catwalk', {
    accentColor: 0x7dd3fc,
  });
  traps.push({
    id: 'z2_wind_4',
    type: 'wind_zone',
    pos: [-5.4, 190.4, 0.4],
    size: [4.6, 3.2, 5.2],
    forceDir: [-1, 0, 0],
    forceStrength: 13.0,
    calmDuration: 2.1,
    warnDuration: 0.9,
    gustDuration: 1.9,
    phase: 0.2,
  });
  addWp(-5.4, 188.8, 0.4, 'z2_wind_bridge_4', { hazardTrapId: 'z2_wind_4' });

  addPlat('z2_fin_190', -4.2, 190.5, -3.4, 3.6, 0.8, 3.4, 0x64748b, 'pipe', { accentColor: 0xfacc15 });
  addWp(-4.2, 190.5, -3.4, 'z2_fin_190');

  // 192.2m — Timed platform
  traps.push({
    id: 'z2_timed_final',
    type: 'timed_platform',
    pos: [-0.8, 192.2 - 0.35, -5.0],
    size: [3.4, 0.7, 3.2],
    vanishDelay: 1.2,
    respawnDelay: 3.0,
  });
  addWp(-0.8, 192.2, -5.0, 'z2_timed_final', { hazardTrapId: 'z2_timed_final' });

  addPlat('z2_fin_194', 2.8, 193.9, -4.2, 3.6, 0.8, 3.4, 0x475569, 'catwalk', { accentColor: 0x38bdf8 });
  addWp(2.8, 193.9, -4.2, 'z2_fin_194');

  // 195.6m — Final Troll Fake Floor right next to safe stepping platform!
  addPlat('z2_fin_195', 5.0, 195.6, -1.0, 3.4, 0.8, 3.4, 0x0284c7, 'catwalk', { accentColor: 0xbae6fd });
  addWp(5.0, 195.6, -1.0, 'z2_fin_195');
  traps.push({
    id: 'z2_fake_final',
    type: 'fake_floor',
    pos: [5.0, 195.6 - 0.4, 2.4],
    size: [3.0, 0.8, 2.8],
    color: 0x0284c7,
  });

  // 197.2m — Final Seesaw leading to the 200m crown!
  traps.push({
    id: 'z2_seesaw_final',
    type: 'seesaw',
    pos: [3.2, 197.2 - 0.25, 2.2],
    size: [3.2, 0.5, 4.8],
    tiltAxis: 'x',
    maxAngle: 0.36,
  });
  addWp(3.2, 197.2, 2.2, 'z2_seesaw_final', { hazardTrapId: 'z2_seesaw_final' });

  addPlat('z2_fin_198', 0.4, 198.6, 4.2, 3.8, 0.8, 3.4, 0x0ea5e9, 'catwalk', { accentColor: 0xfacc15 });
  addWp(0.4, 198.6, 4.2, 'z2_fin_198');

  // =========================================================================
  // 200m — GRAND V1 FINISH SUMMIT (Bandeira + Troféu Dourado!)
  // =========================================================================
  const finishWpIdx = stepIdx;
  addPlat('z2_finish_200', 0.0, 200.0, 0.0, 10.0, 1.4, 10.0, 0x0f172a, 'finish', {
    accentColor: 0xfacc15,
    isFinish: true,
    isCheckpoint: true,
    checkpointAltitude: 200,
  });
  addWp(0.0, 200.0, 1.8, 'z2_finish_200', { isCheckpoint: true });
  checkpoints.push({
    altitude: 200,
    name: 'Topo da Fábrica — Meta V1 (200m)',
    spawnPos: [0.0, 200.05, 1.8],
    waypointIndex: finishWpIdx,
  });

  // =========================================================================
  // INSTANCED DECORATIONS (100m -> 200m): Giant Gears, Industrial Pipes, Columns
  // + Distant vertical silhouette pillars extending above 200m toward 1000m
  // =========================================================================
  for (let y = 104; y < 204; y += 8) {
    const radius = 12.8;
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) / 2;
      decorations.push({
        kind: 'pipe',
        pos: [Math.cos(a) * radius, y, Math.sin(a) * radius],
        scale: [0.95, 8.2, 0.95],
        color: c % 2 === 0 ? 0x0284c7 : 0xd97706,
      });
    }
    // Giant decorative industrial gears mounted around perimeter
    const a = (y * 0.28) % (Math.PI * 2);
    decorations.push({
      kind: 'gear',
      pos: [Math.cos(a) * 14.2, y, Math.sin(a) * 14.2],
      scale: [4.8, 1.0, 4.8],
      rot: [Math.PI / 2, 0, a],
      color: (y / 8) % 2 === 0 ? 0xb45309 : 0x64748b,
    });
    // Horizontal cross-pipes
    decorations.push({
      kind: 'pipe',
      pos: [Math.cos(a + 1.8) * 13.2, y + 3, Math.sin(a + 1.8) * 13.2],
      scale: [0.7, 7.5, 0.7],
      rot: [0, a, Math.PI / 2],
      color: 0x38bdf8,
    });
  }

  // Vista teaser silhouettes rising from 205m -> 255m hinting at the 1000m tower
  for (let y = 212; y <= 248; y += 12) {
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) / 2 + Math.PI / 4;
      decorations.push({
        kind: 'pillar',
        pos: [Math.cos(a) * 15, y, Math.sin(a) * 15],
        scale: [0.8, 12.2, 0.8],
        color: 0x94a3b8,
      });
    }
  }

  return {
    id: 'zone2_fabrica',
    name: 'Zona 2: Fábrica de Armadilhas',
    minY: 100,
    maxY: 200,
    fogColor: 0x64748b,
    fogDensity: 0.0072,
    skyBottomColor: 0x94a3b8,
    skyTopColor: 0x1e3a8a,
    platforms,
    traps,
    waypoints,
    checkpoints,
    decorations,
  };
}
