import type { TerrainType, VehicleClass, VehicleSpec } from '../types';
import { OPEN_WORLD_BOUNDS, sampleOpenWorldSurface } from './openWorldMap';
import type { CircleObstacle } from './worldPhysics';

export type RoadHazardKind = 'puddle' | 'rut' | 'ditch' | 'bog';

export interface RoadHazard {
  id: string;
  kind: RoadHazardKind;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  depthM: number; // 0.14 .. 0.65m depression depth
  severity: number; // 0.25 .. 1.0 mud/bog stickiness
  rotationY: number;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = driving toward -Z (north toward lake), full 360° unrestricted
  speedMs: number;
  lateralVel: number;
  steerAngle: number; // smoothed front wheel steering angle (radians)
  pitch: number; // suspension pitch (rad)
  roll: number; // suspension roll (rad)
  heave: number; // vertical spring offset (m)
  heaveVel: number;
  bogLevel: number; // 0..1 (1 = deeply bogged / stuck)
  wheelSpin: number; // 0..1 (visual mud/water spray intensity)
  isStuck: boolean;
  canRockFree: boolean;
  stuckReason: string | null;
  activeHazardLabel: string | null;
  inPuddle: boolean;
  offRoad: boolean;
}

export interface VehicleCapabilities {
  clearanceM: number;
  mudGrip: number;
  ditchClimb: number;
  isAmphibious: boolean;
}

export const VEHICLE_CAPABILITIES: Record<VehicleClass, VehicleCapabilities> = {
  sedan: {
    clearanceM: 0.16,
    mudGrip: 0.28,
    ditchClimb: 0.35,
    isAmphibious: false,
  },
  offroad: {
    clearanceM: 0.36,
    mudGrip: 0.78,
    ditchClimb: 0.82,
    isAmphibious: false,
  },
  swamp_buggy: {
    clearanceM: 0.68,
    mudGrip: 0.96,
    ditchClimb: 0.98,
    isAmphibious: false,
  },
  hovercraft: {
    clearanceM: 0.92,
    mudGrip: 1.0,
    ditchClimb: 1.0,
    isAmphibious: true,
  },
};

export const OPEN_DRIVE_HALF_WIDTH = 86;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Natural winding road centerline X(z) for a given terrain type.
 * Asphalt roads curve gently; forest dirt, mud, and swamp trails wind organically through clearings.
 */
export function roadCenterX(z: number, terrain: TerrainType): number {
  const startBlend = clamp(-z / 38, 0, 1);
  const amp1 = terrain === 'asphalt' ? 5.5 : terrain === 'dirt' ? 11.5 : 15.0;
  const amp2 = terrain === 'asphalt' ? 2.2 : 5.4;
  return (
    startBlend *
    (Math.sin(z * 0.0155) * amp1 + Math.cos(z * 0.036 + 1.1) * amp2)
  );
}

/**
 * Tangent angle of the road centerline at world Z.
 */
export function roadTangentAngle(z: number, terrain: TerrainType): number {
  const dz = 1.5;
  const dx = roadCenterX(z - dz, terrain) - roadCenterX(z + dz, terrain);
  return Math.atan2(-dx, 2 * dz);
}

/**
 * Generates deterministic realistic road hazards (deep puddles, muddy ruts, washout ditches, bogs)
 * matching the route terrain.
 * - asphalt: occasional shallow roadside puddle
 * - dirt: forest puddles, light ruts, small transverse washout ditches (passable carefully even on sedan)
 * - mud: deep muddy ruts («колея»), deep puddles («глубокие лужи»), steep ditches («рвы») — sedans get stuck!
 * - swamp: deep peat bogs, waterlogged trenches, deep puddles — only swamp buggy / hovercraft pass!
 * - ice_water: cracked ice leads & slush pools — hovercraft glides smoothly, wheeled vehicles bog down!
 */
