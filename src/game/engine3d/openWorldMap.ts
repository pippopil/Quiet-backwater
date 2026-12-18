import { WATER_BODIES, WATER_BY_ID } from '../data/waters';
import { VEHICLE_BY_ID } from '../data/catalog';
import type { TerrainType, VehicleClass } from '../types';
import type { RoadHazard, RoadHazardKind } from './vehiclePhysics';

export interface WorldPoint2D {
  x: number;
  z: number;
}

export interface OpenWorldRoadSegment {
  id: string;
  terrain: TerrainType;
  widthM: number;
  points: WorldPoint2D[];
}

export interface OpenWorldWaterNode {
  waterId: string;
  name: string;
  shortName: string;
  x: number;
  z: number;
  campYaw: number;
  terrain: TerrainType;
  requiredVehicle: VehicleClass;
}

export interface OpenWorldSignEntry {
  waterId: string;
  label: string;
  dirAngleRad: number;
  distanceM: number;
  terrain: TerrainType;
}

export interface OpenWorldSignpost {
  id: string;
  x: number;
  z: number;
  yaw: number;
  entries: OpenWorldSignEntry[];
}

export type PassabilityStatus = 'easy' | 'hard' | 'impassable';

export interface OpenWorldNavTarget {
  waterId: string;
  name: string;
  shortName: string;
  x: number;
  z: number;
  distanceM: number;
  relativeBearingRad: number;
  terrain: TerrainType;
  requiredVehicle: VehicleClass;
  passability: PassabilityStatus;
  isPrimaryTarget: boolean;
  unlocked: boolean;
}

export interface OpenWorldSurfaceSample {
  terrain: TerrainType;
  distFromRoadM: number;
  onRoad: boolean;
  roadWidthM: number;
  baseHeightY: number;
}

export const OPEN_WORLD_BOUNDS = {
  minX: -225,
  maxX: 225,
  minZ: -445,
  maxZ: 30,
} as const;

const SHORT_WATER_NAMES: Record<string, string> = {
  zarechye_pond: 'Заречье',
  svetlaya_river: 'р. Светлая',
  glukhoe_peat: 'оз. Глухое',
  sosnovka_reservoir: 'Сосновка',
  volga_ilmen: 'Ильмень',
  mokhovoe_swamp: 'Моховое',
  karelian_skalistaya: 'Скалистая',
  siberian_taiga_river: 'р. Тайга',
  caspian_delta: 'Каспий',
  polar_fjord: 'Лед. Фьорд',
};

/**
 * All 10 water body camp arrivals placed simultaneously around the 3D open-world map.
 * Nearby south-west / south-east routes are smooth asphalt / packed dirt (passable on Sedan),
 * northern forest trails become deep mud (requiring 4x4), western lowlands become deep swamps
 * (requiring Sherp), and eastern deltas/arctic flats become flooded ice-water (requiring Hovercraft).
 */
