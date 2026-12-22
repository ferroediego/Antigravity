import * as THREE from 'three';
import {
  CheckpointDef,
  DecorationDef,
  DecorationKind,
  PHYSICS_CONSTANTS,
  PlatformDef,
  SolidCollider,
  WaypointDef,
  ZoneDef,
} from './types';
import { TrapAudioCallbacks, TrapRuntime, createTrapRuntime } from './Traps';

export interface PlatformRuntime {
  def: PlatformDef;
  group: THREE.Group;
  collider: SolidCollider;
  minY: number;
  maxY: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  activeInWindow: boolean;
  isFinish: boolean;
}

interface DecorationChunk {
  mesh: THREE.InstancedMesh;
  minY: number;
  maxY: number;
}

interface AtmosphereKeyframe {
  y: number;
  fogColor: THREE.Color;
  fogDensity: number;
  skyBottom: THREE.Color;
  skyTop: THREE.Color;
}

const ATMOSPHERE_KEYFRAMES: AtmosphereKeyframe[] = [
  {
    y: 0,
    fogColor: new THREE.Color(0xd99b66), // Warm junkyard haze
    fogDensity: 0.0085,
    skyBottom: new THREE.Color(0xf6b97a),
    skyTop: new THREE.Color(0x3b82f6),
  },
  {
    y: 95,
    fogColor: new THREE.Color(0x64748b), // Industrial steel atmosphere
    fogDensity: 0.0075,
    skyBottom: new THREE.Color(0x94a3b8),
    skyTop: new THREE.Color(0x1e3a8a),
  },
  {
    y: 200,
    fogColor: new THREE.Color(0x7dd3fc), // Bright clear summit sky
    fogDensity: 0.0055,
    skyBottom: new THREE.Color(0xbae6fd),
    skyTop: new THREE.Color(0x0284c7),
  },
  {
    y: 550,
    fogColor: new THREE.Color(0x818cf8), // High altitude twilight (future zones)
    fogDensity: 0.0045,
    skyBottom: new THREE.Color(0xf472b6),
    skyTop: new THREE.Color(0x1e1b4b),
  },
  {
    y: 1000,
    fogColor: new THREE.Color(0x0f172a), // Stratosphere 1000m apex
    fogDensity: 0.0035,
    skyBottom: new THREE.Color(0x312e81),
    skyTop: new THREE.Color(0x020617),
  },
];

function createDecorationGeometry(kind: DecorationKind): THREE.BufferGeometry {
  switch (kind) {
    case 'crate':
    case 'container_bg':
    case 'sign':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'beam':
      return new THREE.BoxGeometry(1, 0.35, 0.35);
    case 'pillar':
    case 'pipe':
    case 'barrel':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    case 'gear':
      return new THREE.CylinderGeometry(0.5, 0.5, 0.22, 10);
  }
}

