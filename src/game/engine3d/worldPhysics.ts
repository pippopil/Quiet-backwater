export const PIER_DECK_Y = 0.88;
export const ANGLER_RADIUS = 0.42;

export interface CircleObstacle {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
}

export interface OrientedBoxObstacle {
  kind: 'obb';
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  yaw: number; // rotation around Y axis (radians)
}

export type WorldObstacle = CircleObstacle | OrientedBoxObstacle;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Exact natural cove shoreline Z coordinate for any world X.
 * Water lies at z < shorelineZ(x); dry land lies at z > shorelineZ(x).
 * Mirrored identically inside the GLSL water shader so shoreline foam & wave damping
 * align to the millimeter with zero water-through-terrain clipping.
 */
export function shorelineZ(x: number): number {
  const absX = Math.abs(x);
  const bayWrap = -Math.min(18.0, Math.pow(absX / 26.0, 1.85) * 9.5);
  const coveWave = Math.sin(x * 0.085) * 1.1 + Math.cos(x * 0.19 + 0.65) * 0.42;
  return bayWrap + coveWave;
}

/**
 * Single source of truth for shoreline terrain height at world (x, z).
 * Strictly negative underwater (z < shorelineZ(x)) and strictly positive inland
 * (z > shorelineZ(x)), with gentle level pads for the pier approach, cabin, and parked car.
 */
export function shoreHeightAt(x: number, z: number): number {
  const d = z - shorelineZ(x);

  if (d <= 0) {
    // Smooth underwater lakebed slope down to -3.8m
    const depth = -d;
    return Math.max(-3.8, -depth * 0.34 - Math.pow(Math.min(1, depth / 10), 1.4) * 0.45);
  }

  // Bank rise from waterline (0.0m) up to dry grassy meadow (+0.54m) over first 2.4m
  const bankRise = smoothstep(0, 2.4, d) * 0.54;
  // Gentle backshore hills rising further inland — always non-negative so water never pokes through!
  const hillBase = d > 2.4 ? Math.min(9.5, Math.pow((d - 2.4) * 0.082, 1.32) * 1.75) : 0;
  const rollingUndulation =
    smoothstep(3.0, 11.0, d) *
    (0.5 + 0.5 * Math.sin(x * 0.055) * Math.cos(z * 0.068)) *
    1.15;
  const microBump = smoothstep(1.2, 5.0, d) * (0.5 + 0.5 * Math.sin(x * 0.18 + z * 0.15)) * 0.18;

  let y = bankRise + hillBase + rollingUndulation + microBump;

  // Natural gentle flat clearings so pier ramp, cabin foundation, and parked vehicle sit flush
  const blendPad = (px: number, pz: number, rInner: number, rOuter: number, targetY: number) => {
    const dist = Math.hypot(x - px, z - pz);
    if (dist < rOuter) {
      const w = 1 - smoothstep(rInner, rOuter, dist);
      y = y * (1 - w) + targetY * w;
    }
  };

  // Pier entrance clearing
  blendPad(0, 4.8, 2.6, 6.2, 0.56);
  // Lakeside timber cabin terrace
  blendPad(-14.5, 11.8, 4.6, 8.2, 0.92);
  // Parked vehicle lakeside turnout
  blendPad(11.0, 9.2, 3.6, 7.2, 0.78);

  return y;
}

/**
 * Returns true if (x, z) is on the pier T-head, pier walkway, or sloped pier entry ramp.
 */
export function isOnPierFootprint(x: number, z: number): boolean {
  const onHead = Math.abs(x) <= 3.35 && z >= -10.55 && z <= -7.1;
  const onWalkway = Math.abs(x) <= 2.05 && z >= -7.2 && z <= 2.65;
  const onRamp = Math.abs(x) <= 1.85 && z > 2.65 && z <= 4.55;
  return onHead || onWalkway || onRamp;
}

/**
 * Exact vertical standing height (Y) for the angler at world (x, z),
 * seamlessly transitioning from the pier T-head -> walkway -> sloped ramp -> shore terrain.
 */
export function anglerGroundY(x: number, z: number): number {
  const terrainY = shoreHeightAt(x, z);
  const onHead = Math.abs(x) <= 3.35 && z >= -10.6 && z <= -7.1;
  const onWalkway = Math.abs(x) <= 2.05 && z >= -7.2 && z <= 2.65;
  if (onHead || onWalkway) {
    return Math.max(PIER_DECK_Y, terrainY);
  }
  const onRamp = Math.abs(x) <= 1.85 && z > 2.65 && z <= 4.55;
  if (onRamp) {
    const t = clamp((z - 2.65) / (4.55 - 2.65), 0, 1);
    const rampEndY = shoreHeightAt(x, 4.55);
    const rampY = PIER_DECK_Y * (1 - t) + rampEndY * t;
    return Math.max(rampY, terrainY);
  }
  return terrainY;
}

/**
 * Checks if a candidate angler center position (x, z) lies strictly inside
 * the connected walkable zone (pier T-head + pier walkway/ramp + dry shore meadow).
 */
export function isInsideWalkableZone(x: number, z: number): boolean {
  // 1. Pier T-head platform (inset by angler radius from all outer edges)
  if (z >= -10.05 && z <= -7.0 && x >= -2.85 && x <= 2.85) {
    return true;
  }
  // 2. Pier main walkway & shore entry ramp (keeps safe margin from left handrail at x = -1.96 & right edge at +2.1)
  if (z >= -7.35 && z <= 4.7 && x >= -1.46 && x <= 1.62) {
    return true;
  }
  // 3. Dry shoreline meadow (strictly inland of water's edge by >= 1.45m)
  const minShoreZ = shorelineZ(x) + 1.45;
  if (x >= -19.5 && x <= 19.5 && z >= minShoreZ && z <= 16.5) {
    return true;
  }
  return false;
}

