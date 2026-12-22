import {
  BotState,
  PHYSICS_CONSTANTS,
  SolidCollider,
} from '../world/types';
import { TrapAudioCallbacks, TrapRuntime } from '../world/Traps';
import { getSeesawSurfaceY } from '../world/ZoneManager';

export interface MovementIntent {
  moveX: number; // world-space desired direction X (-1..1)
  moveZ: number; // world-space desired direction Z (-1..1)
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  pullHeld: boolean;
  overrideSpeed?: number; // used by BotAI ballistic solver
}

export interface LedgeGrabState {
  active: boolean;
  timer: number;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface KinematicBody {
  id: string;
  x: number;
  y: number; // feet Y
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  radius: number;
  height: number;
  grounded: boolean;
  groundCollider: SolidCollider | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stunTimer: number;
  trampolineCooldown: number;
  peakAirY: number;
  ledgeGrab: LedgeGrabState;
  lastTrampolineWasTroll: boolean;
}

export interface BodyStepCallbacks {
  onJump?: () => void;
  onLand?: (fallDistance: number) => void;
  onLedgeGrab?: () => void;
  onTrapAlert?: (message: string) => void;
  trapAudio?: TrapAudioCallbacks;
}

export function createKinematicBody(
  id: string,
  x: number,
  y: number,
  z: number
): KinematicBody {
  return {
    id,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    facingYaw: 0,
    radius: PHYSICS_CONSTANTS.PLAYER_RADIUS,
    height: PHYSICS_CONSTANTS.PLAYER_HEIGHT,
    grounded: false,
    groundCollider: null,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    stunTimer: 0,
    trampolineCooldown: 0,
    peakAirY: y,
    lastTrampolineWasTroll: false,
    ledgeGrab: {
      active: false,
      timer: 0,
      startX: x,
      startY: y,
      startZ: z,
      targetX: x,
      targetY: y,
      targetZ: z,
    },
  };
}

export function teleportBody(
  body: KinematicBody,
  x: number,
  y: number,
  z: number
): void {
  body.x = x;
  body.y = y;
  body.z = z;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  body.grounded = false;
  body.groundCollider = null;
  body.coyoteTimer = 0;
  body.jumpBufferTimer = 0;
  body.stunTimer = 0;
  body.trampolineCooldown = 0;
  body.peakAirY = y;
  body.ledgeGrab.active = false;
}

/**
 * Lightweight kinematic capsule/AABB controller with:
 * - Coyote time (120ms)
 * - Jump buffering (120ms)
 * - Automatic ledge grab & mantle
 * - Moving platform carry + velocity inheritance
 * - Conveyor push, seesaw tilt/slide, trampoline launch, wind/spinner/falling-block traps
 */
export function stepKinematicBody(
  body: KinematicBody,
  intent: MovementIntent,
  dt: number,
  colliders: SolidCollider[],
  traps: TrapRuntime[],
  trapLookup: (id: string) => TrapRuntime | undefined,
  callbacks?: BodyStepCallbacks
): void {
  // 1. Ledge grab mantle animation
  if (body.ledgeGrab.active) {
    body.ledgeGrab.timer += dt;
    const t = Math.min(1, body.ledgeGrab.timer / PHYSICS_CONSTANTS.LEDGE_CLIMB_DURATION);
    const ease = 1 - (1 - t) * (1 - t);
    // Arc up first, then forward onto the ledge
    const yEase = Math.min(1, t * 1.45);
    const xzEase = Math.max(0, (t - 0.2) / 0.8);
    body.x = body.ledgeGrab.startX + (body.ledgeGrab.targetX - body.ledgeGrab.startX) * xzEase;
    body.z = body.ledgeGrab.startZ + (body.ledgeGrab.targetZ - body.ledgeGrab.startZ) * xzEase;
    body.y = body.ledgeGrab.startY + (body.ledgeGrab.targetY - body.ledgeGrab.startY) * (1 - (1 - yEase) * (1 - yEase));
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;

    if (ease >= 1) {
      body.x = body.ledgeGrab.targetX;
      body.y = body.ledgeGrab.targetY;
      body.z = body.ledgeGrab.targetZ;
      body.ledgeGrab.active = false;
      body.grounded = true;
      body.coyoteTimer = PHYSICS_CONSTANTS.COYOTE_TIME;
      body.peakAirY = body.y;
    }
    return;
  }

  if (body.stunTimer > 0) body.stunTimer = Math.max(0, body.stunTimer - dt);
  if (body.trampolineCooldown > 0) {
    body.trampolineCooldown = Math.max(0, body.trampolineCooldown - dt);
  }

  const wasGrounded = body.grounded;
  const prevGround = body.groundCollider;

  // 2. Carry with moving platform & apply ground surface effects
  let groundVelX = 0;
  let groundVelY = 0;
  let groundVelZ = 0;

  if (wasGrounded && prevGround && prevGround.active) {
    body.x += prevGround.deltaX;
    body.y += prevGround.deltaY;
    body.z += prevGround.deltaZ;
    groundVelX = prevGround.velX;
    groundVelY = prevGround.velY;
    groundVelZ = prevGround.velZ;

    if (prevGround.conveyorVel) {
      body.x += prevGround.conveyorVel.x * dt;
      body.z += prevGround.conveyorVel.z * dt;
    }

    if (prevGround.seesawInfo) {
      const trap = trapLookup(prevGround.seesawInfo.trapId);
      trap?.applySeesawWeight?.(body.x, body.z, dt);
      // Gravity slope slide on steep seesaw angle
      const angle = prevGround.seesawInfo.angle;
      if (Math.abs(angle) > 0.14) {
        const slideAccel = Math.sin(angle) * PHYSICS_CONSTANTS.GRAVITY * 0.55;
        if (prevGround.seesawInfo.tiltAxis === 'z') {
          body.vx -= slideAccel * dt;
        } else {
          body.vz += slideAccel * dt;
        }
      }
    }
  }

  // 3. Timers: coyote time & jump buffer
  if (wasGrounded) {
    body.coyoteTimer = PHYSICS_CONSTANTS.COYOTE_TIME;
  } else {
    body.coyoteTimer = Math.max(0, body.coyoteTimer - dt);
  }

  if (intent.jumpPressed) {
    body.jumpBufferTimer = PHYSICS_CONSTANTS.JUMP_BUFFER;
  } else {
    body.jumpBufferTimer = Math.max(0, body.jumpBufferTimer - dt);
  }

  // 4. Horizontal acceleration / friction
  const inputMag = Math.hypot(intent.moveX, intent.moveZ);
  const clampedMag = Math.min(1, inputMag);
  const dirX = inputMag > 0.001 ? intent.moveX / inputMag : 0;
  const dirZ = inputMag > 0.001 ? intent.moveZ / inputMag : 0;

  const maxSpeed =
    intent.overrideSpeed !== undefined
      ? intent.overrideSpeed
      : intent.sprint
        ? PHYSICS_CONSTANTS.SPRINT_SPEED
        : PHYSICS_CONSTANTS.WALK_SPEED;

  const controlScale = body.stunTimer > 0 ? 0.25 : 1.0;
  const accel =
    (wasGrounded
      ? PHYSICS_CONSTANTS.GROUND_ACCEL
      : PHYSICS_CONSTANTS.GROUND_ACCEL * PHYSICS_CONSTANTS.AIR_CONTROL) *
    controlScale;

  if (clampedMag > 0.01) {
    const targetVx = dirX * maxSpeed * clampedMag;
    const targetVz = dirZ * maxSpeed * clampedMag;
    const dvx = targetVx - body.vx;
    const dvz = targetVz - body.vz;
    const dLen = Math.hypot(dvx, dvz);
    const maxStep = accel * dt;
    if (dLen <= maxStep) {
      body.vx = targetVx;
      body.vz = targetVz;
    } else if (dLen > 0.0001) {
      body.vx += (dvx / dLen) * maxStep;
      body.vz += (dvz / dLen) * maxStep;
    }

    // Smooth facing orientation toward travel direction
    const targetYaw = Math.atan2(dirX, dirZ);
    let diff = targetYaw - body.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    body.facingYaw += diff * Math.min(1, dt * 14);
  } else if (wasGrounded && body.stunTimer <= 0) {
    const speed = Math.hypot(body.vx, body.vz);
    const drop = PHYSICS_CONSTANTS.GROUND_FRICTION * dt;
    if (speed <= drop) {
      body.vx = 0;
      body.vz = 0;
    } else {
      const factor = (speed - drop) / speed;
      body.vx *= factor;
      body.vz *= factor;
    }
  } else {
    // Gentle air drag
    const airDrag = Math.max(0, 1 - 1.2 * dt);
    body.vx *= airDrag;
    body.vz *= airDrag;
  }

  // 5. Jump execution (Coyote Time + Jump Buffering + Moving Platform Velocity Inheritance)
  if (body.jumpBufferTimer > 0 && (wasGrounded || body.coyoteTimer > 0)) {
    body.vy = PHYSICS_CONSTANTS.JUMP_VELOCITY + Math.max(0, groundVelY * 0.45);
    body.vx += groundVelX * 0.65;
    body.vz += groundVelZ * 0.65;
    body.grounded = false;
    body.groundCollider = null;
    body.coyoteTimer = 0;
    body.jumpBufferTimer = 0;
    callbacks?.onJump?.();
  }

  // 6. External trap forces (Wind Zones, Spinners, Falling Blocks)
  for (let i = 0; i < traps.length; i++) {
    const trap = traps[i];
    if (!trap.evaluateEntityInteraction) continue;
    const res = trap.evaluateEntityInteraction(
      body.id,
      body.x,
      body.y,
      body.z,
      body.radius,
      body.height,
      callbacks?.trapAudio
    );
    if (!res) continue;

    body.vx += res.accelX * dt + res.impulseX;
    body.vy += res.impulseY;
    body.vz += res.accelZ * dt + res.impulseZ;

    if (res.impulseX !== 0 || res.impulseZ !== 0) {
      body.stunTimer = 0.28;
      body.grounded = false;
      body.groundCollider = null;
      if (res.hitTrapType === 'spinner') {
        callbacks?.onTrapAlert?.('Atingido pela barra giratória!');
      } else if (res.hitTrapType === 'falling_block') {
        callbacks?.onTrapAlert?.('Bloco cadente!');
      }
    }
  }

  // 7. Gravity (with light variable jump cut if button released early on ascent)
  let grav = PHYSICS_CONSTANTS.GRAVITY;
  if (body.vy > 2.5 && !intent.jumpHeld && body.trampolineCooldown <= 0) {
    grav *= 1.22;
  }
  body.vy = Math.max(-34.0, body.vy - grav * dt);

  // 8. Axis-separated AABB collision resolution + Ledge Grab detection
  const r = body.radius;
  const h = body.height;

  // Move X
  body.x += body.vx * dt;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.active || c.surfaceType === 'seesaw') continue;
    if (body.y + 0.08 >= c.maxY || body.y + h <= c.minY) continue;
    if (body.z + r <= c.minZ || body.z - r >= c.maxZ) continue;
    if (body.x + r > c.minX && body.x - r < c.maxX) {
      if (tryTriggerLedgeGrab(body, c, intent, colliders, callbacks)) return;
      if (body.vx > 0) {
        body.x = c.minX - r;
        body.vx = 0;
      } else if (body.vx < 0) {
        body.x = c.maxX + r;
        body.vx = 0;
      }
    }
  }

  // Move Z
  body.z += body.vz * dt;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.active || c.surfaceType === 'seesaw') continue;
    if (body.y + 0.08 >= c.maxY || body.y + h <= c.minY) continue;
    if (body.x + r <= c.minX || body.x - r >= c.maxX) continue;
    if (body.z + r > c.minZ && body.z - r < c.maxZ) {
      if (tryTriggerLedgeGrab(body, c, intent, colliders, callbacks)) return;
      if (body.vz > 0) {
        body.z = c.minZ - r;
        body.vz = 0;
      } else if (body.vz < 0) {
        body.z = c.maxZ + r;
        body.vz = 0;
      }
    }
  }

  // Move Y
  const prevY = body.y;
  body.y += body.vy * dt;
  body.grounded = false;
  body.groundCollider = null;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.active) continue;
    if (body.x + r <= c.minX || body.x - r >= c.maxX) continue;
    if (body.z + r <= c.minZ || body.z - r >= c.maxZ) continue;

    let topY = c.maxY;
    let bottomY = c.minY;
    if (c.seesawInfo) {
      topY = getSeesawSurfaceY(c.seesawInfo, body.x, body.z);
      bottomY = topY - c.seesawInfo.halfHeight * 2;
    }

    // Landing on top (also snap smoothly if descending slightly on seesaw/moving platform)
    if (body.vy <= 0 && prevY >= topY - 0.32 && body.y <= topY + 0.06) {
      body.y = topY;
      body.vy = 0;
      body.grounded = true;
      body.groundCollider = c;
    } else if (body.vy > 0 && prevY + h <= bottomY + 0.25 && body.y + h >= bottomY) {
      // Head bump on ceiling
      body.y = bottomY - h;
      body.vy = 0;
    }
  }

  // 9. Post-grounding events: fall distance, trampolines, fake/timed floors
  if (!body.grounded) {
    if (body.y > body.peakAirY) body.peakAirY = body.y;
  } else {
    if (!wasGrounded) {
      const fallDist = Math.max(0, body.peakAirY - body.y);
      callbacks?.onLand?.(fallDist);
    }
    body.peakAirY = body.y;

    const gc = body.groundCollider;
    if (gc) {
      if (gc.trampolineInfo && body.trampolineCooldown <= 0) {
        const [lvx, lvy, lvz] = gc.trampolineInfo.launchVel;
        body.vx = lvx;
        body.vy = lvy;
        body.vz = lvz;
        body.grounded = false;
        body.groundCollider = null;
        body.trampolineCooldown = 0.25;
        body.lastTrampolineWasTroll = gc.trampolineInfo.isTroll;
        const trap = trapLookup(gc.trampolineInfo.trapId);
        trap?.onEntityTrampoline?.(body.id, callbacks?.trapAudio);
        if (gc.trampolineInfo.isTroll) {
          callbacks?.onTrapAlert?.('Mola Troll! Cuidado com o ângulo!');
        }
      } else if (
        (gc.surfaceType === 'fake_floor' || gc.surfaceType === 'timed_platform') &&
        gc.trapId
      ) {
        const trap = trapLookup(gc.trapId);
        trap?.onEntityStep?.(body.id, callbacks?.trapAudio);
      }
    }
  }
}

