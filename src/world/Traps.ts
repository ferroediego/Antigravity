import * as THREE from 'three';
import {
  ConveyorTrapDef,
  ExternalForceResult,
  FakeFloorTrapDef,
  FallingBlockTrapDef,
  SeesawTrapDef,
  SolidCollider,
  SpinnerTrapDef,
  TimedPlatformTrapDef,
  TrampolineTrapDef,
  TrapDef,
  WindZoneTrapDef,
} from './types';

export interface TrapAudioCallbacks {
  onFakeCrack?: () => void;
  onTimedWarn?: () => void;
  onTimedVanish?: () => void;
  onTrampoline?: (isTroll: boolean) => void;
  onSpinnerHit?: () => void;
  onWindGust?: () => void;
  onFallingWarn?: () => void;
  onFallingImpact?: () => void;
}

export interface TrapSafetyStatus {
  safe: boolean;
  reason?: string;
}

export interface TrapRuntime {
  id: string;
  type: TrapDef['type'];
  def: TrapDef;
  minY: number;
  maxY: number;
  group: THREE.Group;
  collider?: SolidCollider;
  activeInWindow: boolean;
  update(dt: number, elapsed: number, audio?: TrapAudioCallbacks): void;
  onEntityStep?(entityId: string, audio?: TrapAudioCallbacks): void;
  onEntityTrampoline?(entityId: string, audio?: TrapAudioCallbacks): void;
  applySeesawWeight?(worldX: number, worldZ: number, dt: number): void;
  evaluateEntityInteraction?(
    entityId: string,
    x: number,
    feetY: number,
    z: number,
    radius: number,
    height: number,
    audio?: TrapAudioCallbacks
  ): ExternalForceResult | null;
  getBotSafetyStatus(): TrapSafetyStatus;
  reset(): void;
}

// Shared lightweight procedural textures (guarded for headless Node/Vitest)
let cachedConveyorTex: THREE.CanvasTexture | null = null;
let cachedCrackTex: THREE.CanvasTexture | null = null;
let cachedHazardTex: THREE.CanvasTexture | null = null;

function createConveyorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedConveyorTex) return cachedConveyorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#262b36';
  ctx.fillRect(0, 0, 128, 128);

  // Side rails
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 10, 128);
  ctx.fillRect(118, 0, 10, 128);

  // Bold chevron arrows pointing toward +V (scrolled in update)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 24; y <= 104; y += 44) {
    ctx.beginPath();
    ctx.moveTo(28, y + 18);
    ctx.lineTo(64, y - 10);
    ctx.lineTo(100, y + 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedConveyorTex = tex;
  return tex;
}

function createCrackTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCrackTex) return cachedCrackTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle hairline fracture tells for observant players
  ctx.strokeStyle = 'rgba(20, 20, 28, 0.42)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(18, 22);
  ctx.lineTo(54, 48);
  ctx.lineTo(44, 78);
  ctx.lineTo(96, 108);
  ctx.moveTo(54, 48);
  ctx.lineTo(86, 36);
  ctx.moveTo(44, 78);
  ctx.lineTo(22, 98);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedCrackTex = tex;
  return tex;
}

function createHazardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedHazardTex) return cachedHazardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#dc2626';
  for (let x = -64; x < 192; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + 48, 64);
    ctx.lineTo(x + 32, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedHazardTex = tex;
  return tex;
}

function makeBaseCollider(
  id: string,
  pos: [number, number, number],
  size: [number, number, number],
  surfaceType: SolidCollider['surfaceType'],
  trapId: string,
  allowLedgeGrab = true
): SolidCollider {
  return {
    id,
    minX: pos[0] - size[0] * 0.5,
    maxX: pos[0] + size[0] * 0.5,
    minY: pos[1] - size[1] * 0.5,
    maxY: pos[1] + size[1] * 0.5,
    minZ: pos[2] - size[2] * 0.5,
    maxZ: pos[2] + size[2] * 0.5,
    deltaX: 0,
    deltaY: 0,
    deltaZ: 0,
    velX: 0,
    velY: 0,
    velZ: 0,
    active: true,
    allowLedgeGrab,
    surfaceType,
    trapId,
  };
}

