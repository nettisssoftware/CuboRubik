import {
  BufferGeometry,
  Euler,
  ExtrudeGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Axis, Vec3 } from "./cube-math";
import { CUBE_SPACING, FACE_OFFSET, SHELL_RADIUS } from "./nucleo-cube";
import { Brush, Evaluator, SUBTRACTION } from "three-bvh-csg";

export type TileKind = "center" | "edge" | "corner";

export type GanGeos = {
  body: Record<TileKind, BufferGeometry>;
  sticker: Record<TileKind, BufferGeometry>;
  all: BufferGeometry[];
};

const SIZE = 0.94; // Silueta compartida por el cuerpo y el sticker
const DEPTH = 0.65; // Profundidad del cuerpo negro
const R = 0.20; // Radio de las esquinas redondeadas
const SAG = 0.15; // Profundidad del "mordisco" cóncavo de las aristas
const CORNER_RADIUS = 0.04; // Radio uniforme de las esquinas
const BEVEL_THICKNESS = 0.04;
const BEVEL_SIZE = 0.04;
const BEVEL_SEGMENTS = 2;
const CURVE_SEGMENTS = 4;
const ROUND_SEGMENTS = BEVEL_SEGMENTS * 4;
const STICKER_DEPTH = 0.04;
const BASE_ROUND_RADIUS = Math.min(CORNER_RADIUS, BEVEL_THICKNESS);

type Pt = [number, number];

export function createGanGeometries(): GanGeos {
  const body = {
    center: createRoundedBody("center"),
    edge: createRoundedBody("edge"),
    corner: createRoundedBody("corner"),
  };
  const sticker = {
    center: createRoundedSticker("center"),
    edge: createRoundedSticker("edge"),
    corner: createRoundedSticker("corner"),
  };

  return {
    body,
    sticker,
    all: [...Object.values(body), ...Object.values(sticker)],
  };
}

function push(loop: Pt[], x: number, y: number) {
  loop.push([x, y]);
}

function arc(loop: Pt[], cx: number, cy: number, r: number, a0: number, a1: number, steps: number) {
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    push(loop, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
}

// Se conserva la curva cóncava original de las aristas como operación de corte.
function edgeBulge(a: number, sag: number): Pt[] {
  const half = a / 2;
  const loop: Pt[] = [];
  const Rarc = (half * half + sag * sag) / (2 * sag);
  const cy = -half + Rarc;

  const left = Math.atan2(sag - Rarc, -half);
  const right = Math.atan2(sag - Rarc, half);
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const ang = left + ((right - left) * i) / steps;
    push(loop, Math.cos(ang) * Rarc, cy + Math.sin(ang) * Rarc);
  }

  const cornerRadius = CORNER_RADIUS;
  push(loop, half, half - cornerRadius);
  arc(loop, half - cornerRadius, half - cornerRadius, cornerRadius, 0, Math.PI / 2, 8);
  push(loop, -half + cornerRadius, half);
  arc(loop, -half + cornerRadius, half - cornerRadius, cornerRadius, Math.PI / 2, Math.PI, 8);
  push(loop, -half, half - cornerRadius);

  return cleanPolygon(loop);
}

function shapeFrom(loop: Pt[]): Shape {
  const shape = new Shape();
  shape.moveTo(loop[0][0], loop[0][1]);
  for (let i = 1; i < loop.length; i++) shape.lineTo(loop[i][0], loop[i][1]);
  shape.closePath();
  return shape;
}

/**
 * RoundedBoxGeometry genera la malla base. Después se aplica un redondeo
 * anisotrópico para conservar por separado el radio XY GAN y el bisel Z:
 * RoundedBoxGeometry usa un único radio en su constructor.
 */
function createRoundedBase(
  kind: TileKind,
  width: number,
  depth: number,
  centerZ: number,
): BufferGeometry {
  const radiusXY = (kind === "center" ? R : CORNER_RADIUS) + BEVEL_SIZE;
  const radiusZ = BEVEL_THICKNESS;
  const geometry = new RoundedBoxGeometry(
    width,
    width,
    depth,
    ROUND_SEGMENTS,
    BASE_ROUND_RADIUS,
  );

  applyGanRadii(geometry, width, depth, radiusXY, radiusXY, radiusZ);
  geometry.translate(0, 0, centerZ);
  return geometry;
}

