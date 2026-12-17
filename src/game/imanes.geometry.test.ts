import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createServer, type ViteDevServer } from "vite";

const EPSILON = 1e-6;
const SPACING = 1.03;

let server: ViteDevServer;
let imanes: Record<string, any>;
let gan: Record<string, any>;
let createSolved: typeof import("./cube-math").createSolved;
let shellRadius: number;
let geometries: ReturnType<typeof import("./gan-skin").createGanGeometries>;

function assertFiniteVector(vector: Vector3, label: string): void {
  assert.ok(
    [vector.x, vector.y, vector.z].every(Number.isFinite),
    `${label}: contiene coordenadas no finitas`,
  );
}

function assertVectorClose(
  actual: Vector3,
  expected: Vector3,
  label: string,
  epsilon = EPSILON,
): void {
  assert.ok(
    actual.distanceTo(expected) < epsilon,
    `${label}: esperado ${expected.toArray()}, recibido ${actual.toArray()}`,
  );
}

function assertExactBisector(center: Vector3, direction: Vector3, label: string): void {
  const axis = direction.clone().normalize();
  const offset = center.clone().addScaledVector(axis, -center.dot(axis));
  const lateralAxes = [0, 1, 2].filter((index) => Math.abs(axis.getComponent(index)) < 0.5);
  assert.equal(lateralAxes.length, 2, `${label}: el eje no coincide con un eje local`);
  const first = new Vector3().setComponent(
    lateralAxes[0]!,
    Math.sign(offset.getComponent(lateralAxes[0]!)) || 1,
  );
  const second = new Vector3().setComponent(
    lateralAxes[1]!,
    Math.sign(offset.getComponent(lateralAxes[1]!)) || 1,
  );
  assert.ok(
    Math.abs(first.angleTo(second) - Math.PI / 2) < EPSILON,
    `${label}: los ejes del lateral no están a 90°`,
  );
  assert.ok(
    Math.abs(first.angleTo(offset) - Math.PI / 4) < EPSILON,
    `${label}: ángulo ${first.angleTo(offset)} rad, se esperaba π/4`,
  );
  assert.ok(
    Math.abs(second.angleTo(offset) - Math.PI / 4) < EPSILON,
    `${label}: ángulo ${second.angleTo(offset)} rad, se esperaba π/4`,
  );
}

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

  it("mantiene sincronizadas las dimensiones maestras y el radio del núcleo", () => {
    assert.equal(shellRadius, 1.26);
    assert.equal(imanes.PIECE_WIDTH, 0.94);
    assert.equal(imanes.PIECE_DEPTH, 0.65);
    assert.equal(imanes.MAGNET_DIAMETER, 0.25);
    assert.equal(imanes.MAGNET_RADIUS, 0.125);
    assert.equal(imanes.MAGNET_RADIUS * 2, imanes.MAGNET_DIAMETER);
    assert.equal(imanes.MAGNET_WALL_GAP, 0.01);
    assert.equal(imanes.MAGNET_CYLINDER_RADIUS, 0.115);
    assert.equal(imanes.MAGNET_STICKER_CLEARANCE, 0.1);
    assert.equal(imanes.EDGE_MAGNET_LENGTH, 1.028);
    assert.equal(imanes.EDGE_BORE_LENGTH, 0.94);
    assert.equal(imanes.EDGE_CUTTER_LENGTH, 1.044);
    assert.equal(imanes.CORNER_MAGNET_LENGTH, 0.04);
    assert.equal(imanes.CORNER_MAGNET_LENGTH, imanes.CORNER_CAVITY_DEPTH - imanes.MAGNET_WALL_GAP);
    assert.equal(imanes.CORNER_CAVITY_DEPTH, 0.05);
    assert.equal(imanes.CORNER_CUTTER_LENGTH, 0.062);
    assert.equal(imanes.MAGNET_PROTRUSION, 0.004);
    assert.equal(imanes.MAGNET_RECESS, -0.004);
    assert.equal(geometries.body.edge.userData.masterRadius, shellRadius);
    assert.equal(geometries.magneticBody.edge.userData.masterRadius, shellRadius);
    assert.equal(geometries.body.edge.userData.booleanOperation, "body-minus-master-sphere");
    assert.equal(geometries.magneticBody.edge.userData.magneticBore.radius, imanes.MAGNET_RADIUS);
    const magnetGeometry = imanes.createMagnetGeometry(imanes.CORNER_MAGNET_LENGTH);
    assert.equal(magnetGeometry.parameters.radiusTop, 0.115);
    assert.equal(magnetGeometry.parameters.radiusBottom, 0.115);
    magnetGeometry.dispose();
  });

  it("genera 12 barras y 24 cavidades azules con posiciones y ejes válidos", () => {
    const cubies = createSolved();
    const edges = cubies.filter((piece) => piece.home.filter((value) => value !== 0).length === 2);
    const corners = cubies.filter((piece) => piece.home.every((value) => value !== 0));

    assert.equal(edges.length, 12);
    assert.equal(corners.length, 8);

    for (const piece of edges) {
      const missingAxis = piece.home.findIndex((value) => value === 0);
      const placement = imanes.getEdgeMagnetPlacement(piece.home);
      const local = imanes.toFaceLocal(
        piece.home,
        placement.faceAxis,
        "edge",
        placement.center,
        placement.direction,
      );

      assert.equal(placement.axis, missingAxis);
      assert.notEqual(piece.home[placement.faceAxis], 0);
      assert.ok(Math.abs(placement.center.getComponent(missingAxis)) < EPSILON);
      assertFiniteVector(placement.center, "centro de barra");
      assertFiniteVector(placement.direction, "dirección de barra");
      assert.ok(Math.abs(placement.direction.length() - 1) < EPSILON);
      assert.ok(Math.abs(Math.abs(placement.direction.getComponent(missingAxis)) - 1) < EPSILON);
      assert.ok(Math.abs(placement.direction.getComponent((missingAxis + 1) % 3)) < EPSILON);
      assert.ok(Math.abs(placement.direction.getComponent((missingAxis + 2) % 3)) < EPSILON);
      assertVectorClose(
        local.center,
        new Vector3(0, 0.265, -0.265),
        "barra en coordenadas locales",
      );
      geometries.sticker.edge.computeBoundingBox();
      const stickerBounds = geometries.sticker.edge.boundingBox!;
      const stickerGap = stickerBounds.min.z - (local.center.z + imanes.MAGNET_RADIUS);
      assert.ok(
        Math.abs(stickerGap - imanes.MAGNET_STICKER_CLEARANCE) < EPSILON,
        `separación cavidad-sticker esperada ${imanes.MAGNET_STICKER_CLEARANCE}, recibida ${stickerGap}`,
      );
      assertVectorClose(local.direction, new Vector3(1, 0, 0), "eje local de la barra");
    }

    let blueCount = 0;
    for (const piece of corners) {
      for (const axis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(piece.home, axis);
        const expectedDirection = new Vector3().setComponent(axis, piece.home[axis]);
        const mouthDistance = imanes.EDGE_MAGNET_LENGTH / 2 + imanes.MAGNET_RECESS;

        assert.equal(placement.axis, axis);
        assert.equal(placement.faceAxis, (axis + 1) % 3);
        assertVectorClose(placement.direction, expectedDirection, "dirección del imán azul");
        assert.ok(
          Math.abs(placement.contactPoint.getComponent(axis) + piece.home[axis] * mouthDistance) <
            EPSILON,
          "la boca azul debe quedar en el extremo lateral nominal",
        );
        assertFiniteVector(placement.center, "centro del imán azul");
        assertFiniteVector(placement.cavityCenter, "centro de la cavidad azul");
        assertFiniteVector(placement.contactPoint, "punto de contacto azul");
        blueCount++;
      }
    }
    assert.equal(blueCount, 24);
  });

  it("enfrenta cada extremo verde con su imán azul, coaxialmente y con la separación prevista", () => {
    const cubies = createSolved();
    const edges = cubies.filter(
      (candidate) => candidate.home.filter((value) => value !== 0).length === 2,
    );

    for (const piece of edges) {
      const edge = imanes.getEdgeMagnetPlacement(piece.home);
      const edgeLocal = imanes.toFaceLocal(
        piece.home,
        edge.faceAxis,
        "edge",
        edge.center,
        edge.direction,
      );
      const edgeWorld = new Vector3(...piece.home).multiplyScalar(SPACING).add(edge.center);
      const along = new Vector3().setComponent(edge.axis, 1);

      assert.ok(Math.abs(edgeLocal.center.y - 0.265) < EPSILON);
      assert.ok(
        Math.abs(
          imanes.EDGE_MAGNET_LENGTH / 2 -
            (imanes.PIECE_WIDTH / 2 + 0.04 + imanes.MAGNET_PROTRUSION),
        ) < EPSILON,
        "los extremos de la barra verde deben salir 0.004 de la boca lateral",
      );
      assert.ok(
        Math.abs(Math.abs(edgeLocal.center.y) - Math.abs(edgeLocal.center.z)) < EPSILON,
        "la barra debe quedar en la bisectriz lateral local de 45°",
      );
      assert.ok(Math.abs(edge.direction.dot(along)) > 1 - EPSILON);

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
        const cornerWorld = new Vector3(...cornerHome).multiplyScalar(SPACING).add(corner.center);
        const delta = cornerWorld.clone().sub(edgeWorld);
        const axial = delta.dot(edge.direction);
        const perpendicular = delta.addScaledVector(edge.direction, -axial).length();

        assert.ok(perpendicular < EPSILON, `desvío lateral entre centros: ${perpendicular}`);
        assert.ok(Math.abs(Math.abs(corner.direction.dot(edge.direction)) - 1) < EPSILON);
        assert.ok(Math.abs(cornerLocal.center.z - edgeLocal.center.z) < EPSILON);
        assert.ok(Math.abs(cornerLocal.direction.z) < EPSILON);
        assert.ok(Math.abs(cornerLocal.direction.length() - 1) < EPSILON);

        const greenEnd = edgeWorld
          .clone()
          .addScaledVector(along, sign * (imanes.EDGE_MAGNET_LENGTH / 2));
        const blueFront = cornerWorld
          .clone()
          .addScaledVector(along, -sign * (imanes.CORNER_MAGNET_LENGTH / 2));
        const gap = blueFront.clone().sub(greenEnd);
        const gapAxial = Math.abs(gap.dot(edge.direction));
        const gapPerp = gap
          .clone()
          .addScaledVector(edge.direction, -gap.dot(edge.direction))
          .length();

        assert.ok(gapPerp < EPSILON, `los extremos no son coaxiales: ${gapPerp}`);
        assert.ok(
          Math.abs(gapAxial - (SPACING - imanes.EDGE_MAGNET_LENGTH)) < EPSILON,
          `separación axial esperada ${SPACING - imanes.EDGE_MAGNET_LENGTH}, recibida ${gapAxial}`,
        );
      }
    }
  });

  it("adelanta la cara visible 0.004 sin tocar el fondo ni el imán de enfrente", () => {
    for (const piece of createSolved().filter((candidate) =>
      candidate.home.every((value) => value !== 0),
    )) {
      for (const axis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(piece.home, axis);
        const localPlacement = imanes.toFaceLocal(
          piece.home,
          placement.faceAxis,
          "corner",
          placement.cavityCenter,
          placement.direction,
        );
        const transverseCoordinate =
          Math.abs(localPlacement.direction.x) > 0.5
            ? localPlacement.center.y
            : localPlacement.center.x;
        assert.ok(
          Math.abs(Math.abs(transverseCoordinate) - Math.abs(localPlacement.center.z)) < EPSILON,
          "la cavidad azul debe quedar en la bisectriz lateral local de 45°",
        );
        const front = placement.center
          .clone()
          .addScaledVector(placement.direction, -imanes.CORNER_MAGNET_LENGTH / 2);
        const back = placement.center
          .clone()
          .addScaledVector(placement.direction, imanes.CORNER_MAGNET_LENGTH / 2);
        const frontProjection = front.clone().sub(placement.contactPoint).dot(placement.direction);
        const backProjection = back.clone().sub(placement.contactPoint).dot(placement.direction);

        assert.ok(Math.abs(placement.direction.length() - 1) < EPSILON);
        assert.ok(
          Math.abs(frontProjection - imanes.MAGNET_RECESS) < EPSILON,
          "la cara visible debe salir 0.004 por delante de la boca",
        );
        assert.ok(
          Math.abs(backProjection - (imanes.CORNER_MAGNET_LENGTH + imanes.MAGNET_RECESS)) < EPSILON,
        );
        assert.equal(placement.faceAxis, (axis + 1) % 3);
      }
    }
  });

  it("coloca cavidades y cilindros a 45° exactos de los ejes locales del lateral", () => {
    const cubies = createSolved();
    for (const piece of cubies.filter(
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
      assertExactBisector(
        edgeLocal.center,
        edgeLocal.direction,
        `cavidad y cilindro verde ${piece.home}`,
      );
    }

    for (const piece of cubies.filter((candidate) =>
      candidate.home.every((value) => value !== 0),
    )) {
      for (const axis of [0, 1, 2] as const) {
        const placement = imanes.getCornerMagnetPlacement(piece.home, axis);
        const magnetLocal = imanes.toFaceLocal(
          piece.home,
          placement.faceAxis,
          "corner",
          placement.center,
          placement.direction,
        );
        const cavityLocal = imanes.toFaceLocal(
          piece.home,
          placement.faceAxis,
          "corner",
          placement.cavityCenter,
          placement.direction,
        );
        assertExactBisector(
          magnetLocal.center,
          magnetLocal.direction,
          `cilindro azul ${piece.home} eje ${axis}`,
        );
        assertExactBisector(
          cavityLocal.center,
          cavityLocal.direction,
          `cavidad azul ${piece.home} eje ${axis}`,
        );
      }
    }
  });

  it("abre las perforaciones booleanas y conserva plástico fuera de ellas", () => {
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
    const beside = origin.clone().add(new Vector3(0, 0.15, 0));
    assert.ok(new Raycaster(beside, edgeLocal.direction).intersectObject(bored).length > 0);
    original.material.dispose();
    bored.material.dispose();

    const seen = new Set<string>();
    for (const piece of createSolved().filter((candidate) =>
      candidate.home.every((value) => value !== 0),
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
        const uniqueHits = hits.filter(
          (hit, index) =>
            hits.findIndex((other) => Math.abs(other.distance - hit.distance) < EPSILON) === index,
        );

        assert.equal(uniqueHits.length, 1, "la cavidad azul no es ciega");
        assert.ok(uniqueHits[0]!.distance > 0.05, "la boca azul sigue tapada");
        seen.add(variant);
        mesh.material.dispose();
      }
    }
    assert.deepEqual([...seen].sort(), ["a", "b"]);
  });
});