/**
 * 1. PISO FALSO: quase idêntico ao piso normal com leve brilho/rachadura sutil.
 * Cede e desaparece 0.15s após o toque.
 */
function createFakeFloor(def: FakeFloorTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const collapseDelay = def.collapseDelay ?? 0.15;
  const respawnDelay = def.respawnDelay ?? 4.0;

  const crackTex = createCrackTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.48, // subtly shinier than standard matte platforms (0.85)
    metalness: 0.18,
    flatShading: true,
    ...(crackTex ? { map: crackTex } : {}),
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]),
    mat
  );
  group.add(mesh);

  const collider = makeBaseCollider(
    def.id,
    def.pos,
    def.size,
    'fake_floor',
    def.id,
    false
  );

  let state: 'solid' | 'cracking' | 'gone' = 'solid';
  let timer = 0;

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - def.size[1] * 0.5 - 2,
    maxY: def.pos[1] + def.size[1] * 0.5 + 1,
    group,
    collider,
    activeInWindow: true,
    onEntityStep(_entityId, audio) {
      if (state === 'solid') {
        state = 'cracking';
        timer = collapseDelay;
        audio?.onFakeCrack?.();
      }
    },
    update(dt) {
      if (state === 'cracking') {
        timer -= dt;
        mesh.position.set(
          (Math.random() - 0.5) * 0.12,
          -0.06,
          (Math.random() - 0.5) * 0.12
        );
        if (timer <= 0) {
          state = 'gone';
          timer = respawnDelay;
          collider.active = false;
          mesh.visible = false;
        }
      } else if (state === 'gone') {
        timer -= dt;
        if (timer <= 0) {
          state = 'solid';
          collider.active = true;
          mesh.visible = true;
          mesh.position.set(0, 0, 0);
        }
      }
    },
    getBotSafetyStatus() {
      // Bot avoids stepping on fake floors when possible
      return { safe: false, reason: 'fake_floor' };
    },
    reset() {
      state = 'solid';
      timer = 0;
      collider.active = true;
      mesh.visible = true;
      mesh.position.set(0, 0, 0);
    },
  };
}

/**
 * 2. PLATAFORMA TEMPORIZADA: pisca e treme ao ser pisada, sumindo após 1.2s e voltando após 3s.
 */
function createTimedPlatform(def: TimedPlatformTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const vanishDelay = def.vanishDelay ?? 1.2;
  const respawnDelay = def.respawnDelay ?? 3.0;
  const baseColor = def.color ?? 0xf59e0b;

  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: new THREE.Color(0x000000),
    roughness: 0.65,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]),
    mat
  );
  group.add(mesh);

  // Subtle corner trim indicating timed block
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0] + 0.08, def.size[1] * 0.35, def.size[2] + 0.08),
    trimMat
  );
  trim.position.y = -def.size[1] * 0.28;
  group.add(trim);

  const collider = makeBaseCollider(
    def.id,
    def.pos,
    def.size,
    'timed_platform',
    def.id,
    true
  );

  let state: 'ready' | 'countdown' | 'gone' = 'ready';
  let timer = 0;
  let lastBeepStep = -1;

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - def.size[1],
    maxY: def.pos[1] + def.size[1] + 1,
    group,
    collider,
    activeInWindow: true,
    onEntityStep(_entityId, audio) {
      if (state === 'ready') {
        state = 'countdown';
        timer = vanishDelay;
        lastBeepStep = -1;
        audio?.onTimedWarn?.();
      }
    },
    update(dt, elapsed, audio) {
      if (state === 'countdown') {
        timer -= dt;
        const progress = 1 - Math.max(0, timer / vanishDelay);
        const shake = 0.04 + progress * 0.12;
        mesh.position.set(
          Math.sin(elapsed * 55) * shake,
          0,
          Math.cos(elapsed * 49) * shake
        );
        const flash = Math.sin(elapsed * (16 + progress * 30)) > 0;
        mat.color.setHex(flash ? 0xef4444 : baseColor);
        mat.emissive.setHex(flash ? 0x551100 : 0x000000);

        const beepStep = Math.floor(progress * 3);
        if (beepStep > lastBeepStep) {
          lastBeepStep = beepStep;
          audio?.onTimedWarn?.();
        }

        if (timer <= 0) {
          state = 'gone';
          timer = respawnDelay;
          collider.active = false;
          mesh.visible = false;
          trim.visible = false;
          audio?.onTimedVanish?.();
        }
      } else if (state === 'gone') {
        timer -= dt;
        if (timer <= 0) {
          state = 'ready';
          collider.active = true;
          mesh.visible = true;
          trim.visible = true;
          mesh.position.set(0, 0, 0);
          mat.color.setHex(baseColor);
          mat.emissive.setHex(0x000000);
        }
      }
    },
    getBotSafetyStatus() {
      if (state === 'gone') return { safe: false, reason: 'timed_gone' };
      if (state === 'countdown' && timer < 0.65) {
        return { safe: false, reason: 'timed_expiring' };
      }
      return { safe: true };
    },
    reset() {
      state = 'ready';
      timer = 0;
      lastBeepStep = -1;
      collider.active = true;
      mesh.visible = true;
      trim.visible = true;
      mesh.position.set(0, 0, 0);
      mat.color.setHex(baseColor);
      mat.emissive.setHex(0x000000);
    },
  };
}

