import { FISH_BY_ID } from './data/fishCatalog';
import { LAKE_CENTER_X, LAKE_CENTER_Z, isPointOverWater } from './engine3d/worldPhysics';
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

// 360° lake migration bounds (keeps schools strictly inside open water with >= 6m bank clearance)
function clampIntoLakeWater(x: number, z: number): { x: number; z: number } {
  if (isPointOverWater(x, z, 5.5)) return { x, z };
  const dx = x - LAKE_CENTER_X;
  const dz = z - LAKE_CENTER_Z;
  const dist = Math.hypot(dx, dz) || 1;
  const maxR = 38;
  return {
    x: LAKE_CENTER_X + (dx / dist) * Math.min(dist, maxR),
    z: LAKE_CENTER_Z + (dz / dist) * Math.min(dist, maxR),
  };
}

function pickPatrolWaypoint(
  kind: 'peaceful' | 'predator',
  rng: () => number,
  avoidX?: number,
  avoidZ?: number,
): { x: number; z: number } {
  for (let attempt = 0; attempt < 12; attempt++) {
    // 55% of waypoints stay in the lively southern half near the pier/coves, 45% roam the whole 360° lake
    const angle =
      rng() < 0.55
        ? Math.PI * 0.22 + rng() * Math.PI * 0.56
        : rng() * Math.PI * 2;
    const minR = kind === 'predator' ? 10 : 14;
    const maxR = kind === 'predator' ? 36 : 41;
    const r = minR + rng() * (maxR - minR);
    const x = LAKE_CENTER_X + Math.cos(angle) * r;
    const z = LAKE_CENTER_Z + Math.sin(angle) * r;
    if (!isPointOverWater(x, z, 6.0)) continue;
    if (avoidX === undefined || avoidZ === undefined || Math.hypot(x - avoidX, z - avoidZ) > 14) {
      return { x, z };
    }
  }
  return {
    x: LAKE_CENTER_X + (rng() - 0.5) * 44,
    z: LAKE_CENTER_Z + (rng() - 0.25) * 32,
  };
}

export function createLakeMigrationState(
  water: WaterBody,
  rng: () => number = Math.random,
): LakeMigrationState {
  const hasPredators = water.speciesIds.some((id) => Boolean(FISH_BY_ID[id]?.predator));
  const schools: FishSchool[] = [];

  // 4 migrating peaceful fish schools: 2 near south cove/pier, 2 roaming east/west/north banks
  const initialSeeds: Array<[number, number]> = [
    [-16, -22],
    [14, -24],
    [-28, -56],
    [24, -70],
  ];
  for (let i = 0; i < initialSeeds.length; i++) {
    const start = clampIntoLakeWater(
      initialSeeds[i][0] + (rng() - 0.5) * 6,
      initialSeeds[i][1] + (rng() - 0.5) * 6,
    );
    const wp = pickPatrolWaypoint('peaceful', rng, start.x, start.z);
    schools.push({
      id: `school_peace_${i}`,
      kind: 'peaceful',
      x: start.x,
      z: start.z,
      targetX: wp.x,
      targetZ: wp.z,
      speed: 0.78 + rng() * 0.44,
      radius: 9.0,
      activityTimer: 1.4 + rng() * 2.4,
    });
  }

  // 1-2 patrolling predator ambush zones if the lake holds predatory species
  if (hasPredators) {
    const predatorCount = water.featurePredatorBoost ? 2 : 1;
    for (let i = 0; i < predatorCount; i++) {
      const start = clampIntoLakeWater(
        (i === 0 ? -12 : 18) + (rng() - 0.5) * 8,
        (i === 0 ? -28 : -64) + (rng() - 0.5) * 8,
      );
      const wp = pickPatrolWaypoint('predator', rng, start.x, start.z);
      schools.push({
        id: `school_pred_${i}`,
        kind: 'predator',
        x: start.x,
        z: start.z,
        targetX: wp.x,
        targetZ: wp.z,
        speed: 1.12 + rng() * 0.48,
        radius: 9.8,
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
      if (distGb < 22 && distGb > 3.2) {
        targetX = targetX * 0.92 + groundbaitPos.x * 0.08;
        targetZ = targetZ * 0.92 + groundbaitPos.z * 0.08;
      }
    }

    const dx = targetX - x;
    const dz = targetZ - z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.8) {
      const wp = pickPatrolWaypoint(sc.kind, rng, x, z);
      targetX = wp.x;
      targetZ = wp.z;
    } else {
      const step = Math.min(dist, sc.speed * clampedDt);
      x += (dx / dist) * step;
      z += (dz / dist) * step;
    }

    const clamped = clampIntoLakeWater(x, z);
    x = clamped.x;
    z = clamped.z;

    // Periodic visible surface feeding rings or predator hunting splashes
    activityTimer -= clampedDt;
    if (activityTimer <= 0) {
      const spread = sc.kind === 'predator' ? 2.6 : 3.2;
      const evPos = clampIntoLakeWater(
        x + (rng() - 0.5) * spread * 2,
        z + (rng() - 0.5) * spread * 2,
      );
      const ex = evPos.x;
      const ez = evPos.z;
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

export interface WaterZoneEvaluation {
  id: 'pier_shallows' | 'reed_cove' | 'boulder_dropoff' | 'deep_channel' | 'open_flat';
  name: string;
  biteMultiplier: number; // 0.78 .. 1.38
  intensityLabel: string;
  tip: string;
}

/**
 * Classifies a world-space lake point into distinct fishing sectors with varying
 * bite intensity so rowing out in a boat or targeting specific shorelines pays off.
 */
export function evaluateWaterZoneBite(x: number, z: number): WaterZoneEvaluation {
  const dx = x - LAKE_CENTER_X;
  const dz = z - LAKE_CENTER_Z;
  const distFromCenter = Math.hypot(dx, dz);

  // Deep central pit / channel (best reachable by rented boat)
  if (distFromCenter < 18) {
    return {
      id: 'deep_channel',
      name: 'Глубокая яма',
      biteMultiplier: 1.36,
      intensityLabel: 'Высокий клёв',
      tip: 'Стоит крупная рыба и хищник — удобно облавливать с лодки.',
    };
  }
  // Western reed & lily cove
  if (dx < -16 && dz > -10 && dz < 32) {
    return {
      id: 'reed_cove',
      name: 'Камыш и кувшинки',
      biteMultiplier: 1.24,
      intensityLabel: 'Активный клёв',
      tip: 'Кормится карась, линь и засадная щука.',
    };
  }
  // Eastern rocky drop-off
  if (dx > 16 && dz < 16) {
    return {
      id: 'boulder_dropoff',
      name: 'Свал у камней',
      biteMultiplier: 1.28,
      intensityLabel: 'Хороший клёв',
      tip: 'Перепад глубин — отличная точка для окуня, судака и леща.',
    };
  }
  // Southern shallows near pier
  if (z > -20) {
    return {
      id: 'pier_shallows',
      name: 'Мелководье у пирса',
      biteMultiplier: 0.88,
      intensityLabel: 'Умеренный клёв',
      tip: 'Подходит для старта; за активным клёвом плывите к яме или камышу.',
    };
  }
  return {
    id: 'open_flat',
    name: 'Плёс',
    biteMultiplier: 1.04,
    intensityLabel: 'Средний клёв',
    tip: 'Проходите в сторону глубокой ямы или кромки камыша.',
  };
}

