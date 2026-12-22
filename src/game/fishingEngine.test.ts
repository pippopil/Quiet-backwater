import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTIFACT_CATALOG } from './data/artifacts';
import { BAITS, LINES, REELS, RODS } from './data/catalog';
import { FISH_BY_ID, FISH_CATALOG } from './data/fishCatalog';
import { WATER_BODIES, WATER_BY_ID } from './data/waters';
import {
  applyGroundbaitBatchInSave,
  applyHardcoreRewardMultiplier,
  attemptLandingNetCapture,
  calculateBiteScore,
  calculateFishMarketPrice,
  calculateLevelFromXp,
  canTriggerBiteNow,
  canVehicleAccessWater,
  checkWaterUnlockStatus,
  clearGroundbaitInSave,
  computeBiteTiming,
  computeFishLengthCm,
  createActiveFight,
  createArtifactFight,
  evaluateBiteForecast,
  evaluateGroundbaitCraft,
  evaluateKeepnetCapacity,
  generateWeather,
  getFishBehaviorStyle,
  recordArtifactInSave,
  recordCatchInSave,
  rollArtifactCatch,
  selectHookedFish,
  stepFightPhysics,
} from './fishingEngine';
import { createInitialSaveState } from './storage';
import type { EquippedSetup, WeatherState } from './types';

test('catalog has 10 unique water bodies, 37 regular fish, 10 primary + 5 rare river fish, and 16 artifacts', () => {
  assert.equal(WATER_BODIES.length, 10);
  assert.equal(FISH_CATALOG.length, 52);
  assert.equal(ARTIFACT_CATALOG.length, 16);
  const validBaitIds = new Set(BAITS.map((b) => b.id));
  const seenIds = new Set<string>();
  const speciesInWaters = new Set<string>();
  const rareIds = new Set<string>();
  for (const water of WATER_BODIES) {
    assert.ok(water.featureTitle.length > 3);
    assert.ok(water.speciesIds.length >= 5);
    assert.ok(water.speciesIds.includes(water.rareSpeciesId), `${water.id} must include its rareSpeciesId`);
    const rareSp = FISH_BY_ID[water.rareSpeciesId];
    assert.ok(rareSp && rareSp.isRareSpecial, `${water.id} rare species missing isRareSpecial`);
    assert.equal(rareSp.exclusiveWaterId, water.id);
    assert.ok(rareSp.basePricePerKg >= 1600, `${rareSp.id} should be very valuable`);
    rareIds.add(water.rareSpeciesId);
    for (const spId of water.speciesIds) {
      assert.ok(FISH_BY_ID[spId], `Unknown species ${spId} in ${water.id}`);
      speciesInWaters.add(spId);
    }
  }
  for (const sp of FISH_CATALOG) {
    assert.ok(!seenIds.has(sp.id), `Duplicate species id ${sp.id}`);
    seenIds.add(sp.id);
    assert.ok(sp.optimalWaterTempMin < sp.optimalWaterTempMax, `${sp.id} water temp range invalid`);
    assert.ok(sp.wariness >= 0.1 && sp.wariness <= 0.95, `${sp.id} wariness out of bounds`);
    assert.ok(sp.groundbaitAffinity >= 0 && sp.groundbaitAffinity <= 1.5, `${sp.id} groundbaitAffinity invalid`);
    assert.ok(sp.minWeightKg < sp.avgWeightKg && sp.avgWeightKg < sp.trophyWeightKg && sp.trophyWeightKg < sp.maxWeightKg, `${sp.id} weight progression invalid`);
    assert.ok(sp.minDepthM < sp.maxDepthM, `${sp.id} depth range invalid`);
    assert.ok(sp.preferredBaits.length >= 1, `${sp.id} must have preferredBaits`);
    for (const baitId of sp.preferredBaits) {
      assert.ok(validBaitIds.has(baitId), `${sp.id} references unknown bait ${baitId}`);
    }
    assert.ok(speciesInWaters.has(sp.id), `Species ${sp.id} is not placed in any water body`);
  }
  assert.equal(rareIds.size, 10, 'Every water body must have its own distinct rare fish');
});

test('5 new rare river inhabitants live in flowing rivers and exhibit unique fight behaviors', () => {
  const newIds = [
    'rare_river_lamprey',
    'rare_volga_vyrezub',
    'rare_lenok_ruby',
    'rare_siberian_muksun',
    'rare_caspian_shemaya',
  ];
  const seenBehaviors = new Set<string>();
  const setup: EquippedSetup = {
    rodId: 'rod_feeder_river',
    reelId: 'reel_river3000',
    lineId: 'line_braid_28',
    baitId: 'worm',
    keepnetId: 'keepnet_starter',
    landingNetId: 'lnet_starter',
  };

  for (const id of newIds) {
    const sp = FISH_BY_ID[id];
    assert.ok(sp, `Missing species ${id}`);
    assert.equal(sp.isRareSpecial, true);
    assert.ok(sp.uniqueBehavior, `${id} must define uniqueBehavior`);
    assert.ok(sp.behaviorDescription && sp.behaviorDescription.length > 10);
    seenBehaviors.add(sp.uniqueBehavior);

    const water = WATER_BY_ID[sp.exclusiveWaterId ?? ''];
    assert.ok(water, `${id} missing valid exclusiveWaterId`);
    assert.ok(water.currentStrength >= 0.3, `${water.id} should be a flowing river`);
    assert.ok(water.speciesIds.includes(id), `${water.id} should contain ${id}`);

    const fight = stepFightPhysics(
      {
        speciesId: id,
        speciesName: sp.name,
        dragSetting: 55,
        weightKg: sp.avgWeightKg,
        lengthCm: 48,
        trophyRank: 'common',
        distanceM: 12,
        initialDistanceM: 12,
        lineTension: 40,
        fishStamina: sp.staminaBase,
        maxStamina: sp.staminaBase,
        fishRunning: true,
        fishRunTimer: 0,
        fishDirection: 0.4,
        overTensionTimer: 0,
        slackTimer: 0,
        status: 'active',
        isJumping: false,
      },
      setup,
      true,
      false,
      0.04,
      () => 0.1,
      water.currentStrength,
    );
    assert.ok(fight.behaviorHint && fight.behaviorHint.length > 5, `${id} should emit a unique behaviorHint`);
  }

  assert.equal(seenBehaviors.size, 5);
});

