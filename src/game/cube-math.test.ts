import assert from "node:assert/strict";
import test from "node:test";
import {
  applyMove,
  applyQuarters,
  applyWholeRotation,
  createSolved,
  isSolved,
  isValidMoveHistory,
  isValidSavedGame,
  makeScramble,
  moveQuarters,
  normalizeQuarters,
  orientationDet,
  rotate90,
  rotateAround,
  easeTurn,
  snapTurnQuarters,
  type Axis,
  type Cubie,
  type Dir,
} from "./cube-math.ts";

function clone(cubies: Cubie[]): Cubie[] {
  return cubies.map((c) => ({
    home: [...c.home] as Cubie["home"],
    pos: [...c.pos] as Cubie["pos"],
    ori: c.ori.map((v) => [...v]) as Cubie["ori"],
  }));
}

test("solved cube is 26 cubies and reads solved", () => {
  const cube = createSolved();
  assert.equal(cube.length, 26);
  assert.equal(isSolved(cube), true);
  for (const c of cube) assert.equal(orientationDet(c.ori), 1);
});

test("quarter turns match the continuous rotation at ±90°", () => {
  const samples: [number, number, number][] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, -1, 1],
    [-1, 1, 0],
  ];
  for (const axis of [0, 1, 2] as const) {
    for (const dir of [1, -1] as const) {
      for (const v of samples) {
        const discrete = rotate90(v, axis, dir);
        const cont = rotateAround(v, axis, (dir * Math.PI) / 2);
        for (let i = 0; i < 3; i++) assert.ok(Math.abs(discrete[i] - cont[i]) < 1e-9);
      }
    }
  }
});

test("a single turn unsolves, its inverse restores, four turns restore", () => {
  for (const axis of [0, 1, 2] as const) {
    for (const layer of [-1, 0, 1] as const) {
      for (const dir of [1, -1] as const) {
        const cube = createSolved();
        applyMove(cube, { axis, layer, dir });
        assert.equal(isSolved(cube), false);
        applyMove(cube, { axis, layer, dir: (dir * -1) as Dir });
        assert.equal(isSolved(cube), true);

        const spun = createSolved();
        for (let i = 0; i < 4; i++) applyMove(spun, { axis, layer, dir });
        assert.equal(isSolved(spun), true);
        for (const c of spun) {
          assert.deepEqual(c.pos, c.home);
          assert.equal(orientationDet(c.ori), 1);
        }
      }
    }
  }
});

test("applyQuarters agrees with repeated moves, including ±2 and -1", () => {
  const seq: { axis: Axis; layer: -1 | 0 | 1; q: number }[] = [
    { axis: 0, layer: 1, q: 2 },
    { axis: 1, layer: 0, q: -1 },
    { axis: 2, layer: -1, q: -2 },
    { axis: 1, layer: 1, q: 3 },
  ];
  for (const step of seq) {
    const a = createSolved();
    const b = createSolved();
    applyQuarters(a, step.axis, step.layer, step.q);
    const dir: Dir = step.q > 0 ? 1 : -1;
    const n = Math.abs(step.q);
    for (let i = 0; i < n; i++) applyMove(b, { axis: step.axis, layer: step.layer, dir });
    assert.deepEqual(
      a.map((c) => c.pos),
      b.map((c) => c.pos),
    );
  }
});

test("scramble then exact inverse is solved and orientations stay proper", () => {
  const moves = makeScramble(32, () => 0.37);
  assert.equal(moves.length, 32);
  for (const move of moves) {
    assert.notEqual(move.layer, 0);
    assert.ok(move.turns === undefined || move.turns === 2);
  }
  for (let i = 1; i < moves.length; i++) {
    const prev = moves[i - 1]!;
    const move = moves[i]!;
    assert.ok(prev.axis !== move.axis || prev.layer !== move.layer);
  }
  for (let i = 2; i < moves.length; i++) {
    const axis = moves[i]!.axis;
    assert.ok(moves[i - 1]!.axis !== axis || moves[i - 2]!.axis !== axis);
  }

  const cube = createSolved();
  for (const m of moves) applyQuarters(cube, m.axis, m.layer, moveQuarters(m));
  assert.equal(isSolved(cube), false);
  for (const c of cube) assert.equal(orientationDet(c.ori), 1);

  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i]!;
    const q = moveQuarters(m);
    applyQuarters(cube, m.axis, m.layer, q === 2 || q === -2 ? q : -q);
  }
  assert.equal(isSolved(cube), true);
  for (const c of cube) assert.deepEqual(c.pos, c.home);
});

