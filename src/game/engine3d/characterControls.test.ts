import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LOOK_PITCH,
  MIN_LOOK_PITCH,
  computeDpadVector,
  computeJoystickVector,
  computeLookForward,
  stepCharacterOrientation,
} from './characterControls';

test('computeDpadVector maps cardinal and diagonal cross presses with unit magnitude', () => {
  assert.deepEqual(computeDpadVector(false, false, false, false), { moveX: 0, moveY: 0 });
  assert.deepEqual(computeDpadVector(true, false, false, false), { moveX: 0, moveY: 1 });
  assert.deepEqual(computeDpadVector(false, true, false, false), { moveX: 0, moveY: -1 });
  assert.deepEqual(computeDpadVector(false, false, true, false), { moveX: -1, moveY: 0 });
  assert.deepEqual(computeDpadVector(false, false, false, true), { moveX: 1, moveY: 0 });

  const diag = computeDpadVector(true, false, false, true);
  assert.ok(Math.abs(Math.hypot(diag.moveX, diag.moveY) - 1) < 1e-6);
  assert.ok(diag.moveX > 0 && diag.moveY > 0);
});

test('computeJoystickVector enforces deadzone, circular clamp, and upward screen inversion', () => {
  // Inside deadzone (0.12 default) => zero output
  const tiny = computeJoystickVector(3, 2, 44, 0.12);
  assert.equal(tiny.active, false);
  assert.equal(tiny.x, 0);
  assert.equal(tiny.y, 0);

  // Far beyond radius => clamped strictly to maxRadius
  const farRight = computeJoystickVector(180, 0, 44);
  assert.equal(farRight.active, true);
  assert.ok(Math.abs(farRight.knobX - 44) < 1e-6);
  assert.ok(Math.abs(farRight.knobY) < 1e-6);
  assert.ok(Math.abs(farRight.x - 1) < 1e-6);

  // Dragging UP (negative screen dy) produces positive look Y
  const dragUp = computeJoystickVector(0, -60, 44);
  assert.equal(dragUp.active, true);
  assert.ok(dragUp.y > 0.99);
  assert.ok(Math.abs(dragUp.knobY + 44) < 1e-6);
});

test('stepCharacterOrientation rotates 360 degrees seamlessly, scales with sensitivity, and clamps pitch', () => {
  let yaw = Math.PI;
  let pitch = 0;

  // Spin continuously to the right for 4 seconds (> 360 degrees)
  for (let i = 0; i < 80; i++) {
    const next = stepCharacterOrientation(yaw, pitch, 1, 0, 0.05);
    yaw = next.yaw;
    pitch = next.pitch;
  }
  assert.ok(yaw >= 0 && yaw < Math.PI * 2);

  // Turning right from PI decreases yaw toward +X (PI/2)
  const rightStep = stepCharacterOrientation(Math.PI, 0, 1, 0, 0.05);
  assert.ok(rightStep.yaw < Math.PI);

  // Lower sensitivity scales angular step proportionally
  const slowStep = stepCharacterOrientation(Math.PI, 0, 1, 0, 0.05, 0.5);
  const fastStep = stepCharacterOrientation(Math.PI, 0, 1, 0, 0.05, 1.5);
  assert.ok(Math.PI - slowStep.yaw < Math.PI - rightStep.yaw);
  assert.ok(Math.PI - fastStep.yaw > Math.PI - rightStep.yaw);

  // Pitch clamps strictly within natural bounds
  let highPitch = 0;
  let lowPitch = 0;
  for (let i = 0; i < 40; i++) {
    highPitch = stepCharacterOrientation(0, highPitch, 0, 1, 0.05).pitch;
    lowPitch = stepCharacterOrientation(0, lowPitch, 0, -1, 0.05).pitch;
  }
  assert.equal(highPitch, MAX_LOOK_PITCH);
  assert.equal(lowPitch, MIN_LOOK_PITCH);
});

test('computeLookForward returns unit vector facing -Z at yaw=PI, pitch=0 and tilts vertically', () => {
  const fwd = computeLookForward(Math.PI, 0);
  assert.ok(Math.abs(fwd.x) < 1e-6);
  assert.ok(Math.abs(fwd.y) < 1e-6);
  assert.ok(Math.abs(fwd.z + 1) < 1e-6);

  const up = computeLookForward(Math.PI, 0.5);
  assert.ok(up.y > 0.45);
  assert.ok(Math.abs(Math.hypot(up.x, up.y, up.z) - 1) < 1e-6);
});
