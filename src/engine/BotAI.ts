import { BotState, PHYSICS_CONSTANTS, WaypointDef } from '../world/types';
import { ZoneManager } from '../world/ZoneManager';
import { KinematicBody, MovementIntent } from './PhysicsEngine';

/**
 * Classical Finite State Machine AI for the chained companion Bot.
 * States: FOLLOW, JUMP_TO_WAYPOINT, WAIT_HAZARD, ANCHOR_SAVE, HANGING.
 * Completely disabled/unexecuted in Solo mode to save mobile CPU.
 */
export class BotAI {
  public state: BotState = 'FOLLOW';
  public anchorTimer = 0;
  public currentWaypointIndex = 0;

  private jumpCooldown = 0;
  private anchorCooldown = 0;
  private activeJumpSpeed: number | undefined = undefined;
  private targetPos = { x: 0, y: 0, z: 0 };

  public reset(waypointIndex = 0): void {
    this.state = 'FOLLOW';
    this.anchorTimer = 0;
    this.jumpCooldown = 0;
    this.anchorCooldown = 0;
    this.currentWaypointIndex = waypointIndex;
    this.activeJumpSpeed = undefined;
  }

  public update(
    dt: number,
    bot: KinematicBody,
    player: KinematicBody,
    zoneManager: ZoneManager
  ): MovementIntent {
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.anchorCooldown > 0) this.anchorCooldown = Math.max(0, this.anchorCooldown - dt);

