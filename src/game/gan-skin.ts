import {
  BufferGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Quaternion,
  Shape,
  ShapeUtils,
  Vector2,
  Vector3,
} from "three";
import type { Axis, Vec3 } from "./cube-math";
import { CUBE_SPACING, FACE_OFFSET, SHELL_RADIUS } from "./nucleo-cube";

export type TileKind = "center" | "edge" | "corner";

export type GanGeos = {
  body: Record<TileKind, ExtrudeGeometry>;
  shell: Record<TileKind, BufferGeometry>;
  sticker: Record<TileKind, ExtrudeGeometry>;
  all: BufferGeometry[];
};

const SIZE = 0.94; // Silueta compartida por el cuerpo y el sticker
const DEPTH = 0.65; // Profundidad del cuerpo negro
const R = 0.25; // Radio de las esquinas redondeadas
const SAG = 0.15; // Profundidad del "mordisco" cóncavo de las aristas
const CORNER_RADIUS = 0.04; // Radio uniforme de las esquinas

// El límite se deriva de la tapa posterior nominal de ExtrudeGeometry:
// z = -DEPTH - bevelThickness. No modifica ni desplaza el núcleo.
const BEVEL_THICKNESS = 0.04;
const BACK_CAP_Z = -DEPTH - BEVEL_THICKNESS;
const SHELL_TOLERANCE = 0.0005;
const CIRCLE_SEGMENTS = 256;
const MAX_SUBDIVISION_DEPTH = 7;

type Pt = [number, number];
type Triangle = [Vector3, Vector3, Vector3];

export function createGanGeometries(): GanGeos {
  // Las siluetas exteriores originales se conservan sin cambios.
  const loopCenter = roundRect(SIZE, R, R, R, R);
  const loopEdge = edgeBulge(SIZE, SAG);
  const loopCorner = roundRect(SIZE, CORNER_RADIUS, CORNER_RADIUS, CORNER_RADIUS, CORNER_RADIUS);

  // El cuerpo mantiene su extrusión y biseles GAN. La superficie esférica
  // interior se genera como una malla independiente, con frontera recortada.
  const bodyCenter = extrudeBody(loopCenter, DEPTH);
  const bodyEdge = extrudeBody(loopEdge, DEPTH);
  const bodyCorner = extrudeBody(loopCorner, DEPTH);

  const shellCenter = createInnerShell(loopCenter, "center");
  const shellEdge = createInnerShell(loopEdge, "edge");
  const shellCorner = createInnerShell(loopCorner, "corner");

  const stickerCenter = extrudeSticker(loopCenter);
  const stickerEdge = extrudeSticker(loopEdge);
  const stickerCorner = extrudeSticker(loopCorner);

  const body = { center: bodyCenter, edge: bodyEdge, corner: bodyCorner };
  const shell = { center: shellCenter, edge: shellEdge, corner: shellCorner };
  const sticker = { center: stickerCenter, edge: stickerEdge, corner: stickerCorner };

  return {
    body,
    shell,
    sticker,
    all: [
      bodyCenter,
      bodyEdge,
      bodyCorner,
      shellCenter,
      shellEdge,
      shellCorner,
      stickerCenter,
      stickerEdge,
      stickerCorner,
    ],
  };
}

// --- MATEMÁTICA DE LAS SILUETAS ---

function push(loop: Pt[], x: number, y: number) {
  loop.push([x, y]);
}

function arc(loop: Pt[], cx: number, cy: number, r: number, a0: number, a1: number, steps: number) {
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    push(loop, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
}

// Cuadrado con 4 esquinas redondeadas (para los centros)
function roundRect(a: number, rTL: number, rTR: number, rBR: number, rBL: number): Pt[] {
  const half = a / 2;
  const loop: Pt[] = [];
  const steps = 8;
  push(loop, -half + rBL, -half);
  push(loop, half - rBR, -half);
  arc(loop, half - rBR, -half + rBR, rBR, -Math.PI / 2, 0, steps);
  push(loop, half, half - rTR);
  arc(loop, half - rTR, half - rTR, rTR, 0, Math.PI / 2, steps);
  push(loop, -half + rTL, half);
  arc(loop, -half + rTL, half - rTL, rTL, Math.PI / 2, Math.PI, steps);
  push(loop, -half, -half + rBL);
  arc(loop, -half + rBL, -half + rBL, rBL, Math.PI, Math.PI * 1.5, steps);
  return cleanPolygon(loop);
}

// Cuadrado con un mordisco cóncavo en el lado que mira hacia el centro (-Y local)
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

// --- CUERPO EXTERIOR ---

function shapeFrom(loop: Pt[]): Shape {
  const shape = new Shape();
  shape.moveTo(loop[0][0], loop[0][1]);
  for (let i = 1; i < loop.length; i++) shape.lineTo(loop[i][0], loop[i][1]);
  shape.closePath();
  return shape;
}

function extrudeBody(loop: Pt[], depth: number): ExtrudeGeometry {
  const shape = shapeFrom(loop);
  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: BEVEL_THICKNESS,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 4,
  });

  geo.translate(0, 0, -depth - BEVEL_THICKNESS);
  return geo;
}

