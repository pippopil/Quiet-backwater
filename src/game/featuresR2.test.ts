import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceAuctionRound, createArtifactAuction } from './artifactAuction';
import { SPEARFISHING_UNLOCK_LEVEL, WORK_JOBS } from './data/catalog';
import { WATER_BY_ID } from './data/waters';
import { createDeliveryJobState, getCargoMassMultiplier } from './deliveryJobs';
import { getGraphicsQualityProfile } from './engine3d/renderTuning';
import { evaluateWaterZoneBite } from './fishMigration';
import {
  canAccessSpearfishing,
  createSpearfishingCatch,
  pickSpearfishingTargets,
  stepOxygenLevel,
} from './spearfishing';
import { createInitialSaveState } from './storage';
import type { CaughtArtifact } from './types';

test('artifact auction starts above base price and raises bids across competing rounds', () => {
  const art: CaughtArtifact = {
    uid: 'art_test_1',
    artifactId: 'copper_coin',
    name: 'Царская монета',
    era: 'XIX век',
    rarity: 'rare',
    weightKg: 0.25,
    marketPrice: 1200,
    xpEarned: 150,
    waterId: 'zarechye_pond',
    waterName: 'Карасёвый пруд',
    foundAt: 'День 2',
    isFirstDiscovery: true,
  };

  let state = createArtifactAuction(art, () => 0.42);
  assert.equal(state.bidders.length, 3);
  assert.ok(state.currentBid > art.marketPrice, 'Opening bid must exceed base marketPrice');

  const opening = state.currentBid;
  const r2 = advanceAuctionRound(state, () => 0.35);
  state = r2.nextState;
  assert.equal(state.round, 2);
  assert.ok(state.currentBid > opening, 'Round 2 must raise the bid');
  assert.equal(state.history.length, 2);
});

test('spearfishing enforces level & gear gate, steps oxygen, and creates valid catches', () => {
  const starter = createInitialSaveState();
  const locked = canAccessSpearfishing(starter);
  assert.equal(locked.allowed, false);

  const highLevelNoGear = { ...starter, level: SPEARFISHING_UNLOCK_LEVEL, spearfishingGearOwned: false };
  assert.equal(canAccessSpearfishing(highLevelNoGear).allowed, false);

  const unlocked = { ...starter, level: SPEARFISHING_UNLOCK_LEVEL, spearfishingGearOwned: true };
  assert.equal(canAccessSpearfishing(unlocked).allowed, true);

  // Oxygen drains underwater (faster when swimming quickly) and recovers at surface
  const o2Calm = stepOxygenLevel(100, 0.2, true, false);
  const o2Fast = stepOxygenLevel(100, 0.2, true, true);
  assert.ok(o2Fast < o2Calm && o2Calm < 100);
  const o2Recovered = stepOxygenLevel(60, 0.2, false, false);
  assert.ok(o2Recovered > 60);

  const water = WATER_BY_ID['zarechye_pond'];
  const targets = pickSpearfishingTargets(water, 6, () => 0.5);
  assert.equal(targets.length, 6);
  const caught = createSpearfishingCatch(targets[0], water, 3, 0);
  assert.ok(caught.weightKg > 0 && caught.marketPrice > 0);
  assert.equal(caught.isNewRecord, true);
});

test('delivery jobs build weighted cargo state and penalize loaded acceleration', () => {
  const firstJob = WORK_JOBS[0];
  const jobState = createDeliveryJobState(firstJob.id);
  assert.ok(jobState !== null);
  assert.equal(jobState.stage, 'to_pickup');
  assert.ok(jobState.cargoWeightKg > 100);
  assert.equal(jobState.payRubles, firstJob.payRubles);

  assert.equal(getCargoMassMultiplier(jobState.cargoWeightKg, false), 1.0);
  const loadedMult = getCargoMassMultiplier(jobState.cargoWeightKg, true);
  assert.ok(loadedMult < 1.0 && loadedMult >= 0.76);
  assert.equal(createDeliveryJobState('nonexistent_job'), null);
});

test('water zones expose distinct bite intensity multipliers across lake sectors', () => {
  const pier = evaluateWaterZoneBite(0, -14);
  const deep = evaluateWaterZoneBite(0, -52);
  const reeds = evaluateWaterZoneBite(-34, -26);

  assert.ok(deep.biteMultiplier > pier.biteMultiplier, 'Deep channel should bite stronger than pier shallows');
  assert.ok(reeds.biteMultiplier > 1.0, 'Reed cove should boost bite intensity');
  assert.notEqual(pier.id, deep.id);
  assert.notEqual(reeds.id, deep.id);
});

test('graphics quality profiles optimize eco mode for mobile thermal savings', () => {
  const eco = getGraphicsQualityProfile('eco', false);
  const balanced = getGraphicsQualityProfile('balanced', false);
  const high = getGraphicsQualityProfile('high', false);

  assert.equal(eco.usePostProcessing, false);
  assert.equal(eco.enableBloom, false);
  assert.ok(eco.maxDpr <= 1.15);
  assert.ok(eco.minFrameMs >= 30, 'Eco mode must cap frame pacing (~30 FPS) to reduce phone heat');
  assert.ok(eco.shadowMapSize <= 512);
  assert.ok(high.maxDpr >= balanced.maxDpr);
  assert.equal(high.usePostProcessing, true);
});
