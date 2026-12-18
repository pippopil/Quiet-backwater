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
} from './worldPhysics';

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