/**
 * 3. TRAMPOLIM ENGANOSO: molas coloridas — úteis (verde/ciano) lançam alto para cima;
 * troll (laranja/vermelho com leve inclinação visual) arremessam para o lado/parede.
 */
function createTrampoline(def: TrampolineTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const isTroll = Boolean(def.isTroll);

  const baseMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1] * 0.45, def.size[2]),
    baseMat
  );
  base.position.y = -def.size[1] * 0.25;
  group.add(base);

  const coilMat = new THREE.MeshStandardMaterial({
    color: isTroll ? 0xfb923c : 0x38bdf8,
    flatShading: true,
    roughness: 0.4,
    metalness: 0.5,
  });
  const coil = new THREE.Mesh(
    new THREE.CylinderGeometry(
      Math.min(def.size[0], def.size[2]) * 0.34,
      Math.min(def.size[0], def.size[2]) * 0.38,
      def.size[1] * 0.55,
      8
    ),
    coilMat
  );
  group.add(coil);

  const padMat = new THREE.MeshStandardMaterial({
    color: isTroll ? 0xf97316 : 0x10b981,
    emissive: new THREE.Color(isTroll ? 0x3b1104 : 0x052e22),
    flatShading: true,
    roughness: 0.45,
  });
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0] * 0.96, def.size[1] * 0.35, def.size[2] * 0.96),
    padMat
  );
  pad.position.y = def.size[1] * 0.34;

  // Subtle tilt hint on troll trampolines so observant players spot the angle
  if (def.tiltAngle) {
    if (def.tiltAxis === 'x') pad.rotation.x = def.tiltAngle;
    else pad.rotation.z = def.tiltAngle;
  }

  // Visual directional stripe on top
  const stripeMat = new THREE.MeshLambertMaterial({
    color: isTroll ? 0xfef08a : 0xecfdf5,
  });
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0] * 0.52, 0.05, def.size[2] * 0.22),
    stripeMat
  );
  stripe.position.y = def.size[1] * 0.19;
  pad.add(stripe);

  group.add(pad);

  const collider = makeBaseCollider(
    def.id,
    def.pos,
    def.size,
    'trampoline',
    def.id,
    false
  );
  collider.trampolineInfo = {
    launchVel: def.launchVel,
    isTroll,
    trapId: def.id,
  };

  let bounceAnim = 0;

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - def.size[1],
    maxY: def.pos[1] + def.size[1] + 1.5,
    group,
    collider,
    activeInWindow: true,
    onEntityTrampoline(_entityId, audio) {
      bounceAnim = 1.0;
      audio?.onTrampoline?.(isTroll);
    },
    update(dt) {
      if (bounceAnim > 0) {
        bounceAnim = Math.max(0, bounceAnim - dt * 4.5);
        const springOffset = Math.sin(bounceAnim * Math.PI * 2.5) * 0.28 * bounceAnim;
        pad.position.y = def.size[1] * 0.34 + springOffset;
        coil.scale.y = 1 + springOffset * 1.4;
      } else {
        pad.position.y = def.size[1] * 0.34;
        coil.scale.y = 1;
      }
    },
    getBotSafetyStatus() {
      return { safe: !isTroll, reason: isTroll ? 'troll_trampoline' : undefined };
    },
    reset() {
      bounceAnim = 0;
      pad.position.y = def.size[1] * 0.34;
      coil.scale.y = 1;
    },
  };
}

