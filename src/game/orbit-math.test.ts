import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { CubeOrbit } from "./orbit-math.ts";

const EPSILON = 1e-8;

const WORLD_X = new Vector3(1, 0, 0);
const WORLD_Y = new Vector3(0, 1, 0);
const WORLD_Z = new Vector3(0, 0, 1);
const BODY_AXES = [WORLD_X, WORLD_Y, WORLD_Z];

function assertSameOrientation(actual: Quaternion, expected: Quaternion) {
  const dot = Math.abs(actual.dot(expected));
  assert.ok(1 - dot < EPSILON, `orientations differ: |dot|=${dot}`);
}

function assertSameVector(actual: Vector3, expected: Vector3) {
  const distance = actual.distanceTo(expected);
  assert.ok(
    distance < EPSILON,
    `vectors differ by ${distance}: (${actual.toArray()}) vs (${expected.toArray()})`,
  );
}

function worldDelta(before: Quaternion, after: Quaternion) {
  return after.clone().multiply(before.clone().invert());
}

function rotationAround(axis: Vector3, angle: number) {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

/** The gesture must move the cube by exactly this world rotation, on every body axis. */
function assertWorldRotation(before: Quaternion, after: Quaternion, expectedDelta: Quaternion) {
  assertSameOrientation(worldDelta(before, after), expectedDelta);

  for (const bodyAxis of BODY_AXES) {
    const worldPoint = bodyAxis.clone().applyQuaternion(before);
    const moved = bodyAxis.clone().applyQuaternion(after);
    const expected = worldPoint.clone().applyQuaternion(expectedDelta);
    assertSameVector(moved, expected);
  }
}

function apply(target: Quaternion, horizontal: number, vertical: number, orbit = new CubeOrbit(new Quaternion())) {
  const before = target.clone();
  orbit.rotate(target, horizontal, vertical);
  return before;
}

function dirtyPose() {
  // Not a yaw/pitch pair: a roll plus a tilt, so a stored (yaw, pitch) base cannot represent it.
  return rotationAround(WORLD_Z, Math.PI / 2).multiply(
    rotationAround(new Vector3(1, 1, 1).normalize(), 0.7),
  );
}

test("a horizontal sample is a world yaw and a vertical sample is a world pitch", () => {
  const yaw = 0.8;
  const pitch = -0.55;
  const horizontal = new Quaternion();
  const vertical = new Quaternion();

  apply(horizontal, yaw, 0);
  apply(vertical, 0, pitch);

  assertWorldRotation(new Quaternion(), horizontal, rotationAround(WORLD_Y, yaw));
  assertWorldRotation(new Quaternion(), vertical, rotationAround(WORLD_X, pitch));

  const frontAfterYaw = WORLD_Z.clone().applyQuaternion(horizontal);
  assert.ok(frontAfterYaw.x > 0.5, "drag right must carry the front face toward +X");
  assertSameVector(WORLD_Y.clone().applyQuaternion(horizontal), WORLD_Y);

  const frontAfterPitch = WORLD_Z.clone().applyQuaternion(vertical);
  assert.ok(frontAfterPitch.y > 0.3, "drag up (negative vertical) must carry the front face toward +Y");
  assertSameVector(WORLD_X.clone().applyQuaternion(vertical), WORLD_X);
});

test("vertical and horizontal world axes survive yaw, pitch, roll and full turns", () => {
  const priors = [
    new Quaternion(),
    rotationAround(WORLD_Y, Math.PI / 2),
    rotationAround(WORLD_Y, Math.PI),
    rotationAround(WORLD_Y, (3 * Math.PI) / 2),
    rotationAround(WORLD_Y, Math.PI * 2),
    rotationAround(WORLD_Y, Math.PI * 4),
    rotationAround(WORLD_X, Math.PI / 2),
    rotationAround(WORLD_X, Math.PI),
    rotationAround(WORLD_X, -Math.PI / 2),
    rotationAround(WORLD_Z, Math.PI / 2),
    rotationAround(new Vector3(0.2, -0.5, 0.8).normalize(), 2.2),
    dirtyPose(),
  ];

  for (const prior of priors) {
    const vertical = prior.clone();
    const beforeVertical = apply(vertical, 0, 0.23);
    assertWorldRotation(beforeVertical, vertical, rotationAround(WORLD_X, 0.23));

    const horizontal = prior.clone();
    const beforeHorizontal = apply(horizontal, -0.41, 0);
    assertWorldRotation(beforeHorizontal, horizontal, rotationAround(WORLD_Y, -0.41));
  }
});

test("the same vertical gesture moves the front of the scene the same way after every horizontal turn", () => {
  const vertical = 0.23;
  let reference: Vector3 | null = null;

  for (const turns of [0, 0.25, 0.5, 0.75, 1, 2, -1, 3]) {
    const posed = rotationAround(WORLD_Y, turns * Math.PI * 2);
    const before = apply(posed, 0, vertical);
    const delta = worldDelta(before, posed);
    const front = new Vector3(0, 0, 1).applyQuaternion(delta);

    assert.ok(front.y < -0.2, `vertical drag changed screen direction after ${turns} turns`);
    if (reference === null) reference = front;
    else assertSameVector(front, reference);
  }
});

test("the same horizontal gesture keeps its screen direction after vertical turns", () => {
  const horizontal = 0.31;
  let reference: Vector3 | null = null;

  for (const turns of [0, 0.25, 0.5, 0.75, 1, 2, -0.5]) {
    const posed = rotationAround(WORLD_X, turns * Math.PI * 2);
    const before = apply(posed, horizontal, 0);
    const delta = worldDelta(before, posed);
    const front = new Vector3(0, 0, 1).applyQuaternion(delta);

    assert.ok(front.x > 0.2, `horizontal drag changed screen direction after ${turns} vertical turns`);
    if (reference === null) reference = front;
    else assertSameVector(front, reference);
  }
});

test("inverse horizontal, vertical and diagonal samples restore the previous orientation", () => {
  const start = dirtyPose();

  const horizontal = start.clone();
  apply(horizontal, Math.PI / 2, 0);
  apply(horizontal, -Math.PI / 2, 0);
  assertSameOrientation(horizontal, start);

  const vertical = start.clone();
  apply(vertical, 0, 1.7);
  apply(vertical, 0, -1.7);
  assertSameOrientation(vertical, start);

  const diagonal = start.clone();
  apply(diagonal, 0.4, -0.7);
  apply(diagonal, -0.4, 0.7);
  assertSameOrientation(diagonal, start);
});

test("a mixed path restores the orientation when the negated samples are played in reverse", () => {
  const start = dirtyPose();
  const actual = start.clone();
  const orbit = new CubeOrbit(new Quaternion());
  const path: [number, number][] = [
    [-0.42, 0.31],
    [0.17, 0.56],
    [1.08, -0.24],
    [-0.63, -0.91],
    [0.22, 0.14],
    [Math.PI, Math.PI / 3],
  ];

  for (const [horizontal, vertical] of path) orbit.rotate(actual, horizontal, vertical);
  for (const [horizontal, vertical] of [...path].reverse()) {
    orbit.rotate(actual, -horizontal, -vertical);
  }

  assertSameOrientation(actual, start);
  for (const axis of BODY_AXES) {
    assertSameVector(axis.clone().applyQuaternion(actual), axis.clone().applyQuaternion(start));
  }
});

test("a diagonal sample is one rotation about the fixed scenario axis in the XY plane", () => {
  const horizontal = 0.4;
  const vertical = -0.7;
  const expectedAxis = new Vector3(vertical, horizontal, 0).normalize();
  const expected = rotationAround(expectedAxis, Math.hypot(vertical, horizontal));

  for (const prior of [new Quaternion(), dirtyPose(), rotationAround(WORLD_Y, Math.PI)]) {
    const actual = prior.clone();
    const before = apply(actual, horizontal, vertical);
    assertWorldRotation(before, actual, expected);

    const delta = worldDelta(before, actual);
    if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
    const sinHalf = Math.hypot(delta.x, delta.y, delta.z);
    const axis = new Vector3(delta.x / sinHalf, delta.y / sinHalf, delta.z / sinHalf);
    assert.ok(Math.abs(axis.z) < EPSILON, `diagonal axis left the scenario XY plane: ${axis.toArray()}`);
    assert.ok(axis.dot(expectedAxis) > 0.999);
  }
});

test("repeated samples in one direction match one sample and keep the same world delta", () => {
  const horizontal = 0.2;
  const vertical = -0.15;
  const steps = 7;
  const prior = dirtyPose();
  const stepped = prior.clone();
  const orbit = new CubeOrbit(new Quaternion());
  const deltas: Quaternion[] = [];

  for (let step = 0; step < steps; step += 1) {
    const before = stepped.clone();
    orbit.rotate(stepped, horizontal, vertical);
    deltas.push(worldDelta(before, stepped));
  }

  const once = prior.clone();
  apply(once, horizontal * steps, vertical * steps);
  assertSameOrientation(stepped, once);
  assertSameOrientation(deltas[0]!, deltas[1]!);
});

test("complete revolutions do not clamp, snap or drift", () => {
  const spun = new Quaternion();
  apply(spun, Math.PI * 2 + 0.3, 0);
  assertSameOrientation(spun, rotationAround(WORLD_Y, 0.3));

  const turns = new Quaternion().setFromAxisAngle(WORLD_Z, 0.4);
  const restored = turns.clone();
  const orbit = new CubeOrbit(new Quaternion());
  for (let step = 0; step < 8; step += 1) orbit.rotate(turns, Math.PI / 2, 0);
  assertSameOrientation(turns, restored);

  const flipped = new Quaternion();
  apply(flipped, 0, Math.PI);
  assertSameVector(WORLD_Z.clone().applyQuaternion(flipped), new Vector3(0, 0, -1));

  const lived = dirtyPose();
  const driftOrbit = new CubeOrbit(new Quaternion());
  for (let step = 0; step < 4000; step += 1) driftOrbit.rotate(lived, 0.017, -0.011);
  assert.ok(Math.abs(lived.length() - 1) < 1e-6, `quaternion left SO(3): length=${lived.length()}`);
});

test("increments apply to the live quaternion, not to a base captured by the constructor", () => {
  const orbit = new CubeOrbit(new Quaternion());
  const live = rotationAround(WORLD_Z, 1);
  const expected = live.clone();

  orbit.rotate(live, 0.2, 0);
  orbit.rotate(live, -0.2, 0);

  assertSameOrientation(live, expected);
});

test("a zero sample and non-finite samples do not change or poison the orientation", () => {
  const orbit = new CubeOrbit(new Quaternion());
  const start = rotationAround(WORLD_Z, 0.4);
  const actual = start.clone();

  orbit.rotate(actual, 0, 0);
  assertSameOrientation(actual, start);

  orbit.rotate(actual, Number.NaN, 0.2);
  orbit.rotate(actual, 0.2, Number.POSITIVE_INFINITY);
  orbit.rotate(actual, Number.NEGATIVE_INFINITY, Number.NaN);
  assertSameOrientation(actual, start);

  const before = actual.clone();
  orbit.rotate(actual, 0, Math.PI / 2);
  assertWorldRotation(before, actual, rotationAround(WORLD_X, Math.PI / 2));
});
