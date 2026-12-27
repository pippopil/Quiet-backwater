import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBoatSprayPlan,
  createBoatSpringState,
  resetBoatSpringState,
  stepBoatWavePhysics,
  type BoatWaveSamples,
} from './engine3d/boatPhysics';

function flatSamples(y = 0): BoatWaveSamples {
  return {
    centerY: y,
    bowY: y,
    sternY: y,
    bowPortY: y,
    bowStarboardY: y,
    sternPortY: y,
    sternStarboardY: y,
  };
}

test('boat spring buoyancy settles smoothly onto wave height without NaN', () => {
  const state = createBoatSpringState(0);
  const samples = flatSamples(0.22);
  let out = stepBoatWavePhysics(state, samples, {
    dt: 0.016,
    elapsed: 0.5,
    speed: 0,
    turnRate: 0,
    waveAmp: 0.12,
    windSpeed: 3,
    inBoat: true,
  });

  for (let i = 0; i < 120; i++) {
    out = stepBoatWavePhysics(state, samples, {
      dt: 0.016,
      elapsed: 0.5 + i * 0.016,
      speed: 0,
      turnRate: 0,
      waveAmp: 0.12,
      windSpeed: 3,
      inBoat: true,
    });
  }

  assert.ok(Number.isFinite(out.heave));
  assert.ok(Number.isFinite(out.pitch));
  assert.ok(Number.isFinite(out.roll));
  assert.ok(out.heave > 0.22, 'hull keeps buoyant freeboard above mean water level');
  assert.ok(Math.abs(out.heave - out.targetY) < 0.03);
});

test('forward acceleration lifts bow while braking dips bow', () => {
  const accelState = createBoatSpringState(0);
  resetBoatSpringState(accelState, 0.02);
  const samples = flatSamples(0);

  // Step once at zero speed so initialized = true
  stepBoatWavePhysics(accelState, samples, {
    dt: 0.02,
    elapsed: 0,
    speed: 0,
    turnRate: 0,
    waveAmp: 0.04,
    windSpeed: 1,
    inBoat: true,
  });
  const accelOut = stepBoatWavePhysics(accelState, samples, {
    dt: 0.02,
    elapsed: 0.02,
    speed: 2.5,
    turnRate: 0,
    waveAmp: 0.04,
    windSpeed: 1,
    inBoat: true,
  });

  // Positive +Z bow lifts when rotation.x is negative
  assert.ok(accelOut.targetPitch < -0.02, `expected bow lift targetPitch < -0.02, got ${accelOut.targetPitch}`);

  const brakeState = createBoatSpringState(0);
  stepBoatWavePhysics(brakeState, samples, {
    dt: 0.02,
    elapsed: 0,
    speed: 5.5,
    turnRate: 0,
    waveAmp: 0.04,
    windSpeed: 1,
    inBoat: true,
  });
  const brakeOut = stepBoatWavePhysics(brakeState, samples, {
    dt: 0.02,
    elapsed: 0.02,
    speed: 2.0,
    turnRate: 0,
    waveAmp: 0.04,
    windSpeed: 1,
    inBoat: true,
  });
  assert.ok(brakeOut.targetPitch > accelOut.targetPitch, 'braking pitches bow downward relative to accelerating');
});

test('turning at speed heels the hull outward and boosts outer chine spray', () => {
  const state = createBoatSpringState(0);
  const samples = flatSamples(0);
  const leftTurn = stepBoatWavePhysics(state, samples, {
    dt: 0.016,
    elapsed: 1.0,
    speed: 5.5,
    turnRate: 1.35,
    waveAmp: 0.14,
    windSpeed: 3,
    inBoat: true,
  });

  const rightState = createBoatSpringState(0);
  const rightTurn = stepBoatWavePhysics(rightState, samples, {
    dt: 0.016,
    elapsed: 1.0,
    speed: 5.5,
    turnRate: -1.35,
    waveAmp: 0.14,
    windSpeed: 3,
    inBoat: true,
  });

  assert.ok(leftTurn.targetRoll < rightTurn.targetRoll, 'left turn heels opposite to right turn');

  const sprayLeft = computeBoatSprayPlan(5.5, 1.35, 0.14, 0, true);
  const sprayRight = computeBoatSprayPlan(5.5, -1.35, 0.14, 0, true);
  assert.ok(sprayLeft.sideStarboardRate > sprayLeft.sidePortRate);
  assert.ok(sprayRight.sidePortRate > sprayRight.sideStarboardRate);
});

test('wave crest slam triggers burst once and respects cooldown', () => {
  const state = createBoatSpringState(0);
  const calm = flatSamples(0);
  stepBoatWavePhysics(state, calm, {
    dt: 0.02,
    elapsed: 0,
    speed: 4.5,
    turnRate: 0,
    waveAmp: 0.25,
    windSpeed: 8,
    inBoat: true,
  });

  const crest: BoatWaveSamples = {
    centerY: 0.16,
    bowY: 0.34,
    sternY: 0.02,
    bowPortY: 0.3,
    bowStarboardY: 0.32,
    sternPortY: 0.02,
    sternStarboardY: 0.04,
  };
  const hit1 = stepBoatWavePhysics(state, crest, {
    dt: 0.02,
    elapsed: 0.02,
    speed: 4.5,
    turnRate: 0,
    waveAmp: 0.25,
    windSpeed: 8,
    inBoat: true,
  });
  assert.ok(hit1.slamIntensity > 0.15, `expected slam burst on oncoming crest, got ${hit1.slamIntensity}`);

  // Immediate next frame should stay suppressed by cooldown
  const hit2 = stepBoatWavePhysics(state, crest, {
    dt: 0.02,
    elapsed: 0.04,
    speed: 4.5,
    turnRate: 0,
    waveAmp: 0.25,
    windSpeed: 8,
    inBoat: true,
  });
  assert.equal(hit2.slamIntensity, 0);
});

test('stationary or shore player produces zero boat spray while cruising emits bow and stern spray', () => {
  const idle = computeBoatSprayPlan(0, 0, 0.14, 0, true);
  assert.equal(idle.bowRate, 0);
  assert.equal(idle.sternRate, 0);
  assert.equal(idle.wakeFoamRate, 0);

  const cruise = computeBoatSprayPlan(4.8, 0, 0.18, 0, true);
  assert.ok(cruise.bowRate > 15);
  assert.ok(cruise.sternRate > 10);
  assert.ok(cruise.wakeFoamRate > 5);
});
