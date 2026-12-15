import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveResolutionController,
  FIXED_PHYSICS_STEP,
  FixedTimestepLoop,
  computeAdaptiveExposure,
  computeSpatialAudioPan,
  computeWindDriftOffset,
  snapShadowTarget,
} from './renderTuning';

test('FixedTimestepLoop delivers identical simulated time on 60Hz and 120Hz displays', () => {
  const loop60 = new FixedTimestepLoop();
  const loop120 = new FixedTimestepLoop();

  let sim60 = 0;
  for (let i = 0; i < 60; i++) {
    loop60.advance(1 / 60, (dt) => {
      sim60 += dt;
    });
  }

  let sim120 = 0;
  for (let i = 0; i < 120; i++) {
    loop120.advance(1 / 120, (dt) => {
      sim120 += dt;
    });
  }

  assert.ok(Math.abs(sim60 - 1.0) <= FIXED_PHYSICS_STEP + 0.0001);
  assert.ok(Math.abs(sim120 - 1.0) <= FIXED_PHYSICS_STEP + 0.0001);
  assert.ok(Math.abs(sim60 - sim120) <= FIXED_PHYSICS_STEP + 0.0001);
});

test('FixedTimestepLoop clamps tab-switch lag spikes and prevents spiral of death', () => {
  const loop = new FixedTimestepLoop();
  let calls = 0;
  const result = loop.advance(4.5, () => {
    calls++;
  });
  assert.equal(result.clampedDt, 0.1);
  assert.ok(calls >= 1 && calls <= 4);
});

test('AdaptiveResolutionController lowers pixelRatio under sustained low FPS and recovers when smooth', () => {
  const drs = new AdaptiveResolutionController(2.0);
  assert.equal(drs.getCurrentPixelRatio(), 2.0);

  // Feed ~2 seconds of 30 FPS frames (0.0333s each) -> should step down
  let loweredTo: number | null = null;
  for (let i = 0; i < 70; i++) {
    const changed = drs.recordFrame(1 / 30);
    if (changed !== null) {
      loweredTo = changed;
      break;
    }
  }
  assert.ok(loweredTo !== null && loweredTo < 2.0, `Expected DPR drop, got ${loweredTo}`);

  // Burn cooldown + feed 60 FPS frames -> should recover back to 2.0
  let raisedTo: number | null = null;
  for (let i = 0; i < 280; i++) {
    const changed = drs.recordFrame(1 / 60);
    if (changed !== null) {
      raisedTo = changed;
      break;
    }
  }
  assert.equal(raisedTo, 2.0);
});

test('AdaptiveResolutionController ignores single pause spikes (>0.25s)', () => {
  const drs = new AdaptiveResolutionController(2.0);
  for (let i = 0; i < 40; i++) {
    assert.equal(drs.recordFrame(0.5), null);
  }
  assert.equal(drs.getCurrentPixelRatio(), 2.0);
});

test('computeAdaptiveExposure dims bright midday and lifts golden hour & night', () => {
  const noon = computeAdaptiveExposure(12.5, 'clear');
  const dusk = computeAdaptiveExposure(18.2, 'clear');
  const night = computeAdaptiveExposure(23.5, 'clear');
  const stormNoon = computeAdaptiveExposure(12.5, 'storm');

  assert.ok(noon < dusk, `Expected noon (${noon}) < dusk (${dusk})`);
  assert.ok(dusk < night, `Expected dusk (${dusk}) < night (${night})`);
  assert.ok(stormNoon > noon, `Expected storm (${stormNoon}) > clear noon (${noon})`);
});

test('computeWindDriftOffset drifts light float rigs much more than heavy bottom feeders', () => {
  const floatDrift = computeWindDriftOffset(8.0, 0.3, 'float', 2.0);
  const feederDrift = computeWindDriftOffset(8.0, 0.3, 'feeder', 2.0);
  assert.ok(floatDrift > feederDrift * 3, `Expected float (${floatDrift}) >> feeder (${feederDrift})`);
});

test('snapShadowTarget quantizes coordinates to shadow texel increments', () => {
  const texel = 72 / 1024;
  const s1 = snapShadowTarget(0.98, -4.01, 72, 1024);
  const s2 = snapShadowTarget(1.0, -4.02, 72, 1024);
  assert.equal(s1.x, s2.x);
  assert.equal(s1.z, s2.z);
  assert.ok(Math.abs(s1.x / texel - Math.round(s1.x / texel)) < 1e-9);
});

test('computeSpatialAudioPan pans right-side sources positive and left-side sources negative', () => {
  // Camera at origin looking toward -Z (fx=0, fz=-1) -> Right is +X
  const rightPan = computeSpatialAudioPan(0, 0, 0, -1, 10, -10);
  const leftPan = computeSpatialAudioPan(0, 0, 0, -1, -10, -10);
  const centerPan = computeSpatialAudioPan(0, 0, 0, -1, 0, -15);

  assert.ok(rightPan > 0.4, `Expected right pan > 0.4, got ${rightPan}`);
  assert.ok(leftPan < -0.4, `Expected left pan < -0.4, got ${leftPan}`);
  assert.ok(Math.abs(centerPan) < 0.01, `Expected center pan ~0, got ${centerPan}`);
});