export function generateRouteHazards(terrain: TerrainType, trackLen: number): RoadHazard[] {
  const hazards: RoadHazard[] = [];
  if (terrain === 'asphalt') {
    // Only light roadside puddles along a paved country road
    for (let z = -65; z > -trackLen + 35; z -= 88) {
      const idx = Math.abs(Math.round(z));
      const cx = roadCenterX(z, terrain) + (idx % 2 === 0 ? -3.1 : 3.1);
      hazards.push({
        id: `puddle_asph_${idx}`,
        kind: 'puddle',
        x: cx,
        z,
        radiusX: 2.2,
        radiusZ: 4.5,
        depthM: 0.09,
        severity: 0.22,
        rotationY: roadTangentAngle(z, terrain),
      });
    }
    return hazards;
  }

  const spacing = terrain === 'dirt' ? 36 : terrain === 'mud' ? 26 : 22;
  let seq = 0;
  for (let z = -34; z > -trackLen + 28; z -= spacing) {
    seq++;
    const h = hash01(seq * 13.7 + (terrain.length * 7));
    const cx = roadCenterX(z, terrain);
    const tangent = roadTangentAngle(z, terrain);
    const lateralJitter = (hash01(seq * 5.3) - 0.5) * 4.2;

    if (terrain === 'dirt') {
      const kind: RoadHazardKind = seq % 3 === 0 ? 'ditch' : seq % 2 === 0 ? 'puddle' : 'rut';
      hazards.push({
        id: `haz_${terrain}_${seq}`,
        kind,
        x: cx + lateralJitter * (kind === 'ditch' ? 0.35 : 0.7),
        z,
        radiusX: kind === 'ditch' ? 6.4 : kind === 'puddle' ? 3.2 + h * 1.4 : 2.8,
        radiusZ: kind === 'ditch' ? 2.1 : kind === 'puddle' ? 5.2 + h * 2.4 : 9.5,
        depthM: kind === 'ditch' ? 0.22 : kind === 'puddle' ? 0.19 : 0.16,
        severity: kind === 'ditch' ? 0.42 : kind === 'puddle' ? 0.38 : 0.34,
        rotationY: tangent,
      });
    } else if (terrain === 'mud') {
      const kind: RoadHazardKind =
        seq % 4 === 0 ? 'ditch' : seq % 3 === 0 ? 'puddle' : seq % 2 === 0 ? 'rut' : 'bog';
      hazards.push({
        id: `haz_${terrain}_${seq}`,
        kind,
        x: cx + lateralJitter * (kind === 'ditch' || kind === 'bog' ? 0.3 : 0.65),
        z,
        radiusX: kind === 'ditch' ? 7.8 : kind === 'bog' ? 5.4 : 3.8 + h * 1.4,
        radiusZ: kind === 'ditch' ? 2.6 : kind === 'rut' ? 11.5 : 6.4 + h * 2.6,
        depthM: kind === 'ditch' ? 0.42 : kind === 'bog' ? 0.48 : kind === 'puddle' ? 0.36 : 0.32,
        severity: kind === 'bog' ? 0.88 : kind === 'ditch' ? 0.78 : kind === 'puddle' ? 0.74 : 0.7,
        rotationY: tangent,
      });
    } else {
      // swamp / ice_water: severe deep bogs, waterlogged trenches & deep pools
      const kind: RoadHazardKind =
        seq % 3 === 0 ? 'puddle' : seq % 2 === 0 ? 'bog' : 'ditch';
      hazards.push({
        id: `haz_${terrain}_${seq}`,
        kind,
        x: cx + lateralJitter * 0.45,
        z,
        radiusX: kind === 'ditch' ? 8.5 : 5.8 + h * 2.2,
        radiusZ: kind === 'ditch' ? 3.2 : 7.5 + h * 3.5,
        depthM: kind === 'bog' ? 0.62 : kind === 'puddle' ? 0.52 : 0.54,
        severity: kind === 'bog' ? 0.98 : 0.9,
        rotationY: tangent,
      });
    }
  }
  return hazards;
}

