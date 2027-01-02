import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  ExtrudeGeometry,
  Matrix4,
  Quaternion,
  Shape,
  ShapeUtils,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Axis, Vec3 } from './cube-math';
import { CUBE_SPACING, FACE_OFFSET, SHELL_RADIUS } from './nucleo-cube';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { createIntegratedMagneticBodies, createSolidCubieBodies } from './imanes';

export type TileKind = 'center' | 'edge' | 'corner';

export type GanGeos = {
  body: Record<TileKind, BufferGeometry>;
  /** Perforaciones magnéticas derivadas. Las siluetas de `body` no se reemplazan. */
  magneticBody: {
    edge: BufferGeometry;
    cornerA: BufferGeometry;
    cornerB: BufferGeometry;
  };
  /** 1 cuerpo sólido unificado por cubie (6 centros, 12 aristas, 8 esquinas = 26 cubies). */
  cubieBody: Record<TileKind, BufferGeometry>;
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
  const cubieBody = createSolidCubieBodies(body.center, body.edge, body.corner);
  const all: BufferGeometry[] = [
    ...Object.values(body),
    ...Object.values(cubieBody),
    ...Object.values(sticker),
  ];
  let cachedMagneticBody: GanGeos['magneticBody'] | null = null;
  return {
    body,
    get magneticBody() {
      if (!cachedMagneticBody) {
        cachedMagneticBody = createIntegratedMagneticBodies(body.edge, body.corner);
        all.push(...Object.values(cachedMagneticBody));
      }
      return cachedMagneticBody;
    },
    cubieBody,
    sticker,
    all,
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

  // Trasladar -depth - 2*BEVEL_THICKNESS deja la cara frontal en z = -0.04 (al ras del reverso del sticker).
  geo.translate(0, 0, -depth - BEVEL_THICKNESS * 2);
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
  const geometry = removeDegenerateTriangles(result.geometry);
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

export function facePlacement(kind: TileKind, home: Vec3, axis: Axis) {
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

export function cubieBodyQuaternion(home: Vec3, kind: TileKind): Quaternion {
  if (kind === 'center') {
    const axis = ([0, 1, 2] as Axis[]).find((a) => home[a] !== 0) ?? 2;
    return facePlacement('center', home, axis).quaternion;
  }
  if (kind === 'edge') {
    const active = ([0, 1, 2] as Axis[]).filter((a) => home[a] !== 0);
    const v1 = new Vector3().setComponent(active[0]!, home[active[0]!]!);
    const v2 = new Vector3().setComponent(active[1]!, home[active[1]!]!);
    const v3 = new Vector3().crossVectors(v1, v2);
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v1, v2, v3));
  }
  const [sx, sy, sz] = home;
  const v1 = sx * sy * sz > 0 ? new Vector3(sx, 0, 0) : new Vector3(0, sy, 0);
  const v2 = sx * sy * sz > 0 ? new Vector3(0, sy, 0) : new Vector3(sx, 0, 0);
  const v3 = new Vector3(0, 0, sz);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v1, v2, v3));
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

const MIN_TRIANGLE_AREA = 1e-7;
const _edgeAB = new Vector3();
const _edgeAC = new Vector3();
const _cross = new Vector3();

function isValidTriangle(a: Vector3, b: Vector3, c: Vector3): boolean {
  _edgeAB.subVectors(b, a);
  _edgeAC.subVectors(c, a);
  _cross.crossVectors(_edgeAB, _edgeAC);
  return 0.5 * _cross.length() > MIN_TRIANGLE_AREA;
}

export function removeDegenerateTriangles(geometry: BufferGeometry): BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = source.getAttribute('position');
  const uv = source.getAttribute('uv');
  const keptPos: number[] = [];
  const keptUv: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    if (!isValidTriangle(a, b, c)) continue;
    keptPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (uv) {
      for (let k = 0; k < 3; k++) keptUv.push(uv.getX(i + k), uv.getY(i + k));
    } else {
      keptUv.push(0, 0, 0, 0, 0, 0);
    }
  }

  const result = new BufferGeometry();
  result.setAttribute('position', new BufferAttribute(new Float32Array(keptPos), 3));
  result.setAttribute('uv', new BufferAttribute(new Float32Array(keptUv), 2));
  result.setIndex(Array.from({ length: keptPos.length / 3 }, (_, index) => index));
  result.computeVertexNormals();
  result.name = geometry.name;
  result.userData = geometry.userData;
  if (source !== geometry) source.dispose();
  geometry.dispose();
  return result;
}

function clipTriangleWithSegment(
  points: Vector3[],
  normal: Vector3,
  constant: number,
): { polygon: Vector3[]; capSegment?: [Vector3, Vector3] } {
  const inside = (point: Vector3) => normal.dot(point) >= constant - 1e-8;
  const output: Vector3[] = [];
  let exitPt: Vector3 | undefined;
  let enterPt: Vector3 | undefined;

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
      const hit = current.clone().lerp(next, t);
      output.push(hit);
      if (currentInside && !nextInside) exitPt = hit.clone();
      else enterPt = hit.clone();
    }
    if (nextInside) output.push(next.clone());
  }

  if (exitPt && enterPt && exitPt.distanceToSquared(enterPt) > 1e-14) {
    return { polygon: output, capSegment: [enterPt, exitPt] };
  }
  return { polygon: output };
}

