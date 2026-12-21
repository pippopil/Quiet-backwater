import test from 'node:test';
import assert from 'node:assert/strict';
import { BAIT_BY_ID, ECHO_SOUNDERS, ECHO_SOUNDER_BY_ID } from './data/catalog';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import { buildSonarProfile, evaluateDepthAtPoint, getDeepPitsForWater } from './echoSounder';
import { calculateBiteScore, calculateFishMarketPrice, calculateLevelFromXp, generateWeather } from './fishingEngine';
import { pickAnglerPhrase } from './audioAmbience';

test('echo sounder catalog has 5 ascending tiers with progressive capabilities', () => {
  assert.equal(ECHO_SOUNDERS.length, 5);
  for (let i = 1; i < ECHO_SOUNDERS.length; i++) {
    assert.ok(ECHO_SOUNDERS[i].price > ECHO_SOUNDERS[i - 1].price);
    assert.ok(ECHO_SOUNDERS[i].tier > ECHO_SOUNDERS[i - 1].tier);
    assert.ok(ECHO_SOUNDERS[i].maxDepthM > ECHO_SOUNDERS[i - 1].maxDepthM);
  }
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_pocket'].showFishDots, false);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_pocket'].acousticPing, true);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_river'].showFishDots, true);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_dual'].showFishArcs, true);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_pitfinder'].showDeepPits, true);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_sidescan'].showSpeciesHint, true);
  assert.equal(ECHO_SOUNDER_BY_ID['sonar_sidescan'].showSideScan, true);
});

test('deep catfish pits deepen water, flag sonar catfish signals, and boost bottom feeder bite score', () => {
  const ilmen = WATER_BY_ID['volga_ilmen'];
  const pits = getDeepPitsForWater('volga_ilmen');
  assert.ok(pits.length >= 2);
  const pit = pits[0];
  const depthEval = evaluateDepthAtPoint(ilmen, pit.x, pit.z, 4.0);
  assert.equal(depthEval.inPit, true);
  assert.ok(depthEval.depthM > 7.0);
  assert.ok(depthEval.catfishPitBonus > 1.8);

  const sonar = ECHO_SOUNDER_BY_ID['sonar_sidescan'];
  const profile = buildSonarProfile(ilmen, sonar, pit.x, pit.z, 4.0, 21, 5.2, 24, true);
  assert.equal(profile.inPit, true);
  assert.equal(profile.hasCatfishSignal, true);
  assert.equal(profile.bottomSamples.length, 32);
  assert.equal(profile.sideScanLeft?.length, 24);
  assert.equal(profile.sideScanRight?.length, 24);
  assert.equal(profile.sideScanPitSide, 'center');

  assert.ok(BAIT_BY_ID['chicken_liver']);
  assert.ok(BAIT_BY_ID['catfish_pellet']);

  const weather = { ...generateWeather(1, 'summer', 'night', () => 0.4), waterTempC: 21 };
  const setup = {
    rodId: 'rod_feeder_titan',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'chicken_liver',
  };
  const baseScore = calculateBiteScore(
    FISH_BY_ID['catfish'],
    ilmen,
    weather,
    setup,
    null,
    8.5,
    'steady',
    8.5,
    1.0,
  );
  const pitScore = calculateBiteScore(
    FISH_BY_ID['catfish'],
    ilmen,
    weather,
    setup,
    null,
    depthEval.depthM,
    'steady',
    depthEval.depthM,
    depthEval.catfishPitBonus,
  );
  assert.ok(pitScore > baseScore * 2.2, `Expected pit bonus (${pitScore}) to exceed 2.2x base (${baseScore})`);
});

test('rebalanced XP curve and market pricing keep healthy progression and angler phrases work', () => {
  const lvl1 = calculateLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.nextLevelXp, 340);
  assert.equal(calculateLevelFromXp(250).level, 1);
  assert.equal(calculateLevelFromXp(340).level, 2);

  const pike = FISH_BY_ID['pike'];
  const common = calculateFishMarketPrice(pike, 2.0);
  const trophy = calculateFishMarketPrice(pike, 9.0);
  assert.ok(trophy > common * 5);

  for (const kind of ['idle', 'cough', 'exert', 'missed', 'snap', 'trophy', 'catch'] as const) {
    const line = pickAnglerPhrase(kind, () => 0.1);
    assert.ok(line.length > 4);
  }
});