function applyGanRadii(
  geometry: BufferGeometry,
  width: number,
  depth: number,
  radiusX: number,
  radiusY: number,
  radiusZ: number,
) {
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const halfX = width / 2;
  const halfY = width / 2;
  const halfZ = depth / 2;
  const normal = new Vector3();

  for (let i = 0; i < positions.count; i++) {
    normal.fromBufferAttribute(normals, i);
    const x = Math.sign(positions.getX(i));
    const y = Math.sign(positions.getY(i));
    const z = Math.sign(positions.getZ(i));

    positions.setXYZ(
      i,
      x * (halfX - radiusX) + normal.x * radiusX,
      y * (halfY - radiusY) + normal.y * radiusY,
      z * (halfZ - radiusZ) + normal.z * radiusZ,
    );

    normal.set(
      normal.x / radiusX,
      normal.y / radiusY,
      normal.z / radiusZ,
    ).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }

  positions.needsUpdate = true;
  normals.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function createEdgeNotchCutter(depth: number, centerZ: number): ExtrudeGeometry {
  const profile = edgeBulge(SIZE, SAG);
  const arcPointCount = 37;
  const curve = profile.slice(0, arcPointCount).map(([x, y]) => [x, y - BEVEL_SIZE] as Pt);
  const extent = SIZE * 2;
  const cut: Pt[] = [
    curve[0]!,
    [-extent, -extent],
    [extent, -extent],
    curve[curve.length - 1]!,
    ...curve.slice(1, -1).reverse(),
  ];
  const geometry = new ExtrudeGeometry(shapeFrom(cut), {
    depth,
    bevelEnabled: false,
    curveSegments: CURVE_SEGMENTS,
  });
  geometry.translate(0, 0, centerZ - depth / 2);
  return geometry;
}

function subtractGeometry(
  base: BufferGeometry,
  cutter: BufferGeometry,
  cutterPosition?: Vector3,
): BufferGeometry {
  const baseBrush = new Brush(base);
  const cutterBrush = new Brush(cutter);
  if (cutterPosition) cutterBrush.position.copy(cutterPosition);
  baseBrush.updateMatrixWorld(true);
  cutterBrush.updateMatrixWorld(true);

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const result = evaluator.evaluate(baseBrush, cutterBrush, SUBTRACTION).geometry;
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  base.dispose();
  cutter.dispose();
  return result;
}

function createRoundedBody(kind: TileKind): BufferGeometry {
  const width = SIZE + BEVEL_SIZE * 2;
  const depth = DEPTH + BEVEL_THICKNESS * 2;
  const centerZ = -(DEPTH / 2 + BEVEL_THICKNESS);
  let geometry = createRoundedBase(kind, width, depth, centerZ);

  if (kind === "edge") {
    geometry = subtractGeometry(
      geometry,
      createEdgeNotchCutter(depth + 2, centerZ),
    );
  }

  const cavityCenter = cavityAnchor(kind);
  geometry = subtractGeometry(
    geometry,
    new SphereGeometry(SHELL_RADIUS, 96, 64),
    cavityCenter,
  );

  geometry.name = "gan-roundedbox-body-spherical-cavity-" + kind;
  geometry.userData = {
    kind,
    masterRadius: SHELL_RADIUS,
    cavityCenter: cavityCenter.toArray(),
    booleanOperation: "body-minus-master-sphere",
    edgeNotchOperation: kind === "edge" ? "roundedbox-minus-original-concave-profile" : null,
    sourceGeometry: "RoundedBoxGeometry",
    dimensions: { width, height: width, depth },
    ganRadii: {
      xy: (kind === "center" ? R : CORNER_RADIUS) + BEVEL_SIZE,
      z: BEVEL_THICKNESS,
    },
    sag: kind === "edge" ? SAG : 0,
  };
  return geometry;
}

function createRoundedSticker(kind: TileKind): BufferGeometry {
  const width = SIZE + BEVEL_SIZE * 2;
  const depth = STICKER_DEPTH + BEVEL_THICKNESS * 2;
  const centerZ = -0.01;
  let geometry = createRoundedBase(kind, width, depth, centerZ);

  if (kind === "edge") {
    geometry = subtractGeometry(
      geometry,
      createEdgeNotchCutter(depth + 2, centerZ),
    );
  }

  // La textura del logo usa coordenadas locales XY, igual que ExtrudeGeometry.
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const uvs = geometry.getAttribute("uv");
  for (let i = 0; i < positions.count; i++) {
    if (normals.getZ(i) > 0.5) {
      uvs.setXY(i, positions.getX(i), positions.getY(i));
    }
  }
  uvs.needsUpdate = true;

  geometry.name = "gan-roundedbox-sticker-" + kind;
  geometry.userData = {
    kind,
    sourceGeometry: "RoundedBoxGeometry",
    dimensions: { width, height: width, depth },
    ganRadii: {
      xy: (kind === "center" ? R : CORNER_RADIUS) + BEVEL_SIZE,
      z: BEVEL_THICKNESS,
    },
    sag: kind === "edge" ? SAG : 0,
  };
  return geometry;
}

// --- CAVIDAD ESFÉRICA INTEGRADA EN EL CUERPO ---
function cavityAnchor(kind: TileKind): Vector3 {
  const z = -(CUBE_SPACING + FACE_OFFSET);
  if (kind === "center") return new Vector3(0, 0, z);
  if (kind === "edge") return new Vector3(0, -CUBE_SPACING, z);
  return new Vector3(CUBE_SPACING, CUBE_SPACING, z);
}

function cleanPolygon(loop: Pt[]): Pt[] {
  const result: Pt[] = [];
  for (const point of loop) {
    const previous = result[result.length - 1];
    if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 1e-9) {
      result.push([point[0], point[1]]);
    }
  }
  if (result.length > 1) {
    const first = result[0]!;
    const last = result[result.length - 1]!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) result.pop();
  }
  return result;
}

