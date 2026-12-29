import type { WaterBody, WaterShapeType } from '../types';

export const PIER_DECK_Y = 0.88;
export const ANGLER_RADIUS = 0.42;

// 360° Open-World Organic Lake Basin Geometry
// Center sits at (0, -52) so the south cove shoreline passes right near z ≈ 0 (connecting cleanly to the wooden pier at z: -10.5..4.5)
export const LAKE_CENTER_X = 0;
export const LAKE_CENTER_Z = -52;
export const WORLD_ROAM_RADIUS = 138;

export interface CircleObstacle {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
  obstacleKind?: 'tree' | 'rock' | 'log' | 'barrier';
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

export interface BasinShapeParams {
  baseRadius: number;
  ellipseX: number;
  ellipseZ: number; // applied mainly on north side so south pier stays pinned at z≈0
  mouthWidening: number; // estuary / delta flare toward north-east/north-west
  h2Amp: number;
  h2Phase: number;
  h3Amp: number;
  h3Phase: number;
  h4Amp: number;
  h4Phase: number;
  h5Amp: number;
  h5Phase: number;
  pinchAmp: number;
  pinchFreq: number;
  pinchPhase: number;
  currentDirX: number;
  currentDirZ: number;
  isRiver: boolean;
}

export const BASIN_SHAPES: Record<WaterShapeType, BasinShapeParams> = {
  // Classic cozy pond with pronounced reed coves («затоны») and calm peninsulas
  pond_coves: {
    baseRadius: 52.0,
    ellipseX: 9.5,
    ellipseZ: 0.0,
    mouthWidening: 0.0,
    h2Amp: 4.8,
    h2Phase: -0.35,
    h3Amp: 6.4,
    h3Phase: 0.85,
    h4Amp: 3.1,
    h4Phase: -0.6,
    h5Amp: 2.8,
    h5Phase: 1.4,
    pinchAmp: 0.0,
    pinchFreq: 2.0,
    pinchPhase: 0.0,
    currentDirX: 1.0,
    currentDirZ: 0.0,
    isRiver: false,
  },
  // Meandering river: wide calm backwater («заводь») + narrow swift riffle («перекат»)
  river_bend: {
    baseRadius: 50.0,
    ellipseX: 25.0,
    ellipseZ: -12.0,
    mouthWidening: 0.0,
    h2Amp: 8.5,
    h2Phase: 0.45,
    h3Amp: 5.5,
    h3Phase: -1.1,
    h4Amp: 4.2,
    h4Phase: 0.9,
    h5Amp: 1.9,
    h5Phase: 0.3,
    pinchAmp: 11.0,
    pinchFreq: 2.0,
    pinchPhase: 1.57,
    currentDirX: 0.96,
    currentDirZ: 0.28,
    isRiver: true,
  },
  // Irregular peat lake with sunken mossy inlets and twisted peninsulas
  peat_bays: {
    baseRadius: 52.0,
    ellipseX: 6.0,
    ellipseZ: 4.0,
    mouthWidening: 0.0,
    h2Amp: 6.2,
    h2Phase: 1.1,
    h3Amp: 8.4,
    h3Phase: -0.5,
    h4Amp: 5.8,
    h4Phase: 1.75,
    h5Amp: 3.6,
    h5Phase: -0.9,
    pinchAmp: 0.0,
    pinchFreq: 2.0,
    pinchPhase: 0.0,
    currentDirX: 0.9,
    currentDirZ: -0.44,
    isRiver: false,
  },
  // Wide flooded reservoir with 3 deep flooded river arms («рукава»)
  reservoir_arms: {
    baseRadius: 52.0,
    ellipseX: 16.0,
    ellipseZ: 12.0,
    mouthWidening: 4.5,
    h2Amp: 5.0,
    h2Phase: -0.7,
    h3Amp: 12.5,
    h3Phase: 0.2,
    h4Amp: 3.8,
    h4Phase: 1.2,
    h5Amp: 2.4,
    h5Phase: -0.4,
    pinchAmp: 0.0,
    pinchFreq: 3.0,
    pinchPhase: 0.5,
    currentDirX: 0.85,
    currentDirZ: -0.53,
    isRiver: true,
  },
  // Broad southern river branch with wide reach & side oxbow («старица»)
  river_wide: {
    baseRadius: 52.0,
    ellipseX: 24.0,
    ellipseZ: -4.0,
    mouthWidening: 8.0,
    h2Amp: 9.8,
    h2Phase: -0.55,
    h3Amp: 6.2,
    h3Phase: 1.35,
    h4Amp: 5.4,
    h4Phase: -1.1,
    h5Amp: 2.2,
    h5Phase: 0.8,
    pinchAmp: 7.5,
    pinchFreq: 2.0,
    pinchPhase: 1.2,
    currentDirX: -0.94,
    currentDirZ: 0.34,
    isRiver: true,
  },
  // Winding marsh lagoon with narrow necks and quiet coves
  swamp_lagoon: {
    baseRadius: 51.0,
    ellipseX: 11.0,
    ellipseZ: -3.0,
    mouthWidening: 0.0,
    h2Amp: 7.5,
    h2Phase: 0.8,
    h3Amp: 7.2,
    h3Phase: 2.1,
    h4Amp: 7.8,
    h4Phase: -0.3,
    h5Amp: 4.5,
    h5Phase: 1.1,
    pinchAmp: 4.0,
    pinchFreq: 2.0,
    pinchPhase: 0.4,
    currentDirX: 0.78,
    currentDirZ: 0.62,
    isRiver: false,
  },
  // Craggy glacial bay with sharp fjord-like rocky coves («шхеры»)
  rocky_cove: {
    baseRadius: 52.0,
    ellipseX: 13.0,
    ellipseZ: 9.0,
    mouthWidening: 0.0,
    h2Amp: 4.4,
    h2Phase: 1.5,
    h3Amp: 9.2,
    h3Phase: -1.3,
    h4Amp: 6.6,
    h4Phase: 0.45,
    h5Amp: 5.1,
    h5Phase: -1.8,
    pinchAmp: 5.0,
    pinchFreq: 2.0,
    pinchPhase: 1.5,
    currentDirX: 0.92,
    currentDirZ: -0.39,
    isRiver: true,
  },
  // Fast narrow taiga gorge squeezing down with a wide eddy pocket («улов»)
  taiga_rapids: {
    baseRadius: 48.0,
    ellipseX: 28.0,
    ellipseZ: -17.0,
    mouthWidening: 0.0,
    h2Amp: 10.2,
    h2Phase: -0.25,
    h3Amp: 4.8,
    h3Phase: 0.65,
    h4Amp: 3.4,
    h4Phase: 1.8,
    h5Amp: 2.1,
    h5Phase: -0.5,
    pinchAmp: 13.5,
    pinchFreq: 2.0,
    pinchPhase: 1.57,
    currentDirX: 0.99,
    currentDirZ: 0.14,
    isRiver: true,
  },
  // Broad river estuary / mouth («устье реки») flaring wide into fanning delta arms
  delta_mouth: {
    baseRadius: 52.0,
    ellipseX: 22.0,
    ellipseZ: 8.0,
    mouthWidening: 18.0,
    h2Amp: 6.5,
    h2Phase: 0.25,
    h3Amp: 8.8,
    h3Phase: -0.95,
    h4Amp: 5.2,
    h4Phase: 1.1,
    h5Amp: 3.2,
    h5Phase: 0.2,
    pinchAmp: 6.0,
    pinchFreq: 2.0,
    pinchPhase: -1.4,
    currentDirX: 0.0,
    currentDirZ: -1.0,
    isRiver: true,
  },
  // Deep elongated Arctic fjord stretching straight north with side inlets
  fjord_inlet: {
    baseRadius: 47.0,
    ellipseX: -12.0,
    ellipseZ: 24.0,
    mouthWidening: 6.0,
    h2Amp: 5.2,
    h2Phase: 1.55,
    h3Amp: 6.4,
    h3Phase: -0.4,
    h4Amp: 5.8,
    h4Phase: 0.85,
    h5Amp: 4.2,
    h5Phase: -1.2,
    pinchAmp: 8.5,
    pinchFreq: 2.0,
    pinchPhase: 0.0,
    currentDirX: 0.22,
    currentDirZ: -0.97,
    isRiver: true,
  },
};

let activeBasinShape: BasinShapeParams = BASIN_SHAPES.pond_coves;

export function getBasinShapeForType(shapeType?: WaterShapeType): BasinShapeParams {
  return (shapeType && BASIN_SHAPES[shapeType]) || BASIN_SHAPES.pond_coves;
}

export function getActiveBasinShape(): BasinShapeParams {
  return activeBasinShape;
}

export function setActiveBasinShape(shapeType?: WaterShapeType): BasinShapeParams {
  activeBasinShape = getBasinShapeForType(shapeType);
  return activeBasinShape;
}

/**
 * Organic radius of the 360° lake/river basin at polar angle `theta = atan2(z - LAKE_CENTER_Z, x - LAKE_CENTER_X)`.
 * At south shore (theta = +PI/2, x = 0), radius stays pinned ≈ 52.0m so the wooden pier, moored rowboat,
 * lakeside cabin, and parked vehicle turnout align cleanly across EVERY water shape.
 * Mirrored identically inside shaders.ts via uniform vectors!
 */
export function lakeRadiusAtAngle(theta: number, shape: BasinShapeParams = activeBasinShape): number {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  // Zero out harmonic/elongation offset right around south pier (theta = PI/2, st ≈ +1)
  const pierCalm = 1.0 - smoothstep(0.84, 1.0, st) * 0.96;
  const cove =
    Math.sin(theta * 2.0 + shape.h2Phase) * shape.h2Amp +
    Math.cos(theta * 3.0 + shape.h3Phase) * shape.h3Amp +
    Math.sin(theta * 4.0 + shape.h4Phase) * shape.h4Amp +
    Math.sin(theta * 5.0 + shape.h5Phase) * shape.h5Amp;
  const pinch =
    shape.pinchAmp > 0.001
      ? Math.cos(theta * shape.pinchFreq + shape.pinchPhase) * shape.pinchAmp
      : 0.0;
  // River mouth / estuary widens smoothly on the northern half (st < 0)
  const northBias = smoothstep(0.15, -0.85, st);
  const northStretch = northBias * shape.ellipseZ;
  const mouthFlare = northBias * (0.45 + 0.55 * ct * ct) * shape.mouthWidening;
  const baseEllipse = shape.baseRadius + shape.ellipseX * ct * ct;
  const baseTarget = 52.0 * (1.0 - pierCalm) + (baseEllipse + northStretch + mouthFlare) * pierCalm;
  return Math.max(20.0, Math.min(82.0, baseTarget + (cove - pinch) * pierCalm));
}

/**
 * Signed land distance from the 360° lake/river waterline at world (x, z):
 * - Negative (< 0): underwater inside the water body (magnitude = distance offshore)
 * - Zero (0): exact waterline
 * - Positive (> 0): dry land surrounding the water body in all 360° directions!
 */
export function lakeSignedLandDist(x: number, z: number, shape: BasinShapeParams = activeBasinShape): number {
  const dx = x - LAKE_CENTER_X;
  const dz = z - LAKE_CENTER_Z;
  const r = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);
  return r - lakeRadiusAtAngle(theta, shape);
}