test('weather, water temperature, current, and wariness affect fishing bite scores realistically', () => {
  const pond = WATER_BY_ID['zarechye_pond'];
  const fastRiver = WATER_BY_ID['siberian_taiga_river'];
  const crucian = FISH_BY_ID['crucian'];
  const burbot = FISH_BY_ID['burbot'];
  const grayling = FISH_BY_ID['grayling'];
  const trout = FISH_BY_ID['trout'];
  const floatSetup: EquippedSetup = {
    rodId: 'rod_float_bamboo',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };

  const idealSummerDawn: WeatherState = {
    season: 'summer',
    condition: 'clear',
    timeOfDay: 'dawn',
    temperatureC: 20,
    waterTempC: 19,
    pressureMmHg: 755,
    pressureTrend: 'steady',
    windSpeedMs: 2,
    dayNumber: 1,
  };

  const harshWinterStorm: WeatherState = {
    season: 'winter',
    condition: 'storm',
    timeOfDay: 'night',
    temperatureC: -9,
    waterTempC: 2,
    pressureMmHg: 736,
    pressureTrend: 'falling',
    windSpeedMs: 11,
    dayNumber: 2,
  };

  const summerCrucianScore = calculateBiteScore(crucian, pond, idealSummerDawn, floatSetup, null, 1.5);
  const winterCrucianScore = calculateBiteScore(crucian, pond, harshWinterStorm, floatSetup, null, 1.5);
  assert.ok(summerCrucianScore > winterCrucianScore * 2.5, 'Crucian should bite far better on calm summer dawn');

  // Groundbait strongly boosts schooling peaceful fish (crucian) but barely affects ambush predator (pike)
  const withGroundbait = calculateBiteScore(
    crucian,
    pond,
    idealSummerDawn,
    floatSetup,
    { name: 'Смесь', bonus: 0.5, remainingCasts: 4 },
    1.5,
  );
  assert.ok(withGroundbait > summerCrucianScore * 1.4, 'Groundbait must meaningfully boost peaceful fish bite score');

  const pike = FISH_BY_ID['pike'];
  const spinSetup: EquippedSetup = {
    rodId: 'rod_spin_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'spinner',
  };
  const pikeBase = calculateBiteScore(pike, pond, idealSummerDawn, spinSetup, null, 2.0);
  const pikeGroundbait = calculateBiteScore(
    pike,
    pond,
    idealSummerDawn,
    spinSetup,
    { name: 'Смесь', bonus: 0.5, remainingCasts: 4 },
    2.0,
  );
  assert.ok(pikeBase > 0);
  assert.ok(pikeGroundbait / pikeBase < 1.15, 'Predatory pike should react far less to groundbait than crucian');

  // Fast-current species (grayling) bites significantly better in fast river than still pond
  const coolSpringDay: WeatherState = {
    season: 'spring',
    condition: 'overcast',
    timeOfDay: 'day',
    temperatureC: 11,
    waterTempC: 9,
    pressureMmHg: 754,
    pressureTrend: 'steady',
    windSpeedMs: 3,
    dayNumber: 5,
  };
  const graylingFast = calculateBiteScore(grayling, fastRiver, coolSpringDay, spinSetup, null, 2.0);
  const graylingStill = calculateBiteScore(grayling, pond, coolSpringDay, spinSetup, null, 2.0);
  assert.ok(graylingFast > graylingStill * 1.35, 'Grayling must prefer fast river current over still pond');

  // Wary trout rewards high-stealth fluorocarbon over thick low-stealth braid
  const fluoroSetup: EquippedSetup = {
    rodId: 'rod_spin_taiga',
    reelId: 'reel_river3000',
    lineId: 'line_fluoro_12',
    baitId: 'spinner',
  };
  const braidSetup: EquippedSetup = {
    rodId: 'rod_spin_taiga',
    reelId: 'reel_river3000',
    lineId: 'line_braid_28',
    baitId: 'spinner',
  };
  const troutFluoro = calculateBiteScore(trout, fastRiver, coolSpringDay, fluoroSetup, null, 2.5);
  const troutBraid = calculateBiteScore(trout, fastRiver, coolSpringDay, braidSetup, null, 2.5);
  assert.ok(troutFluoro > 0 && troutBraid > 0);
  assert.ok(troutFluoro > troutBraid * 1.2, 'Wary trout must bite noticeably better on stealthy fluorocarbon');

  // Incompatible bait/rig returns 0
  const invalidSetup: EquippedSetup = {
    rodId: 'rod_spin_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'bread',
  };
  assert.equal(calculateBiteScore(crucian, pond, idealSummerDawn, invalidSetup, null, 1.5), 0);

  // Cold-loving burbot prefers winter stormy night on feeder
  const feederSetup: EquippedSetup = {
    rodId: 'rod_feeder_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'minnow',
  };
  const burbotWinter = calculateBiteScore(burbot, WATER_BY_ID['mokhovoe_swamp'], harshWinterStorm, feederSetup, null, 6);
  const burbotSummer = calculateBiteScore(burbot, WATER_BY_ID['mokhovoe_swamp'], idealSummerDawn, feederSetup, null, 6);
  assert.ok(burbotWinter > burbotSummer * 2, 'Burbot should prefer cold winter stormy night');
});

