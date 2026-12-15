import { FISH_BY_ID } from './data/fishCatalog';
import type { WaterBody } from './types';

export interface FishSchool {
  id: string;
  kind: 'peaceful' | 'predator';
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  speed: number;
  radius: number;
  activityTimer: number;
}

export interface DepletedSpot {
  x: number;
  z: number;
  pressure: number; // 0..1 (1 = heavily fished / spooked)
}

export interface SurfaceActivityEvent {
  kind: 'fish_ring' | 'predator_splash';
  x: number;
  z: number;
  intensity: number;
}

export interface LakeMigrationState {
  waterId: string;
  hasPredators: boolean;
  schools: FishSchool[];
  depletedSpots: DepletedSpot[];
}

export interface SpotActivityEvaluation {
  multiplier: number; // 0.30 .. 1.60
  status: 'hotspot' | 'normal' | 'depleted';
  label: string;
  nearestSchoolDistM: number;
}

// Open-water patrol bounds in front of the pier/shore (pier head sits around x: -3..3, z: -10.5)
const WATER_MIN_X = -26;
const WATER_MAX_X = 26;
const WATER_NEAR_Z = -13.5;
const WATER_FAR_Z = -42;

function pickPatrolWaypoint(
  kind: 'peaceful' | 'predator',
  rng: () => number,
  avoidX?: number,
  avoidZ?: number,
): { x: number; z: number } {
  for (let attempt = 0; attempt < 6; attempt++) {
    const x = WATER_MIN_X + rng() * (WATER_MAX_X - WATER_MIN_X);
    const zMin = kind === 'predator' ? WATER_FAR_Z : -34;
    const zMax = kind === 'predator' ? -17 : WATER_NEAR_Z;
    const z = zMin + rng() * (zMax - zMin);
    if (avoidX === undefined || avoidZ === undefined || Math.hypot(x - avoidX, z - avoidZ) > 12) {
      return { x, z };
    }
  }
  return {
    x: (rng() - 0.5) * 40,
    z: -16 - rng() * 22,
  };
}

export function createLakeMigrationState(
  water: WaterBody,
  rng: () => number = Math.random,
): LakeMigrationState {
  const hasPredators = water.speciesIds.some((id) => Boolean(FISH_BY_ID[id]?.predator));
  const schools: FishSchool[] = [];

  // 3 migrating peaceful fish schools spread across left, center, and right sectors
  const peacefulSectors = [-16, 2, 16];
  for (let i = 0; i < peacefulSectors.length; i++) {
    const startX = peacefulSectors[i] + (rng() - 0.5) * 7;
    const startZ = -16 - rng() * 16;
    const wp = pickPatrolWaypoint('peaceful', rng, startX, startZ);
    schools.push({
      id: `school_peace_${i}`,
      kind: 'peaceful',
      x: startX,
      z: startZ,
      targetX: wp.x,
      targetZ: wp.z,
      speed: 0.72 + rng() * 0.42,
      radius: 8.5,
      activityTimer: 1.4 + rng() * 2.4,
    });
  }

  // 1-2 patrolling predator ambush zones if the lake holds predatory species
  if (hasPredators) {
    const predatorCount = water.featurePredatorBoost ? 2 : 1;
    for (let i = 0; i < predatorCount; i++) {
      const startX = (i === 0 ? -10 : 12) + (rng() - 0.5) * 8;
      const startZ = -20 - rng() * 15;
      const wp = pickPatrolWaypoint('predator', rng, startX, startZ);
      schools.push({
        id: `school_pred_${i}`,
        kind: 'predator',
        x: startX,
        z: startZ,
        targetX: wp.x,
        targetZ: wp.z,
        speed: 1.05 + rng() * 0.48,
        radius: 9.5,
        activityTimer: 4.0 + rng() * 5.0,
      });
    }
  }

  return {
    waterId: water.id,
    hasPredators,
    schools,
    depletedSpots: [],
  };
}

/**
 * Advances migrating fish schools, decays fished-out spot pressure, and emits
 * surface water rings (peaceful schools) and predator hunting splashes.
 */
