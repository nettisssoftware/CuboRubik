import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createServer, type ViteDevServer } from "vite";

let server: ViteDevServer;
let geometries: Awaited<ReturnType<typeof loadGeometries>>;
let magnetic: Record<string, any>;
let ganModule: Record<string, any>;
let cubeMath: Record<string, any>;

async function loadGeometries() {
  ganModule = await server.ssrLoadModule("/src/game/gan-skin.ts");
  magnetic = await server.ssrLoadModule("/src/game/imanes.ts");
  cubeMath = await server.ssrLoadModule("/src/game/cube-math.ts");
  return ganModule.createGanGeometries() as {
    body: Record<"center" | "edge" | "corner", import("three").BufferGeometry>;
    cubieBody: Record<"center" | "edge" | "corner", import("three").BufferGeometry>;
    sticker: Record<"center" | "edge" | "corner", import("three").BufferGeometry>;
    all: import("three").BufferGeometry[];
  };
}

describe("cavidades esféricas integradas en los cuerpos GAN", () => {
  before(async () => {
    server = await createServer({ configFile: "vite.config.ts", server: { middlewareMode: true }, appType: "custom" });
    geometries = await loadGeometries();
  });

  after(async () => {
    await server?.close();
    for (const geometry of geometries?.all ?? []) geometry.dispose();
  });

  it("genera los tres cuerpos mediante sustracción de la esfera maestra", () => {
    for (const kind of ["center", "edge", "corner"] as const) {
      const body = geometries.body[kind];
      assert.equal(body.userData.booleanOperation, "body-minus-master-sphere");
      assert.equal(body.userData.masterRadius, 1.26);
      assert.ok(body.getAttribute("position").count > 0);
      assert.ok(body.boundingBox);
      assert.ok(body.boundingSphere);
      assert.ok(body.index && body.index.count > 0);
      assert.ok(body.index.count / 3 < 100000, "malla CSG fuera del límite de seguridad");
    }
  });

  it("mantiene la superficie cóncava sobre la esfera de radio 1.26", () => {
    const probes = {
      center: [[0.0, 0.0], [0.2, 0.2]],
      edge: [[0.0, -0.4], [0.2, -0.3]],
      corner: [[0.35, 0.35], [0.4, 0.4]],
    } as const;
    for (const kind of ["center", "edge", "corner"] as const) {
      const body = geometries.body[kind];
      const center = body.userData.cavityCenter as number[];
      const mesh = new Mesh(body, new MeshBasicMaterial({ side: DoubleSide }));
      mesh.updateMatrixWorld(true);
      for (const [x, y] of probes[kind]) {
        const dx = x - center[0]!;
        const dy = y - center[1]!;        const radicand = 1.26 ** 2 - dx ** 2 - dy ** 2;
        if (radicand < 0) continue;
        const expectedZ = center[2]! + Math.sqrt(radicand);
        const ray = new Raycaster(new Vector3(x, y, -1.1), new Vector3(0, 0, 1));
        const hit = ray.intersectObject(mesh)[0];
        assert.ok(hit, `${kind}: no se detectó la superficie interior`);
        assert.ok(Math.abs(hit.point.z - expectedZ) < 0.002,
          `${kind}: desviación de esfera ${Math.abs(hit.point.z - expectedZ)}`);
        const radial = new Vector3(hit.point.x - center[0]!, hit.point.y - center[1]!, hit.point.z - center[2]!).normalize();
        assert.ok(hit.face);
        assert.ok(hit.face.normal.clone().normalize().dot(radial) < -0.95,
          `${kind}: la normal no es cóncava`);
      }
      mesh.material.dispose();
    }
  });
});

describe("holgura y diámetro de los imanes laterales", () => {
  it("mantiene una separación circular de 0.10 respecto al reverso del sticker", () => {
    const radius = magnetic.MAGNET_RADIUS as number;
    assert.equal(magnetic.MAGNET_DIAMETER, 0.25);
    assert.equal(radius, 0.125);

    const sticker = geometries.sticker.edge;
    sticker.computeBoundingBox();
    assert.ok(sticker.boundingBox);
    const stickerBack = sticker.boundingBox.min.z;

    const edgeHome = [1, 1, 0] as const;
    const edgePlacement = magnetic.getEdgeMagnetPlacement(edgeHome);
    const edgeLocal = magnetic.toFaceLocal(
      edgeHome,
      edgePlacement.faceAxis,
      "edge",
      edgePlacement.center,
      edgePlacement.direction,
    );
    const edgeGap = stickerBack - (edgeLocal.center.z + radius);
    assert.ok(Math.abs(edgeGap - 0.10) < 1e-6, `arista: holgura real ${edgeGap}`);

    for (const home of [[-1, 1, 1], [1, 1, 1]] as const) {
      const faceAxis = 0;
      const interfaceAxis = 2;
      const placement = magnetic.getCornerMagnetPlacement(home, interfaceAxis);
      const local = magnetic.toFaceLocal(
        home,
        faceAxis,
        "corner",
        placement.cavityCenter,
        placement.direction,
      );
      const gap: number = stickerBack - (local.center.z + radius);
      assert.ok(Math.abs(gap - 0.10) < 1e-6, `esquina ${home}: holgura real ${gap}`);
    }
  });
});

describe("26 cubies negros sólidos y 54 stickers", () => {
  it("genera 1 cuerpo sólido por cada cubie (6 centros, 12 aristas, 8 esquinas) y 54 caras de sticker", () => {
    const cubies = cubeMath.createSolved();

    assert.equal(cubies.length, 26);

    let stickerCount = 0;
    let bodyCount = 0;
    for (const cubie of cubies) {
      const activeFaces = cubie.home.filter((v: number) => v !== 0).length;
      const kind = activeFaces === 1 ? "center" : activeFaces === 2 ? "edge" : "corner";
      const bodyGeo = geometries.cubieBody[kind];
      assert.ok(bodyGeo.getAttribute("position").count > 0);
      assert.ok(bodyGeo.boundingBox);

      const q = ganModule.cubieBodyQuaternion(cubie.home, kind);
      assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w));

      if (kind === "edge") {
        const placement = magnetic.getEdgeMagnetPlacement(cubie.home);
        const mesh = new Mesh(bodyGeo, new MeshBasicMaterial());
        mesh.quaternion.copy(q);
        mesh.updateMatrixWorld(true);
        const origin = placement.center.clone().addScaledVector(placement.direction, -0.7);
        assert.equal(
          new Raycaster(origin, placement.direction).intersectObject(mesh).length,
          0,
          `arista sólida ${cubie.home}: el canal magnético debe estar abierto`,
        );
        mesh.material.dispose();
      }

      bodyCount++;
      stickerCount += activeFaces;
    }

    assert.equal(bodyCount, 26);
    assert.equal(stickerCount, 54);
  });
});
