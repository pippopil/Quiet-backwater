export const MIN_LOOK_PITCH = -0.55; // ~ -31.5 deg (looking down toward pier/water)
export const MAX_LOOK_PITCH = 0.65; // ~ +37.2 deg (looking up at trees/mountains/sky)
export const YAW_TURN_SPEED = 1.55; // rad/s at full joystick deflection
export const PITCH_TURN_SPEED = 1.05; // rad/s at full joystick deflection

export interface JoystickOutput {
  x: number; // -1..1 (right positive)
  y: number; // -1..1 (up positive)
  knobX: number; // clamped CSS px offset X
  knobY: number; // clamped CSS px offset Y
  active: boolean;
}

export interface DpadVector {
  moveX: number; // -1..1 (right positive, pure strafe)
  moveY: number; // -1..1 (forward positive)
}

export interface CharacterOrientation {
  yaw: number; // normalized [0, 2*PI)
  pitch: number; // clamped [MIN_LOOK_PITCH, MAX_LOOK_PITCH]
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function wrapAngleTwoPi(angle: number): number {
  const twoPi = Math.PI * 2;
  const wrapped = angle % twoPi;
  return wrapped < 0 ? wrapped + twoPi : wrapped;
}

/**
 * Converts pointer displacement (dx, dy in CSS pixels from joystick center) into
 * clamped thumbstick knob coordinates and smooth analog look vector (x, y in [-1, 1]).
 * Dragging UP on screen (dy < 0) produces positive look Y (+1).
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.12,
): JoystickOutput {
  if (maxRadius <= 0) {
    return { x: 0, y: 0, knobX: 0, knobY: 0, active: false };
  }

  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) {
    return { x: 0, y: 0, knobX: 0, knobY: 0, active: false };
  }

  const clampedDist = Math.min(dist, maxRadius);
  const ux = dx / dist;
  const uy = dy / dist;
  const knobX = ux * clampedDist;
  const knobY = uy * clampedDist;

  const rawNorm = clampedDist / maxRadius;
  if (rawNorm <= deadzone) {
    return { x: 0, y: 0, knobX, knobY, active: false };
  }

  // Smooth rescaled nonlinear curve: very gentle micro-aiming near center, steady turn at rim
  const rescaled = (rawNorm - deadzone) / (1 - deadzone);
  const curved = Math.pow(rescaled, 1.75);

  return {
    x: clamp(ux * curved, -1, 1),
    y: clamp(-uy * curved, -1, 1), // screen up (negative dy) => positive pitch look up
    knobX,
    knobY,
    active: true,
  };
}

/**
 * Converts active D-pad (cross) directions into a normalized pure-movement vector.
 * Left/Right strictly strafe (moveX) without turning the character.
 */
export function computeDpadVector(
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
): DpadVector {
  const rawX = (right ? 1 : 0) - (left ? 1 : 0);
  const rawY = (up ? 1 : 0) - (down ? 1 : 0);
  if (rawX === 0 && rawY === 0) {
    return { moveX: 0, moveY: 0 };
  }
  const len = Math.hypot(rawX, rawY);
  return {
    moveX: rawX / len,
    moveY: rawY / len,
  };
}

/**
 * Integrates 3D character orientation from right-hand joystick input (lookX, lookY).
 * Yaw rotates freely 360° around the vertical axis (no clamping wall).
 * Pushing joystick right (lookX > 0) turns clockwise (-yaw in right-handed Three.js Y-up).
 * Pushing joystick up (lookY > 0) tilts camera pitch upward (+pitch).
 */
export function stepCharacterOrientation(
  yaw: number,
  pitch: number,
  lookX: number,
  lookY: number,
  dt: number,
  sensitivity = 1.0,
): CharacterOrientation {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const safeSens = clamp(sensitivity, 0.2, 2.0);
  const nextYaw = wrapAngleTwoPi(yaw - lookX * YAW_TURN_SPEED * safeSens * safeDt);
  const nextPitch = clamp(
    pitch + lookY * PITCH_TURN_SPEED * safeSens * safeDt,
    MIN_LOOK_PITCH,
    MAX_LOOK_PITCH,
  );
  return { yaw: nextYaw, pitch: nextPitch };
}

/**
 * Computes unit 3D forward look vector from Three.js yaw (rotation.y, 0 = +Z, PI = -Z) and pitch.
 */
export function computeLookForward(
  yaw: number,
  pitch: number,
): { x: number; y: number; z: number } {
  const cosP = Math.cos(pitch);
  return {
    x: Math.sin(yaw) * cosP,
    y: Math.sin(pitch),
    z: Math.cos(yaw) * cosP,
  };
}