test('calibrated bite forecast and realistic bite timing prevent instant bites', () => {
  const pond = WATER_BY_ID['zarechye_pond'];
  const goodWeather: WeatherState = {
    season: 'summer',
    condition: 'clear',
    timeOfDay: 'dawn',
    temperatureC: 20,
    waterTempC: 19,
    pressureMmHg: 755,
    pressureTrend: 'steady',
    windSpeedMs: 3,
    dayNumber: 1,
  };
  const starterSetup: EquippedSetup = {
    rodId: 'rod_float_bamboo',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };

  const forecast = evaluateBiteForecast(pond, goodWeather, starterSetup, null, 1.6);
  assert.ok(
    forecast.percent >= 45 && forecast.percent <= 85,
    `Starter dawn setup should have realistic non-saturated probability (got ${forecast.percent}%)`,
  );
  const boostedForecast = evaluateBiteForecast(
    pond,
    goodWeather,
    starterSetup,
    { name: 'Смесь', bonus: 0.65, remainingCasts: 4 },
    1.6,
  );
  assert.ok(boostedForecast.percent > forecast.percent, 'Groundbait should noticeably improve bite forecast');
  assert.ok(forecast.tip.length > 5);

  // Timing should feel like real fishing (never instant upon casting) and scale with forecast %
  const fastTiming = computeBiteTiming(90, 1.35, () => 0.5);
  const slowTiming = computeBiteTiming(30, 0.9, () => 0.5);
  assert.ok(fastTiming.waitSec < slowTiming.waitSec, 'Higher bite probability must shorten bite wait time');
  assert.ok(fastTiming.waitSec >= 7.5 && fastTiming.waitSec <= 16.5, `Peak wait should be ~8-16s (got ${fastTiming.waitSec}s)`);
  assert.ok(slowTiming.waitSec >= 20 && slowTiming.waitSec <= 42, `Low forecast wait should be ~20-42s (got ${slowTiming.waitSec}s)`);
  assert.ok(fastTiming.retryWaitSec >= 5.5, 'Retry wait after missed bite should not be instant');
  assert.ok(fastTiming.hookWindowSec > slowTiming.hookWindowSec, 'Higher rod sensitivity widens hook-set window');
});

test('hooked fish weight and allometric length stay within realistic biological bounds', () => {
  const water = WATER_BY_ID['volga_ilmen'];
  const weather = generateWeather(3, 'summer', 'dawn', () => 0.4);
  const setup: EquippedSetup = {
    rodId: 'rod_feeder_heavy',
    reelId: 'reel_taiga5000',
    lineId: 'line_braid_28',
    baitId: 'corn',
  };

  let seed = 0.13;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  for (let i = 0; i < 25; i++) {
    const result = selectHookedFish(water, weather, setup, null, 5.0, rng);
    assert.ok(result);
    assert.ok(result.weightKg >= result.species.minWeightKg);
    assert.ok(result.weightKg <= result.species.maxWeightKg);
    const expectedLen = computeFishLengthCm(result.species, result.weightKg);
    assert.equal(result.lengthCm, expectedLen);
    assert.ok(result.lengthCm >= 12 && result.lengthCm <= 250);
  }
});

test('fight physics lands fish on strong tackle and snaps line when overloaded', () => {
  const crucian = FISH_BY_ID['crucian'];
  const setup: EquippedSetup = {
    rodId: 'rod_float_bamboo',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };
  let fight = createActiveFight(crucian, 0.5, 28, 'common', 10);
  for (let i = 0; i < 200 && fight.status === 'active'; i++) {
    fight = stepFightPhysics(fight, setup, true, false, 0.05, () => 0.9);
  }
  assert.equal(fight.status, 'landed');

  // Heavy catfish on starter 4kg line with maxed drag + pulling rod snaps the line
  const catfish = FISH_BY_ID['catfish'];
  let heavyFight = createActiveFight(catfish, 35, 168, 'trophy', 25);
  heavyFight.dragSetting = 1.0;
  heavyFight.fishRunning = true;
  heavyFight.fishRunTimer = 10;
  for (let i = 0; i < 120 && heavyFight.status === 'active'; i++) {
    heavyFight = stepFightPhysics(heavyFight, setup, true, true, 0.05, () => 0.1);
  }
  assert.equal(heavyFight.status, 'snapped');
});

