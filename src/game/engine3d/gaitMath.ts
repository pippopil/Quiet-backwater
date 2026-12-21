export interface GaitPose {
  leftHipX: number;
  rightHipX: number;
  leftHipRollZ: number;
  rightHipRollZ: number;
  leftFootYawY: number;
  rightFootYawY: number;
  leftKneeX: number;
  rightKneeX: number;
  leftAnkleX: number;
  rightAnkleX: number;
  pelvisBobY: number;
  pelvisSwayX: number;
  pelvisRollZ: number;
  pelvisYawY: number;
  torsoPitchX: number;
  torsoCounterYawY: number;
  torsoLeanRollZ: number;
  leftShoulderX: number;
  rightShoulderX: number;
  leftShoulderY: number;
  rightShoulderY: number;
  leftShoulderZ: number;
  rightShoulderZ: number;
  leftElbowX: number;
  rightElbowX: number;
  leftElbowZ: number;
  rightElbowZ: number;
  clavicleBreathY: number;
  headIdleYawY: number;
  headIdlePitchX: number;
}

/**
 * Smooth asymmetric human gait phase curve:
 * quick forward swing (~40% of cycle), steadier planted push-off (~60% of cycle),
 * with subtle cubic shaping so motion never looks like a flat metronome sine.
 */
function asymmetricSwing(phase: number): number {
  const s = Math.sin(phase);
  const s2 = Math.sin(phase * 2);
  const s3 = Math.sin(phase * 3);
  return s + 0.16 * s2 + 0.03 * s3;
}

/**
 * Evaluates knee flexion for a single leg given its cycle phase (radians).
 * Produces both the subtle shock-absorbing loading flex at heel-strike
 * and the deeper clearance flex during mid-swing.
 */
function humanKneeFlex(phase: number): number {
  const swingPeak = Math.max(0, Math.sin(phase + 0.9));
  const swingFlex = Math.pow(swingPeak, 1.38) * 0.82;
  const loadPeak = Math.max(0, Math.sin(phase - 1.32));
  const loadFlex = Math.pow(loadPeak, 2.3) * 0.2;
  return swingFlex + loadFlex;
}

/**
 * Evaluates ankle dorsiflexion / plantarflexion across a stride:
 * toes lift slightly before heel-strike, foot plants flat, then pushes off with heel raised.
 */
function humanAnklePitch(phase: number): number {
  const pushOff = Math.max(0, Math.sin(phase + 2.32));
  const heelStrikeLift = Math.max(0, Math.sin(phase + 0.36));
  return Math.pow(pushOff, 1.15) * 0.42 - heelStrikeLift * 0.26;
}

/**
 * Smooth multi-harmonic drift that avoids obvious mechanical looping in idle.
 */
function organicDrift(t: number, f1: number, f2: number, f3: number, phaseOffset = 0): number {
  return (
    Math.sin(t * f1 + phaseOffset) * 0.56 +
    Math.sin(t * f2 + phaseOffset * 1.7 + 1.3) * 0.29 +
    Math.sin(t * f3 + phaseOffset * 2.3 + 3.1) * 0.15
  );
}

/**
 * Softly shapes a periodic glance wave into lingering pauses & smooth saccadic turns.
 */
function gazeCurve(t: number, freq: number, phase: number): number {
  const raw = Math.sin(t * freq + phase);
  return Math.sign(raw) * Math.pow(Math.abs(raw), 0.72);
}

/**
 * Computes organic, phase-lagged biomechanical joint angles for a relaxed, realistic human angler.
 * Features pelvis-to-torso spiral phase lag, forearm pendulum lag, contrapposto hip/knee balance,
 * natural outward toe angles, humeral Y rotation, acceleration lean, and non-repeating idle shifts.
 */