export interface CurrentSample {
  vx: number; // world X velocity component (m/s visual scale)
  vz: number; // world Z velocity component (m/s visual scale)
  speed: number; // effective local current strength 0..1.25
  zoneType: 'still' | 'backwater' | 'eddy' | 'stream';
  zoneLabel: string;
}

/**
 * Evaluates local river current velocity & hydrological zone (stream / riffle / eddy / backwater)
 * at world point (x, z). Narrower river necks accelerate current; sheltered coves stay calm.
 */
export function getRiverCurrentVector(
  x: number,
  z: number,
  water: Pick<WaterBody, 'currentStrength' | 'shapeType'>,
): CurrentSample {
  const baseStrength = Math.max(0, water.currentStrength);
  if (baseStrength < 0.08) {
    return { vx: 0, vz: 0, speed: 0, zoneType: 'still', zoneLabel: 'Тихая вода' };
  }
  const shape = getBasinShapeForType(water.shapeType);
  const landDist = lakeSignedLandDist(x, z, shape);
  if (landDist >= 0) {
    return { vx: 0, vz: 0, speed: 0, zoneType: 'still', zoneLabel: 'Берег' };
  }
  const offShoreM = -landDist;
  const dx = x - LAKE_CENTER_X;
  const dz = z - LAKE_CENTER_Z;
  const theta = Math.atan2(dz, dx);
  const localR = lakeRadiusAtAngle(theta, shape);

  // Bernoulli effect: narrower sections run noticeably faster than broad bays/estuaries
  const widthFactor = clamp(52.0 / Math.max(24.0, localR), 0.62, 1.48);
  // Shore friction slows water down inside coves/backwaters near the bank
  const channelMask = smoothstep(1.2, 18.0, offShoreM);
  // Subtle meandering eddy swirl near banks inside river bends
  const eddyWave = Math.sin(theta * 3.0 + shape.h3Phase) * 0.5 + 0.5;
  const isBackwater = offShoreM < 8.5 || (shape.isRiver && localR > 60 && eddyWave > 0.62);

  if (isBackwater && offShoreM < 12.0) {
    const calmSpeed = baseStrength * 0.24 * channelMask;
    return {
      vx: -shape.currentDirX * calmSpeed * 0.45,
      vz: -shape.currentDirZ * calmSpeed * 0.45,
      speed: Math.round(calmSpeed * 100) / 100,
      zoneType: 'backwater',
      zoneLabel: 'Заводь / тиховодье',
    };
  }

  const speed = clamp(baseStrength * widthFactor * (0.45 + 0.68 * channelMask), 0.05, 1.25);
  const isEddy = !isBackwater && eddyWave > 0.72 && offShoreM < 20.0 && shape.isRiver;
  const dirScale = isEddy ? -0.35 : 1.0;

  return {
    vx: shape.currentDirX * speed * dirScale,
    vz: shape.currentDirZ * speed * dirScale,
    speed: Math.round(speed * 100) / 100,
    zoneType: isEddy ? 'eddy' : speed >= 0.42 ? 'stream' : 'backwater',
    zoneLabel: isEddy
      ? 'Обратка / улов'
      : speed >= 0.62
        ? 'Быстрый перекат'
        : speed >= 0.32
          ? 'Умеренная струя'
          : 'Спокойная протока',
  };
}

