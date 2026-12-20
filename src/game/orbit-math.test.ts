import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { CubeOrbit } from "./orbit-math.ts";

const EPSILON = 1e-7;
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);

function rotation(axis: Vector3, angle: number) {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  assert.ok(
    1 - Math.abs(actual.dot(expected)) < EPSILON,
    `orientations differ: |dot|=${Math.abs(actual.dot(expected))}`,
  );
}

function makeCameraOrientation() {
  return rotation(new Vector3(0.3, 0.8, -0.2).normalize(), 0.73);
}

function makeCubeOrientations() {
  return [
    new Quaternion(),
    rotation(UP, Math.PI / 2),
    rotation(UP, Math.PI),
    rotation(RIGHT, Math.PI / 2),
    rotation(new Vector3(1, 1, 1).normalize(), 2.1),
    rotation(new Vector3(-0.4, 0.2, 0.9).normalize(), 2.7),
  ];
}

test("horizontal gestures always follow camera-right screen direction", () => {
  const camera = makeCameraOrientation();
  const cameraUp = UP.clone().applyQuaternion(camera).normalize();

  for (const base of makeCubeOrientations()) {
    const orbit = new CubeOrbit();
    const actual = base.clone();
    const before = actual.clone();

    orbit.rotate(actual, 0.37, 0, camera);

    assertSameOrientation(
      actual.clone().multiply(before.clone().invert()).normalize(),
      rotation(cameraUp, 0.37),
    );
  }
});

test("vertical gestures always follow camera-up screen direction", () => {
  const camera = makeCameraOrientation();
  const cameraRight = RIGHT.clone().applyQuaternion(camera).normalize();

  for (const base of makeCubeOrientations()) {
    const orbit = new CubeOrbit();
    const actual = base.clone();
    const before = actual.clone();

    orbit.rotate(actual, 0, -0.29, camera);

    assertSameOrientation(
      actual.clone().multiply(before.clone().invert()).normalize(),
      rotation(cameraRight, -0.29),
    );
  }
});

test("horizontal and vertical gestures keep their directions after arbitrary mixed rotations", () => {
  const camera = makeCameraOrientation();
  const cameraUp = UP.clone().applyQuaternion(camera).normalize();
  const cameraRight = RIGHT.clone().applyQuaternion(camera).normalize();
  const path: [number, number][] = [
    [Math.PI / 2, 0],
    [0, Math.PI / 2],
    [Math.PI, 0],
    [0, -Math.PI],
    [-Math.PI * 1.5, Math.PI * 2],
    [0.83, -1.17],
    [-2.4, 0.62],
  ];

  for (const base of makeCubeOrientations()) {
    const orbit = new CubeOrbit();
    const actual = base.clone();

    for (const [horizontal, vertical] of path) {
      const before = actual.clone();
      orbit.rotate(actual, horizontal, vertical, camera);

      const expectedDelta = rotation(cameraRight, vertical).multiply(
        rotation(cameraUp, horizontal),
      );
      const actualDelta = actual.clone().multiply(before.invert()).normalize();
      assertSameOrientation(actualDelta, expectedDelta);
    }

    for (const horizontal of [0.21, -0.21, 0.43, -0.43]) {
      const before = actual.clone();
      orbit.rotate(actual, horizontal, 0, camera);
      assertSameOrientation(
        actual.clone().multiply(before.invert()).normalize(),
        rotation(cameraUp, horizontal),
      );
    }

    for (const vertical of [0.19, -0.19, 0.51, -0.51]) {
      const before = actual.clone();
      orbit.rotate(actual, 0, vertical, camera);
      assertSameOrientation(
        actual.clone().multiply(before.invert()).normalize(),
        rotation(cameraRight, vertical),
      );
    }
  }
});

test("inertia uses the same fixed screen axes as direct pointer gestures", () => {
  const camera = makeCameraOrientation();
  const cameraUp = UP.clone().applyQuaternion(camera).normalize();
  const cameraRight = RIGHT.clone().applyQuaternion(camera).normalize();
  const orbit = new CubeOrbit();
  const actual = makeCubeOrientations()[4]!.clone();
  let horizontalVelocity = 1.7;
  let verticalVelocity = -1.1;
  const dt = 1 / 120;
  const damping = 3.4;

  for (let frame = 0; frame < 240; frame += 1) {
    const horizontalStep = horizontalVelocity * dt;
    const verticalStep = verticalVelocity * dt;
    const before = actual.clone();

    orbit.rotate(actual, horizontalStep, verticalStep, camera);

    const expectedDelta = rotation(cameraRight, verticalStep).multiply(
      rotation(cameraUp, horizontalStep),
    );
    assertSameOrientation(
      actual.clone().multiply(before.invert()).normalize(),
      expectedDelta,
    );

    const decay = Math.exp(-damping * dt);
    horizontalVelocity *= decay;
    verticalVelocity *= decay;
  }
});

test("zero and non-finite input does not alter or poison orientation", () => {
  const camera = makeCameraOrientation();
  const base = makeCubeOrientations()[5]!;
  const orbit = new CubeOrbit();
  const actual = base.clone();

  orbit.rotate(actual, 0, 0, camera);
  orbit.rotate(actual, Number.NaN, 0.2, camera);
  orbit.rotate(actual, 0.2, Number.POSITIVE_INFINITY, camera);
  orbit.rotate(actual, Number.NEGATIVE_INFINITY, Number.NaN, camera);
  assertSameOrientation(actual, base);
});
