import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANGLER_RADIUS,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  PIER_DECK_Y,
  anglerGroundY,
  createBaseFishingObstacles,
  createHomeObstacles,
  directionTowardLakeWater,
  isInsideHomeWalkableZone,
  isInsideWalkableZone,
  isPointOverWater,
  lakeRadiusAtAngle,
  lakeSignedLandDist,
  resolveAnglerMovement,
  shoreHeightAt,
  getBasinShapeForType,
  getRiverCurrentVector,
  setActiveBasinShape,
} from './worldPhysics';
import { WATER_BODIES } from '../data/waters';

test('shoreHeightAt stays strictly above water inland and strictly underwater offshore around all 360 degrees', () => {
  for (let deg = 0; deg < 360; deg += 15) {
    const theta = (deg * Math.PI) / 180;
    const rEdge = lakeRadiusAtAngle(theta);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Everywhere >= 1.2m inland around all 360° must stay strictly above water level
    for (let dr = 1.2; dr <= 45; dr += 6) {
      const x = LAKE_CENTER_X + cos * (rEdge + dr);
      const z = LAKE_CENTER_Z + sin * (rEdge + dr);
      const h = shoreHeightAt(x, z);
      assert.ok(h > 0.15, `Expected dry inland height at deg=${deg}, dr=${dr}, got ${h}`);
    }

    // Everywhere >= 1.5m offshore inside the lake must stay underwater
    for (let dr = 1.5; dr <= 35; dr += 6) {
      const x = LAKE_CENTER_X + cos * (rEdge - dr);
      const z = LAKE_CENTER_Z + sin * (rEdge - dr);
      const h = shoreHeightAt(x, z);
      assert.ok(h < -0.2, `Expected submerged lakebed at deg=${deg}, -dr=-${dr}, got ${h}`);
    }
  }
});

test('angler cannot walk through pier handrail or off narrow walkway into water', () => {
  const obstacles = createBaseFishingObstacles();
  let pos = { x: 0, y: PIER_DECK_Y, z: -3.0 };

  for (let i = 0; i < 30; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x - 0.3, pos.z, obstacles);
  }
  assert.ok(pos.x >= -1.47, `Angler clipped through left pier handrail: x=${pos.x}`);
  assert.equal(pos.y, PIER_DECK_Y);

  for (let i = 0; i < 40; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x + 0.3, pos.z, obstacles);
  }
  assert.ok(pos.x <= 1.63, `Angler fell off right edge of pier: x=${pos.x}`);
});

test('angler walks smoothly off pier and can roam freely past old limits around the 360° lake', () => {
  const obstacles = createBaseFishingObstacles();
  let pos = { x: 0, y: PIER_DECK_Y, z: -8.5 };

  // Walk straight back from pier head -> walkway -> ramp -> meadow
  for (let i = 0; i < 60; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x, pos.z + 0.25, obstacles);
  }
  assert.ok(pos.z > 5.0, `Expected angler to reach shore meadow, got z=${pos.z}`);
  assert.ok(Math.abs(pos.y - shoreHeightAt(pos.x, pos.z)) < 0.001, 'Feet must match exact terrain height on shore');

  // Walk far east past the old x=19.5 invisible fence (e.g., to x > 38)
  for (let i = 0; i < 160; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x + 0.28, pos.z, obstacles);
  }
  assert.ok(pos.x > 35, `Expected unrestricted open-world walking past x=19.5, got x=${pos.x}`);

  // Verify north, east, west, and south shorelines are all walkable and face open water
  const testAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  for (const theta of testAngles) {
    const r = lakeRadiusAtAngle(theta) + 4.0;
    const x = LAKE_CENTER_X + Math.cos(theta) * r;
    const z = LAKE_CENTER_Z + Math.sin(theta) * r;
    assert.equal(isInsideWalkableZone(x, z), true, `Shore at theta=${theta.toFixed(2)} must be walkable`);
    const yawToWater = directionTowardLakeWater(x, z);
    const castX = x + Math.sin(yawToWater) * 16;
    const castZ = z + Math.cos(yawToWater) * 16;
    assert.equal(isPointOverWater(castX, castZ), true, `Casting toward lake from theta=${theta.toFixed(2)} must hit water`);
  }

  // Walking straight toward the lake stops safely at the shoreline edge
  let edgePos = { x: -8, y: shoreHeightAt(-8, 12), z: 12 };
  for (let i = 0; i < 60; i++) {
    edgePos = resolveAnglerMovement(edgePos.x, edgePos.z, edgePos.x, edgePos.z - 0.3, obstacles);
  }
  assert.ok(
    lakeSignedLandDist(edgePos.x, edgePos.z) >= 0.7,
    `Angler walked into water: landDist=${lakeSignedLandDist(edgePos.x, edgePos.z)}`,
  );
});

