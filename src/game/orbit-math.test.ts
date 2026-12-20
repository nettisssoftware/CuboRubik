import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { CubeOrbit } from "./orbit-math.ts";

const EPSILON = 1e-7;
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);
const FORWARD = new Vector3(0, 0, 1);

function rotation(axis: Vector3, angle: number) {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  assert.ok(
    1 - Math.abs(actual.dot(expected)) < EPSILON,
    `orientations differ: |dot|=${Math.abs(actual.dot(expected))}`,
  );
}

function relativeOrientation(actual: Quaternion, base: Quaternion) {
  return actual.clone().multiply(base.clone().invert()).normalize();
}

function assertNoAccumulatedRoll(actual: Quaternion, base: Quaternion, yaw: number) {
  const relative = relativeOrientation(actual, base);
  const top = UP.clone().applyQuaternion(relative);
  const orbitRight = RIGHT.clone().applyQuaternion(rotation(UP, yaw));

  // The local top axis stays in the vertical plane of the yaw orbit frame.
  assert.ok(
    Math.abs(top.dot(orbitRight)) < EPSILON,
    `unexpected roll: top=${top.toArray()}, orbit-right=${orbitRight.toArray()}`,
  );
}

function makeDirtyBase() {
  return rotation(new Vector3(0, 0, 1), 0.37).multiply(
    rotation(new Vector3(1, 1, 1).normalize(), 0.41),
  );
}

test("horizontal turns through 90, 180, 270 and 360 degrees do not introduce roll", () => {
  const base = new Quaternion();
  const orbit = new CubeOrbit(base);
  const actual = base.clone();
  let yaw = 0;

  for (const nextYaw of [Math.PI / 2, Math.PI, (3 * Math.PI) / 2, Math.PI * 2]) {
    orbit.rotate(actual, nextYaw - yaw, 0);
    yaw = nextYaw;
    assertSameOrientation(relativeOrientation(actual, base), rotation(UP, yaw));
    assertNoAccumulatedRoll(actual, base, yaw);
  }
});

test("vertical gestures after horizontal turns use the yaw-relative scenario axis", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, Math.PI * 2]) {
    const base = new Quaternion();
    const orbit = new CubeOrbit(base);
    const actual = base.clone();
    orbit.rotate(actual, yaw, 0);

    const before = actual.clone();
    const pitchDelta = 0.29;
    orbit.rotate(actual, 0, pitchDelta);

    const expectedWorldAxis = RIGHT.clone().applyQuaternion(rotation(UP, yaw));
    const expectedDelta = rotation(expectedWorldAxis, pitchDelta);
    const actualDelta = actual.clone().multiply(before.clone().invert()).normalize();
    assertSameOrientation(actualDelta, expectedDelta);
    assertNoAccumulatedRoll(actual, base, yaw);
  }
});

test("repeated diagonal movements preserve yaw-pitch orientation without roll", () => {
  const base = new Quaternion();
  const orbit = new CubeOrbit(base);
  const actual = base.clone();
  const path: [number, number][] = [
    [0.31, -0.22],
    [0.44, 0.17],
    [-0.18, 0.53],
    [0.72, -0.36],
    [-0.61, -0.28],
    [0.27, 0.49],
  ];

  let yaw = 0;
  let pitch = 0;
  for (const [horizontal, vertical] of path) {
    yaw += horizontal;
    pitch += vertical;
    orbit.rotate(actual, horizontal, vertical);

    const expected = rotation(UP, yaw).multiply(rotation(RIGHT, pitch)).multiply(base);
    assertSameOrientation(actual, expected);
    assertNoAccumulatedRoll(actual, base, yaw);
  }
});

test("multiple complete horizontal and vertical revolutions remain unrestricted and drift-free", () => {
  const base = makeDirtyBase();
  const orbit = new CubeOrbit(base);
  const actual = base.clone();

  const yawTurns = 5;
  const pitchTurns = -4;
  orbit.rotate(actual, yawTurns * Math.PI * 2, pitchTurns * Math.PI * 2);

  assertSameOrientation(actual, base);
  assertNoAccumulatedRoll(actual, base, yawTurns * Math.PI * 2);

  orbit.rotate(actual, -yawTurns * Math.PI * 2, -pitchTurns * Math.PI * 2);
  assertSameOrientation(actual, base);
});

