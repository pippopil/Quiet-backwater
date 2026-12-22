import type { ActiveFightState, FishingPhase, RigType } from './types';

export interface RodActionProfile {
  /** Base deflection weights across [butt, lowerMid, mid, upperMid, tip] under light load. */
  lightWeights: readonly [number, number, number, number, number];
  /** Deflection weights when heavily loaded (trophy fish transfers load toward the butt). */
  heavyWeights: readonly [number, number, number, number, number];
  /** Main blank spring stiffness (higher = crisper graphite recovery). */
  blankStiffness: number;
  /** Main blank damping ratio (< 1.0 gives natural spring rebound after cast/strike). */
  blankDamping: number;
  /** Independent quiver-tip spring stiffness. */
  tipStiffness: number;
  /** Independent quiver-tip damping. */
  tipDamping: number;
  /** Multiplier for how strongly fish head-shakes / bites whip the tip segment. */
  tipSensitivity: number;
  /** Lateral inertia stiffness. */
  sideStiffness: number;
  sideDamping: number;
}

export const ROD_ACTION_PROFILES: Record<RigType, RodActionProfile> = {
  feeder: {
    lightWeights: [0.03, 0.08, 0.14, 0.25, 0.58],
    heavyWeights: [0.11, 0.18, 0.24, 0.28, 0.36],
    blankStiffness: 110,
    blankDamping: 11.5,
    tipStiffness: 420,
    tipDamping: 13.0,
    tipSensitivity: 1.45,
    sideStiffness: 120,
    sideDamping: 13.5,
  },
  spinning: {
    lightWeights: [0.04, 0.10, 0.18, 0.31, 0.46],
    heavyWeights: [0.13, 0.20, 0.25, 0.27, 0.33],
    blankStiffness: 155,
    blankDamping: 12.2,
    tipStiffness: 360,
    tipDamping: 12.5,
    tipSensitivity: 1.25,
    sideStiffness: 145,
    sideDamping: 14.0,
  },
  float: {
    lightWeights: [0.07, 0.15, 0.24, 0.30, 0.36],
    heavyWeights: [0.16, 0.22, 0.25, 0.25, 0.28],
    blankStiffness: 92,
    blankDamping: 10.2,
    tipStiffness: 245,
    tipDamping: 10.8,
    tipSensitivity: 1.05,
    sideStiffness: 95,
    sideDamping: 11.5,
  },
  ice: {
    lightWeights: [0.03, 0.07, 0.14, 0.26, 0.52],
    heavyWeights: [0.09, 0.15, 0.21, 0.28, 0.38],
    blankStiffness: 195,
    blankDamping: 14.8,
    tipStiffness: 460,
    tipDamping: 15.2,
    tipSensitivity: 1.35,
    sideStiffness: 170,
    sideDamping: 15.5,
  },
};

export interface RodPhysicsState {
  bend: number;
  bendVel: number;
  tipOsc: number;
  tipVel: number;
  side: number;
  sideVel: number;
  tipSide: number;
  tipSideVel: number;
  prevPhase: FishingPhase;
  prevJumping: boolean;
  prevRunning: boolean;
  lastCastPower: number;
}

export interface RodPhysicsInput {
  phase: FishingPhase;
  rigType: RigType;
  castPower: number;
  castAnimT: number;
  reeling: boolean;
  fight: ActiveFightState | null;
  windSpeedMs: number;
  strikeKick: number;
  falseStrikeKick: number;
  elapsed: number;
  dt: number;
}

export function createRodPhysicsState(): RodPhysicsState {
  return {
    bend: 0.06,
    bendVel: 0,
    tipOsc: 0,
    tipVel: 0,
    side: 0,
    sideVel: 0,
    tipSide: 0,
    tipSideVel: 0,
    prevPhase: 'idle',
    prevJumping: false,
    prevRunning: false,
    lastCastPower: 0,
  };
}

/**
 * Computes normalized bending weights across the 5 rod segments, smoothly shifting
 * load from the flexible tip into the butt/mid sections as load increases.
 */