function buildPlatformGroup(def: PlatformDef): {
  group: THREE.Group;
  finishFlag?: THREE.Mesh;
  finishTrophy?: THREE.Group;
} {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const [w, h, d] = def.size;
  const mainMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.82,
    metalness: def.style === 'catwalk' || def.style === 'beam' ? 0.35 : 0.1,
    flatShading: true,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
  group.add(body);

  // Accent top lip / details for visual readability (no shadow maps)
  if (def.accentColor !== undefined) {
    const trimMat = new THREE.MeshLambertMaterial({ color: def.accentColor });
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.06, Math.min(0.14, h * 0.35), d + 0.06),
      trimMat
    );
    trim.position.y = h * 0.5 - Math.min(0.07, h * 0.18);
    group.add(trim);
  }

  // Checkpoint visual beacon pole
  if (def.isCheckpoint) {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6), poleMat);
    pole.position.set(w * 0.42, h * 0.5 + 1.4, -d * 0.42);
    group.add(pole);

    const flagMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.65), flagMat);
    flag.position.set(w * 0.42 + 0.55, h * 0.5 + 2.4, -d * 0.42);
    group.add(flag);
  }

  let finishFlag: THREE.Mesh | undefined;
  let finishTrophy: THREE.Group | undefined;

  // Grand 200m V1 Finish Platform with Checkered Flag & Golden Trophy
  if (def.isFinish) {
    // Celebratory arch pillars
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      flatShading: true,
      roughness: 0.35,
      metalness: 0.45,
    });
    const pGeo = new THREE.BoxGeometry(0.45, 4.4, 0.45);
    const pL = new THREE.Mesh(pGeo, pillarMat);
    pL.position.set(-w * 0.38, h * 0.5 + 2.2, -d * 0.35);
    const pR = new THREE.Mesh(pGeo, pillarMat);
    pR.position.set(w * 0.38, h * 0.5 + 2.2, -d * 0.35);
    const archTop = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.84, 0.6, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, flatShading: true })
    );
    archTop.position.set(0, h * 0.5 + 4.4, -d * 0.35);
    group.add(pL, pR, archTop);

    // Flagpole + waving flag
    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 4.2, 8),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    flagPole.position.set(w * 0.36, h * 0.5 + 2.1, d * 0.25);
    group.add(flagPole);

    const flagMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: new THREE.Color(0x064e3b),
      side: THREE.DoubleSide,
      flatShading: true,
    });
    finishFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1, 4, 1), flagMat);
    finishFlag.position.set(w * 0.36 + 0.95, h * 0.5 + 3.55, d * 0.25);
    group.add(finishFlag);

    // Spinning golden trophy at center-back
    finishTrophy = new THREE.Group();
    finishTrophy.position.set(0, h * 0.5 + 1.5, -0.5);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: new THREE.Color(0x713f12),
      roughness: 0.25,
      metalness: 0.7,
      flatShading: true,
    });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    ped.position.y = -0.8;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.7, 8), goldMat);
    stem.position.y = -0.25;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.32, 0.95, 8), goldMat);
    cup.position.y = 0.5;
    finishTrophy.add(ped, stem, cup);
    group.add(finishTrophy);
  }

  return { group, finishFlag, finishTrophy };
}

export class ZoneManager {
  public readonly zones: ZoneDef[];
  public readonly rootGroup = new THREE.Group();

  private readonly platforms: PlatformRuntime[] = [];
  private readonly platformMap = new Map<string, PlatformRuntime>();
  private readonly traps: TrapRuntime[] = [];
  private readonly trapMap = new Map<string, TrapRuntime>();
  private readonly decorationChunks: DecorationChunk[] = [];
  private readonly allWaypoints: WaypointDef[] = [];
  private readonly allCheckpoints: CheckpointDef[] = [];

  // Reusable active arrays (mutated in-place every frame to prevent GC spikes)
  private readonly activeColliders: SolidCollider[] = [];
  private readonly activeTraps: TrapRuntime[] = [];

  private finishFlag?: THREE.Mesh;
  private finishTrophy?: THREE.Group;
  private finishPos: THREE.Vector3 = new THREE.Vector3(0, 200, 0);

  // Reusable colors for atmosphere interpolation
  private readonly tmpFogColor = new THREE.Color();
  private readonly tmpSkyBottom = new THREE.Color();
  private readonly tmpSkyTop = new THREE.Color();

  constructor(zones: ZoneDef[]) {
    this.zones = zones;
    this.buildAllZones();
  }

