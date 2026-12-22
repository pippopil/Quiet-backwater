import assert from 'node:assert/strict';
import test from 'node:test';
import { REELS } from './data/catalog';
import {
  computeDragScreamParams,
  getReelSoundProfile,
} from './reelAudio';

test('every reel in the catalog has an individual acoustic profile', () => {
  const seenSignatures = new Set<string>();
  for (const reel of REELS) {
    const p = getReelSoundProfile(reel.id);
    assert.equal(p.reelId, reel.id, `Missing dedicated profile for ${reel.id}`);
    const sig = `${p.pawlFreqHz}:${p.bodyFreqHz}:${p.dragScreamBaseHz}:${p.dragPulseRateHz}`;
    assert.ok(!seenSignatures.has(sig), `Duplicate acoustic signature on ${reel.id}: ${sig}`);
    seenSignatures.add(sig);
    assert.ok(p.dragScreamTopHz > p.dragScreamBaseHz);
    assert.ok(p.fightIntervalMs < p.retrieveIntervalMs);
  }
});

test('drag scream scales cleanly with reel family, fish size, running state, and tension', () => {
  // Calm low-tension non-running state stays silent
  assert.equal(computeDragScreamParams('reel_classic', 22, 1.5, false, 0.5), null);

  // Ultralight screams much higher and faster than heavy multiplier winch
  const ul = computeDragScreamParams('reel_ultralight', 76, 3.0, true, 0.7);
  const mult = computeDragScreamParams('reel_arctic8000', 76, 22.0, true, 0.7);
  assert.ok(ul && mult);
  assert.ok(ul.clickFreqHz > mult.clickFreqHz * 2, 'Ultralight drag must scream higher than marine multiplier');
  assert.ok(ul.pulseSpacingSec < mult.pulseSpacingSec, 'Ultralight pawl pulses must be faster than multiplier');

  // Heavy fish near red-zone tension triggers stronger gain and singing line harmonic
  const smallRun = computeDragScreamParams('reel_taiga5000', 62, 0.6, true, 0.6);
  const trophyRun = computeDragScreamParams('reel_taiga5000', 84, 18.0, true, 0.8);
  assert.ok(smallRun && trophyRun);
  assert.ok(trophyRun.gain > smallRun.gain);
  assert.ok(trophyRun.lineSingGain > smallRun.lineSingGain);
  assert.ok(trophyRun.pulseCount >= smallRun.pulseCount);
});
