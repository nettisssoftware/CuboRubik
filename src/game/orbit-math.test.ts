import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { CubeOrbit } from './orbit-math.ts';

const EPSILON = 1e-10;

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  // q and -q represent the same 3D orientation.
  assert.ok(
    1 - Math.abs(actual.dot(expected)) < EPSILON,
    'orientations differ: dot=' + actual.dot(expected),
  );
}

test('horizontal orbit and its inverse restore the exact starting orientation', () => {
  const initial = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.37);
  const actual = initial.clone();
  const orbit = new CubeOrbit(initial);

  orbit.rotate(actual, -1.23, 0);
  orbit.rotate(actual, 1.23, 0);

  assertSameOrientation(actual, initial);
});

test('vertical orbit and its inverse restore the exact starting orientation', () => {
  const initial = new Quaternion();
  const actual = initial.clone();
  const orbit = new CubeOrbit(initial);

  orbit.rotate(actual, 0, 2.41);
  orbit.rotate(actual, 0, -2.41);

  assertSameOrientation(actual, initial);
});

test('diagonal and mixed-direction paths are reversible', () => {
  const initial = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.28);
  const actual = initial.clone();
  const orbit = new CubeOrbit(initial);
  const path: [number, number][] = [
    [-0.42, 0.31],
    [0.17, 0.56],
    [1.08, -0.24],
    [-0.63, -0.91],
    [0.22, 0.14],
  ];

  for (const [yaw, pitch] of path) orbit.rotate(actual, yaw, pitch);
  for (const [yaw, pitch] of [...path].reverse()) orbit.rotate(actual, -yaw, -pitch);

  assertSameOrientation(actual, initial);
});

test('vertical gesture keeps the scenario axis after 90, 180 and 270 degree horizontal turns', () => {
  const initial = new Quaternion();
  const horizontalAngles = [Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
  const verticalDelta = 0.23;

  for (const horizontalAngle of horizontalAngles) {
    const actual = initial.clone();
    const orbit = new CubeOrbit(initial);

    orbit.rotate(actual, horizontalAngle, 0);
    orbit.rotate(actual, 0, verticalDelta);

    const expected = new Quaternion()
      .setFromAxisAngle(new Vector3(1, 0, 0), verticalDelta)
      .multiply(
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), horizontalAngle),
      )
      .multiply(initial)
      .normalize();

    assertSameOrientation(actual, expected);
  }
});

test('orientation is reconstructed with vertical pitch composed before horizontal yaw', () => {
  const base = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.37);
  const actual = base.clone();
  const orbit = new CubeOrbit(base);
  const yaw = 0.71;
  const pitch = -0.42;

  orbit.rotate(actual, yaw, pitch);

  const expected = new Quaternion()
    .setFromAxisAngle(new Vector3(1, 0, 0), pitch)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw))
    .multiply(base)
    .normalize();

  assertSameOrientation(actual, expected);
});

test('the orbit allows complete revolutions without clamping pitch or yaw', () => {
  const initial = new Quaternion();
  const actual = initial.clone();
  const orbit = new CubeOrbit(initial);

  orbit.rotate(actual, Math.PI * 2 + 0.3, -Math.PI * 4 - 0.6);

  const expected = new Quaternion()
    .setFromAxisAngle(new Vector3(1, 0, 0), -0.6)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.3))
    .normalize();

  assertSameOrientation(actual, expected);
});

test('non-finite pointer deltas do not corrupt the current orientation', () => {
  const initial = new Quaternion();
  const actual = initial.clone();
  const orbit = new CubeOrbit(initial);

  orbit.rotate(actual, 0.5, -0.2);
  const beforeInvalidInput = actual.clone();
  orbit.rotate(actual, Number.NaN, 1);

  assertSameOrientation(actual, beforeInvalidInput);
});
