import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENT_CATALOG,
  claimAchievementReward,
  countClaimableAchievements,
  evaluateAllAchievements,
  getUnlockedTitleBadges,
} from './achievements';
import { ARTIFACT_CATALOG } from './data/artifacts';
import { FISH_CATALOG } from './data/fishCatalog';
import { WATER_BODIES } from './data/waters';
import { createInitialSaveState, normalizeSaveState } from './storage';

test('fresh save has no claimable achievements and 18 catalog entries', () => {
  const save = createInitialSaveState();
  assert.equal(ACHIEVEMENT_CATALOG.length, 18);
  assert.equal(countClaimableAchievements(save), 0);
  const evals = evaluateAllAchievements(save);
  assert.equal(evals.length, ACHIEVEMENT_CATALOG.length);
  assert.ok(evals.every((e) => !e.claimed && !e.claimable));
});

test('rare trophies, waters, artifacts, and crayfish unlock achievements dynamically', () => {
  const rareIds = FISH_CATALOG.filter((f) => f.isRareSpecial).map((f) => f.id);
  assert.ok(rareIds.length >= 10);

  const save = createInitialSaveState();
  save.unlockedWaterIds = WATER_BODIES.slice(0, 6).map((w) => w.id);
  save.foundArtifactIds = ARTIFACT_CATALOG.slice(0, 6).map((a) => a.id);
  save.totalCrayfishCaught = 12;
  save.totalMoneyEarned = 55000;
  save.diary = {
    [rareIds[0]]: {
      speciesId: rareIds[0],
      caughtCount: 1,
      maxWeightKg: 14.5,
      maxLengthCm: 112,
      bestWaterName: 'Тестовый водоём',
      bestCaughtAt: '2026-12-21',
      bestTrophyRank: 'legendary',
    },
  };

  const byId = new Map(evaluateAllAchievements(save).map((e) => [e.spec.id, e]));
  assert.equal(byId.get('ach_first_trophy')?.claimable, true);
  assert.equal(byId.get('ach_heavyweight_10')?.claimable, true);
  assert.equal(byId.get('ach_first_rare')?.claimable, true);
  assert.equal(byId.get('ach_five_rare')?.claimable, false);
  assert.equal(byId.get('ach_waters_3')?.claimable, true);
  assert.equal(byId.get('ach_waters_6')?.claimable, true);
  assert.equal(byId.get('ach_waters_all')?.claimable, false);
  assert.equal(byId.get('ach_artifact_1')?.claimable, true);
  assert.equal(byId.get('ach_artifact_6')?.claimable, true);
  assert.equal(byId.get('ach_crayfish_10')?.claimable, true);
  assert.equal(byId.get('ach_money_50k')?.claimable, true);
});

test('claimAchievementReward grants rubles, xp, title badge, and prevents double-claim', () => {
  const save = createInitialSaveState();
  save.unlockedWaterIds = WATER_BODIES.slice(0, 6).map((w) => w.id);
  const startMoney = save.money;
  const startEarned = save.totalMoneyEarned;
  const startXp = save.xp;

  const first = claimAchievementReward(save, 'ach_waters_6');
  assert.equal(first.claimed, true);
  assert.equal(first.nextState.money, startMoney + 4500);
  assert.equal(first.nextState.totalMoneyEarned, startEarned + 4500);
  assert.equal(first.nextState.xp, startXp + 520);
  assert.ok(first.nextState.claimedAchievementIds?.includes('ach_waters_6'));
  assert.deepEqual(getUnlockedTitleBadges(first.nextState), ['Странник']);

  const second = claimAchievementReward(first.nextState, 'ach_waters_6');
  assert.equal(second.claimed, false);
  assert.equal(second.nextState.money, first.nextState.money);

  const locked = claimAchievementReward(first.nextState, 'ach_all_rare');
  assert.equal(locked.claimed, false);
  assert.equal(locked.nextState.money, first.nextState.money);
});

test('normalizeSaveState preserves backward compatibility for older saves', () => {
  const normalized = normalizeSaveState({
    money: 500,
    crayfishCatch: [
      {
        uid: 'c1',
        speciesName: 'Раки узкопалые',
        variant: 'narrow',
        count: 4,
        weightKg: 0.4,
        lengthCm: 11,
        waterId: 'zarechye_pond',
        waterName: 'Заречье',
        caughtAt: '2026-12-21',
        marketPrice: 280,
      },
    ],
  });
  assert.deepEqual(normalized.claimedAchievementIds, []);
  assert.equal(normalized.totalCrayfishCaught, 4);
});