  private buildAllZones(): void {
    let waypointOffset = 0;

    for (const zone of this.zones) {
      // 1. Platforms
      for (const pDef of zone.platforms) {
        const built = buildPlatformGroup(pDef);
        if (built.finishFlag) this.finishFlag = built.finishFlag;
        if (built.finishTrophy) this.finishTrophy = built.finishTrophy;
        if (pDef.isFinish) {
          this.finishPos.set(pDef.pos[0], pDef.pos[1] + pDef.size[1] * 0.5, pDef.pos[2]);
        }

        const ampY = pDef.moving?.axis === 'y' ? Math.abs(pDef.moving.amplitude) : 0;
        const collider: SolidCollider = {
          id: pDef.id,
          minX: pDef.pos[0] - pDef.size[0] * 0.5,
          maxX: pDef.pos[0] + pDef.size[0] * 0.5,
          minY: pDef.pos[1] - pDef.size[1] * 0.5,
          maxY: pDef.pos[1] + pDef.size[1] * 0.5,
          minZ: pDef.pos[2] - pDef.size[2] * 0.5,
          maxZ: pDef.pos[2] + pDef.size[2] * 0.5,
          deltaX: 0,
          deltaY: 0,
          deltaZ: 0,
          velX: 0,
          velY: 0,
          velZ: 0,
          active: pDef.solid !== false,
          allowLedgeGrab: true,
          surfaceType: 'normal',
        };

        const runtime: PlatformRuntime = {
          def: pDef,
          group: built.group,
          collider,
          minY: pDef.pos[1] - pDef.size[1] * 0.5 - ampY,
          maxY: pDef.pos[1] + pDef.size[1] * 0.5 + ampY,
          baseX: pDef.pos[0],
          baseY: pDef.pos[1],
          baseZ: pDef.pos[2],
          currentX: pDef.pos[0],
          currentY: pDef.pos[1],
          currentZ: pDef.pos[2],
          activeInWindow: true,
          isFinish: Boolean(pDef.isFinish),
        };

        this.platforms.push(runtime);
        this.platformMap.set(pDef.id, runtime);
        this.rootGroup.add(built.group);
      }

      // 2. Traps
      for (const tDef of zone.traps) {
        const trap = createTrapRuntime(tDef);
        this.traps.push(trap);
        this.trapMap.set(tDef.id, trap);
        this.rootGroup.add(trap.group);
      }

      // 3. Instanced Decorations batched by (kind, 25m altitude bucket) for ultra-low draw calls + ±60m culling
      this.buildInstancedDecorations(zone.decorations);

      // 4. Waypoints & Checkpoints
      for (const wp of zone.waypoints) {
        this.allWaypoints.push(wp);
      }
      for (const cp of zone.checkpoints) {
        this.allCheckpoints.push({
          ...cp,
          waypointIndex: cp.waypointIndex + waypointOffset,
        });
      }
      waypointOffset += zone.waypoints.length;
    }

    // Sort checkpoints ascending by altitude
    this.allCheckpoints.sort((a, b) => a.altitude - b.altitude);
  }