test('groundbait crafting produces positive market profit and quality score', () => {
  const craft = evaluateGroundbaitCraft('ing_sunflower_cake', 'ing_anise', 'ing_corn_crushed');
  assert.ok(craft);
  assert.ok(craft.quality >= 40 && craft.quality <= 100);
  assert.ok(craft.marketValue > craft.totalCost);
  assert.equal(craft.profit, craft.marketValue - craft.totalCost);
  assert.ok(craft.attractBonus > 0.3);
});

test('remote waters enforce vehicle access, level, and money requirements', () => {
  const swampWater = WATER_BY_ID['mokhovoe_swamp'];
  const arcticWater = WATER_BY_ID['polar_fjord'];

  assert.equal(canVehicleAccessWater('sedan', swampWater), false);
  assert.equal(canVehicleAccessWater('offroad', swampWater), false);
  assert.equal(canVehicleAccessWater('swamp_buggy', swampWater), true);
  assert.equal(canVehicleAccessWater('hovercraft', swampWater), true);

  assert.equal(canVehicleAccessWater('swamp_buggy', arcticWater), false);
  assert.equal(canVehicleAccessWater('hovercraft', arcticWater), true);

  const save = createInitialSaveState();
  const lockedCheck = checkWaterUnlockStatus(save, 'mokhovoe_swamp');
  assert.equal(lockedCheck.unlocked, false);
  assert.equal(lockedCheck.canUnlockNow, false);

  save.level = 6;
  save.money = 35000;
  save.ownedVehicleIds.push('swamp_buggy');
  const readyCheck = checkWaterUnlockStatus(save, 'mokhovoe_swamp');
  assert.equal(readyCheck.canUnlockNow, true);
});

test('diary records personal kg bests and market pricing rewards trophies', () => {
  const pike = FISH_BY_ID['pike'];
  const commonPrice = calculateFishMarketPrice(pike, 2.0);
  const trophyPrice = calculateFishMarketPrice(pike, 9.0);
  assert.ok(trophyPrice > commonPrice * 4);

  let save = createInitialSaveState();
  save = recordCatchInSave(
    save,
    {
      uid: '1',
      speciesId: 'pike',
      speciesName: pike.name,
      weightKg: 3.2,
      lengthCm: 76,
      waterId: 'zarechye_pond',
      waterName: 'Пруд',
      caughtAt: 'День 1',
      trophyRank: 'common',
      marketPrice: 1200,
      xpEarned: 100,
      isNewRecord: true,
    },
    true,
  );
  assert.equal(save.diary['pike'].maxWeightKg, 3.2);
  assert.equal(save.keepnet.length, 1);

  save = recordCatchInSave(
    save,
    {
      uid: '2',
      speciesId: 'pike',
      speciesName: pike.name,
      weightKg: 7.4,
      lengthCm: 100,
      waterId: 'glukhoe_peat',
      waterName: 'Глухое',
      caughtAt: 'День 2',
      trophyRank: 'large',
      marketPrice: 3500,
      xpEarned: 220,
      isNewRecord: true,
    },
    false,
  );
  assert.equal(save.diary['pike'].maxWeightKg, 7.4);
  assert.equal(save.diary['pike'].caughtCount, 2);
  assert.equal(save.keepnet.length, 1);
  assert.ok(calculateLevelFromXp(save.xp).level >= 2);
});

test('exclusive rare water fish bites very rarely yet yields huge market value', () => {
  const pond = WATER_BY_ID['zarechye_pond'];
  const weather: WeatherState = {
    season: 'summer',
    condition: 'clear',
    timeOfDay: 'dawn',
    temperatureC: 20,
    waterTempC: 19,
    pressureMmHg: 755,
    pressureTrend: 'steady',
    windSpeedMs: 2.5,
    dayNumber: 1,
  };
  const setup: EquippedSetup = {
    rodId: 'rod_float_bamboo',
    reelId: 'reel_classic',
    lineId: 'line_fluoro_12',
    baitId: 'dough',
  };

  let seed = 42;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  let rareHits = 0;
  const trials = 400;
  for (let i = 0; i < trials; i++) {
    const res = selectHookedFish(pond, weather, setup, null, 1.8, rng);
    if (res?.species.id === pond.rareSpeciesId) rareHits++;
  }
  const rareRate = rareHits / trials;
  assert.ok(rareHits >= 1, 'Rare fish must be catchable under matching conditions');
  assert.ok(rareRate < 0.14, `Rare fish must bite rarely (got ${(rareRate * 100).toFixed(1)}%)`);

  const koi = FISH_BY_ID['rare_golden_koi'];
  const crucian = FISH_BY_ID['crucian'];
  assert.ok(
    calculateFishMarketPrice(koi, koi.avgWeightKg) > calculateFishMarketPrice(crucian, crucian.avgWeightKg) * 20,
    'Rare golden koi must be dramatically more valuable than common crucian',
  );
});

