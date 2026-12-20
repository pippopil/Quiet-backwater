import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCrayfishTrapWaitSec,
  getBestOwnedCrayfishTrap,
  getOwnedCrayfishBaits,
  getOwnedCrayfishTrapCapacity,
  rollCrayfishCatch,
  stepCrayfishTraps,
} from './crayfish';
import { CRAYFISH_BAITS, CRAYFISH_TRAPS } from './data/catalog';
import { WATER_BODIES } from './data/waters';
import { createInitialSaveState } from './storage';
import type { ActiveCrayfishTrap } from './types';

test('crayfish trap selection, capacity, and bait inventory helpers work cleanly', () => {
  const save = createInitialSaveState();
  assert.equal(getBestOwnedCrayfishTrap(save), null);
  assert.equal(getOwnedCrayfishTrapCapacity(save), 0);
  assert.deepEqual(getOwnedCrayfishBaits(save), []);

  const firstTrap = CRAYFISH_TRAPS[0];
  const topTrap = CRAYFISH_TRAPS[CRAYFISH_TRAPS.length - 1];
  save.ownedCrayfishTrapIds = [firstTrap.id, topTrap.id];
  save.equippedCrayfishTrapId = firstTrap.id;
  save.crayfishBaitInventory = { [CRAYFISH_BAITS[0].id]: 4 };

  assert.equal(getBestOwnedCrayfishTrap(save)?.id, firstTrap.id);
  assert.equal(getOwnedCrayfishTrapCapacity(save), firstTrap.maxTraps);

  save.equippedCrayfishTrapId = topTrap.id;
  assert.equal(getOwnedCrayfishTrapCapacity(save), topTrap.maxTraps);

  const baits = getOwnedCrayfishBaits(save);
  assert.equal(baits.length, 1);
  assert.equal(baits[0].count, 4);
});

test('crayfish trap wait time scales with trap speed and bait attraction', () => {
  const slowTrap = CRAYFISH_TRAPS[0];
  const fastTrap = CRAYFISH_TRAPS[CRAYFISH_TRAPS.length - 1];
  const basicBait = CRAYFISH_BAITS[0];
  const eliteBait = CRAYFISH_BAITS[CRAYFISH_BAITS.length - 1];

  const slowWait = computeCrayfishTrapWaitSec(slowTrap, basicBait, () => 0.5);
  const fastWait = computeCrayfishTrapWaitSec(fastTrap, eliteBait, () => 0.5);
  assert.ok(slowWait >= 8);
  assert.ok(fastWait >= 8);
  assert.ok(fastWait < slowWait, `Expected faster trap+bait (${fastWait}s) < slow (${slowWait}s)`);
});

test('rollCrayfishCatch produces valid crayfish bundles and stepCrayfishTraps triggers readiness', () => {
  const river = WATER_BODIES.find((w) => w.id === 'volga_ilmen')!;
  const caught = rollCrayfishCatch(
    CRAYFISH_TRAPS[2].id,
    CRAYFISH_BAITS[2].id,
    river,
    3,
    () => 0.42,
  );
  assert.ok(caught.count >= 1 && caught.count <= 4);
  assert.ok(caught.weightKg > 0.05);
  assert.ok(caught.lengthCm >= 10);
  assert.ok(caught.marketPrice >= 85);
  assert.equal(caught.waterId, river.id);
  assert.equal(caught.caughtAt, 'День 3');

  const traps: ActiveCrayfishTrap[] = [
    {
      id: 't1',
      trapItemId: CRAYFISH_TRAPS[0].id,
      baitId: CRAYFISH_BAITS[0].id,
      waterId: river.id,
      x: 2,
      z: -12,
      status: 'soaking',
      timerSec: 0.25,
      totalSec: 18,
    },
    {
      id: 't2',
      trapItemId: CRAYFISH_TRAPS[0].id,
      baitId: CRAYFISH_BAITS[0].id,
      waterId: river.id,
      x: -2,
      z: -13,
      status: 'soaking',
      timerSec: 5.0,
      totalSec: 18,
    },
  ];
  const step1 = stepCrayfishTraps(traps, 0.4);
  assert.deepEqual(step1.readyIds, ['t1']);
  assert.equal(step1.nextTraps[0].status, 'ready');
  assert.equal(step1.nextTraps[0].timerSec, 0);
  assert.equal(step1.nextTraps[1].status, 'soaking');
  assert.ok(step1.nextTraps[1].timerSec < 5.0);
});