/**
 * 4. MARTELO / BARRA GIRATÓRIA: barra vermelha/amarela rotativa com impulso lateral forte.
 */
function createSpinner(def: SpinnerTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const armRadius = def.armRadius ?? 0.32;
  const barHeight = 0.85;

  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    flatShading: true,
    roughness: 0.5,
    metalness: 0.4,
  });
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.55, 1.3, 8),
    hubMat
  );
  hub.position.y = 0.65;
  group.add(hub);

  const pivot = new THREE.Group();
  pivot.position.y = barHeight;

  const hazardTex = createHazardTexture();
  const barMat = new THREE.MeshStandardMaterial({
    color: hazardTex ? 0xffffff : 0xef4444,
    ...(hazardTex ? { map: hazardTex } : {}),
    flatShading: true,
    roughness: 0.55,
  });
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(def.armLength * 2, armRadius * 1.7, armRadius * 1.7),
    barMat
  );
  pivot.add(bar);

  // Heavy yellow/red bumper tips
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    flatShading: true,
  });
  const tipGeo = new THREE.BoxGeometry(0.55, armRadius * 2.2, armRadius * 2.2);
  const tipL = new THREE.Mesh(tipGeo, tipMat);
  tipL.position.x = -def.armLength;
  const tipR = new THREE.Mesh(tipGeo, tipMat);
  tipR.position.x = def.armLength;
  pivot.add(tipL, tipR);

  group.add(pivot);

  let angle = def.phase ?? 0;
  const hitCooldowns = new Map<string, number>();

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - 0.5,
    maxY: def.pos[1] + 2.2,
    group,
    activeInWindow: true,
    update(dt) {
      angle += def.speed * dt;
      pivot.rotation.y = angle;
      for (const [k, v] of hitCooldowns) {
        if (v - dt <= 0) hitCooldowns.delete(k);
        else hitCooldowns.set(k, v - dt);
      }
    },
    evaluateEntityInteraction(entityId, x, feetY, z, radius, height, audio) {
      if (hitCooldowns.has(entityId)) return null;

      const barWorldY = def.pos[1] + barHeight;
      if (feetY > barWorldY + armRadius + 0.15 || feetY + height < barWorldY - armRadius) {
        return null;
      }

      // Bar axis in world XZ: Three.js rotation.y rotates local +X to (cos(a), 0, -sin(a))
      const dirX = Math.cos(angle);
      const dirZ = -Math.sin(angle);

      const relX = x - def.pos[0];
      const relZ = z - def.pos[2];

      const proj = relX * dirX + relZ * dirZ;
      const clamped = Math.max(-def.armLength, Math.min(def.armLength, proj));

      const closestX = def.pos[0] + dirX * clamped;
      const closestZ = def.pos[2] + dirZ * clamped;

      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      const hitDist = radius + armRadius;

      if (distSq <= hitDist * hitDist) {
        hitCooldowns.set(entityId, 0.45);
        // Tangent direction of spin at clamped point
        const sign = def.speed >= 0 ? 1 : -1;
        // d/da (cos a, -sin a) = (-sin a, -cos a)
        let pushX = -Math.sin(angle) * sign * (clamped >= 0 ? 1 : -1);
        let pushZ = -Math.cos(angle) * sign * (clamped >= 0 ? 1 : -1);
        if (Math.abs(clamped) < 0.4) {
          const dist = Math.sqrt(distSq) || 1;
          pushX = dx / dist;
          pushZ = dz / dist;
        }
        const norm = Math.hypot(pushX, pushZ) || 1;
        audio?.onSpinnerHit?.();
        return {
          accelX: 0,
          accelZ: 0,
          impulseX: (pushX / norm) * def.knockback,
          impulseY: 4.4,
          impulseZ: (pushZ / norm) * def.knockback,
          hitTrapType: 'spinner',
        };
      }
      return null;
    },
    getBotSafetyStatus() {
      // Safe window when bar is aligned roughly perpendicular to platform crossing
      const normAngle = Math.abs(Math.sin(angle));
      return { safe: normAngle < 0.55, reason: 'spinner_sweep' };
    },
    reset() {
      angle = def.phase ?? 0;
      pivot.rotation.y = angle;
      hitCooldowns.clear();
    },
  };
}