export function stepLakeMigration(
  state: LakeMigrationState,
  dt: number,
  groundbaitPos: { x: number; z: number } | null,
  rng: () => number = Math.random,
): { nextState: LakeMigrationState; events: SurfaceActivityEvent[] } {
  const clampedDt = Math.min(0.25, Math.max(0.001, dt));
  const events: SurfaceActivityEvent[] = [];

  // Slowly recover depleted spots over time (~115s for full recovery)
  const depletedSpots = state.depletedSpots
    .map((s) => ({ ...s, pressure: Math.max(0, s.pressure - clampedDt * 0.0088) }))
    .filter((s) => s.pressure > 0.04);

  const schools = state.schools.map((sc) => {
    let { x, z, targetX, targetZ, activityTimer } = sc;

    // Groundbait gently pulls the nearest peaceful school closer while not heavily depleted
    if (sc.kind === 'peaceful' && groundbaitPos) {
      const distGb = Math.hypot(groundbaitPos.x - x, groundbaitPos.z - z);
      if (distGb < 18 && distGb > 3.2) {
        targetX = targetX * 0.92 + groundbaitPos.x * 0.08;
        targetZ = targetZ * 0.92 + groundbaitPos.z * 0.08;
      }
    }

    const dx = targetX - x;
    const dz = targetZ - z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.6) {
      const wp = pickPatrolWaypoint(sc.kind, rng, x, z);
      targetX = wp.x;
      targetZ = wp.z;
    } else {
      const step = Math.min(dist, sc.speed * clampedDt);
      x += (dx / dist) * step;
      z += (dz / dist) * step;
    }

    // Clamp cleanly inside open water bounds
    x = Math.max(WATER_MIN_X, Math.min(WATER_MAX_X, x));
    z = Math.max(WATER_FAR_Z, Math.min(WATER_NEAR_Z, z));

    // Periodic visible surface feeding rings or predator hunting splashes
    activityTimer -= clampedDt;
    if (activityTimer <= 0) {
      const spread = sc.kind === 'predator' ? 2.6 : 3.2;
      const ex = Math.max(WATER_MIN_X, Math.min(WATER_MAX_X, x + (rng() - 0.5) * spread * 2));
      const ez = Math.max(WATER_FAR_Z, Math.min(WATER_NEAR_Z, z + (rng() - 0.5) * spread * 2));
      if (sc.kind === 'predator') {
        events.push({
          kind: 'predator_splash',
          x: ex,
          z: ez,
          intensity: 0.85 + rng() * 0.55,
        });
        activityTimer = 7.5 + rng() * 7.0;
      } else {
        events.push({
          kind: 'fish_ring',
          x: ex,
          z: ez,
          intensity: 0.65 + rng() * 0.45,
        });
        activityTimer = 2.6 + rng() * 3.0;
      }
    }

    return {
      ...sc,
      x,
      z,
      targetX,
      targetZ,
      activityTimer,
    };
  });

  return {
    nextState: {
      ...state,
      schools,
      depletedSpots,
    },
    events,
  };
}

/**
 * Records fishing pressure after catching a fish at (x, z) and spooks nearby schools
 * so fish migrate away rather than biting endlessly in the same exact spot.
 */
export function registerCatchPressure(
  state: LakeMigrationState,
  x: number,
  z: number,
  weightKg: number,
  rng: () => number = Math.random,
): LakeMigrationState {
  const pressureAdd = Math.min(0.48, 0.24 + weightKg * 0.045);
  let merged = false;
  const depletedSpots = state.depletedSpots.map((spot) => {
    if (Math.hypot(spot.x - x, spot.z - z) < 5.5) {
      merged = true;
      return {
        x: (spot.x + x) * 0.5,
        z: (spot.z + z) * 0.5,
        pressure: Math.min(1.0, spot.pressure + pressureAdd),
      };
    }
    return spot;
  });
  if (!merged) {
    depletedSpots.push({ x, z, pressure: pressureAdd });
  }

  // Spook any school close to the landed fish so it migrates to another part of the lake
  const schools = state.schools.map((sc) => {
    const dist = Math.hypot(sc.x - x, sc.z - z);
    if (dist < 10.5) {
      const wp = pickPatrolWaypoint(sc.kind, rng, x, z);
      return {
        ...sc,
        targetX: wp.x,
        targetZ: wp.z,
      };
    }
    return sc;
  });

  return {
    ...state,
    schools,
    depletedSpots: depletedSpots.slice(-10),
  };
}

/**
 * Evaluates local bite multiplier at a cast position (castX, castZ) based on
 * proximity to active migrating schools minus local spot depletion pressure.
 */
export function evaluateCastSpotActivity(
  state: LakeMigrationState,
  castX: number,
  castZ: number,
  preferPredator: boolean,
): SpotActivityEvaluation {
  let bestSchoolBoost = 0;
  let nearestDist = 999;

  for (const sc of state.schools) {
    const d = Math.hypot(sc.x - castX, sc.z - castZ);
    const kindWeight =
      preferPredator
        ? sc.kind === 'predator'
          ? 1.0
          : 0.45
        : sc.kind === 'peaceful'
          ? 1.0
          : 0.3;
    if (d < nearestDist && kindWeight >= 0.8) {
      nearestDist = d;
    }
    if (d < sc.radius * 1.45) {
      const proximity = 1 - d / (sc.radius * 1.45);
      const boost = proximity * 0.62 * kindWeight;
      if (boost > bestSchoolBoost) bestSchoolBoost = boost;
    }
  }

  let localPressure = 0;
  for (const spot of state.depletedSpots) {
    const d = Math.hypot(spot.x - castX, spot.z - castZ);
    if (d < 7.5) {
      const influence = (1 - d / 7.5) * spot.pressure;
      localPressure = Math.min(1, localPressure + influence);
    }
  }

  // Base sector activity is 0.88; active school boosts toward 1.50; depleted spot drops toward 0.32
  const rawMult = (0.88 + bestSchoolBoost) * (1 - localPressure * 0.68);
  const multiplier = Math.round(Math.max(0.3, Math.min(1.6, rawMult)) * 100) / 100;

  if (localPressure >= 0.48) {
    return {
      multiplier,
      status: 'depleted',
      label: 'Точка выбита — смените место заброса',
      nearestSchoolDistM: Math.round(nearestDist * 10) / 10,
    };
  }
  if (bestSchoolBoost >= 0.24) {
    return {
      multiplier,
      status: 'hotspot',
      label: preferPredator ? 'Охотится хищник!' : 'Стая рыбы рядом!',
      nearestSchoolDistM: Math.round(nearestDist * 10) / 10,
    };
  }
  return {
    multiplier,
    status: 'normal',
    label: 'Свободная вода — следите за кругами',
    nearestSchoolDistM: Math.round(nearestDist * 10) / 10,
  };
}
