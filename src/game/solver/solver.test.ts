import assert from "node:assert/strict";
import test from "node:test";
import min2phase from "min2phase.js";
import {
  applyQuarters,
  applyWholeRotation,
  createSolved,
  isSolved,
  makeScramble,
  moveQuarters,
} from "../cube-math.ts";
import { convertToFacelets } from "./facelet-converter.ts";
import { adaptKociembaMoves } from "./move-adapter.ts";

const SOLVED_FACELETS = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

function solveWithMin2Phase(facelets: string): string {
  const api = min2phase as unknown as { initFull: () => void; solve: (s: string) => string };
  api.initFull();
  const res = api.solve(facelets);
  assert.ok(!res.startsWith("Error"), `min2phase returned error: ${res}`);
  return res.trim();
}

test("solved cube converts to canonical URFDLB facelets", () => {
  const cube = createSolved();
  const { facelets } = convertToFacelets(cube);
  assert.equal(facelets, SOLVED_FACELETS);
});

test("Kociemba pipeline solves multiple scrambles", () => {
  for (const length of [1, 5, 12, 20]) {
    const cube = createSolved();
    for (const move of makeScramble(length)) {
      applyQuarters(cube, move.axis, move.layer, moveQuarters(move));
    }
    assert.equal(isSolved(cube), false);

    const { facelets, faceNormals } = convertToFacelets(cube);
    const algorithm = solveWithMin2Phase(facelets);
    const moves = adaptKociembaMoves(algorithm, faceNormals);
    for (const move of moves) {
      applyQuarters(cube, move.axis, move.layer, move.quarters);
    }
    assert.equal(isSolved(cube), true);
  }
});

test("Kociemba pipeline solves scrambled cube after whole-cube rotations and middle slices", () => {
  const cube = createSolved();
  for (const move of makeScramble(10)) {
    applyQuarters(cube, move.axis, move.layer, moveQuarters(move));
  }
  // Apply middle-slice moves (M, E, S) and whole-cube rotations.
  applyQuarters(cube, 0, 0, 1);
  applyQuarters(cube, 1, 0, -1);
  applyQuarters(cube, 2, 0, 1);
  applyWholeRotation(cube, 0, 1);
  applyWholeRotation(cube, 1, -1);

  const { facelets, faceNormals } = convertToFacelets(cube);
  const algorithm = solveWithMin2Phase(facelets);
  const moves = adaptKociembaMoves(algorithm, faceNormals);
  for (const move of moves) {
    applyQuarters(cube, move.axis, move.layer, move.quarters);
  }
  assert.equal(isSolved(cube), true);
});

test("adaptKociembaMoves handles empty strings and rejects invalid tokens", () => {
  const { faceNormals } = convertToFacelets(createSolved());
  assert.deepEqual(adaptKociembaMoves("", faceNormals), []);
  assert.deepEqual(adaptKociembaMoves("   ", faceNormals), []);
  assert.throws(() => adaptKociembaMoves("X2", faceNormals));
});
