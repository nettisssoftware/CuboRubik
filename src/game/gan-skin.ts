import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  ExtrudeGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Axis, Vec3 } from './cube-math';
import { CUBE_SPACING, FACE_OFFSET, SHELL_RADIUS } from './nucleo-cube';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { createIntegratedMagneticBodies } from './imanes';

export type TileKind = 'center' | 'edge' | 'corner';

export type GanGeos = {
  body: Record<TileKind, BufferGeometry>;
  /** Perforaciones magnéticas derivadas. Las siluetas de `body` no se reemplazan. */
  magneticBody: {
    edge: BufferGeometry;
    cornerA: BufferGeometry;
    cornerB: BufferGeometry;
  };
  sticker: Record<TileKind, BufferGeometry>;
  all: BufferGeometry[];
};

const SIZE = 0.94; // Silueta compartida por el cuerpo y el sticker
const DEPTH = 0.65; // Profundidad del cuerpo negro
const R = 0.2; // Radio de las esquinas redondeadas
const SAG = 0.18; // Profundidad del "mordisco" cóncavo de las aristas
const CORNER_RADIUS = 0.05; // Aristas y esquinas rectas; el inglete separa los stickers.

// El límite se deriva de la tapa posterior nominal de ExtrudeGeometry:
// z = -DEPTH - bevelThickness. No modifica ni desplaza el núcleo.
const BEVEL_THICKNESS = 0.04;
/** Holgura entre las dos caras del inglete, medida en perpendicular a la bisectriz. */
const MITER_GAP = 0.004;
/** El inglete del plástico solo afecta el labio exterior, por delante del imán. */
const OUTER_MITER_Z = -0.08;

type Pt = [number, number];

export function createGanGeometries(): GanGeos {
  // Se conservan las siluetas GAN originales; la cavidad se sustrae del
  // propio cuerpo para que no exista una segunda malla superpuesta.
  const loopCenter = roundRect(SIZE, R, R, R, R);
  const loopEdge = edgeBulge(SIZE, SAG);
  const loopCorner = roundRect(SIZE, CORNER_RADIUS, CORNER_RADIUS, CORNER_RADIUS, CORNER_RADIUS);

  const edgeMiter = miterPlanes('edge');
  const cornerMiter = miterPlanes('corner');
  const body = {
    center: extrudeBodyWithCavity(loopCenter, DEPTH, 'center'),
    edge: clipOuterMiter(extrudeBodyWithCavity(loopEdge, DEPTH, 'edge'), edgeMiter),
    corner: clipOuterMiter(extrudeBodyWithCavity(loopCorner, DEPTH, 'corner'), cornerMiter),
  };
  const sticker = {
    center: extrudeSticker(loopCenter),
    edge: clipToMiter(extrudeSticker(loopEdge), edgeMiter),
    corner: clipToMiter(extrudeSticker(loopCorner), cornerMiter),
  };
  const magneticBody = createIntegratedMagneticBodies(body.edge, body.corner);
  return {
    body,
    magneticBody,
    sticker,
    all: [...Object.values(body), ...Object.values(magneticBody), ...Object.values(sticker)],
  };
}

// --- MATEMÁTICA DE LAS SILUETAS ---

function push(loop: Pt[], x: number, y: number) {
  loop.push([x, y]);
}

function arc(loop: Pt[], cx: number, cy: number, r: number, a0: number, a1: number, steps: number) {
  if (r <= 0) {
    push(loop, cx, cy);
    return;
  }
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
};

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
};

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

// --- CAVIDAD ESFÉRICA INTEGRADA EN EL CUERPO ---
function cavityAnchor(kind: TileKind): Vector3 {
  const z = -(CUBE_SPACING + FACE_OFFSET);
  if (kind === 'center') return new Vector3(0, 0, z);
  if (kind === 'edge') return new Vector3(0, -CUBE_SPACING, z);
  return new Vector3(CUBE_SPACING, CUBE_SPACING, z);
}

function extrudeBodyWithCavity(loop: Pt[], depth: number, kind: TileKind): BufferGeometry {
  const base = extrudeBody(loop, depth);
  const sphere = new SphereGeometry(SHELL_RADIUS, 96, 64);
  const bodyBrush = new Brush(base);
  const sphereBrush = new Brush(sphere);
  const center = cavityAnchor(kind);
  sphereBrush.position.copy(center);
  bodyBrush.updateMatrixWorld(true);
  sphereBrush.updateMatrixWorld(true);

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const result = evaluator.evaluate(bodyBrush, sphereBrush, SUBTRACTION);
  const geometry = result.geometry;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.name = `gan-body-spherical-cavity-${kind}`;
  geometry.userData = {
    kind,
    masterRadius: SHELL_RADIUS,
    cavityCenter: center.toArray(),
    booleanOperation: 'body-minus-master-sphere',
  };

  base.dispose();
  sphere.dispose();
  return geometry;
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
};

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
  geo.translate(0, 0, -0.0);
  return geo;
}

type MiterPlane = { normal: Vector3; constant: number };