/**
 * 5. ESTEIRA ROLANTE: empurra continuamente o jogador com textura animada de setas.
 */
function createConveyor(def: ConveyorTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const len = Math.hypot(def.pushDir[0], def.pushDir[2]) || 1;
  const nx = def.pushDir[0] / len;
  const nz = def.pushDir[2] / len;

  const baseTex = createConveyorTexture();
  const clonedTex = baseTex ? baseTex.clone() : null;
  if (clonedTex) {
    clonedTex.needsUpdate = true;
    clonedTex.wrapS = THREE.RepeatWrapping;
    clonedTex.wrapT = THREE.RepeatWrapping;
    clonedTex.repeat.set(1, Math.max(1, Math.round(Math.max(def.size[0], def.size[2]) / 2.2)));
    // Rotate texture if pushing along X instead of Z
    if (Math.abs(nx) > Math.abs(nz)) {
      clonedTex.center.set(0.5, 0.5);
      clonedTex.rotation = nx > 0 ? -Math.PI / 2 : Math.PI / 2;
    } else if (nz > 0) {
      clonedTex.center.set(0.5, 0.5);
      clonedTex.rotation = Math.PI;
    }
  }

  const beltMat = new THREE.MeshLambertMaterial({
    color: clonedTex ? 0xffffff : 0x334155,
    ...(clonedTex ? { map: clonedTex } : {}),
  });
  const sideMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]),
    [sideMat, sideMat, beltMat, sideMat, sideMat, sideMat]
  );
  group.add(mesh);

  const collider = makeBaseCollider(
    def.id,
    def.pos,
    def.size,
    'conveyor',
    def.id,
    true
  );
  collider.conveyorVel = {
    x: nx * def.pushSpeed,
    z: nz * def.pushSpeed,
  };

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - def.size[1],
    maxY: def.pos[1] + def.size[1] + 0.5,
    group,
    collider,
    activeInWindow: true,
    update(dt) {
      if (clonedTex) {
        clonedTex.offset.y -= def.pushSpeed * dt * 0.45;
      }
    },
    getBotSafetyStatus() {
      return { safe: true };
    },
    reset() {
      // Nothing stateful to reset
    },
  };
}

/**
 * 6. ZONA DE VENTO INTERMITENTE: rajadas periódicas com partículas leves (InstancedMesh)
 * visíveis antes (aviso) e durante a força.
 */