  private buildInstancedDecorations(decorations: DecorationDef[]): void {
    if (decorations.length === 0) return;
    const buckets = new Map<string, { kind: DecorationKind; items: DecorationDef[] }>();

    for (const dec of decorations) {
      const band = Math.floor(dec.pos[1] / 25);
      const key = `${dec.kind}_${band}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { kind: dec.kind, items: [] };
        buckets.set(key, bucket);
      }
      bucket.items.push(dec);
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (const { kind, items } of buckets.values()) {
      const geo = createDecorationGeometry(kind);
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      inst.frustumCulled = false;

      let minY = Infinity;
      let maxY = -Infinity;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        if (item.rot) {
          dummy.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
        } else {
          dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        color.setHex(item.color);
        inst.setColorAt(i, color);

        const halfH = Math.max(item.scale[0], item.scale[1], item.scale[2]) * 0.6;
        if (item.pos[1] - halfH < minY) minY = item.pos[1] - halfH;
        if (item.pos[1] + halfH > maxY) maxY = item.pos[1] + halfH;
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.rootGroup.add(inst);
      this.decorationChunks.push({ mesh: inst, minY, maxY });
    }
  }

  /**
   * Core ±60m altitude culling + moving platform & trap simulation.
   * Only elements within [playerY - 60, playerY + 60] are rendered, animated, and checked for collisions.
   */
  public update(
    dt: number,
    elapsed: number,
    playerY: number,
    audio?: TrapAudioCallbacks
  ): void {
    const cullMinY = playerY - PHYSICS_CONSTANTS.CULL_RADIUS_Y;
    const cullMaxY = playerY + PHYSICS_CONSTANTS.CULL_RADIUS_Y;

    this.activeColliders.length = 0;
    this.activeTraps.length = 0;

    // 1. Platforms
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      const inWindow = p.maxY >= cullMinY && p.minY <= cullMaxY;
      p.activeInWindow = inWindow;
      p.group.visible = inWindow;

      if (!inWindow) continue;

      // Update moving platforms only while active
      const mv = p.def.moving;
      if (mv) {
        const prevX = p.currentX;
        const prevY = p.currentY;
        const prevZ = p.currentZ;
        const offset = Math.sin(elapsed * mv.speed + (mv.phase ?? 0)) * mv.amplitude;

        p.currentX = mv.axis === 'x' ? p.baseX + offset : p.baseX;
        p.currentY = mv.axis === 'y' ? p.baseY + offset : p.baseY;
        p.currentZ = mv.axis === 'z' ? p.baseZ + offset : p.baseZ;

        p.group.position.set(p.currentX, p.currentY, p.currentZ);

        const dx = p.currentX - prevX;
        const dy = p.currentY - prevY;
        const dz = p.currentZ - prevZ;

        const c = p.collider;
        const hw = p.def.size[0] * 0.5;
        const hh = p.def.size[1] * 0.5;
        const hd = p.def.size[2] * 0.5;
        c.minX = p.currentX - hw;
        c.maxX = p.currentX + hw;
        c.minY = p.currentY - hh;
        c.maxY = p.currentY + hh;
        c.minZ = p.currentZ - hd;
        c.maxZ = p.currentZ + hd;
        c.deltaX = dx;
        c.deltaY = dy;
        c.deltaZ = dz;
        c.velX = dt > 0 ? dx / dt : 0;
        c.velY = dt > 0 ? dy / dt : 0;
        c.velZ = dt > 0 ? dz / dt : 0;
      } else {
        p.collider.deltaX = 0;
        p.collider.deltaY = 0;
        p.collider.deltaZ = 0;
        p.collider.velX = 0;
        p.collider.velY = 0;
        p.collider.velZ = 0;
      }

      if (p.collider.active) {
        this.activeColliders.push(p.collider);
      }
    }

    // 2. Traps
    for (let i = 0; i < this.traps.length; i++) {
      const t = this.traps[i];
      const inWindow = t.maxY >= cullMinY && t.minY <= cullMaxY;
      t.activeInWindow = inWindow;
      t.group.visible = inWindow;

      if (!inWindow) continue;

      t.update(dt, elapsed, audio);
      this.activeTraps.push(t);
      if (t.collider && t.collider.active) {
        this.activeColliders.push(t.collider);
      }
    }

    // 3. Instanced Decoration Chunks
    for (let i = 0; i < this.decorationChunks.length; i++) {
      const chunk = this.decorationChunks[i];
      chunk.mesh.visible = chunk.maxY >= cullMinY && chunk.minY <= cullMaxY;
    }

    // 4. Animate finish trophy & flag when near 200m
    if (this.finishTrophy && playerY >= 140) {
      this.finishTrophy.rotation.y = elapsed * 1.4;
      this.finishTrophy.position.y = 2.0 + Math.sin(elapsed * 2.5) * 0.16;
    }
    if (this.finishFlag && playerY >= 140) {
      this.finishFlag.rotation.y = Math.sin(elapsed * 4.2) * 0.22;
    }
  }

  /**
   * Smoothly interpolates FogExp2 and sky dome vertex colors based on altitude (0m -> 1000m).
   */
  public applyAtmosphere(
    altitude: number,
    fog: THREE.FogExp2,
    skyBottomOut: THREE.Color,
    skyTopOut: THREE.Color
  ): void {
    const clampedY = Math.max(0, Math.min(PHYSICS_CONSTANTS.TOWER_MAX_ALTITUDE, altitude));
    let low = ATMOSPHERE_KEYFRAMES[0];
    let high = ATMOSPHERE_KEYFRAMES[ATMOSPHERE_KEYFRAMES.length - 1];

    for (let i = 0; i < ATMOSPHERE_KEYFRAMES.length - 1; i++) {
      if (clampedY >= ATMOSPHERE_KEYFRAMES[i].y && clampedY <= ATMOSPHERE_KEYFRAMES[i + 1].y) {
        low = ATMOSPHERE_KEYFRAMES[i];
        high = ATMOSPHERE_KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(1, high.y - low.y);
    const t = Math.max(0, Math.min(1, (clampedY - low.y) / span));

    this.tmpFogColor.copy(low.fogColor).lerp(high.fogColor, t);
    this.tmpSkyBottom.copy(low.skyBottom).lerp(high.skyBottom, t);
    this.tmpSkyTop.copy(low.skyTop).lerp(high.skyTop, t);

    fog.color.copy(this.tmpFogColor);
    fog.density = low.fogDensity + (high.fogDensity - low.fogDensity) * t;
    skyBottomOut.copy(this.tmpSkyBottom);
    skyTopOut.copy(this.tmpSkyTop);
  }

  /**
   * Fast analytical downward raycast against active colliders for Blob Shadow projection.
   * Zero Three.js triangle raycasting overhead.
   */
  public findGroundBelow(x: number, y: number, z: number, maxDist = 28): number | null {
    let bestY = -Infinity;
    const minSearchY = y - maxDist;

    for (let i = 0; i < this.activeColliders.length; i++) {
      const c = this.activeColliders[i];
      if (!c.active) continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;

      let surfaceY = c.maxY;
      if (c.seesawInfo) {
        surfaceY = getSeesawSurfaceY(c.seesawInfo, x, z);
      }

      if (surfaceY <= y + 0.15 && surfaceY >= minSearchY && surfaceY > bestY) {
        bestY = surfaceY;
      }
    }

    return bestY > -Infinity ? bestY : null;
  }

  /**
   * Fast analytical segment-vs-AABB raycast for 3rd-person camera collision pull-in.
   * Returns t in [0.15, 1.0] representing closest safe fraction along segment (from -> to).
   */
  public raycastCamera(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number
  ): number {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    let closestT = 1.0;

    for (let i = 0; i < this.activeColliders.length; i++) {
      const c = this.activeColliders[i];
      if (!c.active) continue;

      const tHit = intersectRayAABB(
        fromX,
        fromY,
        fromZ,
        dx,
        dy,
        dz,
        c.minX - 0.18,
        c.minY - 0.18,
        c.minZ - 0.18,
        c.maxX + 0.18,
        c.maxY + 0.18,
        c.maxZ + 0.18
      );
      if (tHit !== null && tHit > 0.05 && tHit < closestT) {
        closestT = tHit;
      }
    }

    return Math.max(0.22, closestT - 0.06);
  }

  public getActiveColliders(): SolidCollider[] {
    return this.activeColliders;
  }

  public getActiveTraps(): TrapRuntime[] {
    return this.activeTraps;
  }

  public getAllPlatforms(): PlatformRuntime[] {
    return this.platforms;
  }

  public getPlatformById(id: string): PlatformRuntime | undefined {
    return this.platformMap.get(id);
  }

  public getTrapById(id: string): TrapRuntime | undefined {
    return this.trapMap.get(id);
  }

  public getAllWaypoints(): WaypointDef[] {
    return this.allWaypoints;
  }

  public getCheckpoints(): CheckpointDef[] {
    return this.allCheckpoints;
  }

  public getFinishPosition(): THREE.Vector3 {
    return this.finishPos;
  }

  public getZoneNameAt(altitude: number): string {
    for (const z of this.zones) {
      if (altitude >= z.minY - 2 && altitude <= z.maxY + 5) {
        return z.name;
      }
    }
    return this.zones[this.zones.length - 1]?.name ?? 'Torre Infinita';
  }

  public resetAllTraps(): void {
    for (let i = 0; i < this.traps.length; i++) {
      this.traps[i].reset();
    }
  }
}

export function getSeesawSurfaceY(
  info: NonNullable<SolidCollider['seesawInfo']>,
  worldX: number,
  worldZ: number
): number {
  if (info.tiltAxis === 'z') {
    const dx = worldX - info.centerX;
    return info.centerY + info.halfHeight + Math.tan(info.angle) * dx;
  } else {
    const dz = worldZ - info.centerZ;
    return info.centerY + info.halfHeight - Math.tan(info.angle) * dz;
  }
}

function intersectRayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): number | null {
  let tmin = 0;
  let tmax = 1;

  // X slab
  if (Math.abs(dx) < 1e-6) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-6) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-6) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin;
}