// --- ORIENTACIÓN ---

const LX: Record<string, Vector3> = {
  "2+": new Vector3(1, 0, 0),
  "2-": new Vector3(-1, 0, 0),  "1+": new Vector3(1, 0, 0),
  "1-": new Vector3(1, 0, 0),
  "0+": new Vector3(0, 0, -1),
  "0-": new Vector3(0, 0, 1),
};
const LY: Record<string, Vector3> = {
  "2+": new Vector3(0, 1, 0),
  "2-": new Vector3(0, 1, 0),
  "1+": new Vector3(0, 0, -1),
  "1-": new Vector3(0, 0, 1),
  "0+": new Vector3(0, 1, 0),
  "0-": new Vector3(0, 1, 0),
};

function faceAxes(axis: Axis, sign: number): [Vector3, Vector3] {
  const key = `${axis}${sign > 0 ? "+" : "-"}`;
  return [LX[key]!, LY[key]!];
}

// Calcula la rotación necesaria para que el mordisco mire hacia el centro
export function ganRoll(home: Vec3, axis: Axis, kind: TileKind): number {
  if (kind === "center") return 0;
  const sign = home[axis];
  const [lx, ly] = faceAxes(axis, sign);

  if (kind === "edge") {
    let radial: Axis = 0;
    for (const a of [0, 1, 2] as Axis[]) {
      if (a !== axis && home[a] !== 0) radial = a;
    }
    const away = new Vector3();
    away.setComponent(radial, home[radial]);
    return Math.atan2(-away.dot(lx), away.dot(ly));
  }

  const origin = cubeOriginInFaceLocal(home, axis, 0);
  return Math.atan2(origin.y, origin.x) - Math.PI / 4;
}

const faceEuler = new Euler();
const orientQ = new Quaternion();
const rollQ = new Quaternion();
const faceQ = new Quaternion();
const originV = new Vector3();
const localZ = new Vector3(0, 0, 1);

function cubeOriginInFaceLocal(home: Vec3, axis: Axis, roll: number): Vector3 {
  const sign = home[axis];
  faceEuler.set(0, 0, 0);
  if (axis === 0) faceEuler.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (axis === 1) faceEuler.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
  else if (sign < 0) faceEuler.y = Math.PI;

  orientQ.setFromEuler(faceEuler);
  rollQ.setFromAxisAngle(localZ, roll);  faceQ.copy(orientQ).multiply(rollQ);

  originV.set(-home[0] * CUBE_SPACING, -home[1] * CUBE_SPACING, -home[2] * CUBE_SPACING);
  originV.setComponent(axis, originV.getComponent(axis) - sign * FACE_OFFSET);
  return originV.applyQuaternion(faceQ.invert());
}