// --- SUPERFICIE INTERIOR ESFÉRICA ---

const shellCenter = new Vector3();

function shellAnchor(kind: TileKind, out: Vector3) {
  const z = -(CUBE_SPACING + FACE_OFFSET);
  if (kind === "center") out.set(0, 0, z);
  else if (kind === "edge") out.set(0, -CUBE_SPACING, z);
  else out.set(CUBE_SPACING, CUBE_SPACING, z);
}

/**
 * Construye la región de contacto como intersección de la silueta 2D y el
 * círculo donde la esfera alcanza el plano de la tapa posterior nominal.
 * La triangulación se refina uniformemente para evitar T-junctions.
 */
function createInnerShell(loop: Pt[], kind: TileKind): BufferGeometry {
  shellAnchor(kind, shellCenter);

  const capOffset = BACK_CAP_Z - shellCenter.z;
  const contactRadiusSq = SHELL_RADIUS * SHELL_RADIUS - capOffset * capOffset;
  if (contactRadiusSq <= 0) {
    throw new Error("La profundidad del cuerpo no permite una región de contacto esférica.");
  }

  const contactRadius = Math.sqrt(contactRadiusSq);
  const circle: Pt[] = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
    const angle = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
    circle.push([
      shellCenter.x + Math.cos(angle) * contactRadius,
      shellCenter.y + Math.sin(angle) * contactRadius,
    ]);
  }

  // La aproximación poligonal del círculo es inscripta: nunca introduce
  // vértices fuera del dominio real de la raíz esférica.
  const clipped = clipPolygonByConvex(loop, circle);
  if (clipped.length < 3 || Math.abs(polygonArea(clipped)) < 1e-10) {
    throw new Error(`La silueta ${kind} no intersecta la región esférica de contacto.`);
  }

  const contour = clipped.map(([x, y]) => new Vector2(x, y));
  const faces = ShapeUtils.triangulateShape(contour, []);
  if (faces.length === 0) {
    throw new Error(`No se pudo triangular la superficie interior ${kind}.`);
  }

  let triangles: Triangle[] = [];
  for (const face of faces) {
    const a2 = contour[face[0]]!;
    const b2 = contour[face[1]]!;
    const c2 = contour[face[2]]!;
    const a = pointOnShell(a2.x, a2.y, shellCenter);
    const b = pointOnShell(b2.x, b2.y, shellCenter);
    const c = pointOnShell(c2.x, c2.y, shellCenter);

    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(cross) < 1e-12) continue;
    triangles.push(cross > 0 ? [a, b, c] : [a, c, b]);
  }

  if (triangles.length === 0) {
    throw new Error(`La triangulación de la superficie interior ${kind} es degenerada.`);
  }

  // Refinamiento uniforme: todas las caras de una misma malla comparten
  // las mismas subdivisiones y no quedan uniones en forma de T.
  let depth = 0;
  while (
    depth < MAX_SUBDIVISION_DEPTH &&
    triangles.some((tri) => triangleRadialError(tri, shellCenter) > SHELL_TOLERANCE)
  ) {
    const refined: Triangle[] = [];
    for (const tri of triangles) refined.push(...splitTriangleOnShell(tri, shellCenter));
    triangles = refined;
    depth++;
  }

  const maxError = triangles.reduce(
    (max, tri) => Math.max(max, triangleRadialError(tri, shellCenter)),
    0,
  );
  if (maxError > SHELL_TOLERANCE) {
    throw new Error(
      `La malla interior ${kind} no alcanzó la tolerancia radial: ${maxError.toFixed(6)}.`,
    );
  }

  const positions: number[] = [];
  const normals: number[] = [];
  for (const [a, b, c] of triangles) {
    for (const point of [a, b, c]) {
      positions.push(point.x, point.y, point.z);
      normals.push(
        (point.x - shellCenter.x) / SHELL_RADIUS,
        (point.y - shellCenter.y) / SHELL_RADIUS,
        (point.z - shellCenter.z) / SHELL_RADIUS,
      );
    }
  }

  const geometry = new BufferGeometry();
  geometry.name = `gan-inner-shell-${kind}`;
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData = {
    kind,
    masterRadius: SHELL_RADIUS,
    radialTolerance: SHELL_TOLERANCE,
    subdivisionDepth: depth,
    maxRadialError: maxError,
  };
  return geometry;
}

function pointOnShell(x: number, y: number, center: Vector3): Vector3 {
  const dx = x - center.x;
  const dy = y - center.y;
  const heightSq = SHELL_RADIUS * SHELL_RADIUS - dx * dx - dy * dy;
  if (heightSq < -1e-8) {
    throw new Error("Un vértice de la malla quedó fuera del dominio de la esfera maestra.");
  }
  return new Vector3(x, y, center.z + Math.sqrt(Math.max(0, heightSq)));
}

