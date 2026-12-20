import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { CubeOrbit } from "./orbit-math.ts";

const EPSILON = 1e-7;
const WORLD_UP = new Vector3(0, 1, 0);
const WORLD_RIGHT = new Vector3(1, 0, 0);

function rotation(axis: Vector3, angle: number) {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  assert.ok(
    1 - Math.abs(actual.dot(expected)) < EPSILON,
    `orientations differ: |dot|=${Math.abs(actual.dot(expected))}`,
  );
}

test("horizontal input always rotates around immutable world Y", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  orbit.rotate(target, 0.7, 0);
  orbit.rotate(target, -0.2, 0);

  assertSameOrientation(target, rotation(WORLD_UP, 0.5));
});

test("vertical input always rotates around immutable world X", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  orbit.rotate(target, 0, -0.6);
  orbit.rotate(target, 0, 0.15);

  assertSameOrientation(target, rotation(WORLD_RIGHT, -0.45));
});

test("combined gestures reconstruct a yaw-pitch orientation without accumulated roll", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();
  const path: [number, number][] = [
    [Math.PI / 2, 0],
    [0, Math.PI / 2],
    [Math.PI, 0],
    [0, -Math.PI],
    [-Math.PI * 1.5, Math.PI * 2],
    [0.83, -1.17],
    [-2.4, 0.62],
  ];

  let yaw = 0;
  let pitch = 0;

  for (const [horizontal, vertical] of path) {
    yaw += horizontal;
    pitch += vertical;
    orbit.rotate(target, horizontal, vertical);

    const expected = rotation(WORLD_UP, yaw).multiply(
      rotation(WORLD_RIGHT, pitch),
    );
    assertSameOrientation(target, expected);
  }
});

test("horizontal and vertical gestures remain independent regardless of their order", () => {
  const firstOrbit = new CubeOrbit();
  const secondOrbit = new CubeOrbit();
  const first = new Quaternion();
  const second = new Quaternion();

  firstOrbit.rotate(first, 1.2, 0);
  firstOrbit.rotate(first, 0, -0.8);

  secondOrbit.rotate(second, 0, -0.8);
  secondOrbit.rotate(second, 1.2, 0);

  assertSameOrientation(first, second);
});

test("repeated full turns remain normalized and preserve fixed world axes", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  for (let i = 0; i < 500; i += 1) {
    orbit.rotate(target, 0.17, -0.11);
  }

  assert.ok(Math.abs(target.length() - 1) < EPSILON);

  const yaw = ((500 * 0.17) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const pitch = ((500 * -0.11) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const expected = rotation(WORLD_UP, yaw).multiply(
    rotation(WORLD_RIGHT, pitch),
  );
  assertSameOrientation(target, expected);
});

test("zero and non-finite input does not alter orientation", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();
  orbit.rotate(target, 0.4, -0.3);
  const before = target.clone();

  orbit.rotate(target, 0, 0);
  orbit.rotate(target, Number.NaN, 0.2);
  orbit.rotate(target, 0.2, Number.POSITIVE_INFINITY);
  orbit.rotate(target, Number.NEGATIVE_INFINITY, Number.NaN);

  assertSameOrientation(target, before);
});