/**
 * Exact south-cove shoreline Z coordinate for any world X near the south shore.
 * Retained as a helper for south-bank props & legacy checks; aligned with the 360° lake edge.
 */
export function shorelineZ(x: number): number {
  const dx = x - LAKE_CENTER_X;
  const approxR = lakeRadiusAtAngle(Math.atan2(52, dx));
  if (Math.abs(dx) >= approxR - 0.5) {
    return LAKE_CENTER_Z;
  }
  return LAKE_CENTER_Z + Math.sqrt(Math.max(0, approxR * approxR - dx * dx));
}

/**
 * Returns true if world point (x, z) lies strictly over open lake water (with optional margin from bank).
 */
export function isPointOverWater(x: number, z: number, marginM = 0.8): boolean {
  return lakeSignedLandDist(x, z) < -marginM;
}

/**
 * Returns the yaw angle (in Three.js angler convention: fwd = (sin(yaw), cos(yaw)))
 * pointing directly from world (x, z) toward the open center of the lake.
 */
export function directionTowardLakeWater(x: number, z: number): number {
  return Math.atan2(LAKE_CENTER_X - x, LAKE_CENTER_Z - z);
}

/**
 * Single source of truth for open-world terrain height at world (x, z) around the 360° lake.
 * Strictly negative underwater (d < 0) and strictly positive on dry land (d > 0),
 * with gentle clearings for the pier approach, cabin, and parked vehicle.
 */