function tryTriggerLedgeGrab(
  body: KinematicBody,
  collider: SolidCollider,
  intent: MovementIntent,
  allColliders: SolidCollider[],
  callbacks?: BodyStepCallbacks
): boolean {
  if (!collider.allowLedgeGrab || body.grounded || body.vy > 5.2 || body.stunTimer > 0) {
    return false;
  }

  const headY = body.y + body.height;
  const topY = collider.maxY;

  // Hands/head must be near the top edge of the platform
  if (
    headY < topY - PHYSICS_CONSTANTS.LEDGE_GRAB_WINDOW_BELOW ||
    body.y > topY - 0.15 ||
    headY > topY + PHYSICS_CONSTANTS.LEDGE_GRAB_WINDOW_ABOVE + 0.9
  ) {
    return false;
  }

  // Must be pressing toward the platform (or moving toward it)
  const centerX = (collider.minX + collider.maxX) * 0.5;
  const centerZ = (collider.minZ + collider.maxZ) * 0.5;
  const toCenterX = centerX - body.x;
  const toCenterZ = centerZ - body.z;
  const dot = intent.moveX * toCenterX + intent.moveZ * toCenterZ;
  if (dot <= 0.05) return false;

  // Target point safely inside the platform edge on top
  const margin = Math.min(0.55, (collider.maxX - collider.minX) * 0.4);
  const marginZ = Math.min(0.55, (collider.maxZ - collider.minZ) * 0.4);
  const targetX = Math.max(collider.minX + margin, Math.min(collider.maxX - margin, body.x));
  const targetZ = Math.max(collider.minZ + marginZ, Math.min(collider.maxZ - marginZ, body.z));
  const targetY = topY;

  // Verify headroom at target position
  const r = body.radius * 0.8;
  for (let i = 0; i < allColliders.length; i++) {
    const other = allColliders[i];
    if (!other.active || other.id === collider.id) continue;
    if (
      targetX + r > other.minX &&
      targetX - r < other.maxX &&
      targetZ + r > other.minZ &&
      targetZ - r < other.maxZ &&
      targetY + body.height > other.minY &&
      targetY + 0.1 < other.maxY
    ) {
      return false;
    }
  }

  body.ledgeGrab.active = true;
  body.ledgeGrab.timer = 0;
  body.ledgeGrab.startX = body.x;
  body.ledgeGrab.startY = body.y;
  body.ledgeGrab.startZ = body.z;
  body.ledgeGrab.targetX = targetX;
  body.ledgeGrab.targetY = targetY;
  body.ledgeGrab.targetZ = targetZ;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  callbacks?.onLedgeGrab?.();
  return true;
}