export const OPEN_WORLD_WATER_NODES: OpenWorldWaterNode[] = [
  {
    waterId: 'zarechye_pond',
    name: WATER_BY_ID['zarechye_pond'].name,
    shortName: SHORT_WATER_NAMES['zarechye_pond'],
    x: -98,
    z: -152,
    campYaw: -0.95,
    terrain: 'asphalt',
    requiredVehicle: 'sedan',
  },
  {
    waterId: 'svetlaya_river',
    name: WATER_BY_ID['svetlaya_river'].name,
    shortName: SHORT_WATER_NAMES['svetlaya_river'],
    x: 102,
    z: -158,
    campYaw: 0.92,
    terrain: 'dirt',
    requiredVehicle: 'sedan',
  },
  {
    waterId: 'glukhoe_peat',
    name: WATER_BY_ID['glukhoe_peat'].name,
    shortName: SHORT_WATER_NAMES['glukhoe_peat'],
    x: -44,
    z: -214,
    campYaw: -0.22,
    terrain: 'mud',
    requiredVehicle: 'offroad',
  },
  {
    waterId: 'sosnovka_reservoir',
    name: WATER_BY_ID['sosnovka_reservoir'].name,
    shortName: SHORT_WATER_NAMES['sosnovka_reservoir'],
    x: 48,
    z: -268,
    campYaw: 0.35,
    terrain: 'mud',
    requiredVehicle: 'offroad',
  },
  {
    waterId: 'volga_ilmen',
    name: WATER_BY_ID['volga_ilmen'].name,
    shortName: SHORT_WATER_NAMES['volga_ilmen'],
    x: 142,
    z: -366,
    campYaw: 0.68,
    terrain: 'mud',
    requiredVehicle: 'offroad',
  },
  {
    waterId: 'mokhovoe_swamp',
    name: WATER_BY_ID['mokhovoe_swamp'].name,
    shortName: SHORT_WATER_NAMES['mokhovoe_swamp'],
    x: -170,
    z: -286,
    campYaw: -0.88,
    terrain: 'swamp',
    requiredVehicle: 'swamp_buggy',
  },
  {
    waterId: 'karelian_skalistaya',
    name: WATER_BY_ID['karelian_skalistaya'].name,
    shortName: SHORT_WATER_NAMES['karelian_skalistaya'],
    x: -108,
    z: -366,
    campYaw: -0.18,
    terrain: 'mud',
    requiredVehicle: 'swamp_buggy',
  },
  {
    waterId: 'siberian_taiga_river',
    name: WATER_BY_ID['siberian_taiga_river'].name,
    shortName: SHORT_WATER_NAMES['siberian_taiga_river'],
    x: -10,
    z: -392,
    campYaw: 0.14,
    terrain: 'swamp',
    requiredVehicle: 'swamp_buggy',
  },
  {
    waterId: 'caspian_delta',
    name: WATER_BY_ID['caspian_delta'].name,
    shortName: SHORT_WATER_NAMES['caspian_delta'],
    x: 174,
    z: -276,
    campYaw: 1.15,
    terrain: 'ice_water',
    requiredVehicle: 'hovercraft',
  },
  {
    waterId: 'polar_fjord',
    name: WATER_BY_ID['polar_fjord'].name,
    shortName: SHORT_WATER_NAMES['polar_fjord'],
    x: 112,
    z: -414,
    campYaw: -0.35,
    terrain: 'ice_water',
    requiredVehicle: 'hovercraft',
  },
];

export const OPEN_WORLD_NODE_BY_ID: Record<string, OpenWorldWaterNode> = Object.fromEntries(
  OPEN_WORLD_WATER_NODES.map((n) => [n.waterId, n]),
);

/**
 * Branching open-world road network connecting Home (0, 0) to every lake & river camp.
 * Every fork has distinct curves and terrain difficulty.
 */
export const OPEN_WORLD_ROAD_SEGMENTS: OpenWorldRoadSegment[] = [
  // Trunk leaving Homestead gate to Village Crossroads
  {
    id: 'trunk_village',
    terrain: 'asphalt',
    widthM: 9.4,
    points: [
      { x: 0, z: 12 },
      { x: 0, z: -18 },
      { x: 0, z: -42 },
    ],
  },
  // West Paved Highway -> Карасёвый пруд «Заречье» (passable effortlessly on Sedan)
  {
    id: 'west_zarechye',
    terrain: 'asphalt',
    widthM: 9.4,
    points: [
      { x: 0, z: -42 },
      { x: -24, z: -58 },
      { x: -56, z: -88 },
      { x: -78, z: -118 },
      { x: -98, z: -152 },
    ],
  },
  // East Packed Dirt Lane -> Река Светлая (passable carefully on Sedan)
  {
    id: 'east_svetlaya',
    terrain: 'dirt',
    widthM: 8.8,
    points: [
      { x: 0, z: -42 },
      { x: 28, z: -60 },
      { x: 64, z: -96 },
      { x: 86, z: -126 },
      { x: 102, z: -158 },
    ],
  },
  // North Forest Logging Track -> Торфяное озеро «Глухое» (Mud: Sedan bogs!)
  {
    id: 'north_glukhoe',
    terrain: 'mud',
    widthM: 8.4,
    points: [
      { x: 0, z: -42 },
      { x: -6, z: -84 },
      { x: -24, z: -136 },
      { x: -36, z: -176 },
      { x: -44, z: -214 },
    ],
  },
  // Northeast Mud Corridor -> Сосновка -> Ильмень (4x4 Offroad)
  {
    id: 'ne_sosnovka_ilmen',
    terrain: 'mud',
    widthM: 8.4,
    points: [
      { x: -24, z: -136 },
      { x: 12, z: -182 },
      { x: 36, z: -226 },
      { x: 48, z: -268 },
      { x: 96, z: -316 },
      { x: 142, z: -366 },
    ],
  },
  // West Taiga Swamp Track -> Моховое -> Скалистая -> Тайга (Swamp Buggy)
  {
    id: 'west_taiga_swamp',
    terrain: 'swamp',
    widthM: 8.6,
    points: [
      { x: -24, z: -136 },
      { x: -78, z: -178 },
      { x: -134, z: -226 },
      { x: -170, z: -286 },
    ],
  },
  {
    id: 'nw_karelian',
    terrain: 'mud',
    widthM: 8.2,
    points: [
      { x: -134, z: -226 },
      { x: -124, z: -298 },
      { x: -108, z: -366 },
    ],
  },
  {
    id: 'far_north_taiga',
    terrain: 'swamp',
    widthM: 8.4,
    points: [
      { x: -108, z: -366 },
      { x: -64, z: -372 },
      { x: -10, z: -392 },
    ],
  },
  // East Flooded Delta & Northern Arctic Ice Flats (Hovercraft)
  {
    id: 'east_caspian_water',
    terrain: 'ice_water',
    widthM: 10.6,
    points: [
      { x: 48, z: -268 },
      { x: 112, z: -252 },
      { x: 174, z: -276 },
    ],
  },
  {
    id: 'ne_polar_ice',
    terrain: 'ice_water',
    widthM: 10.6,
    points: [
      { x: 142, z: -366 },
      { x: 138, z: -392 },
      { x: 112, z: -414 },
    ],
  },
];

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