test("turn easing starts immediately and quarter snap respects a flick", () => {
  assert.equal(easeTurn(0), 0);
  assert.ok(Math.abs(easeTurn(1) - 1) < 1e-12);
  // Un ease-in clásico a t=0.08 apenas se ha movido (~0.02). Este no espera.
  assert.ok(easeTurn(0.08) > 0.15);

  assert.equal(normalizeQuarters(3), -1);
  assert.equal(normalizeQuarters(-3), 1);
  assert.equal(normalizeQuarters(4), 0);
  assert.equal(normalizeQuarters(-2), -2);

  assert.equal(snapTurnQuarters(0, 0), 0);
  assert.equal(snapTurnQuarters(0.1, 0), 0);
  assert.equal(snapTurnQuarters(Math.PI / 2, 0), 1);
  assert.equal(snapTurnQuarters(-Math.PI / 2, 0), -1);
  assert.equal(snapTurnQuarters(Math.PI * 0.8, 0), 2);
  assert.equal(snapTurnQuarters(0.12, 8), 1);
  assert.equal(snapTurnQuarters(-0.12, -8), -1);
});

test("whole-cube rotations move all cubies together and invert exactly", () => {
  for (const axis of [0, 1, 2] as const) {
    const cube = createSolved();
    applyWholeRotation(cube, axis, 1);
    assert.equal(isSolved(cube), true);
    assert.ok(cube.some((piece) => piece.pos.some((value, index) => value !== piece.home[index])));
    for (const piece of cube) assert.equal(orientationDet(piece.ori), 1);

    applyWholeRotation(cube, axis, -1);
    assert.equal(isSolved(cube), true);
    for (const piece of cube) {
      assert.deepEqual(piece.pos, piece.home);
      assert.equal(orientationDet(piece.ori), 1);
    }
  }
});

test("middle-slice turns still have a solvable color check", () => {
  const cube = createSolved();
  applyMove(cube, { axis: 0, layer: 0, dir: 1 });
  applyMove(cube, { axis: 1, layer: 0, dir: -1 });
  assert.equal(isSolved(cube), false);
  const fresh = clone(cube);
  applyMove(fresh, { axis: 1, layer: 0, dir: 1 });
  applyMove(fresh, { axis: 0, layer: 0, dir: -1 });
  assert.equal(isSolved(fresh), true);
});

test("saved move histories accept only valid axes, layers and quarter turns", () => {
  assert.equal(
    isValidMoveHistory([
      { axis: 0, layer: -1, quarters: 1 },
      { axis: 1, layer: 0, quarters: -2 },
      { axis: 2, layer: 1, quarters: 2 },
    ]),
    true,
  );

  for (const invalid of [
    null,
    {},
    [{ axis: 3, layer: 0, quarters: 1 }],
    [{ axis: 0, layer: 2, quarters: 1 }],
    [{ axis: 0, layer: 0, quarters: 0 }],
    [{ axis: 0, layer: 0, quarters: 3 }],
    [{ axis: 0, layer: 0, quarters: 1.5 }],
    [{ axis: 0, layer: 0, quarters: Number.NaN }],
    [{ axis: "x", layer: 0, quarters: 1 }],
  ]) {
    assert.equal(isValidMoveHistory(invalid), false);
  }
});

test("saved game validation requires a valid phase and a valid move history", () => {
  assert.equal(
    isValidSavedGame({
      history: [{ axis: 1, layer: 1, quarters: 1 }],
      phase: "playing",
    }),
    true,
  );
  assert.equal(isValidSavedGame({ history: [], phase: "won" }), true);
  assert.equal(isValidSavedGame({ history: [], phase: "ready" }), false);
  assert.equal(isValidSavedGame({ history: [{ axis: 8, layer: 0, quarters: 1 }], phase: "playing" }), false);
  assert.equal(isValidSavedGame(null), false);
});
