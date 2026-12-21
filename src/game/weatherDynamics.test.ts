import assert from 'node:assert/strict';
import test from 'node:test';
import { FISH_BY_ID } from './data/fishCatalog';
import { WATER_BY_ID } from './data/waters';
import { advanceTimeOfDay, calculateBiteScore, generateWeather } from './fishingEngine';
import {
  computeHourlyBiteCurve,
  computePressureJumpMultiplier,
  computeWindDirectionMultiplier,
  describePressureJump,
  formatPressureDelta,
  getWindThermalKind,
} from './weatherDynamics';

test('generateWeather and advanceTimeOfDay produce pressure jumps and wind directions', () => {
  const w = generateWeather(1, 'summer', 'dawn', () => 0.3);
  assert.ok(typeof w.pressureDeltaMmHg === 'number');
  assert.ok(w.windDirection);

  const next = advanceTimeOfDay(w, () => 0.6);
  assert.ok(typeof next.pressureDeltaMmHg === 'number');
  assert.ok(next.windDirection);
  assert.ok(next.pressureMmHg >= 726 && next.pressureMmHg <= 780);
});

test('pressure jumps and wind direction affect bite scoring realistically', () => {
  const perch = FISH_BY_ID['perch'];
  const carp = FISH_BY_ID['carp'] ?? FISH_BY_ID['crucian_carp'];

  // Severe pressure jump suppresses wary peaceful fish while moderate drop boosts predators
  const calmPeaceful = computePressureJumpMultiplier(0.5, 'steady', carp);
  const shockPeaceful = computePressureJumpMultiplier(-8.0, 'falling', carp);
  assert.ok(calmPeaceful > shockPeaceful);

  const dropPredator = computePressureJumpMultiplier(-5.0, 'falling', perch);
  const risePredator = computePressureJumpMultiplier(5.0, 'rising', perch);
  assert.ok(dropPredator > risePredator);

  assert.equal(getWindThermalKind('SW'), 'warm_onshore');
  assert.equal(getWindThermalKind('NE'), 'cold_offshore');
  const warmMult = computeWindDirectionMultiplier('SW', 4.5, carp);
  const coldMult = computeWindDirectionMultiplier('NE', 4.5, carp);
  assert.ok(warmMult > coldMult);

  assert.equal(describePressureJump(-8.2).tone, 'warn');
  assert.equal(describePressureJump(0.5).tone, 'good');
  assert.equal(formatPressureDelta(4.2), '+4 мм');
  assert.equal(formatPressureDelta(-3.1), '-3 мм');

  const pond = WATER_BY_ID['zarechye_pond'];
  const baseWeather = {
    season: 'summer' as const,
    condition: 'partly_cloudy' as const,
    timeOfDay: 'dawn' as const,
    timeHours: 7.0,
    temperatureC: 20,
    waterTempC: 19,
    pressureMmHg: 752,
    pressureTrend: 'steady' as const,
    pressureDeltaMmHg: 0.4,
    windSpeedMs: 4.0,
    windDirection: 'SW' as const,
    dayNumber: 1,
  };
  const harshWeather = {
    ...baseWeather,
    pressureTrend: 'rising' as const,
    pressureDeltaMmHg: 8.5,
    windDirection: 'NE' as const,
  };
  const setup = {
    rodId: 'rod_float_bamboo',
    reelId: 'reel_classic',
    lineId: 'line_mono_4',
    baitId: 'worm',
  };
  const sGood = calculateBiteScore(carp, pond, baseWeather, setup, null, 2.0);
  const sHarsh = calculateBiteScore(carp, pond, harshWeather, setup, null, 2.0);
  assert.ok(sGood > sHarsh, `Expected favorable weather (${sGood}) to beat pressure jump + cold wind (${sHarsh})`);
});

test('computeHourlyBiteCurve returns 24 hours peaking at dawn and dusk', () => {
  const weather = {
    season: 'summer' as const,
    condition: 'clear' as const,
    timeOfDay: 'dawn' as const,
    timeHours: 6.5,
    temperatureC: 22,
    waterTempC: 20,
    pressureMmHg: 754,
    pressureTrend: 'steady' as const,
    pressureDeltaMmHg: 0,
    windSpeedMs: 3.0,
    windDirection: 'SW' as const,
    dayNumber: 1,
  };
  const curve = computeHourlyBiteCurve(weather, WATER_BY_ID['zarechye_pond']);
  assert.equal(curve.length, 24);
  assert.equal(curve.filter((p) => p.isCurrent).length, 1);
  assert.equal(curve[6].isCurrent, true);
  assert.ok(curve[6].activity > curve[13].activity, 'Dawn should beat hot midday in clear summer');
  assert.ok(curve[19].activity > curve[3].activity, 'Dusk should beat deep night');
});
