import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createServer, type ViteDevServer } from "vite";

let server: ViteDevServer;
let imanes: Record<string, any>;
let gan: Record<string, any>;
let createSolved: typeof import("./cube-math").createSolved;
let shellRadius: number;
let geometries: ReturnType<typeof import("./gan-skin").createGanGeometries>;

describe("sistema magnético GAN", () => {
  before(async () => {
    server = await createServer({
      configFile: "vite.config.ts",
      server: { middlewareMode: true },
      appType: "custom",
    });
    imanes = await server.ssrLoadModule("/src/game/imanes.ts");
    gan = await server.ssrLoadModule("/src/game/gan-skin.ts");
    const cubeMath = await server.ssrLoadModule("/src/game/cube-math.ts");
    const nucleo = await server.ssrLoadModule("/src/game/nucleo-cube.ts");
    createSolved = cubeMath.createSolved;
    shellRadius = nucleo.SHELL_RADIUS as number;
    geometries = gan.createGanGeometries();
  });

  after(async () => {
    await server?.close();
    for (const geometry of geometries?.all ?? []) geometry.dispose();
  });

  it("conserva las dimensiones pedidas y el radio del núcleo", () => {
    assert.equal(shellRadius, 1.26);
    assert.equal(imanes.PIECE_WIDTH, 0.94);
    assert.equal(imanes.PIECE_DEPTH, 0.65);
    assert.equal(imanes.MAGNET_DIAMETER, 0.18);
    assert.equal(imanes.MAGNET_RADIUS, 0.09);
    assert.equal(imanes.EDGE_MAGNET_LENGTH, 0.98);
    assert.equal(imanes.EDGE_BORE_LENGTH, 0.94);
    assert.equal(imanes.CORNER_MAGNET_LENGTH, 0.03);
    assert.equal(imanes.CORNER_CAVITY_DEPTH, 0.05);
    assert.equal(imanes.MAGNET_RECESS, 0.02);
    assert.equal(geometries.body.edge.userData.masterRadius, 1.26);
    assert.equal(geometries.magneticBody.edge.userData.masterRadius, 1.26);
    assert.equal(geometries.body.edge.userData.booleanOperation, "body-minus-master-sphere");
  });

  it("genera 12 barras verdes y 24 imanes azules", () => {
    const cubies = createSolved();
    const edges = cubies.filter((piece) => piece.home.filter((value) => value !== 0).length === 2);
    const corners = cubies.filter((piece) => piece.home.every((value) => value !== 0));
    assert.equal(edges.length, 12);
    assert.equal(corners.length, 8);
    assert.equal(edges.map((piece) => imanes.getEdgeMagnetPlacement(piece.home)).length, 12);
    const blue = corners.reduce(
      (count, piece) =>
        count + ([0, 1, 2] as const).filter((axis) => piece.home[axis] !== 0).length,
      0,
    );
    assert.equal(blue, 24);
  });

  it("alinea cada extremo verde con el imán azul de su esquina", () => {
    const spacing = 1.03;
    for (const piece of createSolved().filter(
      (candidate) => candidate.home.filter((value) => value !== 0).length === 2,
    )) {
      const edge = imanes.getEdgeMagnetPlacement(piece.home);
      const edgeLocal = imanes.toFaceLocal(
        piece.home,
        edge.faceAxis,
        "edge",
        edge.center,
        edge.direction,
      );
      assert.ok(
        Math.abs(edgeLocal.center.y - 0.32) < 1e-6,
        "arista: el imán debe quedar en el extremo exterior, opuesto al mordisco",
      );
      const edgeWorld = new Vector3(...piece.home).multiplyScalar(spacing).add(edge.center);
      assert.ok(Math.abs(edge.center.getComponent(edge.axis)) < 1e-8);
      for (const sign of [-1, 1] as const) {
        const cornerHome = [...piece.home] as [number, number, number];
        cornerHome[edge.axis] = sign;
        const corner = imanes.getCornerMagnetPlacement(cornerHome, edge.axis);
        const cornerLocal = imanes.toFaceLocal(
          cornerHome,
          corner.faceAxis,
          "corner",
          corner.cavityCenter,
          corner.direction,
        );
        assert.ok(
          Math.abs(Math.hypot(cornerLocal.center.x, cornerLocal.center.y) - 0.32) < 1e-6,
          "esquina: el imán debe conservar el desplazamiento exterior de 0.32 en el plano de la cara",
        );
        const cornerWorld = new Vector3(...cornerHome).multiplyScalar(spacing).add(corner.center);
        const delta = cornerWorld.clone().sub(edgeWorld);
        const axial = delta.dot(edge.direction);
        const perpendicular = delta.addScaledVector(edge.direction, -axial).length();
        assert.ok(perpendicular < 1e-6, `desvío lateral ${perpendicular}`);
        assert.ok(Math.abs(Math.abs(corner.direction.dot(edge.direction)) - 1) < 1e-6);
        const along = new Vector3();
        along.setComponent(edge.axis, 1);
        const greenEnd = edgeWorld
          .clone()
          .addScaledVector(along, sign * (imanes.EDGE_MAGNET_LENGTH / 2));
        const blueFront = cornerWorld
          .clone()
          .addScaledVector(along, -sign * (imanes.CORNER_MAGNET_LENGTH / 2));
        const gap = blueFront.clone().sub(greenEnd);
        const gapAxial = Math.abs(gap.dot(edge.direction));
        const gapPerp = gap.addScaledVector(edge.direction, -gap.dot(edge.direction)).length();
        assert.ok(gapPerp < 1e-6);
        assert.ok(
          Math.abs(gapAxial - (spacing - imanes.EDGE_MAGNET_LENGTH)) < 1e-6,
          `separación axial ${gapAxial}`,
        );
      }
    }
  });

  it("entierra el imán azul 0.02 y apoya su base en el fondo de 0.05", () => {
    for (const piece of createSolved().filter((candidate) =>
      candidate.home.every((value) => value !== 0),
    )) {
      for (const axis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(piece.home, axis);
        const front = placement.center
          .clone()
          .addScaledVector(placement.direction, -imanes.CORNER_MAGNET_LENGTH / 2);
        const back = placement.center
          .clone()
          .addScaledVector(placement.direction, imanes.CORNER_MAGNET_LENGTH / 2);
        assert.ok(Math.abs(front.distanceTo(placement.contactPoint) - imanes.MAGNET_RECESS) < 1e-8);
        assert.ok(
          Math.abs(back.distanceTo(placement.contactPoint) - imanes.CORNER_CAVITY_DEPTH) < 1e-8,
        );
        assert.equal(placement.faceAxis, (axis + 1) % 3);
      }
    }
  });

  it("abre las perforaciones con booleanas y reutiliza tres mallas", () => {
    const edgeTemplate = imanes.getEdgeMagnetPlacement([1, 1, 0]);
    const edgeLocal = imanes.toFaceLocal(
      [1, 1, 0],
      edgeTemplate.faceAxis,
      "edge",
      edgeTemplate.center,
      edgeTemplate.direction,
    );
    const original = new Mesh(geometries.body.edge, new MeshBasicMaterial());
    original.updateMatrixWorld(true);
    const bored = new Mesh(geometries.magneticBody.edge, new MeshBasicMaterial());
    bored.updateMatrixWorld(true);
    const origin = edgeLocal.center.clone().addScaledVector(edgeLocal.direction, -0.7);
    assert.ok(
      new Raycaster(origin, edgeLocal.direction).intersectObject(original).length > 0,
      "el canal no atraviesa plástico original",
    );
    assert.equal(
      new Raycaster(origin, edgeLocal.direction).intersectObject(bored).length,
      0,
      "la perforación verde no quedó abierta",
    );
    const beside = origin.clone().add(new Vector3(0, 0.12, 0));
    assert.ok(new Raycaster(beside, edgeLocal.direction).intersectObject(bored).length > 0);
    original.material.dispose();
    bored.material.dispose();

    const seen = new Set<string>();
    for (const piece of createSolved().filter((candidate) =>
      candidate.home.every((v) => v !== 0),
    )) {
      for (const faceAxis of [0, 1, 2] as const) {
        const variant = imanes.cornerBodyVariant(piece.home, faceAxis);
        const interfaceAxis = ((faceAxis + 2) % 3) as 0 | 1 | 2;
        const placement = imanes.getCornerMagnetPlacement(piece.home, interfaceAxis);
        const local = imanes.toFaceLocal(
          piece.home,
          faceAxis,
          "corner",
          placement.cavityCenter,
          placement.direction,
        );
        const geometry =
          variant === "a" ? geometries.magneticBody.cornerA : geometries.magneticBody.cornerB;
        const mesh = new Mesh(geometry, new MeshBasicMaterial());
        mesh.updateMatrixWorld(true);
        const outside = local.center.clone().addScaledVector(local.direction, -0.2);
        const hits = new Raycaster(outside, local.direction, 0, 0.35).intersectObject(mesh);
        assert.equal(hits.length, 1, "la cavidad azul no es ciega");
        assert.ok(hits[0]!.distance > 0.05, "la boca azul sigue tapada");
        seen.add(variant);
        mesh.material.dispose();
      }
    }
    assert.deepEqual([...seen].sort(), ["a", "b"]);
  });
});