    const waypoints = zoneManager.getAllWaypoints();
    const dxToPlayer = player.x - bot.x;
    const dyToPlayer = player.y - bot.y;
    const dzToPlayer = player.z - bot.z;
    const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer, dzToPlayer);

    // =========================================================================
    // 1. MUTUAL RESCUE STATE PRIORITY: ANCHOR_SAVE & HANGING
    // =========================================================================
    if (this.state === 'ANCHOR_SAVE') {
      this.anchorTimer -= dt;
      // Player recovered or climbed back up
      if (player.grounded || player.y >= bot.y - 0.5 || !bot.grounded) {
        this.state = 'FOLLOW';
        this.anchorTimer = 0;
      } else if (this.anchorTimer <= 0) {
        // 4 seconds elapsed! Bot loses footing and gets dragged down with Player
        this.state = 'FOLLOW';
        this.anchorCooldown = 2.0;
        bot.grounded = false;
        bot.vx = (dxToPlayer / (distToPlayer || 1)) * 4.5;
        bot.vy = -2.0;
        bot.vz = (dzToPlayer / (distToPlayer || 1)) * 4.5;
      } else {
        // Plant feet firmly and lean opposite to player
        bot.vx *= 0.7;
        bot.vz *= 0.7;
        return {
          moveX: 0,
          moveZ: 0,
          sprint: false,
          jumpPressed: false,
          jumpHeld: false,
          pullHeld: false,
        };
      }
    }

    // Trigger ANCHOR_SAVE if Player falls off edge while Bot is firmly grounded
    if (
      this.anchorCooldown <= 0 &&
      bot.grounded &&
      !player.grounded &&
      !player.ledgeGrab.active &&
      player.y < bot.y - 1.35 &&
      distToPlayer >= PHYSICS_CONSTANTS.CHAIN_TENSION_START
    ) {
      this.state = 'ANCHOR_SAVE';
      this.anchorTimer = PHYSICS_CONSTANTS.ANCHOR_SAVE_DURATION;
      return {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
        pullHeld: false,
      };
    }

    // Check HANGING state: Bot fell below a grounded Player
    if (
      !bot.grounded &&
      !bot.ledgeGrab.active &&
      player.grounded &&
      bot.y < player.y - 1.25 &&
      distToPlayer >= PHYSICS_CONSTANTS.CHAIN_TENSION_START
    ) {
      this.state = 'HANGING';
      return {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
        pullHeld: false,
      };
    }

    if (this.state === 'HANGING' && (bot.grounded || bot.y >= player.y - 0.6)) {
      this.state = 'FOLLOW';
    }

    // =========================================================================
    // 2. WAYPOINT TRACKING & PROGRESSION
    // =========================================================================
    const playerWpIdx = this.findNearestWaypointIndex(player, waypoints);
    const botWpIdx = this.findNearestWaypointIndex(bot, waypoints);

    // Keep bot's target waypoint aligned with progression toward player's altitude/waypoint
    if (bot.grounded) {
      this.activeJumpSpeed = undefined;
      if (botWpIdx > this.currentWaypointIndex) {
        this.currentWaypointIndex = botWpIdx;
      }
      if (playerWpIdx < this.currentWaypointIndex - 2) {
        this.currentWaypointIndex = Math.max(0, botWpIdx);
      }
    }

    const nextWpIndex = Math.min(
      waypoints.length - 1,
      Math.max(this.currentWaypointIndex, Math.min(botWpIdx + 1, playerWpIdx))
    );
    const targetWp: WaypointDef | undefined = waypoints[nextWpIndex];

    // If Bot and Player are already on the same platform / close altitude, simply FOLLOW smoothly
    const onSameHeight = Math.abs(player.y - bot.y) < 0.75;
    const horizDistToPlayer = Math.hypot(dxToPlayer, dzToPlayer);
    if (onSameHeight && horizDistToPlayer <= 4.2 && playerWpIdx <= botWpIdx) {
      this.state = 'FOLLOW';
      if (horizDistToPlayer < 1.55) {
        return {
          moveX: 0,
          moveZ: 0,
          sprint: false,
          jumpPressed: false,
          jumpHeld: false,
          pullHeld: false,
        };
      }
      const norm = horizDistToPlayer || 1;
      return {
        moveX: dxToPlayer / norm,
        moveZ: dzToPlayer / norm,
        sprint: horizDistToPlayer > 3.2,
        jumpPressed: false,
        jumpHeld: false,
        pullHeld: false,
      };
    }

    if (!targetWp) {
      this.state = 'FOLLOW';
      return {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
        pullHeld: false,
      };
    }

    // Resolve live target coordinates (handles moving platforms!)
    const livePlat = zoneManager.getPlatformById(targetWp.platformId);
    const tx = livePlat ? livePlat.currentX : targetWp.pos[0];
    const ty = livePlat
      ? livePlat.currentY + livePlat.def.size[1] * 0.5
      : targetWp.pos[1];
    const tz = livePlat ? livePlat.currentZ : targetWp.pos[2];

    this.targetPos.x = tx;
    this.targetPos.y = ty;
    this.targetPos.z = tz;

    const toTx = tx - bot.x;
    const toTy = ty - bot.y;
    const toTz = tz - bot.z;
    const horizDist = Math.hypot(toTx, toTz);

    // =========================================================================
    // 3. HAZARD AWARENESS (WAIT_HAZARD)
    // =========================================================================
    const needsJump = toTy > 0.35 || horizDist > 2.2;
    if (bot.grounded && needsJump) {
      const hazardSafe = this.isTargetSafe(targetWp, livePlat, bot, zoneManager);
      if (!hazardSafe) {
        this.state = 'WAIT_HAZARD';
        // Gently center on current ground while waiting
        return {
          moveX: 0,
          moveZ: 0,
          sprint: false,
          jumpPressed: false,
          jumpHeld: false,
          pullHeld: false,
        };
      }
    }

    // =========================================================================
    // 4. BALLISTIC JUMP SOLVER (JUMP_TO_WAYPOINT)
    // =========================================================================
    if (horizDist < 0.55 && Math.abs(toTy) < 0.5) {
      // Reached target waypoint
      if (this.currentWaypointIndex < waypoints.length - 1 && nextWpIndex === this.currentWaypointIndex) {
        this.currentWaypointIndex++;
      }
      this.state = 'FOLLOW';
      return {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
        pullHeld: false,
      };
    }

    const dirX = toTx / (horizDist || 1);
    const dirZ = toTz / (horizDist || 1);

    let shouldJump = false;
    if (bot.grounded && this.jumpCooldown <= 0 && needsJump) {
      // Jump once within comfortable ballistic launch window (or when near platform edge)
      const nearEdge = this.isNearPlatformEdge(bot, dirX, dirZ);
      const reachableNow = horizDist <= 4.4 && toTy <= 2.35;
      if (reachableNow && (nearEdge || toTy > 0.5 || horizDist <= 3.6)) {
        shouldJump = true;
        this.jumpCooldown = 0.42;
        this.state = 'JUMP_TO_WAYPOINT';
        this.activeJumpSpeed = this.computeBallisticSpeed(horizDist, toTy);
      }
    }

    if (!bot.grounded) {
      this.state = 'JUMP_TO_WAYPOINT';
      // Fine mid-air steering toward target waypoint center
      const speed = this.activeJumpSpeed ?? PHYSICS_CONSTANTS.WALK_SPEED;
      const damp = Math.min(1, horizDist / 0.8);
      return {
        moveX: dirX * damp,
        moveZ: dirZ * damp,
        sprint: speed > PHYSICS_CONSTANTS.WALK_SPEED + 0.3,
        jumpPressed: false,
        jumpHeld: toTy > 0.2,
        pullHeld: false,
        overrideSpeed: speed,
      };
    }

    this.state = shouldJump ? 'JUMP_TO_WAYPOINT' : 'FOLLOW';
    return {
      moveX: dirX,
      moveZ: dirZ,
      sprint: horizDist > 3.0,
      jumpPressed: shouldJump,
      jumpHeld: shouldJump,
      pullHeld: false,
      overrideSpeed: shouldJump ? this.activeJumpSpeed : undefined,
    };
  }

  /**
   * Computes exact horizontal velocity required to hit (horizDist, deltaY)
   * given JUMP_VELOCITY and GRAVITY.
   */
  public computeBallisticSpeed(horizDist: number, deltaY: number): number {
    const vy = PHYSICS_CONSTANTS.JUMP_VELOCITY;
    const g = PHYSICS_CONSTANTS.GRAVITY;
    const disc = Math.max(0.05, vy * vy - 2 * g * deltaY);
    const flightTime = (vy + Math.sqrt(disc)) / g;
    const required = (horizDist / Math.max(0.28, flightTime)) * 1.04;
    return Math.max(2.2, Math.min(PHYSICS_CONSTANTS.SPRINT_SPEED, required));
  }

  private isTargetSafe(
    wp: WaypointDef,
    livePlat: ReturnType<ZoneManager['getPlatformById']>,
    bot: KinematicBody,
    zoneManager: ZoneManager
  ): boolean {
    if (wp.hazardTrapId) {
      const trap = zoneManager.getTrapById(wp.hazardTrapId);
      if (trap && !trap.getBotSafetyStatus().safe) {
        return false;
      }
    }
    // Check moving platform proximity
    if (livePlat && livePlat.def.moving) {
      const d = Math.hypot(livePlat.currentX - bot.x, livePlat.currentZ - bot.z);
      if (d > 4.2) return false;
    }
    return true;
  }

  private isNearPlatformEdge(bot: KinematicBody, dirX: number, dirZ: number): boolean {
    const gc = bot.groundCollider;
    if (!gc) return true;
    const probeX = bot.x + dirX * 0.65;
    const probeZ = bot.z + dirZ * 0.65;
    return probeX < gc.minX || probeX > gc.maxX || probeZ < gc.minZ || probeZ > gc.maxZ;
  }

  private findNearestWaypointIndex(body: KinematicBody, waypoints: WaypointDef[]): number {
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      const dy = wp.pos[1] - body.y;
      if (Math.abs(dy) > 12) continue;
      const dx = wp.pos[0] - body.x;
      const dz = wp.pos[2] - body.z;
      const score = dx * dx + dz * dz + dy * dy * 2.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  public getTargetPosition(): { x: number; y: number; z: number } {
    return this.targetPos;
  }
}
