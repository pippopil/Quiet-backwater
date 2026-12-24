import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceTournamentOnCatch,
  claimTournamentPrize,
  evaluateTournament,
  formatTournamentCountdown,
  getWeeklyTournament,
} from './tournaments';
import { WATER_BODIES } from './data/waters';
import { createInitialSaveState } from './storage';
import type { CaughtFish } from './types';

test('weekly tournament produces deterministic bots, timer, and format', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const specA = getWeeklyTournament(now);
  const specB = getWeeklyTournament(now + 3600 * 1000);
  assert.equal(specA.weekKey, specB.weekKey);
  assert.equal(specA.title, specB.title);
  assert.ok(formatTournamentCountdown(2 * 86400000 + 3 * 3600000).includes('2 д'));

  const save = createInitialSaveState();
  const ov = evaluateTournament(save, now);
  assert.equal(ov.standings.length, 10); // 9 bots + player
  assert.equal(ov.claimableMoney, 0);
  assert.ok(ov.remainingMs > 0);
});

test('catching qualifying fish updates rank and progressive prize claiming prevents double payout', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const spec = getWeeklyTournament(now);
  const waterId = spec.targetWaterId ?? WATER_BODIES[0].id;
  const waterName = WATER_BODIES.find((w) => w.id === waterId)!.name;
  let save = createInitialSaveState();

  const makeCatch = (idx: number, weightKg: number): CaughtFish => ({
    uid: `t${idx}`,
    speciesId: 'pike',
    speciesName: 'Щука',
    weightKg,
    lengthCm: 145,
    trophyRank: 'legendary',
    waterId,
    waterName,
    caughtAt: '2026-12-21',
    marketPrice: 5000,
    xpEarned: 400,
    isNewRecord: true,
  });

  // Catch 5 strong fish to qualify cleanly even under harder tournament scaling
  for (let i = 1; i <= 5; i++) {
    save = advanceTournamentOnCatch(save, makeCatch(i, 35.0), now);
  }
  const after = evaluateTournament(save, now);
  assert.equal(after.state.fishCount, 5);
  assert.ok(after.claimableMoney >= 1500);

  const startMoney = save.money;
  const first = claimTournamentPrize(save, now);
  assert.equal(first.claimed, true);
  assert.equal(first.nextState.money, startMoney + after.claimableMoney);

  const second = claimTournamentPrize(first.nextState, now);
  assert.equal(second.claimed, false);
  assert.equal(second.nextState.money, first.nextState.money);
});
