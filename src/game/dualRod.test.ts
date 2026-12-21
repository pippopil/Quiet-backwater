import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deploySecondaryFeeder,
  stepSecondaryRod,
} from './dualRod';
import { WATER_BY_ID } from './data/waters';
import { createInitialSaveState } from './storage';

test('deploySecondaryFeeder chooses a feeder rod and stepSecondaryRod triggers bite bell', () => {
  const save = createInitialSaveState();
  save.ownedRodIds.push('rod_feeder_river');
  const river = WATER_BY_ID['svetlaya_river'];
  const deployed = deploySecondaryFeeder(save, river, () => 0.3, 20);
  assert.equal(deployed.deployed, true);
  assert.equal(deployed.rodId, 'rod_feeder_river');
  assert.equal(deployed.phase, 'waiting');
  assert.ok(deployed.depthM >= 1.2);

  // Fast-forward countdown to trigger a bite and chime the feeder bell
  const primed = { ...deployed, biteCountdownSec: 0.05 };
  const stepped = stepSecondaryRod(primed, 0.2, river, save.weather, null, () => 0.4);
  assert.equal(stepped.biteStarted, true);
  assert.equal(stepped.ringBell, true);
  assert.equal(stepped.next.phase, 'biting');
  assert.equal(stepped.next.bellRingCount, 1);

  // Repeated bell chime while biting
  const chimedAgain = stepSecondaryRod(
    { ...stepped.next, bellRingTimerSec: 0.05 },
    0.1,
    river,
    save.weather,
    null,
    () => 0.4,
  );
  assert.equal(chimedAgain.ringBell, true);
  assert.equal(chimedAgain.next.bellRingCount, 2);
});
