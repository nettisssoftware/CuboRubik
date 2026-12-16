import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BoxGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import {
  CORNER_CAVITY_DEPTH, CORNER_MAGNET_LENGTH, EDGE_BORE_LENGTH,
  EDGE_MAGNET_LENGTH, MAGNET_RADIUS, createMagneticBoreGeometry,
  getCornerMagnetPlacement, getEdgeMagnetPlacement,
} from "./imanes.ts";
import { createSolved } from "./cube-math.ts";

describe("sistema magnético GAN", () => {
  it("define 12 barras verdes y 24 imanes azules", () => {
    const cubies = createSolved();
    const edges = cubies.filter((p) => p.home.filter((v) => v !== 0).length === 2);
    const corners = cubies.filter((p) => p.home.every((v) => v !== 0));
    assert.equal(edges.length, 12);
    assert.equal(corners.length, 8);
    assert.equal(edges.filter((p) => getEdgeMagnetPlacement(p.home).center).length, 12);
    assert.equal(corners.reduce((n, p) =>
      n + ([0, 1, 2] as const).filter((a) => p.home[a] !== 0).length, 0), 24);
  });

  it("conserva las medidas acordadas", () => {
    assert.equal(EDGE_MAGNET_LENGTH, 0.90);
    assert.equal(EDGE_BORE_LENGTH, 0.94);
    assert.equal(CORNER_MAGNET_LENGTH, 0.03);
    assert.equal(CORNER_CAVITY_DEPTH, 0.05);
    assert.equal(MAGNET_RADIUS, 0.06);
  });

  it("calcula un eje verde unitario por arista", () => {
    for (const p of createSolved().filter((x) => x.home.filter((v) => v !== 0).length === 2)) {
      const placement = getEdgeMagnetPlacement(p.home);
      assert.ok(Math.abs(placement.center.getComponent(placement.axis)) < 1e-9);
      assert.ok(Math.abs(placement.direction.length() - 1) < 1e-9);
    }
  });

  it("calcula tres cavidades azules por esquina", () => {
    for (const p of createSolved().filter((x) => x.home.every((v) => v !== 0))) {
      for (const axis of [0, 1, 2] as const) {
        const placement = getCornerMagnetPlacement(p.home, axis);
        assert.equal(placement.axis, axis);
        assert.ok(Math.abs(placement.direction.length() - 1) < 1e-9);
        assert.ok(Math.abs(placement.center.distanceTo(placement.cavityCenter) - 0.01) < 1e-9);
      }
    }
  });

  it("crea un canal cilíndrico booleano en un sólido", () => {
    const source = new BoxGeometry(1, 1, 1);
    const bored = createMagneticBoreGeometry(
      source, new Vector3(), new Vector3(0, 1, 0), 1, "test",
    );
    const mesh = new Mesh(bored, new MeshBasicMaterial());
    mesh.updateMatrixWorld(true);
    assert.equal(
      new Raycaster(new Vector3(0, -1, 0), new Vector3(0, 1, 0)).intersectObject(mesh).length,
      0,
    );
    assert.ok(
      new Raycaster(new Vector3(0.2, -1, 0), new Vector3(0, 1, 0)).intersectObject(mesh).length > 0,
    );
    source.dispose();
    bored.dispose();
    (mesh.material as MeshBasicMaterial).dispose();
  });
});