export function shoreHeightAt(x: number, z: number): number {
  const d = lakeSignedLandDist(x, z);

  if (d <= 0) {
    const depth = -d;
    return Math.max(-4.5, -depth * 0.34 - Math.pow(Math.min(1, depth / 12), 1.4) * 0.52);
  }

  // Bank rise from waterline (0.0m) up to dry grassy shoreline (+0.54m) over first 2.5m
  const bankRise = smoothstep(0, 2.5, d) * 0.54;
  // Gentle backshore rolling hills rising further inland in ALL 360° directions
  const hillBase = d > 2.5 ? Math.min(11.5, Math.pow((d - 2.5) * 0.068, 1.32) * 1.75) : 0;
  const rollingUndulation =
    smoothstep(3.0, 14.0, d) *
    (0.5 + 0.5 * Math.sin(x * 0.048) * Math.cos(z * 0.056)) *
    1.35;
  const microBump = smoothstep(1.2, 5.5, d) * (0.5 + 0.5 * Math.sin(x * 0.16 + z * 0.14)) * 0.16;

  let y = bankRise + hillBase + rollingUndulation + microBump;

  const blendPad = (px: number, pz: number, rInner: number, rOuter: number, targetY: number) => {
    const dist = Math.hypot(x - px, z - pz);
    if (dist < rOuter) {
      const w = 1 - smoothstep(rInner, rOuter, dist);
      y = y * (1 - w) + targetY * w;
    }
  };

  // Pier entrance clearing
  blendPad(0, 4.8, 2.8, 6.6, 0.56);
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
 * seamlessly transitioning from the pier T-head -> walkway -> sloped ramp -> 360° shore terrain.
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
 * Open-world walkability check around the ENTIRE 360° lake territory!
 * Zero invisible box fences around the pier: the angler can walk off the pier,
 * stroll completely around all 360° of the lake shoreline, explore the backwoods,
 * and cast from any bank facing the water. Only deep water and distant horizon cliffs stop you.
 */
export function isInsideWalkableZone(x: number, z: number): boolean {
  // 1. Pier T-head platform (inset by angler radius from outer drop-offs)
  if (z >= -10.05 && z <= -7.0 && x >= -2.85 && x <= 2.85) {
    return true;
  }
  // 2. Pier main walkway & shore entry ramp (keeps safe margin from left handrail & right edge)
  if (z >= -7.35 && z <= 4.7 && x >= -1.46 && x <= 1.62) {
    return true;
  }
  // 3. Unrestricted 360° open shoreline & surrounding woodland all around the entire lake!
  const landDist = lakeSignedLandDist(x, z);
  const distFromLakeCenter = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
  if (landDist >= 0.75 && distFromLakeCenter <= WORLD_ROAM_RADIUS) {
    return true;
  }
  return false;
}

/**
 * Ground height for the Angler's Home Yard & Village Lane («Дом рыбака»).
 */
export function homeGroundY(x: number, z: number): number {
  const distYard = Math.hypot(x, z);
  const outer = smoothstep(14, 48, distYard);
  const hills =
    outer *
    (1.1 + 0.75 * Math.sin(x * 0.075) * Math.cos(z * 0.068) + Math.pow(Math.max(0, distYard - 22) * 0.05, 1.35));
  // Keep courtyard and dirt lane leading out toward forest road smoothly flat
  const laneMask = smoothstep(5.5, 11.0, Math.abs(x)) * (z < -8 ? 1 : 0);
  return hills * (z < -8 ? Math.max(0.15, laneMask) : 1.0);
}

/**
 * Open-world walkability in the Fisherman's Home Yard & Village Road (radius 48m).
 */
export function isInsideHomeWalkableZone(x: number, z: number): boolean {
  return Math.hypot(x, z) <= 46;
}

/**
 * Default solid colliders inside the Home Yard (fisherman's house, parked car, workbench, fence posts).
 */
export function createHomeObstacles(): WorldObstacle[] {
  return [
    // Fisherman's log house (centered at (-8.5, 4.5), porch facing +X/+Z toward yard)
    { kind: 'obb', x: -8.5, z: 4.5, halfW: 3.65, halfD: 3.7, yaw: 0.14 },
    // Parked player vehicle in the yard driveway at (6.8, -4.2)
    { kind: 'obb', x: 6.8, z: -4.2, halfW: 1.4, halfD: 2.7, yaw: -0.35 },
    // Tackle workbench & wooden crate near porch
    { kind: 'circle', x: -3.2, z: 6.2, radius: 0.95 },
    // Firewood shed / stack
    { kind: 'obb', x: -11.8, z: -4.8, halfW: 1.5, halfD: 2.2, yaw: 0.1 },
    // Expedition steel fuel drum & spare tire beside firewood shed
    { kind: 'circle', x: -9.8, z: -5.4, radius: 0.65 },
    // Galvanized single-axle utility & boat gear trailer along east fence
    { kind: 'obb', x: 12.4, z: 4.8, halfW: 1.15, halfD: 2.05, yaw: -0.18 },
  ];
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

  // Oriented bounding box matching Three.js right-handed rotation.y = obs.yaw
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
    const penX = obs.halfW - Math.abs(localX);
    const penZ = obs.halfD - Math.abs(localZ);
    if (penX < penZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (obs.halfW + radius);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (obs.halfD + radius);
    }
  }

  return {
    x: obs.x + pushLocalX * cos + pushLocalZ * sin,
    z: obs.z - pushLocalX * sin + pushLocalZ * cos,
    hit: true,
  };
}