/**
 * Evaluates normalized overlap [0..1] of a world (x, z) point inside a single road hazard.
 */
function sampleHazardWeight(x: number, z: number, haz: RoadHazard): number {
  const dx = x - haz.x;
  const dz = z - haz.z;
  const nx = dx / Math.max(0.5, haz.radiusX);
  const nz = dz / Math.max(0.5, haz.radiusZ);
  const dSq = nx * nx + nz * nz;
  if (dSq >= 1) return 0;
  const w = 1 - dSq;
  return w * w;
}

/**
 * Unified open-world driving ground heightfield at world (x, z),
 * including gentle rolling forest hills off-road AND sculpted depressions for ruts, ditches, and puddles!
 */
export function driveTerrainHeightAt(
  x: number,
  z: number,
  terrain: TerrainType,
  hazards: readonly RoadHazard[],
  openWorld = false,
): number {
  let baseSurfaceY = 0;

  if (openWorld) {
    baseSurfaceY = sampleOpenWorldSurface(x, z).baseHeightY;
  } else {
    const roadX = roadCenterX(z, terrain);
    const distFromRoad = Math.abs(x - roadX);

    // Subtle macro-topography along the forest trail
    const trailRoll =
      Math.sin(z * 0.024) * (terrain === 'asphalt' ? 0.35 : 0.85) +
      Math.cos(z * 0.052 + 0.7) * (terrain === 'asphalt' ? 0.14 : 0.36);

    // Open countryside / forest meadows on both sides — gentle navigable hills, NO steep walls!
    const offRoadDist = Math.max(0, distFromRoad - 5.2);
    const meadowHills =
      Math.min(5.2, Math.pow(offRoadDist * 0.065, 1.28) * 1.25) +
      (offRoadDist > 0.5
        ? (0.5 + 0.5 * Math.sin(z * 0.032 + x * 0.055)) * Math.min(2.1, offRoadDist * 0.08)
        : 0);

    // Subtle twin wheel-rut profile on dirt/mud forest roads
    let rutOffset = 0;
    if (terrain === 'dirt' || terrain === 'mud' || terrain === 'swamp') {
      if (distFromRoad < 4.5) {
        const trackD = Math.abs(distFromRoad - 1.15);
        const rutGroove = Math.exp(-(trackD * trackD) / 0.32);
        const crown = Math.exp(-(distFromRoad * distFromRoad) / 0.55);
        const amp = terrain === 'dirt' ? 0.09 : terrain === 'mud' ? 0.2 : 0.24;
        rutOffset = -rutGroove * amp + crown * amp * 0.35;
      }
    }

    baseSurfaceY = trailRoll + meadowHills + rutOffset;
  }

  // Hazard depressions (puddles, ditches, deep ruts, bogs)
  let hazardDrop = 0;
  for (let i = 0; i < hazards.length; i++) {
    const haz = hazards[i];
    if (Math.abs(z - haz.z) > haz.radiusZ + 0.5) continue;
    if (Math.abs(x - haz.x) > haz.radiusX + 0.5) continue;
    const w = sampleHazardWeight(x, z, haz);
    if (w > 0) {
      if (haz.kind === 'rut') {
        // Two deep parallel wheel trenches with a mud ridge between them
        const localTrack = Math.abs(Math.abs(x - haz.x) - 1.15);
        const groove = Math.exp(-(localTrack * localTrack) / 0.38);
        hazardDrop = Math.max(hazardDrop, haz.depthM * w * (0.45 + 0.75 * groove));
      } else {
        hazardDrop = Math.max(hazardDrop, haz.depthM * w);
      }
    }
  }

  return baseSurfaceY - hazardDrop;
}

export function createInitialVehicleState(): VehiclePhysicsState {
  return {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speedMs: 0,
    lateralVel: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    heave: 0,
    heaveVel: 0,
    bogLevel: 0,
    wheelSpin: 0,
    isStuck: false,
    canRockFree: true,
    stuckReason: null,
    activeHazardLabel: null,
    inPuddle: false,
    offRoad: false,
  };
}