function splitTriangleOnShell(tri: Triangle, center: Vector3): Triangle[] {
  const [a, b, c] = tri;
  const ab = pointOnShell((a.x + b.x) / 2, (a.y + b.y) / 2, center);
  const bc = pointOnShell((b.x + c.x) / 2, (b.y + c.y) / 2, center);
  const ca = pointOnShell((c.x + a.x) / 2, (c.y + a.y) / 2, center);

  return [
    [a, ab, ca],
    [ab, b, bc],
    [ca, bc, c],
    [ab, bc, ca],
  ];
}

function triangleRadialError(tri: Triangle, center: Vector3): number {
  const closest = closestPointOnTriangle(center, tri[0], tri[1], tri[2]);
  return Math.max(0, SHELL_RADIUS - closest.distanceTo(center));
}

// Distancia mínima desde el centro de la esfera a un triángulo plano.
// Usa las regiones de Voronoi de un triángulo (Real-Time Collision Detection).
function closestPointOnTriangle(p: Vector3, a: Vector3, b: Vector3, c: Vector3): Vector3 {
  const ab = new Vector3().subVectors(b, a);
  const ac = new Vector3().subVectors(c, a);
  const ap = new Vector3().subVectors(p, a);
  const d1 = ab.dot(ap);
  const d2 = ac.dot(ap);
  if (d1 <= 0 && d2 <= 0) return a.clone();

  const bp = new Vector3().subVectors(p, b);
  const d3 = ab.dot(bp);
  const d4 = ac.dot(bp);
  if (d3 >= 0 && d4 <= d3) return b.clone();

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return a.clone().addScaledVector(ab, v);
  }

  const cp = new Vector3().subVectors(p, c);
  const d5 = ab.dot(cp);
  const d6 = ac.dot(cp);
  if (d6 >= 0 && d5 <= d6) return c.clone();

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return a.clone().addScaledVector(ac, w);
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + d5 - d6);
    return b.clone().addScaledVector(new Vector3().subVectors(c, b), w);
  }

  const denominator = 1 / (va + vb + vc);
  const v = vb * denominator;
  const w = vc * denominator;
  return a.clone().addScaledVector(ab, v).addScaledVector(ac, w);
}

function clipPolygonByConvex(subject: Pt[], clip: Pt[]): Pt[] {
  let output = cleanPolygon(subject);
  for (let i = 0; i < clip.length && output.length > 0; i++) {
    const edgeA = clip[i]!;
    const edgeB = clip[(i + 1) % clip.length]!;
    const input = output;
    output = [];

    let previous = input[input.length - 1]!;
    let previousInside = isInsideClipEdge(previous, edgeA, edgeB);

    for (const current of input) {
      const currentInside = isInsideClipEdge(current, edgeA, edgeB);
      if (currentInside) {
        if (!previousInside) output.push(lineIntersection(previous, current, edgeA, edgeB));
        output.push(current);
      } else if (previousInside) {
        output.push(lineIntersection(previous, current, edgeA, edgeB));
      }
      previous = current;
      previousInside = currentInside;
    }
    output = cleanPolygon(output);
  }

  if (polygonArea(output) < 0) output.reverse();
  return output;
}

function isInsideClipEdge(point: Pt, a: Pt, b: Pt): boolean {
  return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) >= -1e-10;
}

function lineIntersection(start: Pt, end: Pt, a: Pt, b: Pt): Pt {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const denominator = dx * ey - dy * ex;
  if (Math.abs(denominator) < 1e-14) return [end[0], end[1]];
  const t = ((a[0] - start[0]) * ey - (a[1] - start[1]) * ex) / denominator;
  return [start[0] + t * dx, start[1] + t * dy];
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

function polygonArea(loop: Pt[]): number {
  let area = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]!;
    const b = loop[(i + 1) % loop.length]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

// --- STICKERS ---

function extrudeSticker(loop: Pt[]): ExtrudeGeometry {
  const shape = shapeFrom(loop);
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -0.03);
  return geo;
}

// --- ORIENTACIÓN ---

const LX: Record<string, Vector3> = {
  "2+": new Vector3(1, 0, 0),
  "2-": new Vector3(-1, 0, 0),
  "1+": new Vector3(1, 0, 0),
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
  rollQ.setFromAxisAngle(localZ, roll);
  faceQ.copy(orientQ).multiply(rollQ);

  originV.set(-home[0] * CUBE_SPACING, -home[1] * CUBE_SPACING, -home[2] * CUBE_SPACING);
  originV.setComponent(axis, originV.getComponent(axis) - sign * FACE_OFFSET);
  return originV.applyQuaternion(faceQ.invert());
}