export function computeSegmentBendWeight(
  rigType: RigType,
  segmentIndex: number,
  loadNorm: number,
): number {
  const p = ROD_ACTION_PROFILES[rigType] ?? ROD_ACTION_PROFILES.float;
  const idx = Math.max(0, Math.min(4, segmentIndex));
  const t = Math.max(0, Math.min(1, loadNorm));
  return p.lightWeights[idx] + (p.heavyWeights[idx] - p.lightWeights[idx]) * t;
}

/**
 * Multi-harmonic organic pulse simulating real fish knocks (double-tap, brief pause, shiver)
 * instead of a sterile constant sine wave.
 */
function biteWaveFeeder(t: number): number {
  const cycle = (t * 0.92) % 1;
  const firstKnock = Math.exp(-Math.pow((cycle - 0.14) * 14, 2)) * 1.0;
  const secondKnock = Math.exp(-Math.pow((cycle - 0.34) * 16, 2)) * 1.25;
  const tremble = Math.sin(t * 27.3) * 0.42 + Math.sin(t * 41.7 + 0.9) * 0.24;
  return firstKnock * 0.42 + secondKnock * 0.48 + tremble * (0.28 + 0.55 * secondKnock);
}

function biteWaveSpinning(t: number): number {
  const slam = Math.exp(-Math.pow(((t * 1.35) % 1 - 0.12) * 12, 2));
  const thrash = Math.sin(t * 33.1) * 0.55 + Math.sin(t * 49.4 + 1.4) * 0.32;
  return 0.28 + slam * 0.58 + thrash * 0.45;
}

function biteWaveFloat(t: number): number {
  const dip = Math.exp(-Math.pow(((t * 0.72) % 1 - 0.25) * 9, 2));
  return 0.12 + dip * 0.42 + Math.sin(t * 14.5) * 0.14 + Math.sin(t * 23.2 + 0.5) * 0.08;
}

/**
 * Advances the coupled 2-mode damped harmonic rod & tip physics solver in place (zero GC).
 * Substepped semi-implicit Euler stays rock-solid even at low frame rates.
 */