function triangulateCapSegments(
  segments: [Vector3, Vector3][],
  normal: Vector3,
  constant: number,
): [Vector3, Vector3, Vector3][] {
  if (segments.length < 3) return [];
  const quant = (v: Vector3) => `${Math.round(v.x * 1e5)},${Math.round(v.y * 1e5)},${Math.round(v.z * 1e5)}`;
  const adj = new Map<string, { to: Vector3; toKey: string; from: Vector3; used: boolean }[]>();
  for (const [from, to] of segments) {
    const fromKey = quant(from);
    const toKey = quant(to);
    if (fromKey === toKey) continue;
    const list = adj.get(fromKey) ?? [];
    list.push({ from, to, toKey, used: false });
    adj.set(fromKey, list);
  }

  const outNormal = normal.clone().normalize().negate();
  const ref = Math.abs(outNormal.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = new Vector3().crossVectors(outNormal, ref).normalize();
  const v = new Vector3().crossVectors(outNormal, u).normalize();
  const origin = normal.clone().normalize().multiplyScalar(constant);

  const capTris: [Vector3, Vector3, Vector3][] = [];
  for (const edges of adj.values()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      startEdge.used = true;
      const loop: Vector3[] = [startEdge.from];
      let currKey = startEdge.toKey;
      let guard = 0;
      const startKey = quant(startEdge.from);
      while (currKey !== startKey && guard++ < segments.length + 2) {
        const nextList = adj.get(currKey);
        const nextEdge = nextList?.find((e) => !e.used);
        if (!nextEdge) break;
        nextEdge.used = true;
        loop.push(nextEdge.from);
        currKey = nextEdge.toKey;
      }
      if (currKey !== startKey || loop.length < 3) continue;

      const contour2D = loop.map((p) => {
        const d = p.clone().sub(origin);
        return new Vector2(d.dot(u), d.dot(v));
      });
      const faces = ShapeUtils.triangulateShape(contour2D, []);
      for (const [i0, i1, i2] of faces) {
        const p0 = loop[i0!]!;
        const p1 = loop[i1!]!;
        const p2 = loop[i2!]!;
        if (!isValidTriangle(p0, p1, p2)) continue;
        _edgeAB.subVectors(p1, p0);
        _edgeAC.subVectors(p2, p0);
        _cross.crossVectors(_edgeAB, _edgeAC);
        if (_cross.dot(outNormal) >= 0) capTris.push([p0, p1, p2]);
        else capTris.push([p0, p2, p1]);
      }
    }
  }
  return capTris;
}

function clipTrianglesByPlane(
  tris: [Vector3, Vector3, Vector3][],
  normal: Vector3,
  constant: number,
  capCut: boolean,
): [Vector3, Vector3, Vector3][] {
  const result: [Vector3, Vector3, Vector3][] = [];
  const capSegments: [Vector3, Vector3][] = [];
  for (const tri of tris) {
    const { polygon, capSegment } = clipTriangleWithSegment(tri, normal, constant);
    if (capCut && capSegment) capSegments.push(capSegment);
    for (let k = 1; k < polygon.length - 1; k++) {
      const a = polygon[0]!;
      const b = polygon[k]!;
      const c = polygon[k + 1]!;
      if (isValidTriangle(a, b, c)) result.push([a, b, c]);
    }
  }
  if (capCut && capSegments.length >= 3) {
    result.push(...triangulateCapSegments(capSegments, normal, constant));
  }
  return result;
}

function extractTriangles(geometry: BufferGeometry): {
  tris: [Vector3, Vector3, Vector3][];
  disposeSource: () => void;
} {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  const tris: [Vector3, Vector3, Vector3][] = [];
  for (let i = 0; i < position.count; i += 3) {
    tris.push([
      new Vector3(position.getX(i), position.getY(i), position.getZ(i)),
      new Vector3(position.getX(i + 1), position.getY(i + 1), position.getZ(i + 1)),
      new Vector3(position.getX(i + 2), position.getY(i + 2), position.getZ(i + 2)),
    ]);
  }
  return {
    tris,
    disposeSource: () => {
      if (source !== geometry) source.dispose();
    },
  };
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
  const { tris: initialTris, disposeSource } = extractTriangles(geometry);
  let tris = initialTris;
  for (const plane of planes) {
    tris = clipTrianglesByPlane(tris, plane.normal, plane.constant, true);
  }
  const clipped: number[] = [];
  for (const [a, b, c] of tris) {
    clipped.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  disposeSource();
  return buildClipped(geometry, clipped, false);
}

function clipOuterMiter(geometry: BufferGeometry, planes: MiterPlane[]): BufferGeometry {
  const { tris: initialTris, disposeSource } = extractTriangles(geometry);
  const deeper = new Vector3(0, 0, -1);
  const shallower = new Vector3(0, 0, 1);

  const deepTris = clipTrianglesByPlane(initialTris, deeper, -OUTER_MITER_Z, true);
  let outerTris = clipTrianglesByPlane(initialTris, shallower, OUTER_MITER_Z, true);
  for (const plane of planes) {
    outerTris = clipTrianglesByPlane(outerTris, plane.normal, plane.constant, true);
  }

  const clipped: number[] = [];
  for (const [a, b, c] of [...deepTris, ...outerTris]) {
    clipped.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  disposeSource();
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
