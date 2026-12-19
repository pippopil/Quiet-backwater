import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_VERSION,
  SAVE_SCHEMA_VERSION,
  countProgressItems,
  createSaveBackupSnapshot,
  parseBackupJson,
  serializeBackupJson,
} from './appUpdate';
import { BAIT_BY_ID, BAITS, ICE_GEAR_BY_ID, LINE_BY_ID } from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import {
  computeTipUpBiteTimeSec,
  getOwnedLiveBaits,
  getOwnedTipUpCapacity,
  getTipUpBiteSpeedBonus,
  pickPredatorForTipUp,
  stepManualDrilling,
  stepTipUps,
} from './iceFishing';
import { createInitialSaveState } from './storage';
import type { ActiveTipUp } from './types';

test('appUpdate backup snapshot serializes and restores full user progression', () => {
  const save = createInitialSaveState();
  save.money = 12345;
  save.level = 6;
  save.totalFishCaught = 42;
  save.unlockedWaterIds = ['zarechye_pond', 'karelian_skalistaya'];
  save.foundArtifactIds = ['art_anchor_1'];
  save.diary = {
    pike: {
      speciesId: 'pike',
      caughtCount: 5,
      maxWeightKg: 8.4,
      maxLengthCm: 102,
      bestWaterName: 'Карельская ламбушка',
      bestCaughtAt: '2026-12-01',
      bestTrophyRank: 'trophy',
    },
  };

  const snap = createSaveBackupSnapshot(save, '2026-12-19T10:00:00.000Z');
  assert.equal(snap.appVersion, APP_VERSION);
  assert.equal(snap.schemaVersion, SAVE_SCHEMA_VERSION);

  const json = serializeBackupJson(save);
  const parsed = parseBackupJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.save?.money, 12345);
  assert.equal(parsed.save?.level, 6);
  assert.equal(parsed.save?.totalFishCaught, 42);
  assert.equal(parsed.save?.unlockedWaterIds.length, 2);

  const counts = countProgressItems(parsed.save!);
  assert.deepEqual(counts, {
    watersUnlocked: 2,
    diarySpecies: 1,
    totalFish: 42,
    artifactsFound: 1,
  });

  // Also accepts raw PlayerSaveState JSON
  const rawParsed = parseBackupJson(JSON.stringify(save));
  assert.equal(rawParsed.ok, true);
  assert.equal(rawParsed.save?.money, 12345);

  // Rejects garbage/invalid payloads cleanly
  const bad1 = parseBackupJson('{not json');
  assert.equal(bad1.ok, false);
  const bad2 = parseBackupJson(JSON.stringify({ hello: 'world' }));
  assert.equal(bad2.ok, false);
});

test('catalog contains tip-up sets, live baits, steel leader, and predator preferences', () => {
  for (const id of ['tipup_classic', 'tipup_arctic', 'tipup_electronic']) {
    const item = ICE_GEAR_BY_ID[id];
    assert.ok(item, `Missing tip-up item ${id}`);
    assert.equal(item.slot, 'tipup');
    assert.ok((item.tipUpCount ?? 0) >= 2);
  }
  assert.ok(ICE_GEAR_BY_ID.tipup_electronic.tipUpCount === 5);

  const liveBaits = BAITS.filter((b) => b.isLiveBait);
  assert.ok(liveBaits.length >= 4);
  for (const id of ['live_roach', 'live_crucian', 'live_perch', 'live_gudgeon']) {
    const b = BAIT_BY_ID[id];
    assert.ok(b, `Missing live bait ${id}`);
    assert.equal(b.isLiveBait, true);
    assert.ok(b.rigTypes.includes('ice'));
  }

  assert.ok(LINE_BY_ID.line_ice_leader_steel, 'Missing winter titanium steel leader');
  assert.ok(FISH_BY_ID.pike.preferredBaits.includes('live_roach'));
  assert.ok(FISH_BY_ID.zander.preferredBaits.includes('live_perch'));
  assert.ok(FISH_BY_ID.burbot.preferredBaits.includes('live_gudgeon'));
});

test('stepManualDrilling never advances automatically and responds to hold and crank wheel', () => {
  const save = createInitialSaveState();
  save.ownedIceGearIds = ['auger_hand_130'];
  save.equippedIceGear = { augerId: 'auger_hand_130' };
  const water = WATER_BY_ID.karelian_skalistaya;

  // Neither holding nor cranking -> zero progress
  const idle = stepManualDrilling(0.25, 0.1, save, water, 'winter', false, 0);
  assert.equal(idle.nextProgress, 0.25);
  assert.equal(idle.delta, 0);
  assert.equal(idle.completed, false);

  // Holding advances smoothly
  const held = stepManualDrilling(0.25, 0.1, save, water, 'winter', true, 0);
  assert.ok(held.nextProgress > 0.25);
  assert.ok(held.depthCm >= 1);

  // Rotating crank wheel advances smoothly
  const cranked = stepManualDrilling(held.nextProgress, 0, save, water, 'winter', false, 1.5);
  assert.ok(cranked.nextProgress > held.nextProgress);

  // Releasing pauses cleanly at exact progress
  const paused = stepManualDrilling(cranked.nextProgress, 0.2, save, water, 'winter', false, 0);
  assert.equal(paused.nextProgress, cranked.nextProgress);

  // Completing reaches 1.0 and full ice thickness
  const done = stepManualDrilling(0.99, 0.2, save, water, 'winter', true, 0);
  assert.equal(done.completed, true);
  assert.equal(done.nextProgress, 1);
  assert.equal(done.depthCm, done.thicknessCm);
});

test('tip-up capacity, live bait listing, predator catch picker, and flag-up step work cleanly', () => {
  const save = createInitialSaveState();
  assert.equal(getOwnedTipUpCapacity(save), 0);
  assert.equal(getOwnedLiveBaits(save).length, 0);

  save.ownedIceGearIds = ['tipup_arctic'];
  save.equippedIceGear = { tipUpId: 'tipup_arctic' };
  save.baitInventory.live_roach = 5;
  save.baitInventory.live_crucian = 3;

  assert.equal(getOwnedTipUpCapacity(save), 3);
  assert.equal(getTipUpBiteSpeedBonus(save), 20);
  assert.equal(getOwnedLiveBaits(save).length, 2);

  const biteSec = computeTipUpBiteTimeSec('live_roach', 20, () => 0.5);
  assert.ok(biteSec >= 5.5 && biteSec <= 25);

  const water = WATER_BY_ID.karelian_skalistaya;
  const predator = pickPredatorForTipUp(water, 'live_roach', () => 0.35);
  assert.equal(predator.species.predator, true);
  assert.ok(predator.weightKg >= predator.species.minWeightKg);
  assert.ok(predator.lengthCm > 0);

  const initial: ActiveTipUp[] = [
    {
      id: 'tu_1',
      holeId: 'h_1',
      x: 1,
      z: -14,
      liveBaitId: 'live_roach',
      status: 'armed',
      biteTimerSec: 0.2,
    },
  ];
  const s1 = stepTipUps(initial, 0.1, water, () => 0.4);
  assert.equal(s1.triggeredIds.length, 0);
  assert.equal(s1.nextTipUps[0].status, 'armed');

  const s2 = stepTipUps(s1.nextTipUps, 0.2, water, () => 0.4);
  assert.deepEqual(s2.triggeredIds, ['tu_1']);
  assert.equal(s2.nextTipUps[0].status, 'flag_up');
  assert.ok(s2.nextTipUps[0].hookedSpeciesId);
  assert.ok((s2.nextTipUps[0].hookedWeightKg ?? 0) > 0);
});
