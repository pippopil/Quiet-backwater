import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHumanGaitPose } from './gaitMath';

test('walking gait produces articulated knee flexion, ankle roll, elbow swing and shoulder counter-rotation', () => {
  const p = computeHumanGaitPose(0.65, 1.0, 2.0, 0, 0, false);

  // Opposite hip & knee motion across left/right legs
  assert.ok(Math.abs(p.leftHipX - p.rightHipX) > 0.25);
  assert.ok(p.leftKneeX > 0.05 || p.rightKneeX > 0.05);
  assert.ok(Math.abs(p.leftAnkleX) > 0.01 || Math.abs(p.rightAnkleX) > 0.01);

  // Counter-rotation between pelvis and torso prevents robotic stiffness
  assert.ok(p.pelvisYawY * p.torsoCounterYawY <= 0);

  // Free-handed arms swing in opposite phase with relaxed natural elbow flexion
  assert.ok(Math.abs(p.leftShoulderX - p.rightShoulderX) > 0.2);
  assert.ok(p.leftElbowX < -0.08 && p.rightElbowX < -0.08);
  assert.ok(p.leftElbowX > -0.55 && p.rightElbowX > -0.55);
});

test('idle gait settles smoothly with minimal sway and unlocked relaxed knees', () => {
  const idle = computeHumanGaitPose(1.2, 0.0, 1.5, 0, 0, false);
  assert.equal(idle.leftHipX, 0);
  assert.equal(idle.rightHipX, 0);
  assert.ok(idle.leftKneeX >= 0.03 && idle.leftKneeX <= 0.12);
  assert.ok(Math.abs(idle.pelvisBobY) < 0.008);
});

test('carrying rod steadies right arm while left arm continues natural counter-swing', () => {
  const a = computeHumanGaitPose(0.4, 1.0, 1.0, 0, 0, true);
  const b = computeHumanGaitPose(0.4 + Math.PI, 1.0, 1.0, 0, 0, true);
  assert.ok(Math.abs(a.leftShoulderX - b.leftShoulderX) > 0.25);
  assert.ok(Math.abs(a.rightShoulderX - b.rightShoulderX) < 0.16);
});

test('relaxed upright stance eliminates zombie forward hunch and abducts arms naturally', () => {
  const idle = computeHumanGaitPose(0, 0.0, 1.2, 0, 0, false);
  assert.ok(idle.torsoPitchX < 0.04, `Idle torso pitch should be upright, got ${idle.torsoPitchX}`);
  assert.ok(idle.rightShoulderZ > 0.05 && idle.leftShoulderZ < -0.05);
  assert.ok(Math.abs(idle.rightElbowZ) > 0.02 && Math.abs(idle.leftElbowZ) > 0.02);
  assert.ok(Number.isFinite(idle.headIdleYawY) && Number.isFinite(idle.clavicleBreathY));
});

test('organic gait adds outward toe angles, curved arm Y rotation, accel lean, and contrapposto shift', () => {
  const accel = computeHumanGaitPose(0.8, 1.0, 1.0, 0, 0, false, 1.5);
  const brake = computeHumanGaitPose(0.8, 1.0, 1.0, 0, 0, false, -1.5);
  assert.ok(accel.torsoPitchX > brake.torsoPitchX, 'Acceleration should lean torso forward relative to braking');
  assert.ok(accel.leftFootYawY < 0 && accel.rightFootYawY > 0, 'Feet should splay slightly outward');
  assert.ok(Math.abs(accel.leftShoulderY) > 0.04 && Math.abs(accel.rightShoulderY) > 0.04, 'Arms should rotate slightly around Y during swing');
  const oppositePhase = computeHumanGaitPose(0.8 + Math.PI, 1.0, 1.0, 0, 0, false, 1.5);
  assert.ok(accel.leftShoulderY * oppositePhase.leftShoulderY < 0, 'Arm Y rotation should reverse on opposite stride phase');

  const idleA = computeHumanGaitPose(0, 0.0, 0.5, 0, 0, false);
  const idleB = computeHumanGaitPose(0, 0.0, 6.0, 0, 0, false);
  assert.notEqual(idleA.pelvisSwayX, idleB.pelvisSwayX);
});