/**
 * Evaluates terrain type, distance from nearest road centerline, and natural ground elevation
 * anywhere across the 3D open-world countryside.
 */
export function sampleOpenWorldSurface(x: number, z: number): OpenWorldSurfaceSample {
  let bestDist = Infinity;
  let bestTerrain: TerrainType = 'dirt';
  let bestWidth = 8.8;

  for (let s = 0; s < OPEN_WORLD_ROAD_SEGMENTS.length; s++) {
    const seg = OPEN_WORLD_ROAD_SEGMENTS[s];
    const pts = seg.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const dSq = distToSegmentSq(x, z, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
      if (dSq < bestDist * bestDist) {
        bestDist = Math.sqrt(dSq);
        bestTerrain = seg.terrain;
        bestWidth = seg.widthM;
      }
    }
  }

  // Regional ambient terrain fallback if driving far off-road into the wilds
  const onRoad = bestDist <= bestWidth * 0.54;
  let effectiveTerrain: TerrainType = bestTerrain;
  if (!onRoad) {
    if (x < -85 && z < -160) effectiveTerrain = 'swamp';
    else if (x > 105 && z < -230) effectiveTerrain = 'ice_water';
    else if (z < -120) effectiveTerrain = 'mud';
    else effectiveTerrain = 'dirt';
  }

  // Gentle rolling Russian countryside elevation + road crown + mud ruts
  const macroHills =
    Math.sin(x * 0.018 + z * 0.014) * 1.15 +
    Math.cos(x * 0.036 - z * 0.025) * 0.55;
  const offRoadDist = Math.max(0, bestDist - bestWidth * 0.55);
  const forestRise = Math.min(3.4, Math.pow(offRoadDist * 0.055, 1.2) * 1.1);

  // Flatten home spawn pad smoothly around (0, 0)
  const homeFlat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 10) / 24));
  let rutOffset = 0;
  if (onRoad) {
    // Recess ground mesh slightly beneath the road corridor so grass triangles never poke through ribbons
    const roadClearance = (1 - Math.min(1, bestDist / Math.max(1, bestWidth * 0.54))) * 0.085;
    rutOffset -= roadClearance;
    if (effectiveTerrain === 'dirt' || effectiveTerrain === 'mud' || effectiveTerrain === 'swamp') {
      const groove = Math.exp(-Math.pow(Math.abs(bestDist - 1.2), 2) / 0.35);
      const amp = effectiveTerrain === 'dirt' ? 0.07 : effectiveTerrain === 'mud' ? 0.16 : 0.2;
      rutOffset -= groove * amp;
    }
  }

  const baseHeightY = (macroHills + forestRise) * homeFlat + rutOffset;

  return {
    terrain: effectiveTerrain,
    distFromRoadM: bestDist,
    onRoad,
    roadWidthM: bestWidth,
    baseHeightY,
  };
}

