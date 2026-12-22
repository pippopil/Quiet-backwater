import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER_BODIES } from './data/waters';
import { ROD_BY_ID } from './data/catalog';
import { createInitialSaveState } from './storage';
import {
  ALL_QUESTS,
  MONTHLY_MEGA_QUEST_ID,
  advanceQuestsOnCatch,
  claimQuestReward,
  countClaimableQuests,
  getAllActiveQuests,
  getCrossWaterQuests,
  getDailyPeriodKey,
  getMonthlyMegaQuest,
  getMonthlyPeriodKey,
  getQuestResetLabel,
  getQuestsForWater,
  getWeeklyPeriodKey,
  syncPeriodicQuests,
} from './quests';
import type { CaughtFish } from './types';

function makeFish(overrides: Partial<CaughtFish>): CaughtFish {
  return {
    uid: `f_${Math.random()}`,
    speciesId: 'crucian',
    speciesName: 'Карась золотой',
    weightKg: 1.2,
    lengthCm: 32,
    waterId: 'zarechye_pond',
    waterName: 'Карасёвый пруд «Заречье»',
    caughtAt: 'День 1',
    trophyRank: 'common',
    marketPrice: 300,
    xpEarned: 45,
    isNewRecord: false,
    ...overrides,
  };
}

test('every water body has 3 tiered quests (easy/medium/hard) and there are 3 cross-water quests', () => {
  assert.equal(WATER_BODIES.length, 10);
  for (const w of WATER_BODIES) {
    const qs = getQuestsForWater(w.id);
    assert.equal(qs.length, 3, `Expected 3 quests on ${w.id}`);
    assert.deepEqual(
      qs.map((q) => q.tier),
      ['easy', 'medium', 'hard'],
    );
    assert.equal(qs[0].cadence, 'daily');
    assert.equal(qs[1].cadence, 'daily');
    assert.equal(qs[2].cadence, 'permanent');
  }
  const chains = getCrossWaterQuests();
  assert.equal(chains.length, 3);
  assert.equal(chains[0].cadence, 'weekly');
  assert.equal(chains[1].cadence, 'weekly');
  assert.equal(chains[2].cadence, 'permanent');
  assert.equal(ALL_QUESTS.length, 33);
  assert.equal(getAllActiveQuests().length, 34);
});

test('easy money quest progresses and claiming grants rubles & xp', () => {
  const day = new Date(2026, 5, 10, 10, 0, 0);
  let state = syncPeriodicQuests(createInitialSaveState(), day);
  const startMoney = state.money;
  for (let i = 0; i < 6; i++) {
    const { nextProgress } = advanceQuestsOnCatch(
      state,
      makeFish({ waterId: 'zarechye_pond', speciesId: 'crucian' }),
      day,
    );
    state = { ...state, questProgress: nextProgress };
  }
  // If daily easy quest targets a specific non-crucian species on this date, also catch a few other species
  const easyQ = getQuestsForWater('zarechye_pond', day)[0];
  if (easyQ.objectiveType === 'catch_species' && easyQ.targetSpeciesId) {
    for (let i = 0; i < (easyQ.targetCount ?? 3); i++) {
      const { nextProgress } = advanceQuestsOnCatch(
        state,
        makeFish({ waterId: 'zarechye_pond', speciesId: easyQ.targetSpeciesId }),
        day,
      );
      state = { ...state, questProgress: nextProgress };
    }
  }

  assert.equal(state.questProgress?.['q_zarechye_pond_easy']?.completed, true);
  assert.ok(countClaimableQuests(state, day) >= 1);

  const { nextState, claimed } = claimQuestReward(state, 'q_zarechye_pond_easy', day);
  assert.equal(claimed, true);
  assert.ok(nextState.money > startMoney);
  assert.equal(nextState.questProgress?.['q_zarechye_pond_easy']?.claimed, true);
});