function createWindZone(def: WindZoneTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const calmDur = def.calmDuration ?? 2.2;
  const warnDur = def.warnDuration ?? 0.9;
  const gustDur = def.gustDuration ?? 2.1;
  const cycle = calmDur + warnDur + gustDur;

  const dirLen = Math.hypot(def.forceDir[0], def.forceDir[2]) || 1;
  const dirX = def.forceDir[0] / dirLen;
  const dirZ = def.forceDir[2] / dirLen;

  const streakCount = 16;
  const streakGeo = new THREE.BoxGeometry(0.08, 0.08, 1.35);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.72,
  });
  const streaks = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  streaks.frustumCulled = false;
  group.add(streaks);

  // Subtle vent emitter visual at upwind edge
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    flatShading: true,
  });
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 1.4), ventMat);
  vent.position.set(-dirX * (def.size[0] * 0.52), 0, -dirZ * (def.size[2] * 0.52));
  group.add(vent);

  const offsets: Array<{ u: number; y: number; v: number; speedMul: number }> = [];
  for (let i = 0; i < streakCount; i++) {
    offsets.push({
      u: (i / streakCount) * 2 - 1,
      y: (((i * 37) % 100) / 100 - 0.5) * def.size[1] * 0.85,
      v: (((i * 73) % 100) / 100 - 0.5) * Math.min(def.size[0], def.size[2]) * 0.8,
      speedMul: 0.85 + ((i * 19) % 10) * 0.04,
    });
  }

  const dummy = new THREE.Object3D();
  const yaw = Math.atan2(dirX, dirZ);
  let phaseTimer = def.phase ?? 0;
  let windState: 'calm' | 'warn' | 'gust' = 'calm';
  let gustPlayedThisCycle = false;

  const halfX = def.size[0] * 0.5;
  const halfY = def.size[1] * 0.5;
  const halfZ = def.size[2] * 0.5;

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - halfY - 1,
    maxY: def.pos[1] + halfY + 1,
    group,
    activeInWindow: true,
    update(dt, _elapsed, audio) {
      phaseTimer = (phaseTimer + dt) % cycle;
      const prevState = windState;
      if (phaseTimer < calmDur) {
        windState = 'calm';
        gustPlayedThisCycle = false;
      } else if (phaseTimer < calmDur + warnDur) {
        windState = 'warn';
      } else {
        windState = 'gust';
        if (prevState !== 'gust' && !gustPlayedThisCycle) {
          gustPlayedThisCycle = true;
          audio?.onWindGust?.();
        }
      }

      if (windState === 'calm') {
        streaks.visible = false;
        return;
      }

      streaks.visible = true;
      streakMat.opacity = windState === 'gust' ? 0.78 : 0.34;
      streakMat.color.setHex(windState === 'gust' ? 0x7dd3fc : 0xe0f2fe);

      const flowSpeed = windState === 'gust' ? 3.2 : 1.3;
      const perpX = -dirZ;
      const perpZ = dirX;
      const span = Math.abs(dirX) > Math.abs(dirZ) ? halfX : halfZ;

      for (let i = 0; i < streakCount; i++) {
        const o = offsets[i];
        o.u += dt * flowSpeed * o.speedMul;
        if (o.u > 1) o.u -= 2;
        const along = o.u * span;
        dummy.position.set(
          dirX * along + perpX * o.v,
          o.y,
          dirZ * along + perpZ * o.v
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, windState === 'gust' ? 1.45 : 0.75);
        dummy.updateMatrix();
        streaks.setMatrixAt(i, dummy.matrix);
      }
      streaks.instanceMatrix.needsUpdate = true;
    },
    evaluateEntityInteraction(_entityId, x, feetY, z, _radius, height) {
      if (windState !== 'gust') return null;
      const centerY = feetY + height * 0.5;
      if (
        Math.abs(x - def.pos[0]) <= halfX &&
        Math.abs(centerY - def.pos[1]) <= halfY &&
        Math.abs(z - def.pos[2]) <= halfZ
      ) {
        return {
          accelX: dirX * def.forceStrength,
          accelZ: dirZ * def.forceStrength,
          impulseX: 0,
          impulseY: 0,
          impulseZ: 0,
          hitTrapType: 'wind_zone',
        };
      }
      return null;
    },
    getBotSafetyStatus() {
      return {
        safe: windState === 'calm',
        reason: windState !== 'calm' ? 'wind_gust' : undefined,
      };
    },
    reset() {
      phaseTimer = def.phase ?? 0;
      windState = 'calm';
      gustPlayedThisCycle = false;
      streaks.visible = false;
    },
  };
}

/**
 * 7. PLATAFORMA GANGORRA: inclina dinamicamente conforme o peso do jogador/bot nas pontas.
 */
