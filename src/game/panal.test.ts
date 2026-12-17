import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PANAL_DEPTH,
  PANAL_FLAT,
  PANAL_TILE_H,
  PANAL_TILE_W,
  panalHeight,
  panalRoughnessAt,
} from "./panal.ts";

describe("panal del plástico GAN", () => {
  it("hunde el centro 0.01 y deja la cresta en la superficie", () => {
    assert.equal(PANAL_FLAT, 0.09);
    assert.ok(Math.abs(panalHeight(0, 0) + PANAL_DEPTH) < 1e-6);
    assert.ok(Math.abs(panalHeight(PANAL_FLAT / 2, 0)) < 1e-6);
  });

  it("mantiene el fondo rugoso y las crestas lisas", () => {
    assert.ok(Math.abs(panalRoughnessAt(0, 0) - 0.44) < 1e-6);
    assert.ok(Math.abs(panalRoughnessAt(PANAL_FLAT / 2, 0) - 0.16) < 1e-6);
  });

  it("repite el azulejo sin salto", () => {
    for (const [x, y] of [
      [0.01, 0.02],
      [0.04, 0.07],
      [PANAL_TILE_W - 0.001, 0.03],
      [0.02, PANAL_TILE_H - 0.001],
    ] as const) {
      assert.ok(Math.abs(panalHeight(x, y) - panalHeight(x + PANAL_TILE_W, y)) < 1e-6);
      assert.ok(Math.abs(panalHeight(x, y) - panalHeight(x, y + PANAL_TILE_H)) < 1e-6);
      assert.ok(
        Math.abs(panalHeight(x, y) - panalHeight(x - PANAL_TILE_W, y - PANAL_TILE_H)) < 1e-6,
      );
    }
  });
});