test('cross-water legendary quest rewards the quest-exclusive best rod rod_quest_legend', () => {
  assert.equal(ROD_BY_ID['rod_quest_legend']?.questOnly, true);
  assert.ok(ROD_BY_ID['rod_quest_legend'].maxLoadKg >= 95);

  let state = createInitialSaveState();
  const waters = ['volga_ilmen', 'siberian_taiga_river', 'caspian_delta', 'polar_fjord'];
  for (const wId of waters) {
    const { nextProgress } = advanceQuestsOnCatch(
      state,
      makeFish({ waterId: wId, trophyRank: 'trophy', weightKg: 14 }),
    );
    state = { ...state, questProgress: nextProgress };
  }

  assert.equal(state.questProgress?.['q_chain_master_of_waters']?.completed, true);
  const { nextState, claimed } = claimQuestReward(state, 'q_chain_master_of_waters');
  assert.equal(claimed, true);
  assert.ok(nextState.ownedRodIds.includes('rod_quest_legend'));
  assert.ok(nextState.ownedReelIds.includes('reel_arctic8000'));
});

test('daily, weekly, and monthly quests rotate independently without wiping permanent quests', () => {
  const monday = new Date(2026, 4, 4, 9, 0, 0); // Monday May 4, 2026
  const tuesday = new Date(2026, 4, 5, 9, 0, 0); // Next day (same week, same month)
  const nextMonday = new Date(2026, 4, 11, 9, 0, 0); // Next week (same month)
  const nextMonth = new Date(2026, 5, 1, 9, 0, 0); // Next month

  assert.notEqual(getDailyPeriodKey(monday), getDailyPeriodKey(tuesday));
  assert.equal(getWeeklyPeriodKey(monday), getWeeklyPeriodKey(tuesday));
  assert.notEqual(getWeeklyPeriodKey(monday), getWeeklyPeriodKey(nextMonday));
  assert.notEqual(getMonthlyPeriodKey(monday), getMonthlyPeriodKey(nextMonth));

  let state = syncPeriodicQuests(createInitialSaveState(), monday);
  state = {
    ...state,
    questProgress: {
      q_zarechye_pond_easy: {
        currentCount: 2,
        currentWeightKg: 0,
        completed: false,
        claimed: false,
        periodKey: getDailyPeriodKey(monday),
      },
      q_zarechye_pond_hard: {
        currentCount: 1,
        currentWeightKg: 5,
        completed: true,
        claimed: false,
      },
      q_chain_keeper_of_depths: {
        currentCount: 1,
        currentWeightKg: 0,
        completedWaterIds: ['zarechye_pond'],
        completed: false,
        claimed: false,
        periodKey: getWeeklyPeriodKey(monday),
      },
      [MONTHLY_MEGA_QUEST_ID]: {
        currentCount: 2,
        currentWeightKg: 0,
        completedWaterIds: ['zarechye_pond', 'svetlaya_river'],
        completed: false,
        claimed: false,
        periodKey: getMonthlyPeriodKey(monday),
      },
    },
  };

  // Next day resets daily only
  const afterDay = syncPeriodicQuests(state, tuesday);
  assert.equal(afterDay.questProgress?.['q_zarechye_pond_easy'], undefined);
  assert.equal(afterDay.questProgress?.['q_zarechye_pond_hard']?.completed, true);
  assert.equal(afterDay.questProgress?.['q_chain_keeper_of_depths']?.currentCount, 1);
  assert.equal(afterDay.questProgress?.[MONTHLY_MEGA_QUEST_ID]?.currentCount, 2);

  // Next week resets weekly (and daily) but keeps monthly and permanent
  const afterWeek = syncPeriodicQuests(afterDay, nextMonday);
  assert.equal(afterWeek.questProgress?.['q_chain_keeper_of_depths'], undefined);
  assert.equal(afterWeek.questProgress?.[MONTHLY_MEGA_QUEST_ID]?.currentCount, 2);
  assert.equal(afterWeek.questProgress?.['q_zarechye_pond_hard']?.completed, true);

  // Next month resets monthly too, keeps permanent hard quest
  const afterMonth = syncPeriodicQuests(afterWeek, nextMonth);
  assert.equal(afterMonth.questProgress?.[MONTHLY_MEGA_QUEST_ID], undefined);
  assert.equal(afterMonth.questProgress?.['q_zarechye_pond_hard']?.completed, true);
});