/**
 * Pushes a circle at (x, z, radius) cleanly out of a single obstacle if overlapping.
 */
function pushOutOfObstacle(
  x: number,
  z: number,
  radius: number,
  obs: WorldObstacle,
): { x: number; z: number; hit: boolean } {
  if (obs.kind === 'circle') {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const distSq = dx * dx + dz * dz;
    const minDist = radius + obs.radius;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist < 0.0001) {
        return { x: obs.x + minDist, z: obs.z, hit: true };
      }
      const nx = dx / dist;
      const nz = dz / dist;
      return { x: obs.x + nx * minDist, z: obs.z + nz * minDist, hit: true };
    }
    return { x, z, hit: false };
  }

  // Oriented bounding box matching Three.js right-handed rotation.y = obs.yaw:
  // World = (lx*cos + lz*sin, -lx*sin + lz*cos) => Local = (rx*cos - rz*sin, rx*sin + rz*cos)
  const cos = Math.cos(obs.yaw);
  const sin = Math.sin(obs.yaw);
  const relX = x - obs.x;
  const relZ = z - obs.z;
  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  const closestX = clamp(localX, -obs.halfW, obs.halfW);
  const closestZ = clamp(localZ, -obs.halfD, obs.halfD);
  const diffX = localX - closestX;
  const diffZ = localZ - closestZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    return { x, z, hit: false };
  }

  let pushLocalX = localX;
  let pushLocalZ = localZ;
  if (distSq > 0.000001) {
    const dist = Math.sqrt(distSq);
    pushLocalX = closestX + (diffX / dist) * radius;
    pushLocalZ = closestZ + (diffZ / dist) * radius;
  } else {
    // Center is inside the box; push out along shortest axis
    const penX = obs.halfW - Math.abs(localX);
    const penZ = obs.halfD - Math.abs(localZ);
    if (penX < penZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (obs.halfW + radius);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (obs.halfD + radius);
    }
  }

  // Transform back from OBB local frame to Three.js world space
  return {
    x: obs.x + pushLocalX * cos + pushLocalZ * sin,
    z: obs.z - pushLocalX * sin + pushLocalZ * cos,
    hit: true,
  };
}

/**
 * Default static colliders on the pier, cabin, and parked vehicle.
 * Dynamic trees and shoreline boulders are appended to this list per water body.
 */
export function createBaseFishingObstacles(): WorldObstacle[] {
  return [
    // Pier tackle crate & bucket on front-left of T-platform
    { kind: 'circle', x: -2.55, z: -9.2, radius: 0.56 },
    { kind: 'circle', x: -2.6, z: -8.25, radius: 0.36 },
    // Wrought-iron pier lantern post on front-right of T-platform
    { kind: 'circle', x: 2.95, z: -9.9, radius: 0.28 },
    // Pier corner mooring bollards
    { kind: 'circle', x: -3.1, z: -10.2, radius: 0.24 },
    { kind: 'circle', x: 3.1, z: -10.2, radius: 0.24 },
    // Lakeside timber log cabin (walls + porch footprint)
    { kind: 'obb', x: -14.5, z: 11.4, halfW: 3.65, halfD: 3.7, yaw: 0.28 },
    // Parked player vehicle on shore turnout
    { kind: 'obb', x: 11.0, z: 9.2, halfW: 1.35, halfD: 2.65, yaw: -0.68 },
  ];
}

/**
 * Resolves desired angler movement from (prevX, prevZ) -> (targetX, targetZ) with
 * solid obstacle push-out and smooth wall-sliding along pier edges, handrails, water edge,
 * cabin, vehicles, rocks, and trees.
 */
export function resolveAnglerMovement(
  prevX: number,
  prevZ: number,
  targetX: number,
  targetZ: number,
  obstacles: readonly WorldObstacle[],
): { x: number; y: number; z: number } {
  // Sub-step large moves so the angler can never tunnel through thin railings or props
  const totalDx = targetX - prevX;
  const totalDz = targetZ - prevZ;
  const totalDist = Math.hypot(totalDx, totalDz);
  const steps = Math.max(1, Math.ceil(totalDist / 0.2));

  let curX = prevX;
  let curZ = prevZ;

  for (let s = 1; s <= steps; s++) {
    const stepTargetX = curX + totalDx / steps;
    const stepTargetZ = curZ + totalDz / steps;

    // Try full move, then X-slide, then Z-slide against walkable zone
    let candX = stepTargetX;
    let candZ = stepTargetZ;

    if (!isInsideWalkableZone(candX, candZ)) {
      if (isInsideWalkableZone(stepTargetX, curZ)) {
        candX = stepTargetX;
        candZ = curZ;
      } else if (isInsideWalkableZone(curX, stepTargetZ)) {
        candX = curX;
        candZ = stepTargetZ;
      } else {
        candX = curX;
        candZ = curZ;
      }
    }

    // Resolve all solid obstacle collisions iteratively
    for (let iter = 0; iter < 3; iter++) {
      let anyHit = false;
      for (let i = 0; i < obstacles.length; i++) {
        const res = pushOutOfObstacle(candX, candZ, ANGLER_RADIUS, obstacles[i]);
        if (res.hit) {
          candX = res.x;
          candZ = res.z;
          anyHit = true;
        }
      }
      if (!anyHit) break;
    }

    // Ensure obstacle push-out never shoves the angler into water or off the pier
    if (isInsideWalkableZone(candX, candZ)) {
      curX = candX;
      curZ = candZ;
    }
  }

  return {
    x: curX,
    y: anglerGroundY(curX, curZ),
    z: curZ,
  };
}