/**
 * Generates deterministic 3D road hazards (mud ruts, deep puddles, ditches, bogs)
 * along all non-asphalt open-world branches, keeping the paved highway to Заречье clean!
 */
export function generateOpenWorldHazards(): RoadHazard[] {
  const hazards: RoadHazard[] = [];
  let seq = 0;

  for (const seg of OPEN_WORLD_ROAD_SEGMENTS) {
    if (seg.terrain === 'asphalt') continue;

    for (let p = 0; p < seg.points.length - 1; p++) {
      const a = seg.points[p];
      const b = seg.points[p + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const stepDist = seg.terrain === 'dirt' ? 32 : seg.terrain === 'mud' ? 23 : 20;
      const steps = Math.max(1, Math.floor(segLen / stepDist));
      const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));

      for (let k = 1; k <= steps; k++) {
        seq++;
        const t = (k - 0.35) / (steps + 0.3);
        const h = hash01(seq * 17.3 + seg.id.length * 11);
        const cx = a.x + (b.x - a.x) * t + (hash01(seq * 5.9) - 0.5) * 3.0;
        const cz = a.z + (b.z - a.z) * t + (hash01(seq * 8.1) - 0.5) * 3.0;

        // Leave Crossroads hub and immediate camp pads clear
        if (Math.hypot(cx, cz + 42) < 15) continue;
        if (Math.hypot(cx, cz) < 28) continue;

        let kind: RoadHazardKind = 'puddle';
        let depthM = 0.2;
        let severity = 0.4;

        if (seg.terrain === 'dirt') {
          kind = seq % 3 === 0 ? 'ditch' : seq % 2 === 0 ? 'puddle' : 'rut';
          depthM = kind === 'ditch' ? 0.21 : kind === 'puddle' ? 0.18 : 0.15;
          severity = kind === 'ditch' ? 0.42 : 0.36;
        } else if (seg.terrain === 'mud') {
          kind = seq % 4 === 0 ? 'ditch' : seq % 3 === 0 ? 'puddle' : seq % 2 === 0 ? 'rut' : 'bog';
          depthM = kind === 'ditch' ? 0.42 : kind === 'bog' ? 0.48 : 0.36;
          severity = kind === 'bog' ? 0.88 : kind === 'ditch' ? 0.78 : 0.72;
        } else {
          // swamp or ice_water
          kind = seq % 3 === 0 ? 'puddle' : seq % 2 === 0 ? 'bog' : 'ditch';
          depthM = kind === 'bog' ? 0.62 : 0.52;
          severity = kind === 'bog' ? 0.98 : 0.9;
        }

        hazards.push({
          id: `ow_haz_${seg.id}_${seq}`,
          kind,
          x: cx,
          z: cz,
          radiusX: kind === 'ditch' ? 6.6 : 3.6 + h * 1.8,
          radiusZ: kind === 'ditch' ? 2.6 : kind === 'rut' ? 10.2 : 5.4 + h * 2.4,
          depthM,
          severity,
          rotationY: yaw,
        });
      }
    }
  }

  return hazards;
}

/**
 * Generates 3D roadside directional signposts placed at real open-world intersections,
 * with arrow angles pointing directly toward each water camp!
 */
