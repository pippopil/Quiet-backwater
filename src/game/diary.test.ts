import assert from 'node:assert/strict';
import test from 'node:test';
import { recordCatchInSave } from './fishingEngine';
import { createInitialSaveState } from './storage';
import type { CaughtFish } from './types';

function makeFish(uid: string, weightKg: number, spotLabel: string, depthM: number, dateIso: string): CaughtFish {
  return {
    uid,
    speciesId: 'pike',
    speciesName: 'Щука',
    weightKg,
    lengthCm: Math.round(45 + weightKg * 10),
    waterId: 'svetlaya_river',
    waterName: 'Река Светлая',
    spotLabel,
    depthM,
    caughtAt: 'День 2',
    caughtDateIso: dateIso,
    trophyRank: weightKg >= 7 ? 'trophy' : 'large',
    marketPrice: Math.round(weightKg * 300),
    xpEarned: 120,
    isNewRecord: false,
  };
}

test('recordCatchInSave preserves detailed spot, depth, ISO date, and sorted top-5 trophy history', () => {
  let save = createInitialSaveState();
  const catches = [
    makeFish('f1', 3.2, 'Бровка у камыша', 2.4, '2026-12-20T09:10:00.000Z'),
    makeFish('f2', 8.4, 'Омут за перекатом', 6.1, '2026-12-21T07:30:00.000Z'),
    makeFish('f3', 5.1, 'Широкий плёс', 3.8, '2026-12-21T08:00:00.000Z'),
    makeFish('f4', 4.6, 'Тихий затон', 2.9, '2026-12-21T09:00:00.000Z'),
    makeFish('f5', 6.8, 'Устье реки', 5.0, '2026-12-21T10:00:00.000Z'),
    makeFish('f6', 2.1, 'Мелководье', 1.4, '2026-12-21T11:00:00.000Z'),
  ];

  for (const fish of catches) {
    save = recordCatchInSave(save, fish, true);
  }

  const rec = save.diary['pike'];
  assert.ok(rec);
  assert.equal(rec.caughtCount, 6);
  assert.equal(rec.maxWeightKg, 8.4);
  assert.equal(rec.bestWaterName, 'Река Светлая');
  assert.equal(rec.bestSpotLabel, 'Омут за перекатом');
  assert.equal(rec.bestDepthM, 6.1);
  assert.equal(rec.bestDateIso, '2026-12-21T07:30:00.000Z');
  assert.equal(rec.topCatches?.length, 5);
  assert.equal(rec.topCatches?.[0].weightKg, 8.4);
  assert.equal(rec.topCatches?.[1].weightKg, 6.8);
  assert.equal(rec.topCatches?.[4].weightKg, 3.2);
});