/**
 * Default static colliders on the pier, cabin, and parked vehicle at the lake.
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
    // Shore campfire stone ring & rustic log bench
    { kind: 'circle', x: -7.6, z: 8.2, radius: 1.05 },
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
  mode: 'fishing' | 'home' = 'fishing',
): { x: number; y: number; z: number } {
  const checkWalkable = mode === 'home' ? isInsideHomeWalkableZone : isInsideWalkableZone;
  const getGroundY = mode === 'home' ? homeGroundY : anglerGroundY;

  const totalDx = targetX - prevX;
  const totalDz = targetZ - prevZ;
  const totalDist = Math.hypot(totalDx, totalDz);
  const steps = Math.max(1, Math.ceil(totalDist / 0.2));

  let curX = prevX;
  let curZ = prevZ;

  for (let s = 1; s <= steps; s++) {
    const stepTargetX = curX + totalDx / steps;
    const stepTargetZ = curZ + totalDz / steps;

    let candX = stepTargetX;
    let candZ = stepTargetZ;

    if (!checkWalkable(candX, candZ)) {
      if (checkWalkable(stepTargetX, curZ)) {
        candX = stepTargetX;
        candZ = curZ;
      } else if (checkWalkable(curX, stepTargetZ)) {
        candX = curX;
        candZ = stepTargetZ;
      } else {
        // Slide tangentially along curved lake shoreline instead of sticking!
        if (mode === 'fishing') {
          const dx = curX - LAKE_CENTER_X;
          const dz = curZ - LAKE_CENTER_Z;
          const len = Math.hypot(dx, dz) || 1;
          const tx = -dz / len;
          const tz = dx / len;
          const stepDx = stepTargetX - curX;
          const stepDz = stepTargetZ - curZ;
          const proj = stepDx * tx + stepDz * tz;
          const slideX = curX + tx * proj;
          const slideZ = curZ + tz * proj;
          if (checkWalkable(slideX, slideZ)) {
            candX = slideX;
            candZ = slideZ;
          } else {
            candX = curX;
            candZ = curZ;
          }
        } else {
          candX = curX;
          candZ = curZ;
        }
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

    if (checkWalkable(candX, candZ)) {
      curX = candX;
      curZ = candZ;
    }
  }

  return {
    x: curX,
    y: getGroundY(curX, curZ),
    z: curZ,
  };
}
