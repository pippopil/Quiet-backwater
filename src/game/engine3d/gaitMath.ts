export interface GaitPose {
  leftHipX: number;
  rightHipX: number;
  leftHipRollZ: number;
  rightHipRollZ: number;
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
 * quick forward swing (~40% of cycle), steadier planted push-off (~60% of cycle).
 */
function asymmetricSwing(phase: number): number {
  const s = Math.sin(phase);
  const s2 = Math.sin(phase * 2);
  return s + 0.14 * s2;
}

/**
 * Evaluates knee flexion for a single leg given its cycle phase (radians).
 * Produces both the subtle shock-absorbing loading flex at heel-strike
 * and the deeper clearance flex during mid-swing.
 */
function humanKneeFlex(phase: number): number {
  const swingPeak = Math.max(0, Math.sin(phase + 0.92));
  const swingFlex = Math.pow(swingPeak, 1.32) * 0.78;
  const loadPeak = Math.max(0, Math.sin(phase - 1.35));
  const loadFlex = Math.pow(loadPeak, 2.2) * 0.18;
  return swingFlex + loadFlex;
}

/**
 * Evaluates ankle dorsiflexion / plantarflexion across a stride:
 * toes lift slightly before heel-strike, foot plants flat, then pushes off with heel raised.
 */
function humanAnklePitch(phase: number): number {
  const pushOff = Math.max(0, Math.sin(phase + 2.35));
  const heelStrikeLift = Math.max(0, Math.sin(phase + 0.35));
  return pushOff * 0.38 - heelStrikeLift * 0.24;
}

/**
 * Computes natural biomechanical joint angles for a relaxed, upright human outdoorsman.
 * Emphasizes relaxed arms slightly abducted away from hips, natural elbow carry,
 * upright spine with gentle breathing, hip-to-shoulder counter-rotation, and zero zombie stiffness.
 */
export function computeHumanGaitPose(
  cycle: number,
  gaitBlend: number,
  elapsed: number,
  turnRate: number,
  strafeSpeed: number,
  rodEquipped: boolean,
): GaitPose {
  const b = Math.max(0, Math.min(1, gaitBlend));
  const idleWeight = 1 - b;

  const pL = cycle;
  const pR = cycle + Math.PI;

  const hipSwingAmp = 0.44 + b * 0.1;
  const leftHipX = asymmetricSwing(pL) * hipSwingAmp * b || 0;
  const rightHipX = asymmetricSwing(pR) * hipSwingAmp * b || 0;

  // Natural relaxed unlocked knees in idle + full human knee flex in stride
  const idleKnee = 0.045 + Math.sin(elapsed * 0.72) * 0.012;
  const leftKneeX = humanKneeFlex(pL) * b + idleKnee * idleWeight;
  const rightKneeX = humanKneeFlex(pR) * b + idleKnee * idleWeight;

  // Heel-strike -> flat -> toe-off ankle articulation
  const leftAnkleX = humanAnklePitch(pL) * b || 0;
  const rightAnkleX = humanAnklePitch(pR) * b || 0;

  // Slight natural stance width & strafing abduction
  const strafeClamp = Math.max(-1, Math.min(1, strafeSpeed / 3.5));
  const leftHipRollZ = -strafeClamp * 0.09 * b - 0.024 * idleWeight;
  const rightHipRollZ = -strafeClamp * 0.09 * b + 0.024 * idleWeight;

  // Double-frequency vertical center-of-mass bounce
  const pelvisBobY = -Math.cos(cycle * 2) * 0.032 * b || 0;
  // Smooth contrapposto weight shift in idle + planted-leg shift in walk
  const pelvisSwayX =
    Math.sin(cycle) * 0.038 * b + Math.sin(elapsed * 0.55) * 0.02 * idleWeight;
  const pelvisRollZ =
    Math.sin(cycle) * 0.046 * b + Math.sin(elapsed * 0.55) * 0.018 * idleWeight;
  const pelvisYawY = Math.sin(cycle) * 0.088 * b;

  // Upright athletic posture (eliminates zombie forward hunch!)
  const breath = Math.sin(elapsed * 1.65) * 0.012;
  const clavicleBreathY = (Math.sin(elapsed * 1.65) * 0.5 + 0.5) * 0.009 * idleWeight + Math.sin(cycle * 2) * 0.005 * b;
  const torsoPitchX = 0.012 + breath * 0.7 + b * 0.072;
  // Clear natural counter-rotation opposing the pelvis twist
  const torsoCounterYawY = -Math.sin(cycle) * 0.165 * b + Math.sin(elapsed * 0.38) * 0.018 * idleWeight;
  const torsoLeanRollZ =
    Math.max(-0.15, Math.min(0.15, -turnRate * 0.065 - strafeClamp * 0.075)) -
    pelvisRollZ * 0.65;

  // Natural 3-axis arm swing & relaxed elbow drape away from thighs
  let leftShoulderX: number;
  let rightShoulderX: number;
  let leftShoulderZ: number;
  let rightShoulderZ: number;
  let leftElbowX: number;
  let rightElbowX: number;
  let leftElbowZ: number;
  let rightElbowZ: number;

  if (rodEquipped) {
    // Natural angler carry: right upper arm rests near ribs, elbow softly tucked holding cork handle
    rightShoulderX = -0.14 + Math.sin(pL) * 0.07 * b + breath * 0.4;
    rightShoulderZ = 0.11 + Math.sin(elapsed * 0.75) * 0.01;
    rightElbowX = -0.78 - Math.max(0, Math.sin(pL)) * 0.1 * b;
    rightElbowZ = -0.16;

    // Left arm hangs relaxed & swings naturally to counterbalance rod while walking
    leftShoulderX = 0.04 + asymmetricSwing(pR) * 0.36 * b + Math.sin(elapsed * 0.68) * 0.025 * idleWeight;
    leftShoulderZ = -0.1 - Math.abs(Math.sin(pR)) * 0.03 * b - breath * 0.3;
    leftElbowX = -0.22 - Math.max(0, -Math.sin(pR)) * 0.38 * b - 0.08 * idleWeight;
    leftElbowZ = 0.08;
  } else {
    // Free-handed natural relaxed stride with genuine opposite arm swing & slight outward drape
    rightShoulderX = 0.03 + asymmetricSwing(pL) * 0.46 * b + breath * 0.45;
    leftShoulderX = 0.03 + asymmetricSwing(pR) * 0.46 * b - breath * 0.45;
    rightShoulderZ = 0.095 + Math.max(0, -asymmetricSwing(pL)) * 0.035 * b + breath * 0.35;
    leftShoulderZ = -0.095 - Math.max(0, -asymmetricSwing(pR)) * 0.035 * b - breath * 0.35;
    rightElbowX = -0.18 - Math.max(0, -asymmetricSwing(pL)) * 0.54 * b - 0.06 * b;
    leftElbowX = -0.18 - Math.max(0, -asymmetricSwing(pR)) * 0.54 * b - 0.06 * b;
    rightElbowZ = -0.05;
    leftElbowZ = 0.05;
  }

  // Calm curious head scanning across the water in idle
  const headIdleYawY =
    (Math.sin(elapsed * 0.42) * 0.11 + Math.sin(elapsed * 0.17) * 0.06) * idleWeight;
  const headIdlePitchX = -0.02 + Math.sin(elapsed * 0.53) * 0.022;

  return {
    leftHipX,
    rightHipX,
    leftHipRollZ,
    rightHipRollZ,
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