test('angler collides solidly with pier crate, parked vehicle, and Home Yard structures', () => {
  const obstacles = [
    ...createBaseFishingObstacles(),
    { kind: 'circle' as const, x: 5.5, z: 5.5, radius: 0.9 },
  ];

  let pos = { x: -1.0, y: PIER_DECK_Y, z: -9.2 };
  for (let i = 0; i < 20; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x - 0.2, pos.z, obstacles);
  }
  const distCrate = Math.hypot(pos.x - -2.55, pos.z - -9.2);
  assert.ok(distCrate >= 0.56 + ANGLER_RADIUS - 0.02, `Clipped into pier crate: dist=${distCrate}`);

  const carObb = obstacles.find((o) => o.kind === 'obb' && o.x > 0)!;
  if (carObb.kind === 'obb') {
    let carPos = { x: 6.0, y: anglerGroundY(6.0, 9.2), z: 9.2 };
    for (let i = 0; i < 35; i++) {
      carPos = resolveAnglerMovement(carPos.x, carPos.z, carPos.x + 0.25, carPos.z, obstacles);
      const rx = carPos.x - carObb.x;
      const rz = carPos.z - carObb.z;
      const lx = rx * Math.cos(carObb.yaw) - rz * Math.sin(carObb.yaw);
      const lz = rx * Math.sin(carObb.yaw) + rz * Math.cos(carObb.yaw);
      const outside = Math.abs(lx) >= carObb.halfW + ANGLER_RADIUS - 0.03 || Math.abs(lz) >= carObb.halfD + ANGLER_RADIUS - 0.03;
      assert.ok(outside, `Angler penetrated parked vehicle OBB at step ${i}: local=(${lx.toFixed(2)}, ${lz.toFixed(2)})`);
    }
  }

  // Home Yard walking & house collision
  const homeObs = createHomeObstacles();
  let homePos = { x: -1.5, y: 0, z: 2.2 };
  for (let i = 0; i < 30; i++) {
    homePos = resolveAnglerMovement(homePos.x, homePos.z, homePos.x + 0.2, homePos.z - 0.15, homeObs, 'home');
  }
  assert.equal(isInsideHomeWalkableZone(homePos.x, homePos.z), true);
  assert.ok(homePos.x > 1.5, 'Angler must be able to walk across Home Yard toward parked car');

  // Verify ramp height connects pier deck smoothly to shore
  const rampStart = anglerGroundY(0, 2.65);
  const rampMid = anglerGroundY(0, 3.6);
  const rampEnd = anglerGroundY(0, 4.55);
  assert.equal(rampStart, PIER_DECK_Y);
  assert.ok(rampMid < rampStart && rampMid > rampEnd, 'Ramp must slope smoothly downward to shore');
  assert.equal(isInsideWalkableZone(0, 3.6), true);
});

test('all 10 water bodies produce distinct basin shapes while keeping pier shoreline pinned', () => {
  const signatures = new Set<string>();

  for (const water of WATER_BODIES) {
    assert.ok(water.shapeType, `Water ${water.id} must define shapeType`);
    const shape = getBasinShapeForType(water.shapeType);
    setActiveBasinShape(water.shapeType);

    // Sample non-pier angles to confirm varied silhouettes
    const sig = [0, 0.7, 1.0, 2.3, 3.14, 4.2, 5.1]
      .map((a) => lakeRadiusAtAngle(a, shape).toFixed(1))
      .join(',');
    signatures.add(sig);

    // South pier (theta = PI/2) must stay strictly pinned near 52.0m so pier/cabin/car never float or bury
    const pierR = lakeRadiusAtAngle(Math.PI / 2, shape);
    assert.ok(
      Math.abs(pierR - 52.0) < 0.85,
      `Pier shoreline drifted on ${water.id} (${water.shapeType}): r=${pierR.toFixed(2)}`,
    );

    // Dry inland and wet offshore invariant around all 360°
    for (let deg = 0; deg < 360; deg += 30) {
      const theta = (deg * Math.PI) / 180;
      const rEdge = lakeRadiusAtAngle(theta, shape);
      const xIn = LAKE_CENTER_X + Math.cos(theta) * (rEdge + 2.5);
      const zIn = LAKE_CENTER_Z + Math.sin(theta) * (rEdge + 2.5);
      assert.ok(
        shoreHeightAt(xIn, zIn) > 0.15,
        `Inland submerged on ${water.id} (${water.shapeType}) at deg=${deg}`,
      );
      const xOut = LAKE_CENTER_X + Math.cos(theta) * (rEdge - 3.0);
      const zOut = LAKE_CENTER_Z + Math.sin(theta) * (rEdge - 3.0);
      assert.ok(
        shoreHeightAt(xOut, zOut) < -0.2,
        `Offshore dry on ${water.id} (${water.shapeType}) at deg=${deg}`,
      );
    }
  }

  assert.equal(signatures.size, WATER_BODIES.length, 'Expected all 10 water bodies to have distinct basin silhouettes');
  // Restore default active shape for test isolation
  setActiveBasinShape('pond_coves');
});

test('river current vector is still on ponds and stronger in flowing river channels than backwaters', () => {
  const pond = WATER_BODIES.find((w) => w.id === 'zarechye_pond')!;
  const river = WATER_BODIES.find((w) => w.id === 'svetlaya_river')!;

  const pondSample = getRiverCurrentVector(0, -45, pond);
  assert.equal(pondSample.zoneType, 'still');
  assert.equal(pondSample.speed, 0);

  const riverCenter = getRiverCurrentVector(0, -52, river);
  assert.ok(riverCenter.speed > 0.15, `Expected noticeable river current in center channel, got ${riverCenter.speed}`);
  assert.ok(Math.hypot(riverCenter.vx, riverCenter.vz) > 0.1);

  // Near the river bank inside a cove/edge, current should slow relative to center channel
  const shape = getBasinShapeForType(river.shapeType);
  const bankR = lakeRadiusAtAngle(0, shape) - 2.2;
  const riverBank = getRiverCurrentVector(LAKE_CENTER_X + bankR, LAKE_CENTER_Z, river);
  assert.ok(
    riverBank.speed <= riverCenter.speed + 0.05,
    `Expected bank current (${riverBank.speed}) to be calmer than or equal to center (${riverCenter.speed})`,
  );
});

