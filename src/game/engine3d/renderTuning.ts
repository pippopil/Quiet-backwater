import type { GraphicsQuality, RigType, WeatherCondition } from '../types';

export const FIXED_PHYSICS_STEP = 1 / 60;
export const MAX_FRAME_DELTA_SEC = 0.1;
export const MAX_PHYSICS_SUBSTEPS = 4;

/**
 * Deterministic fixed-timestep accumulator (60 Hz) with clamped frame deltas
 * and spiral-of-death cap. Ensures identical movement, fishing, and driving physics
 * across 60 Hz, 90 Hz, and 120 Hz screens as well as Capacitor WebView pauses.
 */
export class FixedTimestepLoop {
  private accumulator = 0;
  private readonly stepSec: number;
  private readonly maxDeltaSec: number;
  private readonly maxSubsteps: number;

  constructor(
    stepSec = FIXED_PHYSICS_STEP,
    maxDeltaSec = MAX_FRAME_DELTA_SEC,
    maxSubsteps = MAX_PHYSICS_SUBSTEPS,
  ) {
    this.stepSec = stepSec;
    this.maxDeltaSec = maxDeltaSec;
    this.maxSubsteps = maxSubsteps;
  }

  /**
   * Advances the accumulator by rawDeltaSec (clamped safely), invoking stepFn(fixedStep)
   * zero or more times, and returns the clamped delta + interpolation alpha (0..1).
   */
  public advance(
    rawDeltaSec: number,
    stepFn: (fixedDt: number) => void,
  ): { clampedDt: number; steps: number; alpha: number } {
    const clampedDt = Math.max(0.0005, Math.min(this.maxDeltaSec, rawDeltaSec));
    this.accumulator += clampedDt;

    let steps = 0;
    while (this.accumulator >= this.stepSec && steps < this.maxSubsteps) {
      stepFn(this.stepSec);
      this.accumulator -= this.stepSec;
      steps++;
    }

    // If hit substep cap during a severe lag spike, drop residual excess to prevent spiral-of-death
    if (steps === this.maxSubsteps && this.accumulator > this.stepSec) {
      this.accumulator = 0;
    }

    return {
      clampedDt,
      steps,
      alpha: Math.max(0, Math.min(1, this.accumulator / this.stepSec)),
    };
  }

  public reset(): void {
    this.accumulator = 0;
  }
}

/**
 * Silent Dynamic Resolution Scaling (DRS) controller.
 * Monitors rolling frame times over ~1.5 s windows and smoothly steps pixelRatio down
 * if sustained FPS drops below 44, or steps back up once FPS stays comfortably above 56.
 * Always disabled on software WebGL so headless checks remain deterministic.
 */
export class AdaptiveResolutionController {
  private readonly tiers: number[];
  private tierIndex = 0;
  private sampleTimeSec = 0;
  private sampleFrames = 0;
  private cooldownSec = 0;

  constructor(maxDpr: number) {
    const capped = Math.max(1, Math.min(2, maxDpr));
    const rawTiers = [capped, Math.min(capped, 1.45), 1.15, 0.9];
    // Deduplicate descending tiers so every step makes a real visual/perf difference
    this.tiers = rawTiers.filter((v, idx) => idx === 0 || v < rawTiers[idx - 1] - 0.08);
  }

  public getCurrentPixelRatio(): number {
    return this.tiers[this.tierIndex];
  }

  public getTierIndex(): number {
    return this.tierIndex;
  }

  /**
   * Feeds a frame duration (seconds) into the rolling window.
   * Returns the new pixelRatio if a tier switch occurred, or null if unchanged.
   */
  public recordFrame(frameDtSec: number): number | null {
    // Ignore pause/tab-switch spikes so resuming doesn't falsely downgrade resolution
    if (frameDtSec <= 0 || frameDtSec > 0.25) return null;

    if (this.cooldownSec > 0) {
      this.cooldownSec -= frameDtSec;
      return null;
    }

    this.sampleTimeSec += frameDtSec;
    this.sampleFrames += 1;

    if (this.sampleTimeSec < 1.5 || this.sampleFrames < 18) {
      return null;
    }

    const avgFps = this.sampleFrames / this.sampleTimeSec;
    this.sampleTimeSec = 0;
    this.sampleFrames = 0;

    if (avgFps < 44 && this.tierIndex < this.tiers.length - 1) {
      this.tierIndex += 1;
      this.cooldownSec = 2.0;
      return this.tiers[this.tierIndex];
    }

    if (avgFps > 56 && this.tierIndex > 0) {
      this.tierIndex -= 1;
      this.cooldownSec = 3.5;
      return this.tiers[this.tierIndex];
    }

    return null;
  }
}

/**
 * Computes adaptive camera exposure across the 24-hour diurnal cycle and weather.
 * Prevents blown-out bright midday reflections on water/sky while lifting golden hour and night clarity.
 */
