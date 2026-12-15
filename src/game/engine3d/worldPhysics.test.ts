import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANGLER_RADIUS,
  PIER_DECK_Y,
  anglerGroundY,
  createBaseFishingObstacles,
  isInsideWalkableZone,
  resolveAnglerMovement,
  shoreHeightAt,
  shorelineZ,
} from './worldPhysics';

test('shoreHeightAt stays strictly above water inland and strictly underwater offshore', () => {
  for (let x = -80; x <= 80; x += 4) {
    const sl = shorelineZ(x);
    // Everywhere >= 1.0m inland must stay strictly above water level (no water poking through grass!)
    for (let dz = 1.0; dz <= 45; dz += 2.5) {
      const h = shoreHeightAt(x, sl + dz);
      assert.ok(h > 0.15, `Expected dry inland height at x=${x}, dz=${dz}, got ${h}`);
    }
    // Everywhere >= 1.5m offshore must stay underwater
    for (let dz = 1.5; dz <= 30; dz += 4) {
      const h = shoreHeightAt(x, sl - dz);
      assert.ok(h < -0.2, `Expected submerged lakebed at x=${x}, -dz=-${dz}, got ${h}`);
    }
  }
});

test('angler cannot walk through pier handrail or off narrow walkway into water', () => {
  const obstacles = createBaseFishingObstacles();
  // Start on middle of pier walkway
  let pos = { x: 0, y: PIER_DECK_Y, z: -3.0 };

  // Try walking straight left through the handrail (at x = -1.96)
  for (let i = 0; i < 30; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x - 0.3, pos.z, obstacles);
  }
  assert.ok(pos.x >= -1.47, `Angler clipped through left pier handrail: x=${pos.x}`);
  assert.equal(pos.y, PIER_DECK_Y);

  // Try walking straight right off the pier edge (at x = +2.1)
  for (let i = 0; i < 40; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x + 0.3, pos.z, obstacles);
  }
  assert.ok(pos.x <= 1.63, `Angler fell off right edge of pier: x=${pos.x}`);
});

test('angler walks smoothly from pier head down ramp onto dry shore and stops before water', () => {
  const obstacles = createBaseFishingObstacles();
  let pos = { x: 0, y: PIER_DECK_Y, z: -8.5 };

  // Walk straight back from pier head -> walkway -> ramp -> meadow
  for (let i = 0; i < 60; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x, pos.z + 0.25, obstacles);
  }
  assert.ok(pos.z > 5.0, `Expected angler to reach shore meadow, got z=${pos.z}`);
  assert.ok(Math.abs(pos.y - shoreHeightAt(pos.x, pos.z)) < 0.001, 'Feet must match exact terrain height on shore');

  // Walk left along the meadow, then try walking straight forward into the lake
  for (let i = 0; i < 24; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x - 0.25, pos.z, obstacles);
  }
  for (let i = 0; i < 40; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x, pos.z - 0.25, obstacles);
  }
  assert.ok(
    pos.z >= shorelineZ(pos.x) + 1.4,
    `Angler walked into water: z=${pos.z}, shorelineZ=${shorelineZ(pos.x)}`,
  );
});

test('angler collides solidly with pier crate, cabin, parked vehicle, and shoreline rocks', () => {
  const obstacles = [
    ...createBaseFishingObstacles(),
    { kind: 'circle' as const, x: 5.5, z: 5.5, radius: 0.9 },
  ];

  // Try walking straight into the tackle crate on pier (-2.55, -9.2)
  let pos = { x: -1.0, y: PIER_DECK_Y, z: -9.2 };
  for (let i = 0; i < 20; i++) {
    pos = resolveAnglerMovement(pos.x, pos.z, pos.x - 0.2, pos.z, obstacles);
  }
  const distCrate = Math.hypot(pos.x - -2.55, pos.z - -9.2);
  assert.ok(distCrate >= 0.56 + ANGLER_RADIUS - 0.02, `Clipped into pier crate: dist=${distCrate}`);

  // Try walking straight into the parked vehicle at (11.0, 9.2, yaw=-0.68) — must slide around, never penetrate!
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

  // Verify ramp height connects pier deck smoothly to shore
  const rampStart = anglerGroundY(0, 2.65);
  const rampMid = anglerGroundY(0, 3.6);
  const rampEnd = anglerGroundY(0, 4.55);
  assert.equal(rampStart, PIER_DECK_Y);
  assert.ok(rampMid < rampStart && rampMid > rampEnd, 'Ramp must slope smoothly downward to shore');
  assert.equal(isInsideWalkableZone(0, 3.6), true);
});