test('sunken artifacts can be snagged, reeled in safely, stored, and sold for rubles', () => {
  const river = WATER_BY_ID['siberian_taiga_river'];
  const setup: EquippedSetup = {
    rodId: 'rod_feeder_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };

  // Force low RNG roll -> must snag an artifact valid for siberian_taiga_river
  const snagged = rollArtifactCatch(river, setup, 6.0, () => 0.01);
  assert.ok(snagged, 'Low RNG roll should snag a sunken artifact');
  assert.ok(
    !snagged.artifact.waterIds || snagged.artifact.waterIds.includes(river.id),
    'Snagged artifact must belong to current water biome',
  );
  assert.ok(snagged.marketPrice >= 100);

  // High RNG roll -> no artifact snag
  assert.equal(rollArtifactCatch(river, setup, 6.0, () => 0.99), null);

  // Reeling in a sunken artifact lands cleanly without snapping starter line
  let fight = createArtifactFight(snagged.artifact, 14);
  for (let i = 0; i < 200 && fight.status === 'active'; i++) {
    fight = stepFightPhysics(fight, setup, true, false, 0.05, () => 0.5);
  }
  assert.equal(fight.status, 'landed');

  // Persisting and selling an artifact updates foundArtifactIds, artifacts array, and money
  let save = createInitialSaveState();
  const caughtArt = {
    uid: 'art_test_1',
    artifactId: snagged.artifact.id,
    name: snagged.artifact.name,
    era: snagged.artifact.era,
    rarity: snagged.artifact.rarity,
    weightKg: snagged.artifact.weightKg,
    marketPrice: snagged.marketPrice,
    xpEarned: snagged.artifact.xpReward,
    waterId: river.id,
    waterName: river.name,
    foundAt: 'День 1',
    isFirstDiscovery: true,
  };
  save = recordArtifactInSave(save, caughtArt, false);
  assert.equal(save.artifacts.length, 1);
  assert.ok(save.foundArtifactIds.includes(snagged.artifact.id));

  const moneyBefore = save.money;
  save = recordArtifactInSave(save, { ...caughtArt, uid: 'art_test_2' }, true);
  assert.equal(save.money, moneyBefore + caughtArt.marketPrice);
  assert.equal(save.artifacts.length, 1);
});

test('hardcore mode gates spinning bites to active retrieve and grants mastery bonuses', () => {
  assert.equal(canTriggerBiteNow('spinning', true, false), false, 'Hardcore spinning requires active retrieve');
  assert.equal(canTriggerBiteNow('spinning', true, true), true, 'Hardcore spinning strikes during retrieve');
  assert.equal(canTriggerBiteNow('float', true, false), true, 'Hardcore float bites while watching bobber');
  assert.equal(canTriggerBiteNow('feeder', true, false), true, 'Hardcore feeder bites on rod tip quiver');
  assert.equal(canTriggerBiteNow('spinning', false, false), true, 'Standard spinning can bite anytime');

  const normalRewards = applyHardcoreRewardMultiplier(1000, 200, false);
  assert.deepEqual(normalRewards, { marketPrice: 1000, xpEarned: 200 });

  const hardcoreRewards = applyHardcoreRewardMultiplier(1000, 200, true);
  assert.deepEqual(hardcoreRewards, { marketPrice: 1150, xpEarned: 250 });
});

test('groundbait batches can be applied, switched mid-session, depleted cleanly, and cleared', () => {
  let save = createInitialSaveState();
  assert.ok(save.groundbaitBatches.length >= 2, 'Starter save should include at least 2 groundbait batches');
  const [firstBatch, secondBatch] = save.groundbaitBatches;
  const firstPortions = firstBatch.portions;

  save = applyGroundbaitBatchInSave(save, firstBatch.id);
  assert.equal(save.activeGroundbait?.name, firstBatch.name);
  assert.equal(save.activeGroundbait?.remainingCasts, 5);
  assert.equal(
    save.groundbaitBatches.find((b) => b.id === firstBatch.id)?.portions,
    firstPortions - 1,
  );

  // Switch directly to second groundbait while first is still active
  save = applyGroundbaitBatchInSave(save, secondBatch.id);
  assert.equal(save.activeGroundbait?.name, secondBatch.name);
  assert.equal(save.activeGroundbait?.bonus, secondBatch.attractBonus);

  // Clear active groundbait
  save = clearGroundbaitInSave(save);
  assert.equal(save.activeGroundbait, null);

  // Depleting last portion removes batch from inventory
  const singlePortionSave = {
    ...save,
    groundbaitBatches: [{ ...firstBatch, id: 'gb_single', portions: 1 }],
  };
  const depleted = applyGroundbaitBatchInSave(singlePortionSave, 'gb_single');
  assert.equal(depleted.groundbaitBatches.length, 0);
  assert.equal(depleted.activeGroundbait?.name, firstBatch.name);
});

test('fish species exhibit distinct fight habits and large fish require landing net near shore', () => {
  assert.equal(getFishBehaviorStyle(FISH_BY_ID['pike']), 'acrobat_jumper');
  assert.equal(getFishBehaviorStyle(FISH_BY_ID['catfish']), 'bottom_tank');
  assert.equal(getFishBehaviorStyle(FISH_BY_ID['perch']), 'jerky_striker');
  assert.equal(getFishBehaviorStyle(FISH_BY_ID['crucian']), 'cautious_nibbler');

  const pike = FISH_BY_ID['pike'];
  const strongSetup: EquippedSetup = {
    rodId: 'rod_spin_taiga',
    reelId: 'reel_taiga5000',
    lineId: 'line_braid_28',
    baitId: 'wobbler',
    keepnetId: 'keepnet_starter',
    landingNetId: 'lnet_starter',
  };

  let fight = createActiveFight(pike, 4.2, 84, 'large', 12);
  assert.equal(fight.requiresLandingNet, true);

  // Reel big fish close to shore -> it pauses in landing net range rather than auto-landing
  for (let i = 0; i < 200 && fight.status === 'active' && !fight.needsLandingNetNow; i++) {
    fight = stepFightPhysics(fight, strongSetup, true, false, 0.05, () => 0.9);
  }
  assert.equal(fight.status, 'active');
  assert.equal(fight.needsLandingNetNow, true, 'Big fish near bank must prompt for landing net');
  assert.ok(fight.distanceM <= 3.8);

  // Scooping with landing net completes the catch cleanly
  const landed = attemptLandingNetCapture(fight, strongSetup);
  assert.equal(landed.status, 'landed');
  assert.equal(landed.distanceM, 0);
});

test('keepnet capacity enforces strictly weight-based limits and expands with upgraded keepnets', () => {
  let save = createInitialSaveState();
  const starterCap = evaluateKeepnetCapacity(save, 1.5);
  assert.equal(starterCap.maxWeightKg, 8);
  assert.equal(starterCap.canFitIncoming, true);

  // Add 8 small fish (0.5 kg each = 4.0 kg total) -> must STILL fit (no piece-count cap)
  for (let i = 0; i < 8; i++) {
    save = recordCatchInSave(
      save,
      {
        uid: `small_${i}`,
        speciesId: 'crucian',
        speciesName: 'Карась',
        weightKg: 0.5,
        lengthCm: 24,
        waterId: 'zarechye_pond',
        waterName: 'Пруд',
        caughtAt: 'День 1',
        trophyRank: 'common',
        marketPrice: 120,
        xpEarned: 20,
        isNewRecord: false,
      },
      true,
    );
  }
  const midCheck = evaluateKeepnetCapacity(save, 1.5);
  assert.equal(midCheck.currentCount, 8);
  assert.equal(midCheck.currentWeightKg, 4);
  assert.equal(midCheck.canFitIncoming, true, 'Keepnet must not block by fish piece count');

  // Add 3.2 kg pike -> 7.2 kg total, so an incoming 1.5 kg fish overflows 8 kg
  save = recordCatchInSave(
    save,
    {
      uid: 'k1',
      speciesId: 'pike',
      speciesName: 'Щука',
      weightKg: 3.2,
      lengthCm: 76,
      waterId: 'zarechye_pond',
      waterName: 'Пруд',
      caughtAt: 'День 1',
      trophyRank: 'large',
      marketPrice: 1400,
      xpEarned: 110,
      isNewRecord: true,
    },
    true,
  );
  const overflowCheck = evaluateKeepnetCapacity(save, 1.5);
  assert.equal(overflowCheck.canFitIncoming, false);
  assert.ok(overflowCheck.overflowReason && overflowCheck.overflowReason.length > 5);

  // Upgrading keepnet to keepnet_river (25 kg) allows fitting the incoming fish
  save = {
    ...save,
    ownedKeepnetIds: ['keepnet_starter', 'keepnet_river'],
    equipped: { ...save.equipped, keepnetId: 'keepnet_river' },
  };
  const upgradedCheck = evaluateKeepnetCapacity(save, 1.5);
  assert.equal(upgradedCheck.canFitIncoming, true);
  assert.equal(upgradedCheck.maxWeightKg, 25);
});

test('expanded shop catalog attaches fish-trait specializations and spinning retrieve styles influence bite scores', () => {
  assert.ok(RODS.length >= 14, 'Expected expanded rods catalog');
  assert.ok(REELS.length >= 8, 'Expected expanded reels catalog');
  assert.ok(LINES.length >= 8, 'Expected expanded lines catalog');
  assert.ok(BAITS.length >= 20, 'Expected expanded baits catalog');

  for (const item of [...RODS, ...REELS, ...LINES, ...BAITS]) {
    assert.ok(item.specialization && item.specialization.tags.length > 0, `${item.id} missing trait tags`);
    assert.ok(item.specialization.targetSummary.length > 4, `${item.id} missing targetSummary`);
  }

  const river = WATER_BY_ID['volga_ilmen'];
  const weather = generateWeather(4, 'autumn', 'dusk', () => 0.45);
  const zander = FISH_BY_ID['zander'];
  const pike = FISH_BY_ID['pike'];

  const jigSetup: EquippedSetup = {
    rodId: 'rod_spin_taiga',
    reelId: 'reel_river3000',
    lineId: 'line_fluoro_12',
    baitId: 'rattlin',
  };

  const zanderJig = calculateBiteScore(zander, river, weather, jigSetup, null, 5.5, 'jig');
  const zanderSteady = calculateBiteScore(zander, river, weather, jigSetup, null, 5.5, 'steady');
  assert.ok(zanderJig > zanderSteady, 'Bottom zander must prefer jigging retrieve over steady');

  const pikeTwitch = calculateBiteScore(pike, river, weather, jigSetup, null, 2.5, 'twitch');
  const pikeJig = calculateBiteScore(pike, river, weather, jigSetup, null, 2.5, 'jig');
  assert.ok(pikeTwitch > pikeJig, 'Ambush pike must respond better to twitching than deep jig');
});

test('fish near or above tackle limits escalate tension, strip line harder, and trigger overload warnings', () => {
  const carp = FISH_BY_ID['carp'];
  const lightSetup: EquippedSetup = {
    rodId: 'rod_float_bamboo', // 4 kg -> weak link
    reelId: 'reel_classic', // 4.5 kg
    lineId: 'line_mono_4', // 4.5 kg
    baitId: 'corn',
  };
  const midSetup: EquippedSetup = {
    rodId: 'rod_feeder_start', // 9.5 kg -> weak link
    reelId: 'reel_river3000', // 12 kg
    lineId: 'line_fluoro_12', // 12 kg
    baitId: 'corn',
  };
  const strongSetup: EquippedSetup = {
    rodId: 'rod_feeder_titan', // 82 kg
    reelId: 'reel_taiga_heavy', // 55 kg
    lineId: 'line_braid_55', // 55 kg
    baitId: 'corn',
  };

  // A 6.2 kg carp (fightPower 1.25 -> load 7.75 kg) severely overloads starter 4 kg tackle and pushes 9.5 kg mid gear near limit
  const baseFight = createActiveFight(carp, 6.2, 68, 'large', 16);
  baseFight.fishRunning = true;
  baseFight.fishRunTimer = 5;

  const lightStep = stepFightPhysics({ ...baseFight }, lightSetup, true, false, 0.05, () => 0.5);
  const midStep = stepFightPhysics({ ...baseFight }, midSetup, true, false, 0.05, () => 0.5);
  const strongStep = stepFightPhysics({ ...baseFight }, strongSetup, true, false, 0.05, () => 0.5);

  assert.equal(lightStep.overloadWarning, 'overloaded');
  assert.equal(lightStep.weakestGearLabel, 'Удилище');
  assert.equal(midStep.overloadWarning, 'near_limit');
  assert.equal(strongStep.overloadWarning, undefined);
  assert.ok(lightStep.lineTension > strongStep.lineTension + 25, 'Overloaded tackle should spike tension much higher');
  assert.ok(lightStep.fishStamina > strongStep.fishStamina, 'Fish should resist stamina drain more on overloaded tackle');
  assert.ok(lightStep.distanceM > strongStep.distanceM, 'Fish should strip line instead of coming in easily on weak gear');
});

import { getLureDepthProfile, stepSpinningLureDepth } from './fishingEngine';

test('strict ichthyology gating prevents peaceful fish like roach from biting spinning lures', () => {
  const pond = WATER_BY_ID['zarechye_pond'];
  const weather = generateWeather(1, 'summer', 'dawn', () => 0.45);
  const roach = FISH_BY_ID['roach'];
  const crucian = FISH_BY_ID['crucian'];
  const bream = FISH_BY_ID['bream'];
  const pike = FISH_BY_ID['pike'];

  const rudd = FISH_BY_ID['rudd'];
  const shemaya = FISH_BY_ID['rare_caspian_shemaya'];
  const ruffe = FISH_BY_ID['ruffe'];
  const smelt = FISH_BY_ID['smelt'];
  const burbot = FISH_BY_ID['burbot'];
  const lamprey = FISH_BY_ID['rare_river_lamprey'];
  const eel = FISH_BY_ID['rare_peat_eel'];
  const sleeper = FISH_BY_ID['sleeper'];
  const sabrefish = FISH_BY_ID['sabrefish'];
  const beluga = FISH_BY_ID['rare_beluga'];

  for (const lureId of ['spinner', 'wobbler', 'jig', 'spoon', 'crankbait', 'rattlin']) {
    const spinSetup: EquippedSetup = {
      rodId: 'rod_spin_start',
      reelId: 'reel_classic',
      lineId: 'line_fluoro_12',
      baitId: lureId,
    };
    assert.equal(
      calculateBiteScore(roach, pond, weather, spinSetup, null, 2.2, 'steady', 1.2),
      0,
      `Peaceful roach must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(crucian, pond, weather, spinSetup, null, 2.2, 'steady', 1.2),
      0,
      `Peaceful crucian must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(bream, WATER_BY_ID['volga_ilmen'], weather, spinSetup, null, 4.2, 'jig', 3.5),
      0,
      `Peaceful bream must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(rudd, pond, weather, spinSetup, null, 1.5, 'steady', 0.6),
      0,
      `Rudd must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(shemaya, WATER_BY_ID['caspian_delta'], weather, spinSetup, null, 2.0, 'steady', 0.6),
      0,
      `Shemaya must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(ruffe, pond, weather, spinSetup, null, 2.5, 'jig', 2.2),
      0,
      `Ruffe must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(smelt, WATER_BY_ID['karelian_skalistaya'], weather, spinSetup, null, 4.0, 'steady', 1.5),
      0,
      `Smelt must have 0 score on ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(burbot, WATER_BY_ID['mokhovoe_swamp'], weather, spinSetup, null, 5.0, 'jig', 4.5),
      0,
      `Burbot must have 0 score on spinning lure ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(lamprey, WATER_BY_ID['svetlaya_river'], weather, spinSetup, null, 3.0, 'jig', 2.8),
      0,
      `Lamprey must have 0 score on spinning lure ${lureId}`,
    );
    assert.equal(
      calculateBiteScore(eel, WATER_BY_ID['glukhoe_peat'], weather, spinSetup, null, 3.5, 'jig', 3.0),
      0,
      `Peat eel must have 0 score on spinning lure ${lureId}`,
    );
    if (lureId !== 'jig') {
      assert.equal(
        calculateBiteScore(sleeper, pond, weather, spinSetup, null, 1.5, 'steady', 0.8),
        0,
        `Small sleeper must have 0 score on ${lureId}`,
      );
    }
    if (lureId !== 'spinner') {
      assert.equal(
        calculateBiteScore(sabrefish, WATER_BY_ID['volga_ilmen'], weather, spinSetup, null, 3.0, 'steady', 0.7),
        0,
        `Sabrefish must have 0 score on ${lureId}`,
      );
    }
    if (lureId === 'spinner' || lureId === 'crankbait') {
      assert.equal(
        calculateBiteScore(beluga, WATER_BY_ID['caspian_delta'], weather, spinSetup, null, 8.0, 'steady', 2.0),
        0,
        `Beluga must have 0 score on small ${lureId}`,
      );
    }
  }

  // Sabrefish does not eat bread crumbs on float
  assert.equal(
    calculateBiteScore(
      sabrefish,
      WATER_BY_ID['volga_ilmen'],
      weather,
      { rodId: 'rod_float_bolognese', reelId: 'reel_classic', lineId: 'line_fluoro_12', baitId: 'bread' },
      null,
      2.5,
      'steady',
      0.7,
    ),
    0,
  );

  // Small ruffe and smelt must not strike large ice predator lures
  for (const iceLure of ['ice_balancer', 'ice_spoon', 'rattlin']) {
    const iceSetup: EquippedSetup = {
      rodId: 'rod_ice_spinner',
      reelId: 'reel_classic',
      lineId: 'line_fluoro_12',
      baitId: iceLure,
    };
    assert.equal(calculateBiteScore(ruffe, pond, weather, iceSetup, null, 3.0), 0);
    assert.equal(calculateBiteScore(smelt, WATER_BY_ID['karelian_skalistaya'], weather, iceSetup, null, 4.0), 0);
  }

  // Casting a spinner 100 times on zarechye_pond must NEVER select roach, crucian, rudd, sleeper, bleak, gudgeon, or ruffe
  let seed = 17;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const spinSetup: EquippedSetup = {
    rodId: 'rod_spin_start',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'spinner',
  };
  assert.ok(calculateBiteScore(pike, pond, weather, spinSetup, null, 2.0, 'steady', 1.2) > 0);
  const banned = new Set(['roach', 'crucian', 'crucian_silver', 'rudd', 'sleeper', 'bleak', 'gudgeon', 'ruffe']);
  for (let i = 0; i < 100; i++) {
    const hooked = selectHookedFish(pond, weather, spinSetup, null, 2.0, rng, 'steady', 1.2);
    assert.ok(hooked);
    assert.ok(!banned.has(hooked.species.id), `Unexpected ${hooked.species.id} on spinner #3`);
  }
});

test('bait depth vs fish feedingLayer and dynamic spinning lure sink depth work physically', () => {
  const river = WATER_BY_ID['volga_ilmen'];
  const weather = generateWeather(2, 'summer', 'day', () => 0.45);
  const asp = FISH_BY_ID['asp']; // surface predator
  const zander = FISH_BY_ID['zander']; // bottom predator
  const bream = FISH_BY_ID['bream']; // bottom peaceful

  const spinSetup: EquippedSetup = {
    rodId: 'rod_spin_taiga',
    reelId: 'reel_river3000',
    lineId: 'line_fluoro_12',
    baitId: 'spinner',
  };
  const aspShallow = calculateBiteScore(asp, river, weather, spinSetup, null, 6.0, 'steady', 0.6);
  const aspDeep = calculateBiteScore(asp, river, weather, spinSetup, null, 6.0, 'steady', 5.4);
  assert.ok(aspShallow > aspDeep * 1.8, 'Surface-feeding asp should bite much better near surface than at 5.4m bottom');

  const zanderBottom = calculateBiteScore(zander, river, weather, spinSetup, null, 6.0, 'jig', 5.4);
  const zanderSurface = calculateBiteScore(zander, river, weather, spinSetup, null, 6.0, 'jig', 0.5);
  assert.ok(zanderBottom > zanderSurface * 1.8, 'Bottom-feeding zander should strongly prefer lure near bottom');

  const floatSetup: EquippedSetup = {
    rodId: 'rod_float_match',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };
  const breamBottom = calculateBiteScore(bream, river, weather, floatSetup, null, 5.0, 'steady', 4.5);
  const breamTop = calculateBiteScore(bream, river, weather, floatSetup, null, 5.0, 'steady', 0.4);
  assert.ok(breamBottom > breamTop * 1.8, 'Bottom-feeding bream must prefer deep float presentation near bottom');

  // Verify dynamic sinking/rising lure depth math
  const jigProf = getLureDepthProfile('jig');
  assert.ok(jigProf.sinkRateMs > getLureDepthProfile('wobbler').sinkRateMs);
  let lureD = 0.25;
  for (let i = 0; i < 40; i++) {
    lureD = stepSpinningLureDepth(lureD, 5.0, 'jig', 'jig', false, 0.1);
  }
  assert.ok(lureD > 3.2, `Jig paused in water should sink deep (got ${lureD}m)`);
  const afterRetrieve = stepSpinningLureDepth(lureD, 5.0, 'jig', 'jig', true, 1.0);
  assert.ok(afterRetrieve < lureD, 'Reeling a jig should lift it off the bottom');
});