function facePlacement(kind: TileKind, home: Vec3, axis: Axis) {
  const sign = home[axis];
  const euler = new Euler();
  const pos = new Vector3();
  if (axis === 0) {
    pos.x = sign * FACE_OFFSET;
    euler.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else if (axis === 1) {
    pos.y = sign * FACE_OFFSET;
    euler.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
  } else {
    pos.z = sign * FACE_OFFSET;
    if (sign < 0) euler.y = Math.PI;
  }
  const quaternion = new Quaternion().setFromEuler(euler);
  const roll = ganRoll(home, axis, kind);
  if (roll) quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
  return { pos, quaternion };
}

/** Planos locales de un sticker: se queda de su lado de la bisectriz, a MITER_GAP/2. */
function miterPlanes(kind: 'edge' | 'corner'): MiterPlane[] {
  const home: Vec3 = kind === 'edge' ? [1, 1, 0] : [1, 1, 1];
  const host: Axis = 0;
  const neighbors: Axis[] = kind === 'edge' ? [1] : [1, 2];
  const { pos, quaternion } = facePlacement(kind, home, host);
  const delta = (MITER_GAP / 2) * Math.SQRT2;
  return neighbors.map((neighbor) => {
    const normalW = new Vector3();
    normalW.setComponent(host, home[host]);
    normalW.setComponent(neighbor, -home[neighbor]);
    return {
      normal: normalW.clone().applyQuaternion(quaternion.clone().invert()),
      constant: delta - normalW.dot(pos),
    };
  });
}

function clipPolygon(points: Vector3[], normal: Vector3, constant: number): Vector3[] {
  const inside = (point: Vector3) => normal.dot(point) >= constant - 1e-8;
  const output: Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!;
    const next = points[(i + 1) % points.length]!;
    const currentInside = inside(current);
    const nextInside = inside(next);
    if (currentInside !== nextInside) {
      const start = normal.dot(current) - constant;
      const end = normal.dot(next) - constant;
      const denom = start - end;
      const t = Math.abs(denom) < 1e-12 ? 0 : start / denom;
      output.push(current.clone().lerp(next, t));
    }
    if (nextInside) output.push(next.clone());
  }
  return output;
}

function emitPolygon(polygon: Vector3[], target: number[]) {
  for (let k = 1; k < polygon.length - 1; k++) {
    const a = polygon[0]!;
    const b = polygon[k]!;
    const c = polygon[k + 1]!;
    target.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
}

function buildClipped(
  geometry: BufferGeometry,
  clipped: number[],
  keepMeta: boolean,
): BufferGeometry {
  const result = new BufferGeometry();
  result.setAttribute('position', new BufferAttribute(new Float32Array(clipped), 3));
  result.setAttribute('uv', new BufferAttribute(new Float32Array((clipped.length / 3) * 2), 2));
  result.setIndex(Array.from({ length: clipped.length / 3 }, (_, index) => index));
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  if (keepMeta) {
    result.name = geometry.name;
    result.userData = geometry.userData;
  }
  geometry.dispose();
  return result;
}

function clipToMiter(geometry: BufferGeometry, planes: MiterPlane[]): BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  const clipped: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    let polygon = [0, 1, 2].map(
      (offset) => new Vector3(position.getX(i + offset), position.getY(i + offset), position.getZ(i + offset)),
    );
    for (const plane of planes) {
      polygon = clipPolygon(polygon, plane.normal, plane.constant);
      if (polygon.length < 3) break;
    }
    if (polygon.length >= 3) emitPolygon(polygon, clipped);
  }
  if (source !== geometry) source.dispose();
  return buildClipped(geometry, clipped, false);
}

function clipOuterMiter(geometry: BufferGeometry, planes: MiterPlane[]): BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  const deeper = new Vector3(0, 0, -1);
  const shallower = new Vector3(0, 0, 1);
  const clipped: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const polygon = [0, 1, 2].map(
      (offset) => new Vector3(position.getX(i + offset), position.getY(i + offset), position.getZ(i + offset)),
    );
    const deep = clipPolygon(polygon, deeper, -OUTER_MITER_Z);
    if (deep.length >= 3) emitPolygon(deep, clipped);
    let outer = clipPolygon(polygon, shallower, OUTER_MITER_Z);
    for (const plane of planes) {
      if (outer.length < 3) break;
      outer = clipPolygon(outer, plane.normal, plane.constant);
    }
    if (outer.length >= 3) emitPolygon(outer, clipped);
  }
  if (source !== geometry) source.dispose();
  return buildClipped(geometry, clipped, true);
}

// --- ORIENTACIÓN ---

const LX: Record<string, Vector3> = {
  '2+': new Vector3(1, 0, 0),
  '2-': new Vector3(-1, 0, 0),
  '1+': new Vector3(1, 0, 0),
  '1-': new Vector3(1, 0, 0),
  '0+': new Vector3(0, 0, -1),
  '0-': new Vector3(0, 0, 1),
};
const LY: Record<string, Vector3> = {
  '2+': new Vector3(0, 1, 0),
  '2-': new Vector3(0, 1, 0),
  '1+': new Vector3(0, 0, -1),
  '1-': new Vector3(0, 0, 1),
  '0+': new Vector3(0, 1, 0),
  '0-': new Vector3(0, 1, 0),
};

function faceAxes(axis: Axis, sign: number): [Vector3, Vector3] {
  const key = `${axis}${sign > 0 ? '+' : '-'}`;
  return [LX[key]!, LY[key]!];
};

// Calcula la rotación necesaria para que el mordisco mire hacia el centro
export function ganRoll(home: Vec3, axis: Axis, kind: TileKind): number {
  if (kind === 'center') return 0;
  const sign = home[axis];
  const [lx, ly] = faceAxes(axis, sign);

  if (kind === 'edge') {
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
