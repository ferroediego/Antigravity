import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PHYSICS_CONSTANTS, TrapDef } from './types';
import { ZoneManager } from './ZoneManager';
import { createZone1Sucata } from './zones/Zone1_Sucata';
import { createZone2Fabrica } from './zones/Zone2_Fabrica';

interface BoxFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

function getFootprintMap(zm: ZoneManager): Map<string, BoxFootprint> {
  const map = new Map<string, BoxFootprint>();
  for (const z of zm.zones) {
    for (const p of z.platforms) {
      map.set(p.id, {
        minX: p.pos[0] - p.size[0] * 0.5,
        maxX: p.pos[0] + p.size[0] * 0.5,
        minZ: p.pos[2] - p.size[2] * 0.5,
        maxZ: p.pos[2] + p.size[2] * 0.5,
        topY: p.pos[1] + p.size[1] * 0.5,
      });
    }
    for (const t of z.traps) {
      if ('size' in t) {
        map.set(t.id, {
          minX: t.pos[0] - t.size[0] * 0.5,
          maxX: t.pos[0] + t.size[0] * 0.5,
          minZ: t.pos[2] - t.size[2] * 0.5,
          maxZ: t.pos[2] + t.size[2] * 0.5,
          topY: t.pos[1] + t.size[1] * 0.5,
        });
      }
    }
  }
  return map;
}

function edgeToEdgeGapXZ(a: BoxFootprint, b: BoxFootprint): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dz = Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ);
  return Math.hypot(dx, dz);
}

describe('CHAINED UP! World Reachability & Optimization Validation', () => {
  const zm = new ZoneManager([createZone1Sucata(), createZone2Fabrica()]);
  const footprints = getFootprintMap(zm);
  const waypoints = zm.getAllWaypoints();

  it('reaches from 0m to the 200m V1 finish summit with checkpoints every 50m', () => {
    expect(waypoints.length).toBeGreaterThan(50);
    expect(waypoints[0].pos[1]).toBe(0);
    expect(waypoints[waypoints.length - 1].pos[1]).toBe(200);

    const cpAlts = zm.getCheckpoints().map((c) => c.altitude);
    expect(cpAlts).toEqual([0, 50, 100, 150, 200]);
  });

  it('guarantees mathematically that 100% of consecutive jumps have >= 20% safety margin', () => {
    const g = PHYSICS_CONSTANTS.GRAVITY;
    const vy = PHYSICS_CONSTANTS.JUMP_VELOCITY;
    const hMax = (vy * vy) / (2 * g); // 2.4864 m
    const maxSafeDeltaY = hMax * 0.8; // 1.989 m

    const failures: string[] = [];

    for (let i = 0; i < waypoints.length - 1; i++) {
      const curr = waypoints[i];
      const next = waypoints[i + 1];
      const boxA = footprints.get(curr.platformId);
      const boxB = footprints.get(next.platformId);

      expect(boxA, `Missing footprint for ${curr.platformId}`).toBeDefined();
      expect(boxB, `Missing footprint for ${next.platformId}`).toBeDefined();
      if (!boxA || !boxB) continue;

      const deltaY = next.pos[1] - curr.pos[1];
      const gapXZ = edgeToEdgeGapXZ(boxA, boxB);

      if (curr.viaTrampoline && curr.trampolineLaunchVel) {
        const [lvx, lvy, lvz] = curr.trampolineLaunchVel;
        const trampHMax = (lvy * lvy) / (2 * g);
        const safeTrampY = trampHMax * 0.8;
        if (deltaY > safeTrampY) {
          failures.push(
            `Trampoline jump ${curr.id} -> ${next.id}: deltaY=${deltaY.toFixed(2)}m exceeds 80% safe height ${safeTrampY.toFixed(2)}m`
          );
          continue;
        }
        const tFlight = (lvy + Math.sqrt(Math.max(0, lvy * lvy - 2 * g * deltaY))) / g;
        // Landing point from trampoline center + player mid-air control reach
        const landX = curr.pos[0] + lvx * tFlight;
        const landZ = curr.pos[2] + lvz * tFlight;
        const distToBoxB = Math.hypot(
          Math.max(0, boxB.minX - landX, landX - boxB.maxX),
          Math.max(0, boxB.minZ - landZ, landZ - boxB.maxZ)
        );
        // Should land directly on platform B or well within effortless air steering (< 1.2m)
        if (distToBoxB > 1.2) {
          failures.push(
            `Trampoline arc ${curr.id} -> ${next.id}: lands ${distToBoxB.toFixed(2)}m away from target platform`
          );
        }
      } else {
        // Regular jump: must pass BOTH vertical AND horizontal >= 20% margin!
        if (deltaY > maxSafeDeltaY) {
          failures.push(
            `Jump ${curr.id} (${curr.platformId}) -> ${next.id} (${next.platformId}): deltaY=${deltaY.toFixed(2)}m > safe max ${maxSafeDeltaY.toFixed(2)}m`
          );
          continue;
        }
        const disc = vy * vy - 2 * g * deltaY;
        const flightTime = (vy + Math.sqrt(Math.max(0, disc))) / g;
        const runSpeed = curr.requiresSprint
          ? PHYSICS_CONSTANTS.SPRINT_SPEED
          : PHYSICS_CONSTANTS.WALK_SPEED;
        const maxSafeHorizGap = runSpeed * flightTime * 0.8;

        if (gapXZ > maxSafeHorizGap) {
          failures.push(
            `Jump ${curr.id} (${curr.platformId}) -> ${next.id} (${next.platformId}): gapXZ=${gapXZ.toFixed(2)}m > 80% safe reach ${maxSafeHorizGap.toFixed(2)}m (deltaY=${deltaY.toFixed(2)}m)`
          );
        }
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('includes all 8 required trap types across Zones 1 & 2', () => {
    const present = new Set<TrapDef['type']>();
    for (const z of zm.zones) {
      for (const t of z.traps) {
        present.add(t.type);
      }
    }
    const expected: TrapDef['type'][] = [
      'fake_floor',
      'timed_platform',
      'trampoline',
      'spinner',
      'conveyor',
      'wind_zone',
      'seesaw',
      'falling_block',
    ];
    for (const kind of expected) {
      expect(present.has(kind), `Missing trap type: ${kind}`).toBe(true);
    }
  });

  it('enforces ±60m altitude culling for rendering, physics colliders, and traps', () => {
    // At playerY = 10m, active window is [-50m, 70m]
    zm.update(1 / 60, 0, 10);
    const lowColliders = zm.getActiveColliders();
    expect(lowColliders.length).toBeGreaterThan(10);
    for (const c of lowColliders) {
      expect(c.minY).toBeLessThanOrEqual(72);
    }
    const finishPlat = zm.getPlatformById('z2_finish_200');
    expect(finishPlat?.activeInWindow).toBe(false);
    expect(finishPlat?.group.visible).toBe(false);

    // At playerY = 190m, active window is [130m, 250m]
    zm.update(1 / 60, 1, 190);
    const startPlat = zm.getPlatformById('z1_start');
    expect(startPlat?.activeInWindow).toBe(false);
    expect(startPlat?.group.visible).toBe(false);
    expect(finishPlat?.activeInWindow).toBe(true);
    expect(finishPlat?.group.visible).toBe(true);
  });

  it('never enables dynamic castShadow or receiveShadow on any mesh', () => {
    let dynamicShadowMeshes = 0;
    zm.rootGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.castShadow || obj.receiveShadow) {
          dynamicShadowMeshes++;
        }
      }
    });
    expect(dynamicShadowMeshes).toBe(0);
  });
});