export function stepRodPhysics(
  state: RodPhysicsState,
  input: RodPhysicsInput,
): RodPhysicsState {
  const profile = ROD_ACTION_PROFILES[input.rigType] ?? ROD_ACTION_PROFILES.float;
  const totalDt = Math.max(0, Math.min(0.08, input.dt));
  const t = input.elapsed;

  // Detect discrete physical impulse events (cast release, bite strike, fish jump, surge start)
  if (input.phase === 'charging') {
    state.lastCastPower = Math.max(0.15, Math.min(1, input.castPower));
  }
  if (state.prevPhase === 'charging' && input.phase === 'casting') {
    // Explosive cast whip release: blank whips forward past neutral then rebounds
    const pwr = Math.max(0.25, state.lastCastPower);
    state.bendVel += 7.2 * pwr;
    state.tipVel += 12.5 * pwr;
  } else if (state.prevPhase === 'casting' && input.phase === 'waiting') {
    // Rebound wobble («отыгрыш бланка») right after the lure shoots out
    const pwr = Math.max(0.25, state.lastCastPower);
    state.tipVel -= 5.8 * pwr;
    state.bendVel -= 2.1 * pwr;
  }
  if (state.prevPhase !== 'biting' && input.phase === 'biting') {
    const kick = input.rigType === 'spinning' ? 6.4 : input.rigType === 'feeder' ? 4.8 : 2.9;
    state.tipVel += kick;
    state.tipSideVel += (Math.sin(t * 17.3) >= 0 ? 1 : -1) * kick * 0.45;
  }

  const fight = input.phase === 'fighting' ? input.fight : null;
  const isJumping = Boolean(fight?.isJumping);
  const isRunning = Boolean(fight?.fishRunning);
  if (fight) {
    // Fish jump unloads the blank momentarily then slams it back down on splash
    if (!state.prevJumping && isJumping) {
      state.bendVel -= 3.8;
      state.tipVel -= 6.5;
    } else if (state.prevJumping && !isJumping) {
      state.bendVel += 5.4;
      state.tipVel += 9.2;
    }
    if (!state.prevRunning && isRunning) {
      const weightBoost = Math.min(1.4, 0.55 + Math.log10(Math.max(0.2, fight.weightKg) + 1) * 0.65);
      state.bendVel += 3.2 * weightBoost;
      state.tipVel += 5.8 * weightBoost;
    }
  }

  state.prevPhase = input.phase;
  state.prevJumping = isJumping;
  state.prevRunning = isRunning;

  // Compute physical equilibrium targets for blank bend, tip whip, and lateral pull
  let targetBend = 0.06;
  let targetTip = 0;
  let targetSide = 0;
  let targetTipSide = 0;

  const windNorm = Math.min(1.0, Math.max(0, input.windSpeedMs / 10));
  const windQuiver =
    windNorm * (Math.sin(t * 3.1) * 0.018 + Math.sin(t * 7.4 + 0.8) * 0.01);

  if (input.phase === 'charging') {
    const pwr = Math.max(0, Math.min(1, input.castPower));
    // Deep backward load with subtle muscular tension ripple near full charge
    targetBend = -pwr * 0.44 - Math.pow(pwr, 2) * 0.14;
    targetTip = -pwr * 0.12 + (pwr > 0.7 ? Math.sin(t * 16.2) * 0.016 * (pwr - 0.6) : 0);
  } else if (input.phase === 'casting') {
    const c = Math.max(0, Math.min(1, input.castAnimT));
    // Realistic whip arc: heavy load at start (0..0.32), snap through forward (0.35..0.68), rebound settle (0.7..1)
    const whipCurve =
      c < 0.35
        ? -0.35 + (c / 0.35) * 0.75
        : c < 0.68
          ? 0.40 - ((c - 0.35) / 0.33) * 0.62
          : -0.22 + ((c - 0.68) / 0.32) * 0.32;
    targetBend = whipCurve * (0.6 + state.lastCastPower * 0.55);
    targetTip = Math.sin(c * Math.PI * 2.4) * 0.24 * (1 - c * 0.5) * (0.55 + state.lastCastPower * 0.5);
  } else if (input.phase === 'waiting') {
    targetBend = (input.rigType === 'feeder' ? 0.19 : 0.085) + windQuiver * 0.6;
    targetTip = windQuiver * profile.tipSensitivity;
    if (input.reeling) {
      // Subtle rhythmic retrieve vibration from lure wobbling / jig lifting
      targetBend += input.rigType === 'spinning' ? 0.095 : 0.045;
      targetTip += Math.sin(t * 18.5) * 0.038 * profile.tipSensitivity;
      targetSide += Math.sin(t * 9.2) * 0.018;
    }
  } else if (input.phase === 'biting') {
    if (input.rigType === 'feeder') {
      const w = biteWaveFeeder(t);
      targetBend = 0.28 + w * 0.28;
      targetTip = w * 0.26 * profile.tipSensitivity;
      targetTipSide = Math.sin(t * 24.4) * 0.18 + Math.sin(t * 37.1) * 0.09;
      targetSide = Math.sin(t * 10.6) * 0.09;
    } else if (input.rigType === 'spinning') {
      const w = biteWaveSpinning(t);
      targetBend = 0.34 + w * 0.36;
      targetTip = w * 0.28 * profile.tipSensitivity;
      targetTipSide = Math.sin(t * 29.8) * 0.22;
      targetSide = Math.sin(t * 13.4) * 0.12;
    } else {
      const w = biteWaveFloat(t);
      targetBend = 0.18 + w * 0.24;
      targetTip = w * 0.16 * profile.tipSensitivity;
      targetTipSide = Math.sin(t * 15.2) * 0.08;
    }
  } else if (input.phase === 'fighting' && fight) {
    const tensionNorm = Math.max(0, Math.min(1, fight.lineTension / 100));
    const weightNorm = Math.max(0.15, Math.min(1.0, Math.log10(Math.max(0.2, fight.weightKg) + 1) / Math.log10(30)));
    // Heavy trophy fish bows the blank far deeper into a dramatic parabolic arc
    const runBonus = fight.fishRunning ? 0.24 + weightNorm * 0.16 : 0;
    const jumpUnload = fight.isJumping ? -0.28 : 0;
    const overloadPulse =
      fight.overloadWarning === 'overloaded'
        ? Math.sin(t * 26.5) * 0.065
        : fight.overloadWarning === 'near_limit'
          ? Math.sin(t * 19.0) * 0.032
          : 0;

    targetBend = Math.max(
      0.18,
      0.26 + tensionNorm * 0.92 + weightNorm * 0.42 + runBonus + jumpUnload + overloadPulse,
    );

    // Distinct fish tail-beat & head-shake tip oscillation («тряска головой»)
    const shakeFreq = fight.fishRunning ? 16.5 + (1 - weightNorm) * 14 : 9.5 + (1 - weightNorm) * 8;
    const tailBeat =
      Math.sin(t * shakeFreq) * 0.55 +
      Math.sin(t * (shakeFreq * 1.63) + 1.1) * 0.30 +
      Math.sin(t * (shakeFreq * 0.47) + 2.2) * 0.25;
    const shakeAmp =
      (fight.fishRunning ? 0.16 : 0.065) *
      (0.55 + tensionNorm * 0.65) *
      (0.65 + weightNorm * 0.65) *
      profile.tipSensitivity;
    targetTip = tailBeat * shakeAmp;

    // Fish directional sweep + rapid lateral head-shake at the tip
    targetSide = fight.fishDirection * (0.55 + tensionNorm * 0.42 + weightNorm * 0.22);
    targetTipSide =
      (Math.sin(t * (shakeFreq * 0.85) + 0.7) * 0.65 + Math.sin(t * (shakeFreq * 1.9)) * 0.35) *
      shakeAmp *
      0.85;
  }

  // External strike / false hookset whip kicks
  targetBend += input.strikeKick * 0.44 + input.falseStrikeKick * 0.22;
  targetTip += input.strikeKick * 0.34 - input.falseStrikeKick * 0.28;
  targetTipSide += input.strikeKick * Math.sin(t * 42) * 0.26;

  // Substepped semi-implicit Euler integration for crisp high-frequency tip oscillations
  const steps = totalDt > 0.018 ? Math.min(5, Math.ceil(totalDt / 0.014)) : 1;
  const h = steps > 0 ? totalDt / steps : 0;

  for (let s = 0; s < steps; s++) {
    const bendAcc = (targetBend - state.bend) * profile.blankStiffness - state.bendVel * profile.blankDamping;
    state.bendVel += bendAcc * h;
    state.bend += state.bendVel * h;

    const tipAcc = (targetTip - state.tipOsc) * profile.tipStiffness - state.tipVel * profile.tipDamping;
    state.tipVel += tipAcc * h;
    state.tipOsc += state.tipVel * h;

    const sideAcc = (targetSide - state.side) * profile.sideStiffness - state.sideVel * profile.sideDamping;
    state.sideVel += sideAcc * h;
    state.side += state.sideVel * h;

    const tipSideAcc =
      (targetTipSide - state.tipSide) * (profile.tipStiffness * 0.88) -
      state.tipSideVel * (profile.tipDamping * 0.92);
    state.tipSideVel += tipSideAcc * h;
    state.tipSide += state.tipSideVel * h;
  }

  // Clamp extremes so rod geometry never folds unnaturally onto itself
  state.bend = Math.max(-0.85, Math.min(1.95, state.bend));
  state.tipOsc = Math.max(-0.62, Math.min(0.68, state.tipOsc));
  state.side = Math.max(-1.25, Math.min(1.25, state.side));
  state.tipSide = Math.max(-0.55, Math.min(0.55, state.tipSide));

  return state;
}
