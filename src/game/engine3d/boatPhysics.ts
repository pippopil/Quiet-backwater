export interface BoatWaveSamples {
  centerY: number;
  bowY: number;
  sternY: number;
  bowPortY: number;
  bowStarboardY: number;
  sternPortY: number;
  sternStarboardY: number;
}

export interface BoatSpringState {
  heave: number;
  heaveVel: number;
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  prevSpeed: number;
  prevBowY: number;
  initialized: boolean;
  slamCooldown: number;
}

export interface BoatWavePhysicsInput {
  dt: number;
  elapsed: number;
  speed: number;
  turnRate: number; // rad/s (positive = turning left / CCW around +Y)
  waveAmp: number;
  windSpeed: number;
  inBoat: boolean;
  maxPitch?: number;
  maxRoll?: number;
}

export interface BoatWavePhysicsOutput {
  heave: number;
  pitch: number;
  roll: number;
  targetY: number;
  targetPitch: number;
  targetRoll: number;
  slamIntensity: number; // 0..1 when bow hits an oncoming wave crest
}

export interface BoatSprayPlan {
  bowRate: number; // particles/sec per bow shoulder
  sternRate: number; // particles/sec behind stern
  sidePortRate: number;
  sideStarboardRate: number;
  wakeFoamRate: number; // foam trail puffs/sec per side
  bowSpeed: number;
  sternSpeed: number;
  sideSpeed: number;
  slamBurst: number; // 0..1 one-shot burst strength
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createBoatSpringState(initialY = 0.04): BoatSpringState {
  return {
    heave: initialY,
    heaveVel: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    prevSpeed: 0,
    prevBowY: 0,
    initialized: false,
    slamCooldown: 0,
  };
}

export function resetBoatSpringState(
  state: BoatSpringState,
  initialY: number,
  initialPitch = 0,
  initialRoll = 0,
): void {
  state.heave = initialY;
  state.heaveVel = 0;
  state.pitch = initialPitch;
  state.pitchVel = 0;
  state.roll = initialRoll;
  state.rollVel = 0;
  state.prevSpeed = 0;
  state.prevBowY = 0;
  state.initialized = false;
  state.slamCooldown = 0.25;
}

/**
 * Second-order damped spring-mass buoyancy model for the wooden rowboat.
 * Convention matches Three.js right-handed Y-up with boat bow along local +Z:
 *  - Negative rotation.x lifts the bow (+Z up).
 *  - Positive rotation.z lifts starboard (+X up).
 */
export function stepBoatWavePhysics(
  state: BoatSpringState,
  samples: BoatWaveSamples,
  input: BoatWavePhysicsInput,
): BoatWavePhysicsOutput {
  const dt = clamp(input.dt, 0.0005, 0.05);
  const maxPitch = input.maxPitch ?? 0.165;
  const maxRoll = input.maxRoll ?? 0.185;

  // 7-point weighted average over hull footprint (keel + bow/stern corners)
  const avgWaterY =
    samples.centerY * 0.28 +
    samples.bowY * 0.14 +
    samples.sternY * 0.14 +
    samples.bowPortY * 0.11 +
    samples.bowStarboardY * 0.11 +
    samples.sternPortY * 0.11 +
    samples.sternStarboardY * 0.11;

  // Keep slight dynamic freeboard margin so steeper storm crests never clip bilge floorboards
  const freeboardBoost = 0.012 + Math.min(0.04, input.waveAmp * 0.14);
  const targetY = avgWaterY + freeboardBoost;

  const bowAvg = samples.bowY * 0.44 + (samples.bowPortY + samples.bowStarboardY) * 0.28;
  const sternAvg = samples.sternY * 0.44 + (samples.sternPortY + samples.sternStarboardY) * 0.28;
  const starboardAvg = (samples.bowStarboardY + samples.sternStarboardY) * 0.5;
  const portAvg = (samples.bowPortY + samples.sternPortY) * 0.5;

  // Hydrostatic wave slopes (bow span ~3.15m, beam span ~1.24m)
  const wavePitch = -Math.atan2(bowAvg - sternAvg, 3.15) * 0.92;
  const waveRoll = Math.atan2(starboardAvg - portAvg, 1.24) * 0.88;

  // Dynamic planing/squat pitch: forward acceleration lifts bow (+Z => negative rx)
  const accel = (input.speed - state.prevSpeed) / dt;
  state.prevSpeed = input.speed;
  const clampedAccel = clamp(accel, -9, 9);
  const speedSqLift = input.speed * Math.abs(input.speed) * 0.0014;
  const throttlePitch = -(clampedAccel * 0.012 + speedSqLift);

  // Subtle turn heel: turning left (+turnRate) at forward speed leans hull gently outward
  const heelTarget = clamp(-input.speed * input.turnRate * 0.014, -0.095, 0.095);

  // Light secondary chop oscillation so moored/calm boat still feels alive on ripples
  const chopScale = clamp(0.18 + input.waveAmp * 2.2 + input.windSpeed * 0.04, 0.18, 1.2);
  const microPitch = Math.sin(input.elapsed * 1.42) * 0.009 * chopScale;
  const microRoll = Math.cos(input.elapsed * 1.18 + 0.7) * 0.014 * chopScale;

  //Slightly calmer pitch/roll ceiling when player is aboard aiming a rod
  const occupantDamp = input.inBoat ? 0.92 : 1.0;
  const targetPitch = clamp((wavePitch + throttlePitch + microPitch) * occupantDamp, -maxPitch, maxPitch);
  const targetRoll = clamp((waveRoll + heelTarget + microRoll) * occupantDamp, -maxRoll, maxRoll);

  if (!state.initialized) {
    state.heave = targetY;
    state.pitch = targetPitch;
    state.roll = targetRoll;
    state.prevBowY = bowAvg;
    state.initialized = true;
  }

  // Semi-implicit Euler spring integration (wooden hull inertia + gentle overshoot)
  const heaveK = 28.0;
  const heaveC = 6.4;
  const heaveAcc = (targetY - state.heave) * heaveK - state.heaveVel * heaveC;
  state.heaveVel += heaveAcc * dt;
  state.heave += state.heaveVel * dt;

  const pitchK = 22.0;
  const pitchC = 5.5;
  const pitchAcc = (targetPitch - state.pitch) * pitchK - state.pitchVel * pitchC;
  state.pitchVel += pitchAcc * dt;
  state.pitch = clamp(state.pitch + state.pitchVel * dt, -maxPitch * 1.2, maxPitch * 1.2);

  const rollK = 18.0;
  const rollC = 4.6;
  const rollAcc = (targetRoll - state.roll) * rollK - state.rollVel * rollC;
  state.rollVel += rollAcc * dt;
  state.roll = clamp(state.roll + state.rollVel * dt, -maxRoll * 1.2, maxRoll * 1.2);

  // Detect bow slamming into oncoming wave crests
  const bowWaveRiseVel = (bowAvg - state.prevBowY) / dt;
  state.prevBowY = bowAvg;
  const bowVerticalVel = state.heaveVel - state.pitchVel * 1.55;
  const relImpactSpeed = bowWaveRiseVel - bowVerticalVel;

  state.slamCooldown = Math.max(0, state.slamCooldown - dt);
  let slamIntensity = 0;
  const speedImpactFactor = 1 + clamp(Math.abs(input.speed) / 6.0, 0, 1.0) * 0.65;
  const impactThreshold = input.inBoat ? 0.34 : 0.46;
  if (
    state.slamCooldown <= 0 &&
    relImpactSpeed > 0.24 &&
    relImpactSpeed * speedImpactFactor > impactThreshold &&
    (input.waveAmp > 0.095 || Math.abs(input.speed) > 1.35)
  ) {
    slamIntensity = clamp((relImpactSpeed * speedImpactFactor - impactThreshold) * 0.95, 0.18, 1.0);
    state.slamCooldown = 0.52 + (1 - slamIntensity) * 0.35;
  }

  return {
    heave: state.heave,
    pitch: state.pitch,
    roll: state.roll,
    targetY,
    targetPitch,
    targetRoll,
    slamIntensity,
  };
}

/**
 * Pure spray/foam emission planner driven by boat speed, steering heel, wave steepness, and bow slams.
 */
export function computeBoatSprayPlan(
  speed: number,
  turnRate: number,
  waveAmp: number,
  slamIntensity: number,
  inBoat: boolean,
): BoatSprayPlan {
  const absSpeed = Math.abs(speed);
  const moving = inBoat && absSpeed > 0.45;
  const speedNorm = clamp((absSpeed - 0.35) / 5.8, 0, 1.25);
  const chopFactor = clamp(waveAmp / 0.22, 0.35, 1.65);

  const forwardFactor = speed > 0.4 ? speedNorm : speedNorm * 0.3;
  const bowRate = moving ? (10 + 38 * forwardFactor * chopFactor) * (speed > 0.35 ? 1 : 0.2) : 0;
  const sternRate = moving ? 8 + 30 * speedNorm : 0;

  const turnMag = clamp(Math.abs(turnRate), 0, 1.8) * speedNorm;
  // Turning left (+turnRate) pushes starboard (+X) hull into water => stronger starboard chine spray
  const sideStarboardRate = moving ? turnMag * (turnRate > 0 ? 22 : 6) : 0;
  const sidePortRate = moving ? turnMag * (turnRate < 0 ? 22 : 6) : 0;

  const wakeFoamRate = moving ? 3.2 + speedNorm * 8.5 : 0;

  return {
    bowRate,
    sternRate,
    sidePortRate,
    sideStarboardRate,
    wakeFoamRate,
    bowSpeed: 1.15 + forwardFactor * 1.9 * Math.min(1.3, chopFactor),
    sternSpeed: 0.75 + speedNorm * 1.25,
    sideSpeed: 0.95 + turnMag * 1.35,
    slamBurst: slamIntensity > 0.14 ? slamIntensity : 0,
  };
}