export interface ChainConstraintResult {
  distance: number;
  tension: number; // 0..1
  playerReeledUp: boolean;
  botReeledUp: boolean;
  playerDraggedByBot: boolean;
}

/**
 * Lightweight 5m distance-constraint chain solver between Player and Bot.
 * NEVER called in Solo mode (zero CPU cost when Solo).
 */
export function solveChainConstraint(
  player: KinematicBody,
  bot: KinematicBody,
  botState: BotState,
  playerPullHeld: boolean,
  dt: number
): ChainConstraintResult {
  const maxLen = PHYSICS_CONSTANTS.MAX_CHAIN_LENGTH;
  const waistOffset = 0.9;

  const px = player.x;
  const py = player.y + waistOffset;
  const pz = player.z;

  const bx = bot.x;
  const by = bot.y + waistOffset;
  const bz = bot.z;

  const dx = bx - px;
  const dy = by - py;
  const dz = bz - pz;
  const dist = Math.hypot(dx, dy, dz) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;

  const tension = Math.max(
    0,
    Math.min(
      1,
      (dist - PHYSICS_CONSTANTS.CHAIN_TENSION_START) /
        (maxLen - PHYSICS_CONSTANTS.CHAIN_TENSION_START)
    )
  );

  let playerReeledUp = false;
  let botReeledUp = false;
  let playerDraggedByBot = false;

  // CASE A: Bot is anchoring Player's fall (ANCHOR_SAVE)
  if (botState === 'ANCHOR_SAVE' && bot.grounded && !player.grounded) {
    // Player holds Pull/Climb Chain to hoist themselves up toward Bot!
    if (playerPullHeld) {
      const pull = PHYSICS_CONSTANTS.CHAIN_PULL_SPEED;
      player.x += nx * pull * dt;
      player.y += Math.max(0.55, ny) * pull * dt;
      player.z += nz * pull * dt;
      player.vx = nx * pull * 0.55;
      player.vy = Math.max(2.0, ny * pull * 0.7);
      player.vz = nz * pull * 0.55;
      playerReeledUp = true;

      // Once close to Bot's ledge, pop cleanly onto Bot's platform
      if (dist < 1.35 || player.y >= bot.y - 0.25) {
        player.x = bot.x - nx * 0.5;
        player.y = bot.y + 0.05;
        player.z = bot.z - nz * 0.5;
        player.vx = 0;
        player.vy = 0;
        player.vz = 0;
        player.grounded = true;
      }
      return { distance: dist, tension, playerReeledUp, botReeledUp, playerDraggedByBot };
    }

    // Otherwise suspend player on the 5m chain below the anchored Bot
    if (dist > maxLen) {
      const excess = dist - maxLen;
      player.x += nx * excess;
      player.y += ny * excess;
      player.z += nz * excess;

      // Remove outward velocity along chain (pendulum arrest)
      const relOut = -(player.vx * nx + player.vy * ny + player.vz * nz);
      if (relOut > 0) {
        player.vx += nx * relOut * 1.02;
        player.vy += ny * relOut * 1.02;
        player.vz += nz * relOut * 1.02;
      }
      player.vx *= 0.96;
      player.vz *= 0.96;
    }
    return { distance: Math.min(dist, maxLen), tension, playerReeledUp, botReeledUp, playerDraggedByBot };
  }

  // CASE B: Bot fell off edge and is HANGING below Player
  if (botState === 'HANGING' && !bot.grounded) {
    if (player.grounded && playerPullHeld) {
      // Player braces and reels Bot back up!
      const pull = PHYSICS_CONSTANTS.CHAIN_PULL_SPEED * 1.08;
      bot.x -= nx * pull * dt;
      bot.y += Math.max(0.6, -ny) * pull * dt;
      bot.z -= nz * pull * dt;
      bot.vx = -nx * pull * 0.5;
      bot.vy = Math.max(2.2, -ny * pull * 0.65);
      bot.vz = -nz * pull * 0.5;
      botReeledUp = true;

      if (dist < 1.35 || bot.y >= player.y - 0.25) {
        bot.x = player.x + nx * 0.5;
        bot.y = player.y + 0.05;
        bot.z = player.z + nz * 0.5;
        bot.vx = 0;
        bot.vy = 0;
        bot.vz = 0;
        bot.grounded = true;
      }
      return { distance: dist, tension, playerReeledUp, botReeledUp, playerDraggedByBot };
    }

    // If Player does NOT have solid footing (airborne or slipping on edge), hanging Bot drags Player!
    if (dist >= maxLen * 0.96) {
      const excess = Math.max(0, dist - maxLen);
      if (!player.grounded) {
        // Both fall together!
        player.x += nx * excess * 0.5;
        player.y += ny * excess * 0.5;
        player.z += nz * excess * 0.5;
        bot.x -= nx * excess * 0.5;
        bot.y -= ny * excess * 0.5;
        bot.z -= nz * excess * 0.5;
        player.vx += nx * 12 * dt;
        player.vy += ny * 10 * dt;
        player.vz += nz * 12 * dt;
        playerDraggedByBot = true;
      } else {
        // Player is grounded but not pulling: Bot's dangling weight tugs Player toward the edge!
        bot.x -= nx * excess;
        bot.y -= ny * excess;
        bot.z -= nz * excess;
        const botOut = bot.vx * nx + bot.vy * ny + bot.vz * nz;
        if (botOut > 0) {
          bot.vx -= nx * botOut;
          bot.vy -= ny * botOut;
          bot.vz -= nz * botOut;
        }
        // Subtle steady tug on player toward hanging Bot if not pulling
        player.vx += nx * 4.2 * dt;
        player.vz += nz * 4.2 * dt;
        playerDraggedByBot = true;
      }
    }
    return { distance: Math.min(dist, maxLen), tension, playerReeledUp, botReeledUp, playerDraggedByBot };
  }

  // CASE C: Standard cooperative traversal constraint (dist <= 5.0m)
  if (dist > maxLen) {
    const excess = dist - maxLen;
    let wPlayer = 0.5;
    let wBot = 0.5;

    if (player.grounded && !bot.grounded) {
      wPlayer = 0.25;
      wBot = 0.75;
    } else if (!player.grounded && bot.grounded) {
      wPlayer = 0.75;
      wBot = 0.25;
    }

    if (!player.ledgeGrab.active) {
      player.x += nx * excess * wPlayer;
      player.y += ny * excess * wPlayer;
      player.z += nz * excess * wPlayer;
    }
    if (!bot.ledgeGrab.active) {
      bot.x -= nx * excess * wBot;
      bot.y -= ny * excess * wBot;
      bot.z -= nz * excess * wBot;
    }

    // Remove relative separating velocity along chain vector
    const relVel =
      (bot.vx - player.vx) * nx +
      (bot.vy - player.vy) * ny +
      (bot.vz - player.vz) * nz;
    if (relVel > 0) {
      player.vx += nx * relVel * wPlayer;
      player.vy += ny * relVel * wPlayer;
      player.vz += nz * relVel * wPlayer;
      bot.vx -= nx * relVel * wBot;
      bot.vy -= ny * relVel * wBot;
      bot.vz -= nz * relVel * wBot;
    }
  }

  return {
    distance: Math.min(dist, maxLen),
    tension,
    playerReeledUp,
    botReeledUp,
    playerDraggedByBot,
  };
}

