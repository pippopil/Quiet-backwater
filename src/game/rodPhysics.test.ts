import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSegmentBendWeight,
  createRodPhysicsState,
  stepRodPhysics,
} from './rodPhysics';
import type { ActiveFightState } from './types';

function makeFight(weightKg: number, tension: number, fishRunning: boolean, isJumping = false): ActiveFightState {
  return {
    speciesId: 'carp',
    speciesName: 'Сазан',
    weightKg,
    lengthCm: 72,
    trophyRank: weightKg >= 12 ? 'trophy' : 'common',
    distanceM: 18,
    initialDistanceM: 22,
    fishStamina: 60,
    maxStamina: 100,
    lineTension: tension,
    dragSetting: 0.65,
    fishRunTimer: 2,
    fishRunning,
    fishDirection: 0.45,
    slackTimer: 0,
    overTensionTimer: 0,
    status: 'active',
    isJumping,
  };
}

test('rod action profiles bend distinctly per rig and transfer load to butt under heavy fish', () => {
  // Feeder light load concentrates flex sharply in quiver tip
  const feederTipLight = computeSegmentBendWeight('feeder', 4, 0.05);
  const floatTipLight = computeSegmentBendWeight('float', 4, 0.05);
  assert.ok(feederTipLight > floatTipLight * 1.35, 'Feeder light load must concentrate in quiver tip');

  // Heavy load transfers bending downward into the butt section
  const buttLight = computeSegmentBendWeight('spinning', 0, 0.05);
  const buttHeavy = computeSegmentBendWeight('spinning', 0, 0.95);
  assert.ok(buttHeavy > buttLight * 2.2, 'Heavy load must bow lower blank/butt section');
});

test('rod physics whips forward on cast release and oscillates naturally after stopping', () => {
  const state = createRodPhysicsState();
  for (let i = 0; i < 30; i++) {
    stepRodPhysics(state, {
      phase: 'charging',
      rigType: 'spinning',
      castPower: 0.85,
      castAnimT: 0,
      reeling: false,
      fight: null,
      windSpeedMs: 2,
      strikeKick: 0,
      falseStrikeKick: 0,
      elapsed: i * 0.016,
      dt: 0.016,
    });
  }
  assert.ok(state.bend < -0.3, 'Charging must bend rod backward');

  // Transition into casting releases strong forward whip impulse
  stepRodPhysics(state, {
    phase: 'casting',
    rigType: 'spinning',
    castPower: 0.85,
    castAnimT: 0.15,
    reeling: false,
    fight: null,
    windSpeedMs: 2,
    strikeKick: 0,
    falseStrikeKick: 0,
    elapsed: 0.5,
    dt: 0.016,
  });
  assert.ok(state.tipVel > 4, 'Cast release must impart strong positive whip velocity to tip');

  // Transition into waiting triggers damped rebound wobble
  let minTip = 999;
  let maxTip = -999;
  for (let i = 0; i < 24; i++) {
    stepRodPhysics(state, {
      phase: 'waiting',
      rigType: 'spinning',
      castPower: 0.85,
      castAnimT: 1,
      reeling: false,
      fight: null,
      windSpeedMs: 1,
      strikeKick: 0,
      falseStrikeKick: 0,
      elapsed: 0.9 + i * 0.016,
      dt: 0.016,
    });
    minTip = Math.min(minTip, state.tipOsc);
    maxTip = Math.max(maxTip, state.tipOsc);
  }
  assert.ok(maxTip - minTip > 0.08, 'Post-cast settle must exhibit visible rebound oscillation');
});

test('fighting a trophy fish bows the blank deeper and drives stronger tip oscillations than a small fish', () => {
  const smallState = createRodPhysicsState();
  const bigState = createRodPhysicsState();
  const smallFight = makeFight(0.5, 45, false);
  const bigFight = makeFight(18.0, 82, true);

  let smallTipRange = 0;
  let bigTipRange = 0;
  let sMin = 99;
  let sMax = -99;
  let bMin = 99;
  let bMax = -99;

  for (let i = 0; i < 80; i++) {
    const t = i * 0.016;
    stepRodPhysics(smallState, {
      phase: 'fighting',
      rigType: 'float',
      castPower: 0,
      castAnimT: 0,
      reeling: true,
      fight: smallFight,
      windSpeedMs: 2,
      strikeKick: 0,
      falseStrikeKick: 0,
      elapsed: t,
      dt: 0.016,
    });
    stepRodPhysics(bigState, {
      phase: 'fighting',
      rigType: 'float',
      castPower: 0,
      castAnimT: 0,
      reeling: true,
      fight: bigFight,
      windSpeedMs: 2,
      strikeKick: 0,
      falseStrikeKick: 0,
      elapsed: t,
      dt: 0.016,
    });
    if (i > 25) {
      sMin = Math.min(sMin, smallState.tipOsc);
      sMax = Math.max(sMax, smallState.tipOsc);
      bMin = Math.min(bMin, bigState.tipOsc);
      bMax = Math.max(bMax, bigState.tipOsc);
    }
  }
  smallTipRange = sMax - sMin;
  bigTipRange = bMax - bMin;

  assert.ok(bigState.bend > smallState.bend + 0.55, 'Trophy fish must bend blank dramatically deeper');
  assert.ok(bigTipRange > smallTipRange * 2.0, 'Surging trophy fish must shake rod tip far more vigorously');
});

test('feeder bite produces irregular multi-knock tip oscillations', () => {
  const state = createRodPhysicsState();
  const samples: number[] = [];
  for (let i = 0; i < 90; i++) {
    stepRodPhysics(state, {
      phase: 'biting',
      rigType: 'feeder',
      castPower: 0,
      castAnimT: 0,
      reeling: false,
      fight: null,
      windSpeedMs: 1,
      strikeKick: 0,
      falseStrikeKick: 0,
      elapsed: i * 0.016,
      dt: 0.016,
    });
    samples.push(state.tipOsc);
  }
  const range = Math.max(...samples) - Math.min(...samples);
  assert.ok(range > 0.25, `Feeder bite must visibly whip the quiver tip (got range=${range.toFixed(3)})`);
});
