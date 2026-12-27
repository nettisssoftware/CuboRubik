import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { CubeOrbit } from "./orbit-math.ts";

const EPSILON = 1e-7;
const WORLD_UP = new Vector3(0, 1, 0);
const WORLD_RIGHT = new Vector3(1, 0, 0);
const FACING = new Vector3(0, 0, 1);

function rotation(axis: Vector3, angle: number) {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  assert.ok(
    1 - Math.abs(actual.dot(expected)) < EPSILON,
    `orientations differ: |dot|=${Math.abs(actual.dot(expected))}`,
  );
}

function facingMotion(before: Quaternion, after: Quaternion) {
  const local = FACING.clone().applyQuaternion(before.clone().invert());
  const start = local.clone().applyQuaternion(before);
  const end = local.applyQuaternion(after);
  return end.sub(start);
}

test("horizontal input rotates around world Y", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  orbit.rotate(target, 0.7, 0);
  orbit.rotate(target, -0.2, 0);

  assertSameOrientation(target, rotation(WORLD_UP, 0.5));
});

test("vertical input rotates around world X", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  orbit.rotate(target, 0, -0.6);
  orbit.rotate(target, 0, 0.15);

  assertSameOrientation(target, rotation(WORLD_RIGHT, -0.45));
});

test("a gesture keeps the screen direction after the cube has been turned", () => {
  const step = 0.05;
  const setups: Array<[number, number]> = [
    [Math.PI / 2, 0],
    [-Math.PI / 2, 0],
    [Math.PI, 0],
    [0, Math.PI / 2],
    [0, -Math.PI / 2],
    [0, Math.PI],
    [Math.PI / 2, -0.8],
  ];

  for (const [horizontal, vertical] of setups) {
    const orbit = new CubeOrbit();
    const target = new Quaternion();
    orbit.rotate(target, horizontal, vertical);
    const before = target.clone();

    orbit.rotate(target, 0, -step);
    const up = facingMotion(before, target);
    assert.ok(up.y > step * 0.9, `finger up moved ${up.y} after ${horizontal}, ${vertical}`);
    assert.ok(Math.abs(up.x) < step * 0.05, `finger up drifted sideways ${up.x}`);

    target.copy(before);
    orbit.rotate(target, step, 0);
    const right = facingMotion(before, target);
    assert.ok(right.x > step * 0.9, `finger right moved ${right.x}`);
    assert.ok(Math.abs(right.y) < step * 0.05, `finger right drifted vertically ${right.y}`);
  }
});

test("repeated turns stay normalized", () => {
  const orbit = new CubeOrbit();
  const target = new Quaternion();

  for (let i = 0; i < 500; i += 1) {
    orbit.rotate(target, 0.17, -0.11);
  }

  assert.ok(Math.abs(target.length() - 1) < EPSILON);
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