export function computeHumanGaitPose(
  cycle: number,
  gaitBlend: number,
  elapsed: number,
  turnRate: number,
  strafeSpeed: number,
  rodEquipped: boolean,
  accelNorm = 0,
): GaitPose {
  const b = Math.max(0, Math.min(1, gaitBlend));
  const idleWeight = 1 - b;

  const pL = cycle;
  const pR = cycle + Math.PI;

  const hipSwingAmp = 0.45 + b * 0.11;
  const leftHipX = asymmetricSwing(pL) * hipSwingAmp * b || 0;
  const rightHipX = asymmetricSwing(pR) * hipSwingAmp * b || 0;

  // Classic human contrapposto weight shift (non-repeating multi-harmonic!)
  const weightShift = organicDrift(elapsed, 0.41, 0.89, 0.19, 0.4); // -1..1 (right > 0, left < 0)
  const leftUnload = Math.max(0, weightShift) * idleWeight;
  const rightUnload = Math.max(0, -weightShift) * idleWeight;

  // Natural relaxed unlocked knees in idle (unloaded leg bends slightly more!) + full human flex in stride
  const idleKneeBase = 0.042 + organicDrift(elapsed, 0.62, 1.31, 0.27, 2.0) * 0.008;
  const leftKneeX = humanKneeFlex(pL) * b + (idleKneeBase + leftUnload * 0.038) * idleWeight;
  const rightKneeX = humanKneeFlex(pR) * b + (idleKneeBase + rightUnload * 0.038) * idleWeight;

  // Heel-strike -> flat -> toe-off ankle articulation
  const leftAnkleX = humanAnklePitch(pL) * b - leftUnload * 0.025 * idleWeight;
  const rightAnkleX = humanAnklePitch(pR) * b - rightUnload * 0.025 * idleWeight;

  // Slight natural stance width & outward foot splay (never straight rail tracks!)
  const strafeClamp = Math.max(-1, Math.min(1, strafeSpeed / 3.5));
  const leftHipRollZ = -strafeClamp * 0.095 * b - (0.028 + leftUnload * 0.016) * idleWeight;
  const rightHipRollZ = -strafeClamp * 0.095 * b + (0.028 + rightUnload * 0.016) * idleWeight;

  // Natural outward toe-out angle (~6–8 deg) + subtle turn pivot yaw
  const leftFootYawY = -0.11 + Math.sin(pL) * 0.032 * b - turnRate * 0.045;
  const rightFootYawY = 0.11 + Math.sin(pR) * 0.032 * b - turnRate * 0.045;

  // Double-frequency vertical center-of-mass bounce + subtle hip drop on unloaded side
  const pelvisBobY =
    -Math.cos(cycle * 2) * 0.034 * b - Math.abs(weightShift) * 0.006 * idleWeight || 0;
  // Smooth lateral weight shift over the supporting foot
  const pelvisSwayX =
    Math.sin(cycle) * 0.042 * b + weightShift * 0.032 * idleWeight;
  const pelvisRollZ =
    Math.sin(cycle + 0.18) * 0.05 * b + weightShift * 0.028 * idleWeight;
  const pelvisYawY = Math.sin(cycle) * 0.098 * b + organicDrift(elapsed, 0.24, 0.57, 0.13) * 0.025 * idleWeight;

  // Upright athletic posture with breathing & acceleration/deceleration drive lean
  const breath = Math.sin(elapsed * 1.55) * 0.01 + Math.sin(elapsed * 3.1) * 0.002;
  const clavicleBreathY =
    (Math.sin(elapsed * 1.55) * 0.5 + 0.5) * 0.01 * idleWeight + Math.sin(cycle * 2 - 0.3) * 0.006 * b;
  const accelLean = Math.max(-0.08, Math.min(0.11, accelNorm * 0.09));
  const torsoPitchX =
    0.014 + breath * 0.72 + b * 0.068 + accelLean + organicDrift(elapsed, 0.31, 0.73, 0.17, 1.2) * 0.012 * idleWeight;

  // Spine counter-rotation LAGS pelvis by ~0.28 rad for realistic S-wave motion (still opposes mid-stride!)
  const torsoCounterYawY =
    -Math.sin(cycle - 0.28) * 0.175 * b + organicDrift(elapsed, 0.29, 0.63, 0.15, 0.8) * 0.032 * idleWeight;

  // Counter-tilt torso opposite pelvis roll so shoulders balance naturally over hips
  const torsoLeanRollZ =
    Math.max(-0.16, Math.min(0.16, -turnRate * 0.072 - strafeClamp * 0.082)) -
    pelvisRollZ * 0.68;

  // Natural 3-axis arm swing with humeral Y rotation & forearm pendulum lag!
  let leftShoulderX: number;
  let rightShoulderX: number;
  let leftShoulderY: number;
  let rightShoulderY: number;
  let leftShoulderZ: number;
  let rightShoulderZ: number;
  let leftElbowX: number;
  let rightElbowX: number;
  let leftElbowZ: number;
  let rightElbowZ: number;

  if (rodEquipped) {
    // Right arm carries rod with gentle breathing/walk shock absorption & slight wrist micro-shift
    rightShoulderX = -0.14 + Math.sin(pL - 0.2) * 0.065 * b + breath * 0.5;
    rightShoulderY = 0.06 + Math.sin(pL - 0.35) * 0.035 * b;
    rightShoulderZ = 0.11 + organicDrift(elapsed, 0.52, 1.13, 0.23, 0.5) * 0.015;
    rightElbowX = -0.78 - Math.max(0, Math.sin(pL - 0.42)) * 0.11 * b + Math.sin(elapsed * 1.15) * 0.018;
    rightElbowZ = -0.16;

    // Left arm swings naturally across body curve with delayed forearm whip
    const lSwing = asymmetricSwing(pR - 0.14);
    const lElbowLag = Math.max(0, -Math.sin(pR - 0.48));
    leftShoulderX = 0.03 + lSwing * 0.52 * b + organicDrift(elapsed, 0.46, 0.93, 0.21, 1.7) * 0.032 * idleWeight;
    leftShoulderY = lSwing * 0.14 * b - 0.05 * idleWeight;
    leftShoulderZ = -0.105 - Math.abs(Math.sin(pR - 0.2)) * 0.035 * b - breath * 0.35 - leftUnload * 0.02;
    leftElbowX = -0.2 - lElbowLag * 0.42 * b - (0.09 + leftUnload * 0.04) * idleWeight;
    leftElbowZ = 0.085;
  } else {
    // Free-handed natural relaxed stride: arms hang loose at sides in idle and swing freely on walk
    // (gentle elbow bend on forward swing, straighter on backswing — never locked like holding a rod!)
    const rSwing = asymmetricSwing(pL - 0.12);
    const lSwing = asymmetricSwing(pR - 0.12);
    const rForwardBend = Math.max(0, Math.sin(pL - 0.35));
    const lForwardBend = Math.max(0, Math.sin(pR - 0.35));

    rightShoulderX =
      0.01 +
      rSwing * 0.44 * b +
      breath * 0.32 +
      organicDrift(elapsed, 0.37, 0.81, 0.19, 0.2) * 0.018 * idleWeight;
    leftShoulderX =
      0.01 +
      lSwing * 0.44 * b -
      breath * 0.32 +
      organicDrift(elapsed, 0.43, 0.77, 0.22, 1.9) * 0.018 * idleWeight;
    rightShoulderY = rSwing * 0.11 * b + 0.025 * idleWeight;
    leftShoulderY = -lSwing * 0.11 * b - 0.025 * idleWeight;
    rightShoulderZ = 0.115 + Math.max(0, -rSwing) * 0.032 * b + breath * 0.25 + rightUnload * 0.018;
    leftShoulderZ = -0.115 - Math.max(0, -lSwing) * 0.032 * b - breath * 0.25 - leftUnload * 0.018;
    rightElbowX = -0.09 - rForwardBend * 0.26 * b - 0.04 * b;
    leftElbowX = -0.09 - lForwardBend * 0.26 * b - 0.04 * b;
    rightElbowZ = -0.045;
    leftElbowZ = 0.045;
  }

  // Organic lingering head glances across water & occasional downward glance at bobber/rod
  const headIdleYawY =
    (gazeCurve(elapsed, 0.34, 0.2) * 0.15 + gazeCurve(elapsed, 0.13, 1.8) * 0.09) * idleWeight;
  const headIdlePitchX =
    -0.015 + gazeCurve(elapsed, 0.26, 0.9) * 0.04 + Math.sin(elapsed * 0.71) * 0.015;

  return {
    leftHipX,
    rightHipX,
    leftHipRollZ,
    rightHipRollZ,
    leftFootYawY,
    rightFootYawY,
    leftKneeX,
    rightKneeX,
    leftAnkleX,
    rightAnkleX,
    pelvisBobY,
    pelvisSwayX,
    pelvisRollZ,
    pelvisYawY,
    torsoPitchX,
    torsoCounterYawY,
    torsoLeanRollZ,
    leftShoulderX,
    rightShoulderX,
    leftShoulderY,
    rightShoulderY,
    leftShoulderZ,
    rightShoulderZ,
    leftElbowX,
    rightElbowX,
    leftElbowZ,
    rightElbowZ,
    clavicleBreathY,
    headIdleYawY,
    headIdlePitchX,
  };
}
