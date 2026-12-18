import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLE_BY_ID } from '../data/catalog';
import {
  calculateVehicleRepairCost,
  createHealthyVehicleDamage,
  createInitialVehicleState,
  driveTerrainHeightAt,
  generateRouteHazards,
  roadCenterX,
  stepVehiclePhysics,
} from './vehiclePhysics';

test('forest mud and swamp routes generate real ditches, ruts, puddles, and bogs with depressed terrain', () => {
  const mudHazards = generateRouteHazards('mud', 400);
  const swampHazards = generateRouteHazards('swamp', 400);

  assert.ok(mudHazards.length >= 10, 'mud road should have multiple hazards');
  assert.ok(mudHazards.some((h) => h.kind === 'puddle'), 'mud road must contain puddles');
  assert.ok(mudHazards.some((h) => h.kind === 'rut'), 'mud road must contain wheel ruts');
  assert.ok(mudHazards.some((h) => h.kind === 'ditch'), 'mud road must contain ditches');
  assert.ok(swampHazards.some((h) => h.kind === 'bog'), 'swamp road must contain bogs');

  const firstDitch = mudHazards.find((h) => h.kind === 'ditch')!;
  const ditchCenterY = driveTerrainHeightAt(firstDitch.x, firstDitch.z, 'mud', mudHazards);
  const beforeDitchY = driveTerrainHeightAt(firstDitch.x, firstDitch.z + 5.5, 'mud', mudHazards);
  assert.ok(ditchCenterY < beforeDitchY - 0.15, 'ditch center must be physically depressed below road surface');
});

test('sedan gets genuinely stuck in muddy forest road while 4x4 offroader drives cleanly through', () => {
  const hazards = generateRouteHazards('mud', 400);
  const sedanSpec = VEHICLE_BY_ID['sedan'];
  const offroadSpec = VEHICLE_BY_ID['offroad'];

  // Place both right at the first deep mud hazard
  const deepHaz = hazards.find((h) => h.kind === 'bog' || h.kind === 'ditch' || h.kind === 'puddle')!;

  let sedan = { ...createInitialVehicleState(), x: deepHaz.x, z: deepHaz.z + 1.5 };
  let offroad = { ...createInitialVehicleState(), x: deepHaz.x, z: deepHaz.z + 1.5 };

  for (let i = 0; i < 160; i++) {
    sedan = stepVehiclePhysics(sedan, { steer: 0, throttle: 1, brake: 0 }, sedanSpec, 'mud', hazards, [], 0.04);
    offroad = stepVehiclePhysics(offroad, { steer: 0, throttle: 1, brake: 0 }, offroadSpec, 'mud', hazards, [], 0.04);
  }

  assert.equal(sedan.isStuck, true, 'sedan should get stuck in deep mud/ditch');
  assert.ok(sedan.stuckReason && sedan.stuckReason.length > 10, 'stuck sedan should provide clear Russian reason');
  assert.equal(offroad.isStuck, false, '4x4 offroad vehicle should power through mud road without getting stuck');
  assert.ok(offroad.z < sedan.z - 25, '4x4 offroad vehicle should travel far ahead of stuck sedan');
});

test('stuck sedan can self-recover from mud by reversing and rocking steering', () => {
  const hazards = generateRouteHazards('mud', 400);
  const sedanSpec = VEHICLE_BY_ID['sedan'];
  const deepHaz = hazards.find((h) => h.kind === 'bog' || h.kind === 'ditch' || h.kind === 'puddle')!;
  let sedan = { ...createInitialVehicleState(), x: deepHaz.x, z: deepHaz.z + 1.2 };

  for (let i = 0; i < 140; i++) {
    sedan = stepVehiclePhysics(sedan, { steer: 0, throttle: 1, brake: 0 }, sedanSpec, 'mud', hazards, [], 0.04);
  }
  assert.equal(sedan.isStuck, true);
  assert.equal(sedan.canRockFree, true);

  for (let i = 0; i < 45; i++) {
    sedan = stepVehiclePhysics(
      sedan,
      { steer: i % 10 < 5 ? -1 : 1, throttle: 0, brake: 1 },
      sedanSpec,
      'mud',
      hazards,
      [],
      0.04,
    );
  }
  assert.equal(sedan.isStuck, false, 'reversing & rocking should free the vehicle from mud');
});

test('obstacle collision reports impact strength, flat tires reduce speed, and repair costs scale cleanly', () => {
  const sedanSpec = VEHICLE_BY_ID['sedan'];
  const boulder = [{ kind: 'circle' as const, x: 0, z: -12, radius: 1.1, obstacleKind: 'rock' as const }];
  let fast = { ...createInitialVehicleState(), z: -9.8, speedMs: 11.5 };
  fast = stepVehiclePhysics(fast, { steer: 0, throttle: 1, brake: 0 }, sedanSpec, 'asphalt', [], boulder, 0.04);
  assert.ok(fast.lastImpactStrength > 0.5, 'hitting a boulder at speed should trigger strong impact damage');
  assert.equal(fast.lastImpactKind, 'rock');

  const healthy = createHealthyVehicleDamage();
  assert.equal(calculateVehicleRepairCost(healthy, 'sedan'), 0);

  const damaged = {
    bodyIntegrity: 60,
    flatTires: [true, false, false, true] as [boolean, boolean, boolean, boolean],
    detachedBumper: true,
    detachedMirror: true,
    hoodDented: true,
  };
  assert.ok(calculateVehicleRepairCost(damaged, 'sedan') > 500);

  let sHealthy = createInitialVehicleState();
  let sDamaged = createInitialVehicleState();
  for (let i = 0; i < 80; i++) {
    sHealthy = stepVehiclePhysics(sHealthy, { steer: 0, throttle: 1, brake: 0 }, sedanSpec, 'asphalt', [], [], 0.04, false, healthy);
    sDamaged = stepVehiclePhysics(sDamaged, { steer: 0, throttle: 1, brake: 0 }, sedanSpec, 'asphalt', [], [], 0.04, false, damaged);
  }
  assert.ok(sDamaged.speedMs < sHealthy.speedMs * 0.8, 'flat tires and body damage must noticeably slow vehicle down');
});

test('open-world driving allows full 360-degree turning and off-road maneuvering without narrow lane walls', () => {
  const hazards = generateRouteHazards('dirt', 400);
  const offroadSpec = VEHICLE_BY_ID['offroad'];
  let state = createInitialVehicleState();

  // Turn right (~80°+) off the road and drive straight out into the open forest past the old 5.6m lane wall
  let maxAbsHeading = 0;
  for (let i = 0; i < 60; i++) {
    const steer = Math.abs(state.heading) < 1.4 ? 1 : 0;
    state = stepVehiclePhysics(state, { steer, throttle: 0.9, brake: 0 }, offroadSpec, 'dirt', hazards, [], 0.04);
    maxAbsHeading = Math.max(maxAbsHeading, Math.abs(state.heading));
  }
  for (let i = 0; i < 65; i++) {
    state = stepVehiclePhysics(state, { steer: 0, throttle: 0.9, brake: 0 }, offroadSpec, 'dirt', hazards, [], 0.04);
  }

  assert.ok(maxAbsHeading > 1.2, `heading should rotate freely past old 0.78 rad clamp, got ${maxAbsHeading}`);
  assert.ok(
    Math.abs(state.x - roadCenterX(state.z, 'dirt')) > 14.0,
    `vehicle should be able to steer freely off the narrow road into open forest, x=${state.x}`,
  );
});
