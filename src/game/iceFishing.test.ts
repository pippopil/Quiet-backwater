import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAITS,
  ICE_GEAR,
  LINES,
  REELS,
  RODS,
  SPEARFISHING_GEAR,
} from './data/catalog';
import { FISH_CATALOG } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import {
  canDrillIceHole,
  computeHoleDrillTimeSec,
  getIceJigHint,
  getIceThicknessCm,
  isIceFishingAvailable,
  stepWarmthLevel,
} from './iceFishing';
import {
  canAccessSpearfishing,
  getSpearfishingGearBonuses,
  stepOxygenLevel,
} from './spearfishing';
import { createInitialSaveState } from './storage';

test('ice fishing availability respects alwaysFrozen and winter season', () => {
  const karelian = WATER_BY_ID['karelian_skalistaya'];
  const pond = WATER_BY_ID['zarechye_pond'];
  const southern = WATER_BY_ID['azov_delta'];

  assert.equal(isIceFishingAvailable(karelian, 'summer'), true);
  assert.equal(isIceFishingAvailable(karelian, 'winter'), true);
  assert.equal(getIceThicknessCm(karelian, 'summer'), 44);
  assert.ok(getIceThicknessCm(karelian, 'winter') >= 44);

  assert.equal(isIceFishingAvailable(pond, 'summer'), false);
  assert.equal(isIceFishingAvailable(pond, 'winter'), true);
  assert.equal(getIceThicknessCm(pond, 'winter'), 24);
  assert.equal(getIceThicknessCm(pond, 'summer'), 0);

  if (southern && !southern.iceFishing?.enabled) {
    assert.equal(isIceFishingAvailable(southern, 'winter'), false);
  }
});

test('canDrillIceHole checks auger ownership and thickness limits', () => {
  const save = createInitialSaveState();
  const karelian = WATER_BY_ID['karelian_skalistaya']; // 44 cm
  const polar = WATER_BY_ID['polar_fjord']; // 82 cm

  assert.equal(canDrillIceHole(save, karelian, 'summer').allowed, false);

  save.ownedIceGearIds = ['auger_hand_130'];
  save.equippedIceGear = { augerId: 'auger_hand_130' };
  assert.equal(canDrillIceHole(save, karelian, 'summer').allowed, true);
  assert.equal(canDrillIceHole(save, polar, 'summer').allowed, false);
  const handTime = computeHoleDrillTimeSec(save, karelian, 'summer');

  save.ownedIceGearIds.push('auger_motor_200');
  save.equippedIceGear = { augerId: 'auger_motor_200' };
  assert.equal(canDrillIceHole(save, polar, 'summer').allowed, true);
  const motorTime = computeHoleDrillTimeSec(save, karelian, 'summer');
  assert.ok(motorTime < handTime, 'motor auger should drill faster than hand auger');
});

test('stepWarmthLevel drains slower with suit and recovers inside thermal tent', () => {
  const saveBare = createInitialSaveState();
  const wBare = stepWarmthLevel(100, 0.25, saveBare, true, false);

  const saveSuited = createInitialSaveState();
  saveSuited.ownedIceGearIds = ['ice_suit_arctic', 'ice_tent_thermal'];
  saveSuited.equippedIceGear = { suitId: 'ice_suit_arctic', tentId: 'ice_tent_thermal' };
  const wSuited = stepWarmthLevel(100, 0.25, saveSuited, true, false);
  assert.ok(wSuited > wBare, 'winter suit should conserve body warmth');

  const wTent = stepWarmthLevel(60, 0.25, saveSuited, true, true);
  assert.ok(wTent > 60, 'inside thermal tent warmth should recover');
  assert.ok(getIceJigHint('ice_balancer').length > 4);
});

test('spearfishing gear bonuses unlock diving and extend oxygen supply', () => {
  const save = createInitialSaveState();
  save.level = 6;
  assert.equal(canAccessSpearfishing(save).allowed, false);

  save.ownedSpearfishingGearIds = ['sgun_carbon_95', 'swet_9mm', 'smask_pro', 'slight_led'];
  save.equippedSpearfishingGear = {
    gunId: 'sgun_carbon_95',
    wetsuitId: 'swet_9mm',
    maskFinsId: 'smask_pro',
    flashlightId: 'slight_led',
  };
  assert.equal(canAccessSpearfishing(save).allowed, true);

  const bonuses = getSpearfishingGearBonuses(save);
  assert.ok(bonuses.harpoonSpeedMult > 1.2);
  assert.ok(bonuses.swimSpeedMult > 1.1);
  assert.ok(bonuses.visibilityBoost > 0.5);
  assert.ok(bonuses.oxygenBonusPct >= 50);

  const o2NoSuit = stepOxygenLevel(100, 0.25, true, false, 0);
  const o2WithSuit = stepOxygenLevel(100, 0.25, true, false, bonuses.oxygenBonusPct);
  assert.ok(o2WithSuit > o2NoSuit, 'wetsuit should reduce oxygen consumption');
});

test('winter and spearfishing shop catalogs and fish species are populated', () => {
  assert.ok(ICE_GEAR.length >= 7);
  assert.ok(SPEARFISHING_GEAR.length >= 8);
  assert.ok(RODS.filter((r) => r.rigType === 'ice').length >= 3);
  assert.ok(REELS.some((r) => r.id === 'reel_ice_mini'));
  assert.ok(LINES.some((l) => l.id === 'line_ice_fluoro_5'));
  assert.ok(BAITS.filter((b) => b.rigTypes.includes('ice')).length >= 6);
  assert.ok(FISH_CATALOG.filter((f) => f.preferredRigs.includes('ice')).length >= 12);
});

test('auger diameters adjust drilling speed and nodding rod detects bites cleanly', async () => {
  const { AUGER_DIAMETER_SPECS, createNodderRod, stepManualDrilling, stepNodderRod } = await import('./iceFishing');
  assert.equal(AUGER_DIAMETER_SPECS.length, 4);

  const save = createInitialSaveState();
  save.ownedIceGearIds = ['auger_hand_130'];
  save.equippedIceGear = { augerId: 'auger_hand_130' };
  const pond = WATER_BY_ID['zarechye_pond'];

  const fast100 = stepManualDrilling(0, 0.2, save, pond, 'winter', true, 0, 100);
  const slow180 = stepManualDrilling(0, 0.2, save, pond, 'winter', true, 0, 180);
  assert.ok(fast100.delta > slow180.delta, '100 mm auger should drill faster than 180 mm auger');

  let rod = createNodderRod('hole_test', () => 0.1);
  assert.equal(rod.status, 'watching');
  let sawBite = false;
  for (let i = 0; i < 60; i++) {
    const step = stepNodderRod(rod, 0.25, pond, 130, i * 0.25, () => 0.2);
    rod = step.next;
    if (step.justBit) {
      sawBite = true;
      break;
    }
  }
  assert.equal(sawBite, true, 'Nodding winter rod should transition to bite_lift or bite_dip');
  assert.ok(rod.status === 'bite_lift' || rod.status === 'bite_dip');
  assert.ok(rod.hookedSpeciesId);
  assert.ok(Math.abs(rod.deflection) > 0.7);
});