/**
 * Pure 4-wheel suspension + open-world off-road driving & mud-bogging physics step.
 * - Full 360° steering & open-world off-road exploration (can drive around puddles/ditches!)
 * - Real 4-wheel terrain contact sampling -> natural pitch, roll, and spring heave
 * - Authentic getting-stuck physics when driving an under-capable vehicle into deep mud, ruts, ditches, or swamp!
 */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: { steer: number; throttle: number; brake: number },
  spec: VehicleSpec,
  terrain: TerrainType,
  hazards: readonly RoadHazard[],
  treeObstacles: readonly CircleObstacle[],
  dt: number,
  openWorld = false,
): VehiclePhysicsState {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const caps = VEHICLE_CAPABILITIES[spec.id];
  const next = { ...state };

  // Inspect active road hazard under vehicle center
  let maxDepth = 0;
  let maxSeverity = 0;
  let activeKind: RoadHazardKind | null = null;
  for (let i = 0; i < hazards.length; i++) {
    const haz = hazards[i];
    if (Math.abs(next.z - haz.z) > haz.radiusZ + 1.2) continue;
    if (Math.abs(next.x - haz.x) > haz.radiusX + 1.2) continue;
    const w = sampleHazardWeight(next.x, next.z, haz);
    if (w > 0.08) {
      const effDepth = haz.depthM * Math.sqrt(w);
      const effSev = haz.severity * Math.sqrt(w);
      if (effSev > maxSeverity) {
        maxSeverity = effSev;
        maxDepth = effDepth;
        activeKind = haz.kind;
      }
    }
  }

  const surfaceSample = openWorld ? sampleOpenWorldSurface(next.x, next.z) : null;
  const activeTerrain: TerrainType = surfaceSample ? surfaceSample.terrain : terrain;
  const isOffRoad = surfaceSample
    ? !surfaceSample.onRoad
    : Math.abs(next.x - roadCenterX(next.z, terrain)) > 5.8;
  next.offRoad = isOffRoad;
  next.inPuddle = activeKind === 'puddle' || activeKind === 'bog' || activeTerrain === 'ice_water';

  // Terrain ambient softness even between discrete hazards
  const ambientMud =
    activeTerrain === 'asphalt'
      ? isOffRoad ? 0.24 : 0.0
      : activeTerrain === 'dirt'
        ? isOffRoad ? 0.34 : 0.12
        : activeTerrain === 'mud'
          ? isOffRoad ? 0.62 : 0.44
          : activeTerrain === 'swamp'
            ? 0.85
            : 0.78;

  const totalSoftness = Math.max(ambientMud, maxSeverity);
  const clearanceDeficit = Math.max(0, maxDepth - caps.clearanceM);

  // Is this vehicle fundamentally unsuitable for the current mud/ditch/swamp?
  const terrainMatchesVehicle = spec.allowedTerrains.includes(activeTerrain);
  const overmatched =
    !caps.isAmphibious &&
    ((!terrainMatchesVehicle && (totalSoftness > 0.38 || maxDepth > caps.clearanceM * 0.9)) ||
      clearanceDeficit > 0.14);

  // Bogging / getting-stuck dynamics
  const accelInput = input.throttle - input.brake;
  const tryingToMove = Math.abs(accelInput) > 0.08;

  if (overmatched) {
    // Low-clearance / 2WD vehicle sinks rapidly into deep mud, ruts, ditches, or swamp!
    const sinkRate =
      (0.32 + clearanceDeficit * 2.4 + Math.max(0, totalSoftness - caps.mudGrip) * 0.95) *
      (tryingToMove ? 1.35 : 0.65);
    next.bogLevel = clamp(next.bogLevel + sinkRate * clampedDt, 0, 1);
  } else if (totalSoftness > caps.mudGrip * 0.85 && Math.abs(next.speedMs) < 2.2) {
    // Even capable vehicles slow down & bog slightly if crawling slowly in deep pits
    next.bogLevel = clamp(next.bogLevel + 0.12 * clampedDt, 0, 0.55);
  } else {
    // Firm ground or capable vehicle clears mud from tires as it moves
    const clearRate = tryingToMove ? 0.65 : 0.35;
    next.bogLevel = clamp(next.bogLevel - clearRate * clampedDt, 0, 1);
  }

  // Allowing rocking free only if NOT deeply overmatched
  if (next.bogLevel >= 0.86) {
    next.isStuck = true;
    next.canRockFree = !overmatched && terrainMatchesVehicle;
    if (activeTerrain === 'swamp' && spec.id !== 'swamp_buggy' && spec.id !== 'hovercraft') {
      next.stuckReason = `${spec.name} увяз в таёжной топи! Для болота нужен болотоход «Шерп» или СВП.`;
    } else if (activeTerrain === 'ice_water' && !caps.isAmphibious) {
      next.stuckReason = `${spec.name} провалился в полынью! Здесь пройдёт только катер на воздушной подушке.`;
    } else if (activeKind === 'ditch') {
      next.stuckReason = `${spec.name} сел на днище в глубоком рву! Нужен транспорт с высоким клиренсом (4×4 или болотоход).`;
    } else if (activeKind === 'puddle') {
      next.stuckReason = `${spec.name} застрял в глубокой лесной луже! Вернитесь домой и пересядьте на внедорожник.`;
    } else {
      next.stuckReason = `${spec.name} увяз в разбитой грязевой колее и не смог доехать до водоёма!`;
    }
  } else if (next.bogLevel < 0.42) {
    next.isStuck = false;
    next.stuckReason = null;
  }

  // Rocking out: if stuck but recoverable (capable vehicle), reversing slowly reduces bogLevel
  if (next.isStuck && next.canRockFree && input.brake > 0.2) {
    next.bogLevel = clamp(next.bogLevel - 0.55 * clampedDt, 0, 1);
    if (next.bogLevel < 0.55) {
      next.isStuck = false;
      next.stuckReason = null;
    }
  }

  // Live hazard label for HUD feedback
  if (next.isStuck) {
    next.activeHazardLabel = 'ЗАСТРЯЛ!';
  } else if (activeKind === 'puddle') {
    next.activeHazardLabel = 'Глубокая лужа';
  } else if (activeKind === 'ditch') {
    next.activeHazardLabel = 'Ров / промоина';
  } else if (activeKind === 'rut') {
    next.activeHazardLabel = 'Глубокая колея';
  } else if (activeKind === 'bog') {
    next.activeHazardLabel = 'Топь / болото';
  } else if (isOffRoad) {
    next.activeHazardLabel = 'Бездорожье (лес)';
  } else {
    next.activeHazardLabel = null;
  }

  // Traction & natural acceleration / rolling resistance
  const maxSpeedMs = spec.maxSpeedKmh / 3.6;
  const surfaceTraction = clamp(
    1.0 - Math.max(0, totalSoftness - caps.mudGrip * 0.55) * 0.95 - clearanceDeficit * 1.45,
    0.12,
    1.0,
  );
  const bogBrake = 1 - next.bogLevel * 0.94;
  const effectiveGrip = surfaceTraction * bogBrake;

  // Slope resistance from terrain pitch (climbing hills slows down, descending accelerates naturally)
  const slopeForce = -Math.sin(next.pitch) * 6.4;

  if (next.isStuck) {
    next.speedMs *= Math.exp(-9.0 * clampedDt);
    if (Math.abs(next.speedMs) < 0.05) next.speedMs = 0;
    next.wheelSpin = tryingToMove ? clamp(next.wheelSpin + 3.2 * clampedDt, 0, 1) : next.wheelSpin * Math.exp(-5 * clampedDt);
  } else {
    const driveAccel = accelInput * (spec.acceleration * 0.82) * effectiveGrip;
    const mudDrag = (0.45 + totalSoftness * 1.35 + next.bogLevel * 3.8 + (isOffRoad ? 0.45 : 0)) *
      (caps.isAmphibious ? 0.38 : 1.0);
    const aeroDrag = 0.018 * Math.abs(next.speedMs);
    const totalDrag = next.speedMs * (mudDrag + aeroDrag);

    next.speedMs += (driveAccel + slopeForce - totalDrag) * clampedDt;
    const maxAllowedSpeed = maxSpeedMs * clamp(effectiveGrip * 1.15, 0.14, 1.0);
    next.speedMs = clamp(next.speedMs, -maxSpeedMs * 0.34 * effectiveGrip, maxAllowedSpeed);

    if (Math.abs(accelInput) < 0.05 && Math.abs(next.speedMs) < 0.25 && Math.abs(slopeForce) < 0.6) {
      next.speedMs = 0;
    }

    const slipFactor = tryingToMove && effectiveGrip < 0.65 ? (1 - effectiveGrip) : 0;
    const puddleSpray = next.inPuddle && Math.abs(next.speedMs) > 1.5 ? clamp(Math.abs(next.speedMs) / 14, 0.2, 0.9) : 0;
    next.wheelSpin = clamp(Math.max(slipFactor, puddleSpray), 0, 1);
  }

  // Smooth Ackermann steering (speed-sensitive steering angle, full 360° unrestricted heading!)
  const speedNorm = clamp(Math.abs(next.speedMs) / Math.max(1, maxSpeedMs), 0, 1);
  const maxSteerRad = 0.44 - speedNorm * 0.26;
  const targetSteer = -input.steer * maxSteerRad;
  next.steerAngle += (targetSteer - next.steerAngle) * Math.min(1, clampedDt * 7.2);

  if (Math.abs(next.speedMs) > 0.12 && !next.isStuck) {
    const wheelbase = spec.id === 'swamp_buggy' ? 2.65 : 2.95;
    const rawAngularVel = (next.speedMs / wheelbase) * Math.tan(next.steerAngle) * (0.62 + spec.handling * 0.24);
    const angularVel = clamp(rawAngularVel, -1.55, 1.55);
    // Deep muddy ruts gently tug the steering wheel
    const rutPull =
      activeKind === 'rut' && !caps.isAmphibious
        ? Math.sin(next.z * 0.6) * 0.24 * (1 - caps.mudGrip)
        : 0;
    next.heading += (angularVel + rutPull) * clampedDt;
  }

  const fwdX = -Math.sin(next.heading);
  const fwdZ = -Math.cos(next.heading);
  const rightX = Math.cos(next.heading);
  const rightZ = -Math.sin(next.heading);

  // Smooth lateral grip / subtle off-road mud drift (and hovercraft air-cushion glide)
  const desiredLat = 0;
  const latGripK = caps.isAmphibious ? 2.2 : clamp(7.5 * effectiveGrip, 1.8, 8.5);
  next.lateralVel += (desiredLat - next.lateralVel) * Math.min(1, clampedDt * latGripK);
  if (Math.abs(next.speedMs) > 2.5) {
    // Cornering centrifugal slip on mud/dirt
    const slipPush = -next.steerAngle * next.speedMs * (1 - effectiveGrip * 0.72) * 0.28;
    next.lateralVel = clamp(next.lateralVel + slipPush * clampedDt, -6, 6);
  }

  let candX = next.x + (fwdX * next.speedMs + rightX * next.lateralVel) * clampedDt;
  let candZ = next.z + (fwdZ * next.speedMs + rightZ * next.lateralVel) * clampedDt;

  // Open-world bounds
  if (openWorld) {
    candX = clamp(candX, OPEN_WORLD_BOUNDS.minX, OPEN_WORLD_BOUNDS.maxX);
    candZ = clamp(candZ, OPEN_WORLD_BOUNDS.minZ, OPEN_WORLD_BOUNDS.maxZ);
  } else {
    candX = clamp(candX, -OPEN_DRIVE_HALF_WIDTH, OPEN_DRIVE_HALF_WIDTH);
    candZ = Math.min(28, candZ);
  }

  // Natural tree & boulder collisions in the open forest
  const vehRadius = spec.id === 'swamp_buggy' ? 1.55 : 1.3;
  for (let i = 0; i < treeObstacles.length; i++) {
    const obs = treeObstacles[i];
    if (Math.abs(candZ - obs.z) > vehRadius + obs.radius + 1) continue;
    const dx = candX - obs.x;
    const dz = candZ - obs.z;
    const minDist = vehRadius + obs.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      candX = obs.x + nx * minDist;
      candZ = obs.z + nz * minDist;
      next.speedMs *= 0.45;
    }
  }

  next.x = candX;
  next.z = candZ;

  // 4-Wheel Ground Height Sampling -> Natural Chassis Height, Pitch, Roll & Spring Suspension!
  const halfTrack = spec.id === 'swamp_buggy' ? 1.15 : 0.92;
  const halfWheelbase = 1.42;

  const sampleWheel = (localSide: number, localFwd: number) =>
    driveTerrainHeightAt(
      next.x + rightX * localSide + fwdX * localFwd,
      next.z + rightZ * localSide + fwdZ * localFwd,
      terrain,
      hazards,
      openWorld,
    );

  const yFL = sampleWheel(-halfTrack, halfWheelbase);
  const yFR = sampleWheel(halfTrack, halfWheelbase);
  const yRL = sampleWheel(-halfTrack, -halfWheelbase);
  const yRR = sampleWheel(halfTrack, -halfWheelbase);

  const avgGroundY = (yFL + yFR + yRL + yRR) * 0.25;
  const frontAvgY = (yFL + yFR) * 0.5;
  const rearAvgY = (yRL + yRR) * 0.5;
  const leftAvgY = (yFL + yRL) * 0.5;
  const rightAvgY = (yFR + yRR) * 0.5;

  // Sink slightly into soft mud/bog when bogLevel increases
  const mudSinkY = caps.isAmphibious ? 0.1 : -next.bogLevel * 0.22;
  const targetY = avgGroundY + mudSinkY;

  // Spring-damper vertical heave (chassis floats softly over ditches & ruts!)
  const stiffness = caps.isAmphibious ? 16 : 34;
  const damping = caps.isAmphibious ? 5.5 : 8.5;
  const displacement = targetY - next.y;
  next.heaveVel += (displacement * stiffness - next.heaveVel * damping) * clampedDt;
  next.y += next.heaveVel * clampedDt;
  // Clamp extreme spring excursion
  next.y = clamp(next.y, targetY - 0.35, targetY + 0.45);
  next.heave = next.y - targetY;

  // Natural pitch (terrain slope + acceleration squat / braking nose-dive)
  const terrainPitch = Math.atan2(frontAvgY - rearAvgY, halfWheelbase * 2);
  const accelPitch = -clamp(accelInput, -1, 1) * 0.042 * (next.isStuck ? 0.3 : 1);
  const targetPitch = clamp(terrainPitch + accelPitch, -0.32, 0.32);
  next.pitch += (targetPitch - next.pitch) * Math.min(1, clampedDt * 9.5);

  // Natural roll (terrain cross-slope in ruts/ditches + cornering body lean)
  const terrainRoll = Math.atan2(leftAvgY - rightAvgY, halfTrack * 2);
  const cornerRoll = -next.steerAngle * speedNorm * 0.14;
  const targetRoll = clamp(terrainRoll + cornerRoll, -0.34, 0.34);
  next.roll += (targetRoll - next.roll) * Math.min(1, clampedDt * 9.5);

  return next;
}
