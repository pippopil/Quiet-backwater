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
  leftElbowX: number;
  rightElbowX: number;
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
  // Primary swing peak occurs as leg lifts forward (sin(phase + 0.85) > 0)
  const swingPeak = Math.max(0, Math.sin(phase + 0.92));
  const swingFlex = Math.pow(swingPeak, 1.35) * 0.72;
  // Subtle loading absorption bend right after heel-strike (around phase ≈ PI/2)
  const loadPeak = Math.max(0, Math.sin(phase - 1.35));
  const loadFlex = Math.pow(loadPeak, 2.2) * 0.16;
  return swingFlex + loadFlex;
}

/**
 * Evaluates ankle dorsiflexion / plantarflexion across a stride:
 * toes lift slightly before heel-strike, foot plants flat, then pushes off with heel raised.
 */
function humanAnklePitch(phase: number): number {
  const pushOff = Math.max(0, Math.sin(phase + 2.35));
  const heelStrikeLift = Math.max(0, Math.sin(phase + 0.35));
  return pushOff * 0.34 - heelStrikeLift * 0.22;
}

/**
 * Computes natural biomechanical joint angles for a human walker / idle fisher.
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

  const hipSwingAmp = 0.42 + b * 0.08;
  const leftHipX = asymmetricSwing(pL) * hipSwingAmp * b || 0;
  const rightHipX = asymmetricSwing(pR) * hipSwingAmp * b || 0;

  // Natural knee flex during swing + very slight relaxed unlocked knee in idle
  const idleKnee = 0.055 + Math.sin(elapsed * 0.8) * 0.015;
  const leftKneeX = humanKneeFlex(pL) * b + idleKnee * idleWeight;
  const rightKneeX = humanKneeFlex(pR) * b + idleKnee * idleWeight;

  // Ankle roll prevents robotic stiff flat-footed sliding
  const leftAnkleX = humanAnklePitch(pL) * b || 0;
  const rightAnkleX = humanAnklePitch(pR) * b || 0;

  // Subtle lateral abduction when strafing
  const strafeClamp = Math.max(-1, Math.min(1, strafeSpeed / 3.5));
  const leftHipRollZ = -strafeClamp * 0.08 * b - 0.018 * idleWeight;
  const rightHipRollZ = -strafeClamp * 0.08 * b + 0.018 * idleWeight;

  // Double-frequency vertical center-of-mass bounce (lowest on double-support, highest mid-stance)
  const pelvisBobY = -Math.cos(cycle * 2) * 0.028 * b || 0;
  // Lateral weight shift toward planted leg + organic idle hip shift
  const pelvisSwayX =
    Math.sin(cycle) * 0.036 * b + Math.sin(elapsed * 0.62) * 0.022 * idleWeight;
  // Slight pelvic roll dropping slightly on the swinging-leg side (Trendelenburg gait)
  const pelvisRollZ =
    Math.sin(cycle) * 0.042 * b + Math.sin(elapsed * 0.62) * 0.016 * idleWeight;
  const pelvisYawY = Math.sin(cycle) * 0.075 * b;

  // Subtle breathing + gentle forward lean proportional to walking velocity
  const breath = Math.sin(elapsed * 1.85) * 0.016;
  const torsoPitchX = 0.032 + breath + b * 0.095;
  // Shoulder counter-rotation opposing the pelvis twist (hallmark of natural human walk)
  const torsoCounterYawY = -Math.sin(cycle) * 0.145 * b + Math.sin(elapsed * 0.45) * 0.02 * idleWeight;
  const torsoLeanRollZ =
    Math.max(-0.14, Math.min(0.14, -turnRate * 0.055 - strafeClamp * 0.07)) -
    pelvisRollZ * 0.7;

  // Natural opposite arm swing with real elbow flexion!
  let leftShoulderX: number;
  let rightShoulderX: number;
  let leftElbowX: number;
  let rightElbowX: number;

  if (rodEquipped) {
    // Carrying rod in right hand: right arm stays gently steadied, left arm balances naturally
    rightShoulderX = -0.18 + Math.sin(pL) * 0.08 * b;
    rightElbowX = -0.95 - Math.max(0, Math.sin(pL)) * 0.12 * b;
    leftShoulderX = 0.08 + asymmetricSwing(pR) * 0.34 * b;
    leftElbowX = -0.26 - Math.max(0, -Math.sin(pR)) * 0.38 * b - 0.14 * idleWeight;
  } else {
    // Free-handed natural relaxed stride: arms hang much straighter at sides and bend forward on swing!
    rightShoulderX = 0.05 + asymmetricSwing(pL) * 0.44 * b + breath * 0.5;
    leftShoulderX = 0.05 + asymmetricSwing(pR) * 0.44 * b - breath * 0.5;
    // Elbows flex more on the forward arm swing and relax closer to straight on back-swing
    rightElbowX = -0.16 - Math.max(0, -asymmetricSwing(pL)) * 0.52 * b - 0.08 * b;
    leftElbowX = -0.16 - Math.max(0, -asymmetricSwing(pR)) * 0.52 * b - 0.08 * b;
  }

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
    leftElbowX,
    rightElbowX,
  };
}