function createSeesaw(def: SeesawTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const maxAngle = def.maxAngle ?? 0.44; // ~25 deg
  const stiffness = def.stiffness ?? 3.6;

  // Fulcrum wedge beneath center
  const fulcrumMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    flatShading: true,
  });
  const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.85, 6), fulcrumMat);
  fulcrum.position.y = -def.size[1] * 0.5 - 0.35;
  group.add(fulcrum);

  const plankPivot = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    flatShading: true,
    roughness: 0.65,
  });
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]),
    plankMat
  );
  plankPivot.add(plank);

  // Center balance stripe
  const centerStripe = new THREE.Mesh(
    new THREE.BoxGeometry(
      def.tiltAxis === 'z' ? 0.35 : def.size[0] + 0.04,
      def.size[1] + 0.04,
      def.tiltAxis === 'x' ? 0.35 : def.size[2] + 0.04
    ),
    new THREE.MeshLambertMaterial({ color: 0x0f172a })
  );
  plankPivot.add(centerStripe);
  group.add(plankPivot);

  const collider = makeBaseCollider(
    def.id,
    def.pos,
    def.size,
    'seesaw',
    def.id,
    true
  );
  // Expand vertical AABB slightly so entities stay coupled while tilted
  const maxLift = Math.max(def.size[0], def.size[2]) * 0.5 * Math.sin(maxAngle) + 0.3;
  collider.minY = def.pos[1] - def.size[1] * 0.5 - maxLift;
  collider.maxY = def.pos[1] + def.size[1] * 0.5 + maxLift;
  collider.seesawInfo = {
    centerX: def.pos[0],
    centerY: def.pos[1],
    centerZ: def.pos[2],
    halfWidth: def.size[0] * 0.5,
    halfHeight: def.size[1] * 0.5,
    halfDepth: def.size[2] * 0.5,
    tiltAxis: def.tiltAxis,
    angle: 0,
    trapId: def.id,
  };

  let angle = 0;
  let angularVel = 0;
  let torqueAccum = 0;

  return {
    id: def.id,
    type: def.type,
    def,
    minY: collider.minY - 1,
    maxY: collider.maxY + 1,
    group,
    collider,
    activeInWindow: true,
    applySeesawWeight(worldX, worldZ) {
      if (def.tiltAxis === 'z') {
        // Standing at +X tilts right side down -> negative Z rotation
        const lever = (worldX - def.pos[0]) / Math.max(0.5, def.size[0] * 0.5);
        torqueAccum += -lever * 3.8;
      } else {
        // Standing at +Z tilts +Z side down -> positive X rotation
        const lever = (worldZ - def.pos[2]) / Math.max(0.5, def.size[2] * 0.5);
        torqueAccum += lever * 3.8;
      }
    },
    update(dt) {
      // Spring-damper + accumulated rider torque
      const springTorque = -angle * stiffness - angularVel * 2.8;
      angularVel += (torqueAccum + springTorque) * dt;
      angle += angularVel * dt;
      torqueAccum = 0;

      if (angle > maxAngle) {
        angle = maxAngle;
        angularVel = Math.min(0, angularVel);
      } else if (angle < -maxAngle) {
        angle = -maxAngle;
        angularVel = Math.max(0, angularVel);
      }

      if (def.tiltAxis === 'z') {
        plankPivot.rotation.z = angle;
      } else {
        plankPivot.rotation.x = angle;
      }
      if (collider.seesawInfo) {
        collider.seesawInfo.angle = angle;
      }
    },
    getBotSafetyStatus() {
      return { safe: Math.abs(angle) < 0.32, reason: 'seesaw_tilted' };
    },
    reset() {
      angle = 0;
      angularVel = 0;
      torqueAccum = 0;
      plankPivot.rotation.set(0, 0, 0);
      if (collider.seesawInfo) collider.seesawInfo.angle = 0;
    },
  };
}

/**
 * 8. BLOCO CADENTE: sombra/alerta vermelho pisca na plataforma por 1s antes de
 * um caixote cair de cima tentando derrubar quem ficar parado.
 */