export function computeAdaptiveExposure(
  timeHours: number,
  condition: WeatherCondition = 'clear',
): number {
  const h = ((timeHours % 24) + 24) % 24;
  const sunAngle = ((h - 6.0) / 24.0) * Math.PI * 2.0;
  const sunElev = Math.sin(sunAngle); // -1 at midnight, +1 at noon

  // Base exposure curve tuned specifically for AgX tone mapping
  let exposure: number;
  if (sunElev >= 0.25) {
    // Midday sun: pull exposure gently down so bright water highlights and sunlit birch bark stay crisp
    const noonT = Math.min(1, (sunElev - 0.25) / 0.75);
    exposure = 1.12 - noonT * 0.1; // 1.12 -> 1.02
  } else if (sunElev >= -0.08) {
    // Dawn / Dusk golden hour: subtle lift for rich warm atmospheric contrast
    exposure = 1.14;
  } else {
    // Night: moderate lift so shoreline, bobber, and pier lantern remain legible without washing out dark sky
    exposure = 1.22;
  }

  if (condition === 'overcast' || condition === 'rain') {
    exposure += 0.05;
  } else if (condition === 'storm') {
    exposure += 0.08;
  } else if (condition === 'fog') {
    exposure -= 0.03;
  }

  return Math.round(Math.max(0.94, Math.min(1.32, exposure)) * 1000) / 1000;
}

/**
 * Computes realistic lateral drift of the float / rig caused by water current + surface wind.
 * Light float tackle drifts noticeably in breezy weather; heavy bottom feeder rigs stay anchored.
 */
export function computeWindDriftOffset(
  windSpeedMs: number,
  currentStrength: number,
  rigType: RigType,
  elapsedSec: number,
): number {
  const safeWind = Math.max(0, windSpeedMs);
  const safeCurrent = Math.max(0, currentStrength);

  // Heavier sinkers resist wind drift strongly
  const rigFactor = rigType === 'float' ? 1.0 : rigType === 'spinning' ? 0.42 : 0.14;
  const steadyWindPush = Math.min(3.6, safeWind * 0.24) * rigFactor;
  const gustOscillation = Math.sin(elapsedSec * 0.65) * Math.min(1.1, safeWind * 0.09) * rigFactor;
  const currentSway = safeCurrent * Math.sin(elapsedSec * 0.4) * 1.45 * (rigType === 'feeder' ? 0.35 : 1.0);

  return steadyWindPush + gustOscillation + currentSway;
}

/**
 * Snaps a world-space shadow camera target to discrete shadow-map texel steps
 * to prevent edge shimmer ("shadow swimming") when the player walks or drives.
 */
export function snapShadowTarget(
  x: number,
  z: number,
  frustumSize: number,
  shadowMapSize: number,
): { x: number; z: number } {
  const texelWorld = frustumSize / Math.max(1, shadowMapSize);
  return {
    x: Math.round(x / texelWorld) * texelWorld,
    z: Math.round(z / texelWorld) * texelWorld,
  };
}

/**
 * Computes stereo audio pan (-1 left .. +1 right) for a world-space sound source
 * relative to the camera position and forward facing direction (XZ plane).
 */
export function computeSpatialAudioPan(
  camX: number,
  camZ: number,
  camFwdX: number,
  camFwdZ: number,
  sourceX: number,
  sourceZ: number,
): number {
  const dx = sourceX - camX;
  const dz = sourceZ - camZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return 0;

  const fwdLen = Math.hypot(camFwdX, camFwdZ);
  if (fwdLen < 0.0001) return 0;
  const fx = camFwdX / fwdLen;
  const fz = camFwdZ / fwdLen;

  // In Three.js right-handed Y-up space, right = forward × up(0,1,0) = (-fz, fx)
  const rightX = -fz;
  const rightZ = fx;

  const dotRight = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-0.85, Math.min(0.85, dotRight * 0.85));
}

export interface GraphicsQualityProfile {
  quality: GraphicsQuality;
  label: string;
  maxDpr: number;
  usePostProcessing: boolean;
  shadowMapSize: number;
  targetFps: number;
  minFrameMs: number;
  enableBloom: boolean;
}

export function getGraphicsQualityProfile(
  quality: GraphicsQuality,
  isSoftwareGl = false,
): GraphicsQualityProfile {
  if (quality === 'eco') {
    return {
      quality: 'eco',
      label: 'Эко (без нагрева)',
      maxDpr: 1.15,
      usePostProcessing: false,
      shadowMapSize: 512,
      targetFps: 30,
      minFrameMs: 1000 / 32,
      enableBloom: false,
    };
  }
  if (quality === 'balanced') {
    return {
      quality: 'balanced',
      label: 'Высокая (моб.)',
      maxDpr: 1.75,
      usePostProcessing: !isSoftwareGl,
      shadowMapSize: isSoftwareGl ? 1024 : 2048,
      targetFps: 60,
      minFrameMs: 0,
      enableBloom: !isSoftwareGl,
    };
  }
  return {
    quality: 'high',
    label: 'Ультра',
    maxDpr: 2.0,
    usePostProcessing: !isSoftwareGl,
    shadowMapSize: isSoftwareGl ? 1024 : 4096,
    targetFps: 60,
    minFrameMs: 0,
    enableBloom: !isSoftwareGl,
  };
}