test('monthly mega quest gives the highest reward including echo sounder and reel', () => {
  const date = new Date(2026, 6, 15, 12, 0, 0);
  const mega = getMonthlyMegaQuest(date);
  assert.equal(mega.cadence, 'monthly');
  assert.equal(mega.id, MONTHLY_MEGA_QUEST_ID);
  assert.ok((mega.reward.money ?? 0) >= 65000);
  assert.ok((mega.reward.xp ?? 0) >= 5000);
  assert.equal(mega.reward.echoSounderId, 'sonar_pitfinder');
  assert.equal(mega.reward.reelId, 'reel_arctic8000');
  assert.match(getQuestResetLabel('daily', date), /Смена через/);
  assert.match(getQuestResetLabel('weekly', date), /Смена через/);
  assert.match(getQuestResetLabel('monthly', date), /Смена через/);

  let state = syncPeriodicQuests(createInitialSaveState(), date);
  for (const wId of mega.requiredWaterIds ?? []) {
    const { nextProgress } = advanceQuestsOnCatch(state, makeFish({ waterId: wId }), date);
    state = { ...state, questProgress: nextProgress };
  }
  assert.equal(state.questProgress?.[MONTHLY_MEGA_QUEST_ID]?.completed, true);

  const startMoney = state.money;
  const { nextState, claimed } = claimQuestReward(state, MONTHLY_MEGA_QUEST_ID, date);
  assert.equal(claimed, true);
  assert.ok(nextState.money >= startMoney + 65000);
  assert.ok(nextState.ownedEchoSounderIds?.includes('sonar_pitfinder'));
  assert.ok(nextState.ownedReelIds.includes('reel_arctic8000'));
});

test('completing all daily quests schedules a 1-hour refresh and rotates dailyCycle', () => {
  const start = new Date(2026, 6, 15, 10, 0, 0);
  let state = syncPeriodicQuests(createInitialSaveState(), start);
  const dailyQuests = getAllActiveQuests(start).filter((q) => q.cadence === 'daily');
  assert.ok(dailyQuests.length >= 2);

  // Mark all daily quests completed except the last one claimed
  const progress = { ...(state.questProgress ?? {}) };
  for (const q of dailyQuests) {
    progress[q.id] = {
      currentCount: q.targetCount ?? 1,
      currentWeightKg: q.targetWeightKg ?? 0,
      completed: true,
      claimed: false,
      periodKey: getDailyPeriodKey(start),
    };
  }
  state = { ...state, questProgress: progress };

  for (let i = 0; i < dailyQuests.length - 1; i++) {
    const res = claimQuestReward(state, dailyQuests[i].id, start);
    assert.equal(res.claimed, true);
    state = res.nextState;
    assert.equal(state.questRotationKeys?.dailyRefreshAtMs, undefined);
  }

  // Claiming the final daily quest sets the 1-hour countdown
  const finalRes = claimQuestReward(state, dailyQuests[dailyQuests.length - 1].id, start);
  assert.equal(finalRes.claimed, true);
  state = finalRes.nextState;
  const refreshAt = state.questRotationKeys?.dailyRefreshAtMs;
  assert.ok(typeof refreshAt === 'number');
  assert.equal(refreshAt, start.getTime() + 60 * 60 * 1000);
  assert.match(getQuestResetLabel('daily', new Date(start.getTime() + 30 * 60 * 1000), refreshAt), /Новые через/);

  // Before 1 hour: stays on cycle 0 with claimed progress preserved
  const after30m = syncPeriodicQuests(state, new Date(start.getTime() + 30 * 60 * 1000));
  assert.equal(after30m.questRotationKeys?.dailyCycle ?? 0, 0);
  assert.equal(after30m.questProgress?.[dailyQuests[0].id]?.claimed, true);

  // After 1 hour: increments dailyCycle, clears daily progress and timer
  const after61m = syncPeriodicQuests(state, new Date(start.getTime() + 61 * 60 * 1000));
  assert.equal(after61m.questRotationKeys?.dailyCycle, 1);
  assert.equal(after61m.questRotationKeys?.dailyRefreshAtMs, undefined);
  assert.equal(after61m.questProgress?.[dailyQuests[0].id], undefined);
});