function createFallingBlock(def: FallingBlockTrapDef): TrapRuntime {
  const group = new THREE.Group();
  group.position.set(def.pos[0], def.pos[1], def.pos[2]);

  const dropHeight = def.dropHeight ?? 9.5;
  const warnDur = def.warnDuration ?? 1.0;
  const cooldown = def.cooldown ?? 2.6;

  // Red pulsing warning decal on platform surface
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const warnDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(def.size[0] * 1.15, def.size[2] * 1.15),
    warnMat
  );
  warnDisc.rotation.x = -Math.PI / 2;
  warnDisc.position.y = 0.04;
  warnDisc.visible = false;
  group.add(warnDisc);

  // Heavy industrial falling crate
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    flatShading: true,
    roughness: 0.65,
  });
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]),
    crateMat
  );
  const bandMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(def.size[0] + 0.06, def.size[1] * 0.22, def.size[2] + 0.06),
    bandMat
  );
  crate.add(band);
  crate.visible = false;
  crate.position.y = dropHeight;
  group.add(crate);

  let state: 'idle' | 'warning' | 'falling' | 'impacted' | 'cooldown' = 'idle';
  let timer = 0;
  let crateY = dropHeight;
  let crateVy = 0;
  const hitThisDrop = new Set<string>();

  return {
    id: def.id,
    type: def.type,
    def,
    minY: def.pos[1] - 1,
    maxY: def.pos[1] + dropHeight + def.size[1] + 1,
    group,
    activeInWindow: true,
    update(dt, elapsed, audio) {
      if (state === 'warning') {
        timer -= dt;
        warnDisc.visible = true;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 26);
        warnMat.opacity = 0.3 + pulse * 0.55;
        const s = 0.88 + pulse * 0.2;
        warnDisc.scale.set(s, s, 1);

        if (timer <= 0) {
          state = 'falling';
          crateY = dropHeight;
          crateVy = -6.0;
          crate.position.y = crateY;
          crate.visible = true;
          hitThisDrop.clear();
        }
      } else if (state === 'falling') {
        crateVy -= 36.0 * dt;
        crateY += crateVy * dt;
        const restY = def.size[1] * 0.5;
        if (crateY <= restY) {
          crateY = restY;
          state = 'impacted';
          timer = 0.65;
          warnDisc.visible = false;
          audio?.onFallingImpact?.();
        }
        crate.position.y = crateY;
      } else if (state === 'impacted') {
        timer -= dt;
        if (timer <= 0) {
          state = 'cooldown';
          timer = cooldown;
          crate.visible = false;
        }
      } else if (state === 'cooldown') {
        timer -= dt;
        if (timer <= 0) {
          state = 'idle';
        }
      }
    },
    evaluateEntityInteraction(entityId, x, feetY, z, radius, height, audio) {
      const dx = x - def.pos[0];
      const dz = z - def.pos[2];
      const halfW = def.size[0] * 0.5 + radius;
      const halfD = def.size[2] * 0.5 + radius;

      // Trigger warning when someone steps into the target area
      if (
        state === 'idle' &&
        Math.abs(dx) <= halfW + 0.9 &&
        Math.abs(dz) <= halfD + 0.9 &&
        Math.abs(feetY - def.pos[1]) <= 1.2
      ) {
        state = 'warning';
        timer = warnDur;
        warnDisc.visible = true;
        audio?.onFallingWarn?.();
        return null;
      }

      // Knock back anyone caught under the falling crate
      if (state === 'falling' && !hitThisDrop.has(entityId)) {
        const crateBottom = def.pos[1] + crateY - def.size[1] * 0.5;
        const crateTop = def.pos[1] + crateY + def.size[1] * 0.5;
        if (
          Math.abs(dx) <= halfW &&
          Math.abs(dz) <= halfD &&
          feetY + height >= crateBottom &&
          feetY <= crateTop
        ) {
          hitThisDrop.add(entityId);
          const dist = Math.hypot(dx, dz) || 1;
          const pushX = Math.abs(dx) < 0.05 && Math.abs(dz) < 0.05 ? 1 : dx / dist;
          const pushZ = Math.abs(dx) < 0.05 && Math.abs(dz) < 0.05 ? 0 : dz / dist;
          return {
            accelX: 0,
            accelZ: 0,
            impulseX: pushX * 11.5,
            impulseY: 2.5,
            impulseZ: pushZ * 11.5,
            hitTrapType: 'falling_block',
          };
        }
      }
      return null;
    },
    getBotSafetyStatus() {
      return {
        safe: state === 'idle' || state === 'cooldown',
        reason: state !== 'idle' && state !== 'cooldown' ? 'falling_block' : undefined,
      };
    },
    reset() {
      state = 'idle';
      timer = 0;
      crateY = dropHeight;
      crateVy = 0;
      crate.visible = false;
      warnDisc.visible = false;
      hitThisDrop.clear();
    },
  };
}

export function createTrapRuntime(def: TrapDef): TrapRuntime {
  switch (def.type) {
    case 'fake_floor':
      return createFakeFloor(def);
    case 'timed_platform':
      return createTimedPlatform(def);
    case 'trampoline':
      return createTrampoline(def);
    case 'spinner':
      return createSpinner(def);
    case 'conveyor':
      return createConveyor(def);
    case 'wind_zone':
      return createWindZone(def);
    case 'seesaw':
      return createSeesaw(def);
    case 'falling_block':
      return createFallingBlock(def);
  }
}