test("a mixed path and its reversed inverse recover the initial orientation", () => {
  const base = makeDirtyBase();
  const orbit = new CubeOrbit(base);
  const actual = base.clone();
  const path: [number, number][] = [
    [-0.42, 0.31],
    [0.17, 0.56],
    [1.08, -0.24],
    [-0.63, -0.91],
    [0.22, 0.14],
    [Math.PI, Math.PI / 3],
    [-2.4, 1.7],
  ];

  for (const [horizontal, vertical] of path) orbit.rotate(actual, horizontal, vertical);
  for (const [horizontal, vertical] of [...path].reverse()) {
    orbit.rotate(actual, -horizontal, -vertical);
  }

  assertSameOrientation(actual, base);
});

test("horizontal direction stays on scenario Y and vertical direction stays consistent in the orbit frame", () => {
  const base = makeDirtyBase();

  for (const yaw of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, Math.PI * 2, -Math.PI * 3]) {
    const orbit = new CubeOrbit(base);
    const actual = base.clone();
    orbit.rotate(actual, yaw, 0);

    const beforeHorizontal = actual.clone();
    orbit.rotate(actual, 0.23, 0);
    const horizontalDelta = actual.clone().multiply(beforeHorizontal.clone().invert()).normalize();
    assertSameOrientation(horizontalDelta, rotation(UP, 0.23));

    const verticalOrbit = new CubeOrbit(base);
    const verticalPose = base.clone();
    verticalOrbit.rotate(verticalPose, yaw, 0);
    const beforeVertical = verticalPose.clone();
    verticalOrbit.rotate(verticalPose, 0, -0.19);
    const verticalDelta = verticalPose.clone().multiply(beforeVertical.clone().invert()).normalize();

    const yawedRight = RIGHT.clone().applyQuaternion(rotation(UP, yaw));
    assertSameOrientation(verticalDelta, rotation(yawedRight, -0.19));

    const relativeFront = FORWARD.clone().applyQuaternion(
      relativeOrientation(verticalPose, base),
    );
    assert.ok(Number.isFinite(relativeFront.x + relativeFront.y + relativeFront.z));
  }
});

test("inertia samples use the same roll-free orbit path as direct pointer input", () => {
  const base = new Quaternion();
  const directOrbit = new CubeOrbit(base);
  const inertiaOrbit = new CubeOrbit(base);
  const direct = base.clone();
  const inertia = base.clone();

  const initialHorizontalVelocity = 1.7;
  const initialVerticalVelocity = -1.1;
  const damping = 3.4;
  const dt = 1 / 120;
  let horizontalVelocity = initialHorizontalVelocity;
  let verticalVelocity = initialVerticalVelocity;
  let yaw = 0;

  for (let frame = 0; frame < 240; frame += 1) {
    const horizontalStep = horizontalVelocity * dt;
    const verticalStep = verticalVelocity * dt;
    inertiaOrbit.rotate(inertia, horizontalStep, verticalStep);
    yaw += horizontalStep;
    assertNoAccumulatedRoll(inertia, base, yaw);

    const decay = Math.exp(-damping * dt);
    horizontalVelocity *= decay;
    verticalVelocity *= decay;
  }

  const decay = Math.exp(-damping * dt);
  const totalHorizontal =
    initialHorizontalVelocity * dt * (1 - decay ** 240) / (1 - decay);
  const totalVertical =
    initialVerticalVelocity * dt * (1 - decay ** 240) / (1 - decay);
  directOrbit.rotate(direct, totalHorizontal, totalVertical);

  assertSameOrientation(inertia, direct);
  assertNoAccumulatedRoll(inertia, base, totalHorizontal);
});

test("zero and non-finite samples do not alter or poison the current orientation", () => {
  const base = new Quaternion();
  const orbit = new CubeOrbit(base);
  const actual = base.clone();

  orbit.rotate(actual, 0, 0);
  assertSameOrientation(actual, base);

  orbit.rotate(actual, Number.NaN, 0.2);
  orbit.rotate(actual, 0.2, Number.POSITIVE_INFINITY);
  orbit.rotate(actual, Number.NEGATIVE_INFINITY, Number.NaN);
  assertSameOrientation(actual, base);

  orbit.rotate(actual, 0.4, -0.2);
  const expected = rotation(UP, 0.4).multiply(rotation(RIGHT, -0.2));
  assertSameOrientation(actual, expected);
});
