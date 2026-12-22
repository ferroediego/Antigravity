import { describe, expect, it } from 'vitest';
import { PHYSICS_CONSTANTS, SolidCollider } from '../world/types';
import { ZoneManager } from '../world/ZoneManager';
import { createZone1Sucata } from '../world/zones/Zone1_Sucata';
import { BotAI } from './BotAI';
import {
  ChainVerlet,
  createKinematicBody,
  solveChainConstraint,
  stepKinematicBody,
} from './PhysicsEngine';

function makeStaticBox(
  id: string,
  cx: number,
  topY: number,
  cz: number,
  w = 6,
  h = 1,
  d = 6
): SolidCollider {
  return {
    id,
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: topY - h,
    maxY: topY,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    deltaX: 0,
    deltaY: 0,
    deltaZ: 0,
    velX: 0,
    velY: 0,
    velZ: 0,
    active: true,
    allowLedgeGrab: true,
    surfaceType: 'normal',
  };
}

describe('PhysicsEngine & BotAI Core Mechanics', () => {
  const dt = PHYSICS_CONSTANTS.FIXED_DT;
  const noopLookup = () => undefined;

  it('supports 120ms coyote time after walking off a ledge', () => {
    const body = createKinematicBody('player', 0, 0, 0);
    const floor = makeStaticBox('floor', 0, 0, 0, 4, 1, 4);

    // Step once on floor so grounded = true
    stepKinematicBody(
      body,
      { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, pullHeld: false },
      dt,
      [floor],
      [],
      noopLookup
    );
    expect(body.grounded).toBe(true);

    // Move off the ledge into mid-air for 90ms (< 120ms coyote window)
    body.x = 4.0;
    for (let i = 0; i < 5; i++) {
      stepKinematicBody(
        body,
        { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, pullHeld: false },
        dt,
        [floor],
        [],
        noopLookup
      );
    }
    expect(body.grounded).toBe(false);
    expect(body.coyoteTimer).toBeGreaterThan(0);

    // Press jump during coyote window -> must launch upward!
    let jumped = false;
    stepKinematicBody(
      body,
      { moveX: 0, moveZ: 0, sprint: false, jumpPressed: true, jumpHeld: true, pullHeld: false },
      dt,
      [floor],
      [],
      noopLookup,
      { onJump: () => (jumped = true) }
    );
    expect(jumped).toBe(true);
    expect(body.vy).toBeGreaterThan(10);
  });

  it('supports 120ms jump buffering before landing', () => {
    const body = createKinematicBody('player', 0, 0.45, 0);
    body.vy = -8;
    const floor = makeStaticBox('floor', 0, 0, 0, 6, 1, 6);

    // Press jump while still descending ~55ms before touching floor
    let jumped = false;
    stepKinematicBody(
      body,
      { moveX: 0, moveZ: 0, sprint: false, jumpPressed: true, jumpHeld: true, pullHeld: false },
      dt,
      [floor],
      [],
      noopLookup,
      { onJump: () => (jumped = true) }
    );
    expect(jumped).toBe(false);
    expect(body.jumpBufferTimer).toBeGreaterThan(0);

    // Step a few ticks until landing -> buffered jump triggers automatically!
    for (let i = 0; i < 6; i++) {
      stepKinematicBody(
        body,
        { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: true, pullHeld: false },
        dt,
        [floor],
        [],
        noopLookup,
        { onJump: () => (jumped = true) }
      );
    }
    expect(jumped).toBe(true);
    expect(body.vy).toBeGreaterThan(9);
  });

  it('triggers automatic ledge grab when jumping near the top edge of a platform', () => {
    const ledge = makeStaticBox('ledge', 3, 2.0, 0, 2, 1, 2); // minX = 2.0, topY = 2.0
    const body = createKinematicBody('player', 1.62, 0.7, 0); // headY = 2.35, right near topY = 2.0
    body.vx = 4.5;
    body.vy = 0.5;
    body.grounded = false;

    let grabbed = false;
    stepKinematicBody(
      body,
      { moveX: 1, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, pullHeld: false },
      dt,
      [ledge],
      [],
      noopLookup,
      { onLedgeGrab: () => (grabbed = true) }
    );
    expect(grabbed).toBe(true);
    expect(body.ledgeGrab.active).toBe(true);

    // Finish climb animation (~0.22s = 14 ticks)
    for (let i = 0; i < 16; i++) {
      stepKinematicBody(
        body,
        { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, pullHeld: false },
        dt,
        [ledge],
        [],
        noopLookup
      );
    }
    expect(body.ledgeGrab.active).toBe(false);
    expect(body.grounded).toBe(true);
    expect(body.y).toBeCloseTo(2.0, 2);
  });

  it('enforces 5m chain max distance and mutual ANCHOR_SAVE rescue with BotAI', () => {
    const zm = new ZoneManager([createZone1Sucata()]);
    zm.update(dt, 0, 0);

    const botAI = new BotAI();
    const bot = createKinematicBody('bot', 0, 0, 0);
    bot.grounded = true;
    const player = createKinematicBody('player', 0, -4.5, 3.0);
    player.grounded = false;
    player.vy = -8;

    // Bot sees player falling below while bot is grounded -> enters ANCHOR_SAVE (4s)
    botAI.update(dt, bot, player, zm);
    expect(botAI.state).toBe('ANCHOR_SAVE');
    expect(botAI.anchorTimer).toBeCloseTo(PHYSICS_CONSTANTS.ANCHOR_SAVE_DURATION, 1);

    // Chain constraint holds player within 5.0m of anchored bot
    const res = solveChainConstraint(player, bot, botAI.state, false, dt);
    const dist = Math.hypot(bot.x - player.x, bot.y - player.y, bot.z - player.z);
    expect(dist).toBeLessThanOrEqual(PHYSICS_CONSTANTS.MAX_CHAIN_LENGTH + 0.05);
    expect(res.tension).toBeGreaterThan(0.8);

    // Player holds Pull/Climb Chain -> reels upward onto Bot's platform!
    for (let i = 0; i < 65; i++) {
      solveChainConstraint(player, bot, botAI.state, true, dt);
    }
    expect(player.y).toBeGreaterThanOrEqual(bot.y - 0.3);
    expect(player.grounded).toBe(true);
  });

  it('transitions Bot to HANGING when Bot falls below grounded Player and reels Bot up on Pull', () => {
    const zm = new ZoneManager([createZone1Sucata()]);
    zm.update(dt, 0, 0);

    const botAI = new BotAI();
    const player = createKinematicBody('player', 0, 5.0, 0);
    player.grounded = true;
    const bot = createKinematicBody('bot', 0, 0.5, 2.5);
    bot.grounded = false;

    botAI.update(dt, bot, player, zm);
    expect(botAI.state).toBe('HANGING');

    for (let i = 0; i < 65; i++) {
      solveChainConstraint(player, bot, botAI.state, true, dt);
    }
    expect(bot.y).toBeGreaterThanOrEqual(player.y - 0.3);
    expect(bot.grounded).toBe(true);
  });

  it('simulates 10-node Verlet catenary curve smoothly', () => {
    const verlet = new ChainVerlet(10, 5.0);
    verlet.reset(0, 1, 0, 3, 1, 0);
    for (let i = 0; i < 20; i++) {
      verlet.update(dt, 0, 1, 0, 3, 1, 0);
    }
    expect(verlet.nodes[0].x).toBe(0);
    expect(verlet.nodes[9].x).toBe(3);
    // Middle node should sag below endpoints due to gravity
    expect(verlet.nodes[4].y).toBeLessThan(1.0);
  });
});