export interface VerletNode {
  x: number;
  y: number;
  z: number;
  oldX: number;
  oldY: number;
  oldZ: number;
}

/**
 * Lightweight 10-node Verlet catenary curve for visual chain links.
 * Zero rigid bodies; runs in <0.02ms and is ONLY updated in Chain mode.
 */
export class ChainVerlet {
  public readonly nodes: VerletNode[] = [];
  public readonly nodeCount: number;
  private readonly segLen: number;

  constructor(nodeCount = 10, maxLength = PHYSICS_CONSTANTS.MAX_CHAIN_LENGTH) {
    this.nodeCount = nodeCount;
    this.segLen = maxLength / (nodeCount - 1);
    for (let i = 0; i < nodeCount; i++) {
      this.nodes.push({ x: 0, y: 1, z: 0, oldX: 0, oldY: 1, oldZ: 0 });
    }
  }

  public reset(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    for (let i = 0; i < this.nodeCount; i++) {
      const t = i / (this.nodeCount - 1);
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.4;
      const z = az + (bz - az) * t;
      const n = this.nodes[i];
      n.x = n.oldX = x;
      n.y = n.oldY = y;
      n.z = n.oldZ = z;
    }
  }

  public update(
    dt: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): void {
    const dtSq = dt * dt;
    const gravity = -15.0;
    const damping = 0.92;

    // Verlet integration for interior nodes
    for (let i = 1; i < this.nodeCount - 1; i++) {
      const n = this.nodes[i];
      const vx = (n.x - n.oldX) * damping;
      const vy = (n.y - n.oldY) * damping;
      const vz = (n.z - n.oldZ) * damping;
      n.oldX = n.x;
      n.oldY = n.y;
      n.oldZ = n.z;
      n.x += vx;
      n.y += vy + gravity * dtSq;
      n.z += vz;
    }

    // Distance constraint relaxation (4 fast iterations)
    for (let iter = 0; iter < 4; iter++) {
      this.nodes[0].x = ax;
      this.nodes[0].y = ay;
      this.nodes[0].z = az;
      const last = this.nodes[this.nodeCount - 1];
      last.x = bx;
      last.y = by;
      last.z = bz;

      for (let i = 0; i < this.nodeCount - 1; i++) {
        const a = this.nodes[i];
        const b = this.nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz) || 0.0001;
        const diff = (d - this.segLen) / d;

        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
          b.z -= dz * diff;
        } else if (i + 1 === this.nodeCount - 1) {
          a.x += dx * diff;
          a.y += dy * diff;
          a.z += dz * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          a.z += dz * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
          b.z -= dz * diff * 0.5;
        }
      }
    }
  }
}
