import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BoxGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createServer, type ViteDevServer } from "vite";

let server: ViteDevServer;
let imanes: typeof import("./imanes");
let ganGeometries: ReturnType<typeof import("./gan-skin").createGanGeometries>;
let createSolved: typeof import("./cube-math").createSolved;
const generatedGeometries: import("three").BufferGeometry[] = [];

describe("sistema magnético GAN", () => {
  before(async () => {
    server = await createServer({
      configFile: "vite.config.ts",
      server: { middlewareMode: true },
      appType: "custom",
    });
    imanes = await server.ssrLoadModule("/src/game/imanes.ts");
    const ganSkin = await server.ssrLoadModule("/src/game/gan-skin.ts");
    ganGeometries = ganSkin.createGanGeometries();
    const cubeMath = await server.ssrLoadModule("/src/game/cube-math.ts");
    createSolved = cubeMath.createSolved;
  });

  after(async () => {
    await server?.close();
    for (const geometry of generatedGeometries) geometry.dispose();
    for (const geometry of ganGeometries?.all ?? []) geometry.dispose();
  });

  it("define 12 barras verdes, 24 imanes azules y 48 superficies visibles", () => {
    const cubies = createSolved();
    const edges = cubies.filter((p) => p.home.filter((v) => v !== 0).length === 2);
    const corners = cubies.filter((p) => p.home.every((v) => v !== 0));
    assert.equal(edges.length, 12);
    assert.equal(corners.length, 8);
    assert.equal(edges.filter((p) => imanes.getEdgeMagnetPlacement(p.home)).length, 12);
    const blueCount = corners.reduce((n, p) =>
      n + ([0, 1, 2] as const).filter((a) => p.home[a] !== 0).length, 0);
    assert.equal(blueCount, 24);
    assert.equal(edges.length * 2 + blueCount, 48);
  });

  it("conserva las dimensiones acordadas", () => {
    assert.equal(imanes.EDGE_MAGNET_LENGTH, 0.90);
    assert.equal(imanes.EDGE_BORE_LENGTH, 0.94);
    assert.equal(imanes.CORNER_MAGNET_LENGTH, 0.03);
    assert.equal(imanes.CORNER_CAVITY_DEPTH, 0.05);
    assert.equal(imanes.MAGNET_RADIUS, 0.06);
    assert.equal(imanes.MAGNET_RECESS, 0.02);
  });

  it("alinea las dos puntas verdes con los frentes azules de sus esquinas", () => {
    const spacing = 1.03;
    for (const piece of createSolved().filter((p) => p.home.filter((v) => v !== 0).length === 2)) {
      const edge = imanes.getEdgeMagnetPlacement(piece.home);
      const edgeWorld = new Vector3(...piece.home).multiplyScalar(spacing);
      for (const sign of [-1, 1]) {
        const cornerHome = [...piece.home] as [number, number, number];
        cornerHome[edge.axis] = sign;
        const corner = imanes.getCornerMagnetPlacement(cornerHome, edge.axis);
        const cornerWorld = new Vector3(...cornerHome).multiplyScalar(spacing);
        const greenEnd = edgeWorld.clone().add(edge.center)
          .addScaledVector(edge.direction, sign * 0.45);
        const blueFront = cornerWorld.clone().add(corner.center)
          .addScaledVector(corner.direction, -sign * 0.015);
        assert.ok(Math.abs(greenEnd.distanceTo(blueFront) - Math.hypot(0.13, imanes.EDGE_BORE_INSET)) < 1e-8);
      }
    }
  });

  it("ubica el inserto azul a 0.02 de la boca y apoya su base a 0.05", () => {
    for (const p of createSolved().filter((x) => x.home.every((v) => v !== 0))) {
      for (const axis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(p.home, axis);
        assert.ok(Math.abs(placement.center.distanceTo(placement.cavityCenter) - 0.01) < 1e-9);
        const shellPoint = new Vector3(...p.home).multiplyScalar(1.03).add(placement.contactPoint);
        assert.ok(Math.abs(shellPoint.length() - 1.26) < 1e-8);
        assert.ok(Math.abs(0.035 - imanes.CORNER_MAGNET_LENGTH / 2 - 0.02) < 1e-9);
        assert.ok(Math.abs(0.035 + imanes.CORNER_MAGNET_LENGTH / 2 - 0.05) < 1e-9);
      }
    }
  });

  it("valida los 12 canales de arista y las 24 cavidades con tres variantes CSG compartidas", () => {
    const edgeHome: [number, number, number] = [1, 1, 0];
    const edgePlacement = imanes.getEdgeMagnetPlacement(edgeHome);
    const edgeLocal = imanes.toFaceLocal(
      edgeHome, 0, "edge", edgePlacement.center, edgePlacement.direction,
    );
    const edgeGeometry = imanes.createMagneticBoreGeometry(
      ganGeometries.body.edge, edgeLocal.center, edgeLocal.direction,
      imanes.EDGE_BORE_LENGTH, "edge-shared-test",
    );
    generatedGeometries.push(edgeGeometry);

    const cornerHome: [number, number, number] = [1, 1, 1];
    const cornerAPlacement = imanes.getCornerMagnetPlacement(cornerHome, 0);
    const cornerALocal = imanes.toFaceLocal(
      cornerHome, 1, "corner", cornerAPlacement.cavityCenter, cornerAPlacement.direction,
    );
    const cornerAGeometry = imanes.createMagneticBoreGeometry(
      ganGeometries.body.corner, cornerALocal.center, cornerALocal.direction,
      imanes.CORNER_CAVITY_DEPTH, "corner-a-shared-test",
    );
    generatedGeometries.push(cornerAGeometry);

    const cornerBPlacement = imanes.getCornerMagnetPlacement(cornerHome, 1);
    const cornerBLocal = imanes.toFaceLocal(
      cornerHome, 2, "corner", cornerBPlacement.cavityCenter, cornerBPlacement.direction,
    );
    const cornerBGeometry = imanes.createMagneticBoreGeometry(
      ganGeometries.body.corner, cornerBLocal.center, cornerBLocal.direction,
      imanes.CORNER_CAVITY_DEPTH, "corner-b-shared-test",
    );
    generatedGeometries.push(cornerBGeometry);

    const edges = createSolved().filter((p) => p.home.filter((v) => v !== 0).length === 2);
    for (const piece of edges) {
      const placement = imanes.getEdgeMagnetPlacement(piece.home);
      const faceAxis = ((placement.axis + 1) % 3) as 0 | 1 | 2;
      const local = imanes.toFaceLocal(
        piece.home, faceAxis, "edge", placement.center, placement.direction,
      );
      assert.ok(local.center.distanceTo(edgeLocal.center) < 1e-6);
      assert.ok(Math.abs(local.direction.dot(edgeLocal.direction)) > 1 - 1e-6);
    }

    const corners = createSolved().filter((p) => p.home.every((v) => v !== 0));
    for (const piece of corners) {
      for (const interfaceAxis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(piece.home, interfaceAxis);
        const faceAxis = ((interfaceAxis + 1) % 3) as 0 | 1 | 2;
        const local = imanes.toFaceLocal(
          piece.home, faceAxis, "corner", placement.cavityCenter, placement.direction,
        );
        const template = local.center.x < local.center.y ? cornerALocal : cornerBLocal;
        assert.ok(local.center.distanceTo(template.center) < 1e-6);
        assert.ok(Math.abs(local.direction.dot(template.direction)) > 1 - 1e-6);
      }
    }

    const edgeMesh = new Mesh(edgeGeometry, new MeshBasicMaterial());
    edgeMesh.updateMatrixWorld(true);
    const edgeOrigin = edgeLocal.center.clone()
      .add(new Vector3(0, 0.05, 0))
      .addScaledVector(edgeLocal.direction, -0.5);
    assert.equal(
      new Raycaster(edgeOrigin, edgeLocal.direction).intersectObject(edgeMesh).length,
      0,
      "el canal verde no atraviesa el cuerpo de arista",
    );
    (edgeMesh.material as MeshBasicMaterial).dispose();

    for (const [geometry, local] of [[cornerAGeometry, cornerALocal], [cornerBGeometry, cornerBLocal]] as const) {
      const mesh = new Mesh(geometry, new MeshBasicMaterial());
      mesh.updateMatrixWorld(true);
      const origin = local.center.clone().addScaledVector(local.direction, -0.02);
      const ray = new Raycaster(origin, local.direction);
      ray.far = 0.04;
      assert.equal(ray.intersectObject(mesh).length, 0, "la cavidad azul no quedó abierta");
      (mesh.material as MeshBasicMaterial).dispose();
    }
  });

  it("crea un canal cilíndrico booleano en un sólido", () => {
    const source = new BoxGeometry(1, 1, 1);
    const bored = imanes.createMagneticBoreGeometry(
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