export function buildOpenWorldSignposts(): OpenWorldSignpost[] {
  const mkEntry = (
    px: number,
    pz: number,
    waterId: string,
    overrideTerrain?: TerrainType,
  ): OpenWorldSignEntry => {
    const node = OPEN_WORLD_NODE_BY_ID[waterId];
    const dist = Math.round(Math.hypot(node.x - px, node.z - pz));
    const dirAngleRad = Math.atan2(-(node.x - px), -(node.z - pz));
    return {
      waterId,
      label: node.shortName,
      dirAngleRad,
      distanceM: dist,
      terrain: overrideTerrain ?? node.terrain,
    };
  };

  return [
    {
      id: 'sign_crossroads_main',
      x: 5.5,
      z: -36,
      yaw: 0,
      entries: [
        mkEntry(5.5, -36, 'zarechye_pond'),
        mkEntry(5.5, -36, 'svetlaya_river'),
        mkEntry(5.5, -36, 'glukhoe_peat'),
      ],
    },
    {
      id: 'sign_west_highway',
      x: -36,
      z: -74,
      yaw: 0.45,
      entries: [mkEntry(-36, -74, 'zarechye_pond')],
    },
    {
      id: 'sign_east_dirt',
      x: 42,
      z: -78,
      yaw: -0.45,
      entries: [mkEntry(42, -78, 'svetlaya_river')],
    },
    {
      id: 'sign_mud_fork',
      x: -17,
      z: -132,
      yaw: 0.1,
      entries: [
        mkEntry(-17, -132, 'glukhoe_peat'),
        mkEntry(-17, -132, 'sosnovka_reservoir'),
        mkEntry(-17, -132, 'mokhovoe_swamp'),
      ],
    },
    {
      id: 'sign_taiga_swamp',
      x: -126,
      z: -222,
      yaw: 0.25,
      entries: [
        mkEntry(-126, -222, 'mokhovoe_swamp'),
        mkEntry(-126, -222, 'karelian_skalistaya'),
        mkEntry(-126, -222, 'siberian_taiga_river'),
      ],
    },
    {
      id: 'sign_east_water',
      x: 56,
      z: -260,
      yaw: -0.25,
      entries: [
        mkEntry(56, -260, 'volga_ilmen'),
        mkEntry(56, -260, 'caspian_delta'),
        mkEntry(56, -260, 'polar_fjord'),
      ],
    },
  ];
}

export const OPEN_WORLD_SIGNPOSTS: OpenWorldSignpost[] = buildOpenWorldSignposts();

const VEHICLE_TIER: Record<VehicleClass, number> = {
  sedan: 0,
  offroad: 1,
  swamp_buggy: 2,
  hovercraft: 3,
};

export function classifyWaterPassability(
  vehicleClass: VehicleClass,
  node: OpenWorldWaterNode,
): PassabilityStatus {
  const veh = VEHICLE_BY_ID[vehicleClass];
  if (veh.allowedTerrains.includes(node.terrain)) {
    if (VEHICLE_TIER[vehicleClass] > VEHICLE_TIER[node.requiredVehicle]) return 'easy';
    if (node.terrain === 'dirt' && vehicleClass === 'sedan') return 'hard';
    return 'easy';
  }
  if (VEHICLE_TIER[vehicleClass] + 1 >= VEHICLE_TIER[node.requiredVehicle] && node.terrain === 'dirt') {
    return 'hard';
  }
  return 'impassable';
}

/**
 * Computes real-time dynamic directional pointers toward world water bodies relative to the car's
 * current world position and heading — powers the rotating HUD compass strip!
 */
export function evaluateOpenWorldNavTargets(
  x: number,
  z: number,
  heading: number,
  vehicleClass: VehicleClass,
  unlockedWaterIds: readonly string[],
  primaryWaterId: string,
): OpenWorldNavTarget[] {
  const unlockedSet = new Set(unlockedWaterIds);
  return WATER_BODIES.map((water) => {
    const node = OPEN_WORLD_NODE_BY_ID[water.id];
    const dx = node.x - x;
    const dz = node.z - z;
    const distanceM = Math.max(0, Math.round(Math.hypot(dx, dz)));
    const targetHeading = Math.atan2(-dx, -dz);
    let relBearing = heading - targetHeading;
    while (relBearing > Math.PI) relBearing -= Math.PI * 2;
    while (relBearing < -Math.PI) relBearing += Math.PI * 2;

    return {
      waterId: water.id,
      name: water.name,
      shortName: node.shortName,
      x: node.x,
      z: node.z,
      distanceM,
      relativeBearingRad: relBearing,
      terrain: node.terrain,
      requiredVehicle: node.requiredVehicle,
      passability: classifyWaterPassability(vehicleClass, node),
      isPrimaryTarget: water.id === primaryWaterId,
      unlocked: unlockedSet.has(water.id),
    };
  }).sort((a, b) => {
    if (a.isPrimaryTarget !== b.isPrimaryTarget) return a.isPrimaryTarget ? -1 : 1;
    return a.distanceM - b.distanceM;
  });
}

/**
 * Detects arrival at ANY open-world water camp within 16m so players can freely drive to any lake!
 */
export function findArrivedWaterNode(x: number, z: number, thresholdM = 16): OpenWorldWaterNode | null {
  for (const node of OPEN_WORLD_WATER_NODES) {
    if (Math.hypot(node.x - x, node.z - z) <= thresholdM) {
      return node;
    }
  }
  return null;
}
