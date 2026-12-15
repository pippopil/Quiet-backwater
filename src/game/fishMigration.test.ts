import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER_BY_ID } from './data/waters';
import {
  createLakeMigrationState,
  evaluateCastSpotActivity,
  registerCatchPressure,
  stepLakeMigration,
} from './fishMigration';

test('lake migration initializes peaceful schools and predator patrols according to water species', () => {
  const pond = WATER_BY_ID['zarechye_pond'];
  const river = WATER_BY_ID['svetlaya_river'];
  const pondState = createLakeMigrationState(pond, () => 0.4);
  const riverState = createLakeMigrationState(river, () => 0.4);

  assert.ok(pondState.schools.some((s) => s.kind === 'peaceful'));
  assert.equal(riverState.hasPredators, true);
  assert.ok(
    riverState.schools.some((s) => s.kind === 'predator'),
    'Predator-bearing lakes must spawn patrolling predator zones',
  );
});

test('schools migrate across the water and emit fish rings and predator hunting splashes', () => {
  const river = WATER_BY_ID['svetlaya_river'];
  let state = createLakeMigrationState(river, () => 0.5);
  const initialPositions = state.schools.map((s) => ({ x: s.x, z: s.z }));

  let ringCount = 0;
  let splashCount = 0;
  for (let i = 0; i < 160; i++) {
    const res = stepLakeMigration(state, 0.2, null, () => ((i * 37) % 100) / 100);
    state = res.nextState;
    for (const ev of res.events) {
      if (ev.kind === 'fish_ring') ringCount++;
      if (ev.kind === 'predator_splash') splashCount++;
    }
  }

  const movedAny = state.schools.some(
    (s, idx) => Math.hypot(s.x - initialPositions[idx].x, s.z - initialPositions[idx].z) > 2.0,
  );
  assert.ok(movedAny, 'Fish schools must migrate visibly over time');
  assert.ok(ringCount >= 3, `Expected ambient fish rings over 32s (got ${ringCount})`);
  assert.ok(splashCount >= 1, `Expected predator hunting splashes over 32s (got ${splashCount})`);
});

test('repeated catches deplete a spot and spook fish away while fresh hotspots stay rich', () => {
  const river = WATER_BY_ID['svetlaya_river'];
  let state = createLakeMigrationState(river, () => 0.5);
  const school = state.schools.find((s) => s.kind === 'peaceful')!;

  const freshEval = evaluateCastSpotActivity(state, school.x, school.z, false);
  assert.equal(freshEval.status, 'hotspot');
  assert.ok(freshEval.multiplier > 1.2, 'Casting into an active school should boost bite odds');

  // Catch 3 fish in the exact same spot -> spot becomes depleted & school gets spooked
  for (let i = 0; i < 3; i++) {
    state = registerCatchPressure(state, school.x, school.z, 2.2, () => 0.2);
  }
  const depletedEval = evaluateCastSpotActivity(state, school.x, school.z, false);
  assert.equal(depletedEval.status, 'depleted');
  assert.ok(
    depletedEval.multiplier < freshEval.multiplier * 0.65,
    `Repeated fishing in one spot must sharply lower bite odds (${depletedEval.multiplier} vs ${freshEval.multiplier})`,
  );

  // Moving to another fresh sector avoids the depleted penalty
  const freshSpotEval = evaluateCastSpotActivity(state, -school.x, -30, false);
  assert.notEqual(freshSpotEval.status, 'depleted');
  assert.ok(freshSpotEval.multiplier > depletedEval.multiplier);
});
