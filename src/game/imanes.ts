import {
  BufferGeometry,
  CylinderGeometry,
  Euler,
  MeshPhysicalMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type { Axis, Vec3 } from './cube-math';
import { facePlacement, ganRoll, removeDegenerateTriangles, type TileKind } from './gan-skin';
import { FACE_OFFSET, SHELL_RADIUS } from './nucleo-cube';

/** Ancho nominal de la silueta GAN (SIZE en gan-skin). */
export const PIECE_WIDTH = 0.94;
/** Profundidad nominal del cuerpo negro. */
export const PIECE_DEPTH = 0.65;
export const MAGNET_DIAMETER = 0.25;
export const MAGNET_RADIUS = MAGNET_DIAMETER / 2;
/** El cilindro no toca la pared ni el fondo: 0.01 de holgura. Una unidad no cabe en una boca de 0.25. */
export const MAGNET_WALL_GAP = 0.01;
export const MAGNET_CYLINDER_RADIUS = MAGNET_RADIUS - MAGNET_WALL_GAP;
/** Separación radial entre la boca de la cavidad y el reverso del sticker. */
export const MAGNET_STICKER_CLEARANCE = 0.1;
/** Plano posterior real del sticker: extrudeSticker usa bevelThickness = 0.04. */
const STICKER_BACK_Z = -0.04;
export const EDGE_BORE_LENGTH = PIECE_WIDTH;
export const CORNER_CAVITY_DEPTH = 0.05;
/** La cara visible sale 0.004 de la boca. El fondo sigue sin tocar la pared interior. */
export const CORNER_MAGNET_LENGTH = CORNER_CAVITY_DEPTH - MAGNET_WALL_GAP;
/** Negativo: la tapa queda delante del plástico, no en el mismo plano. */
export const MAGNET_PROTRUSION = 0.004;
export const MAGNET_RECESS = -MAGNET_PROTRUSION;
/** El bisel de gan-skin (bevelSize) empuja la boca real 0.04 más allá de la lateral nominal. */
const BEVEL_LIP = 0.04;
const NOMINAL_HALF = PIECE_WIDTH / 2;
const LATERAL_HALF = NOMINAL_HALF + BEVEL_LIP;
const CSG_EPSILON = 0.012;

/** La barra Arena sale 0.004 por cada boca y no llega al imán de enfrente. */
export const EDGE_MAGNET_LENGTH = (LATERAL_HALF - MAGNET_RECESS) * 2;

export const EDGE_CUTTER_LENGTH = EDGE_BORE_LENGTH + BEVEL_LIP * 2 + CSG_EPSILON * 2;
const CORNER_MOUTH = LATERAL_HALF;
const CORNER_CAVITY_INNER = CORNER_MOUTH - CORNER_CAVITY_DEPTH;
const CORNER_CAVITY_OUTER = CORNER_MOUTH + CSG_EPSILON;
export const CORNER_CUTTER_LENGTH = CORNER_CAVITY_OUTER - CORNER_CAVITY_INNER;
const CORNER_CAVITY_ALONG = (CORNER_CAVITY_OUTER + CORNER_CAVITY_INNER) / 2;
const CORNER_MAGNET_ALONG = CORNER_MOUTH - MAGNET_RECESS - CORNER_MAGNET_LENGTH / 2;

/**
 * Z es la profundidad bajo el plano exterior del sticker anfitrión y conserva
 * la holgura radial respecto a su reverso. El sticker vecino no está en Y = 0:
 * está en Y = FACE_OFFSET. Y = FACE_OFFSET + Z deja el centro a la misma
 * distancia de ambos planos, en la bisectriz de 45°. El eje no se mueve.
 */
const EDGE_CHANNEL_Z = STICKER_BACK_Z - MAGNET_STICKER_CLEARANCE - MAGNET_RADIUS;
const EDGE_CHANNEL_Y = FACE_OFFSET + EDGE_CHANNEL_Z;
const EDGE_CHANNEL_LOCAL = new Vector3(0, EDGE_CHANNEL_Y, EDGE_CHANNEL_Z);

export type MagneticPlacement = {
  axis: Axis;
  faceAxis: Axis;
  center: Vector3;
  direction: Vector3;
};

export type CornerMagnetPlacement = MagneticPlacement & {
  contactPoint: Vector3;
  cavityCenter: Vector3;
};

function axisVector(axis: Axis, sign = 1): Vector3 {
  const v = new Vector3();
  v.setComponent(axis, sign);
  return v;
}

function faceQuaternion(home: Vec3, axis: Axis, kind: TileKind): Quaternion {
  const sign = home[axis];
  const euler = new Euler(0, 0, 0);
  if (axis === 0) euler.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (axis === 1) euler.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
  else if (sign < 0) euler.y = Math.PI;
  const orientation = new Quaternion().setFromEuler(euler);
  const roll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), ganRoll(home, axis, kind));
  return orientation.multiply(roll);
}

/** Una barra Arena por arista, alojada en una sola de las dos placas GAN. */
export function getEdgeMagnetPlacement(home: Vec3): MagneticPlacement {
  const axis = ([0, 1, 2] as Axis[]).find((candidate) => home[candidate] === 0);
  if (axis === undefined) throw new Error('La pieza indicada no es una arista.');
  const faceAxis = ((axis + 1) % 3) as Axis;
  const rotation = faceQuaternion(home, faceAxis, 'edge');
  const center = EDGE_CHANNEL_LOCAL.clone()
    .applyQuaternion(rotation)
    .add(axisVector(faceAxis, home[faceAxis] * FACE_OFFSET));
  const direction = new Vector3(1, 0, 0).applyQuaternion(rotation).normalize();
  return { axis, faceAxis, center, direction };
}

/**
 * Un imán azul por arista vecina. Comparte eje, altura y diámetro con la barra
 * Arena de esa arista; la boca queda en la lateral real de la placa.
 */
export function getCornerMagnetPlacement(home: Vec3, interfaceAxis: Axis): CornerMagnetPlacement {
  const sign = home[interfaceAxis];
  if (sign === 0 || home.filter((value) => value !== 0).length !== 3) {
    throw new Error('La pieza indicada no es una esquina o el eje no es válido.');
  }
  const edgeHome = [...home] as Vec3;
  edgeHome[interfaceAxis] = 0;
  const edge = getEdgeMagnetPlacement(edgeHome);
  const center = edge.center.clone();
  center.setComponent(interfaceAxis, -sign * CORNER_MAGNET_ALONG);
  const cavityCenter = edge.center.clone();
  cavityCenter.setComponent(interfaceAxis, -sign * CORNER_CAVITY_ALONG);
  const contactPoint = edge.center.clone();
  contactPoint.setComponent(interfaceAxis, -sign * CORNER_MOUTH);
  return {
    axis: interfaceAxis,
    faceAxis: edge.faceAxis,
    center,
    cavityCenter,
    contactPoint,
    direction: axisVector(interfaceAxis, sign),
  };
}

export function toFaceLocal(
  home: Vec3,
  faceAxis: Axis,
  kind: TileKind,
  point: Vector3,
  direction: Vector3,
): { center: Vector3; direction: Vector3 } {
  const facePosition = axisVector(faceAxis, home[faceAxis] * FACE_OFFSET);
  const inverse = faceQuaternion(home, faceAxis, kind).invert();
  return {
    center: point.clone().sub(facePosition).applyQuaternion(inverse),
    direction: direction.clone().applyQuaternion(inverse).normalize(),
  };
}

/** "a" perfora en X local y "b" en Y local: cubren las 24 cavidades con dos mallas. */
export function cornerBodyVariant(home: Vec3, faceAxis: Axis): 'a' | 'b' {
  const interfaceAxis = ((faceAxis + 2) % 3) as Axis;
  const placement = getCornerMagnetPlacement(home, interfaceAxis);
  const local = toFaceLocal(home, faceAxis, 'corner', placement.cavityCenter, placement.direction);
  return Math.abs(local.center.x) >= Math.abs(local.center.y) ? 'a' : 'b';
}

/** Sustrae un cilindro del cuerpo: la perforación es geometría, no un decal. */
export function createMagneticBoreGeometry(
  source: BufferGeometry,
  center: Vector3,
  direction: Vector3,
  length: number,
  label: string,
): BufferGeometry {
  const bodyBrush = new Brush(source.clone());
  const cutterGeometry = new CylinderGeometry(MAGNET_RADIUS, MAGNET_RADIUS, length, 32, 1, false);
  const rotation = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0),
    direction.clone().normalize(),
  );
  cutterGeometry.applyQuaternion(rotation);
  cutterGeometry.translate(center.x, center.y, center.z);
  const cutterBrush = new Brush(cutterGeometry);
  bodyBrush.updateMatrixWorld(true);
  cutterBrush.updateMatrixWorld(true);
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const geometry = removeDegenerateTriangles(evaluator.evaluate(bodyBrush, cutterBrush, SUBTRACTION).geometry);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.name = `gan-magnetic-bore-${label}`;
  geometry.userData = {
    ...source.userData,
    masterRadius: SHELL_RADIUS,
    magneticBore: {
      center: center.toArray(),
      direction: direction.clone().normalize().toArray(),
      length,
      radius: MAGNET_RADIUS,
      booleanOperation: 'body-minus-magnetic-cylinder',
    },
  };
  bodyBrush.geometry.dispose();
  cutterGeometry.dispose();
  return geometry;
}

export function createIntegratedMagneticBodies(
  edgeBody: BufferGeometry,
  cornerBody: BufferGeometry,
): { edge: BufferGeometry; cornerA: BufferGeometry; cornerB: BufferGeometry } {
  const edgeHome: Vec3 = [1, 1, 0];
  const edgePlacement = getEdgeMagnetPlacement(edgeHome);
  const edgeLocal = toFaceLocal(
    edgeHome,
    edgePlacement.faceAxis,
    'edge',
    edgePlacement.center,
    edgePlacement.direction,
  );
  const edge = createMagneticBoreGeometry(
    edgeBody,
    edgeLocal.center,
    edgeLocal.direction,
    EDGE_CUTTER_LENGTH,
    'edge',
  );

  const cornerAHome: Vec3 = [-1, 1, 1];
  const cornerBHome: Vec3 = [1, 1, 1];
  const cornerA = boreCornerVariant(cornerBody, cornerAHome, 0, 'corner-a');
  const cornerB = boreCornerVariant(cornerBody, cornerBHome, 0, 'corner-b');
  return { edge, cornerA, cornerB };
}

function boreCornerVariant(
  cornerBody: BufferGeometry,
  home: Vec3,
  faceAxis: Axis,
  label: string,
): BufferGeometry {
  const interfaceAxis = ((faceAxis + 2) % 3) as Axis;
  const placement = getCornerMagnetPlacement(home, interfaceAxis);
  const local = toFaceLocal(home, faceAxis, 'corner', placement.cavityCenter, placement.direction);
  return createMagneticBoreGeometry(
    cornerBody,
    local.center,
    local.direction,
    CORNER_CUTTER_LENGTH,
    label,
  );
}

export function createSolidCubieBodies(
  centerBody: BufferGeometry,
  edgeBody: BufferGeometry,
  cornerBody: BufferGeometry,
): { center: BufferGeometry; edge: BufferGeometry; corner: BufferGeometry } {
  const evaluator = new Evaluator();
  evaluator.useGroups = false;

  // Centro: 1 placa posicionada en +Z * FACE_OFFSET respecto al origen del cubie
  const center = centerBody.clone();
  center.translate(0, 0, FACE_OFFSET);
  center.computeBoundingBox();
  center.computeBoundingSphere();
  center.name = 'gan-cubie-solid-center';

  const buildOrientedPlate = (source: BufferGeometry, home: Vec3, axis: Axis, kind: TileKind) => {
    const { pos, quaternion } = facePlacement(kind, home, axis);
    const geo = source.clone();
    geo.applyQuaternion(quaternion);
    geo.translate(pos.x, pos.y, pos.z);
    return geo;
  };

  // Arista canónica [1, 1, 0]: unión de las placas +X y +Y + perforación magnética única
  const edgeHome: Vec3 = [1, 1, 0];
  const e0 = buildOrientedPlate(edgeBody, edgeHome, 0, 'edge');
  const e1 = buildOrientedPlate(edgeBody, edgeHome, 1, 'edge');
  const eb0 = new Brush(e0);
  const eb1 = new Brush(e1);
  eb0.updateMatrixWorld(true);
  eb1.updateMatrixWorld(true);
  const edgeUnion = removeDegenerateTriangles(evaluator.evaluate(eb0, eb1, ADDITION).geometry);
  e0.dispose();
  e1.dispose();

  const edgePlacement = getEdgeMagnetPlacement(edgeHome);
  const edge = createMagneticBoreGeometry(
    edgeUnion,
    edgePlacement.center,
    edgePlacement.direction,
    EDGE_CUTTER_LENGTH,
    'solid-edge',
  );
  edgeUnion.dispose();
  edge.name = 'gan-cubie-solid-edge';

  // Esquina canónica [1, 1, 1]: unión de las 3 placas (+X, +Y, +Z) + 3 cavidades azules
  const cornerHome: Vec3 = [1, 1, 1];
  const c0 = buildOrientedPlate(cornerBody, cornerHome, 0, 'corner');
  const c1 = buildOrientedPlate(cornerBody, cornerHome, 1, 'corner');
  const c2 = buildOrientedPlate(cornerBody, cornerHome, 2, 'corner');
  const cb0 = new Brush(c0);
  const cb1 = new Brush(c1);
  const cb2 = new Brush(c2);
  cb0.updateMatrixWorld(true);
  cb1.updateMatrixWorld(true);
  cb2.updateMatrixWorld(true);
  const c01 = evaluator.evaluate(cb0, cb1, ADDITION);
  c01.updateMatrixWorld(true);
  let cornerUnion = removeDegenerateTriangles(evaluator.evaluate(c01, cb2, ADDITION).geometry);
  c0.dispose();
  c1.dispose();
  c2.dispose();
  c01.geometry.dispose();

  for (const axis of [0, 1, 2] as const) {
    const placement = getCornerMagnetPlacement(cornerHome, axis);
    const next = createMagneticBoreGeometry(
      cornerUnion,
      placement.cavityCenter,
      placement.direction,
      CORNER_CUTTER_LENGTH,
      `solid-corner-${axis}`,
    );
    cornerUnion.dispose();
    cornerUnion = next;
  }
  cornerUnion.name = 'gan-cubie-solid-corner';

  return { center, edge, corner: cornerUnion };
}

export function createMagnetGeometry(length: number): CylinderGeometry {
  return new CylinderGeometry(MAGNET_CYLINDER_RADIUS, MAGNET_CYLINDER_RADIUS, length, 32, 1, false);
}

/** Metal sólido barnizado: Arena para aristas y azul para esquinas, sin emisión neón. */
export function createMagnetMaterial(role: 'edge' | 'corner'): MeshPhysicalMaterial {
  const edge = role === 'edge';
  const solidColor = edge ? '#028dff' : '#028dff';
  return new MeshPhysicalMaterial({
    color: solidColor,
    emissive: '#000000',
    emissiveIntensity: 0,
    metalness: 0.04,
    roughness: 0.6,
    clearcoat: 1.0,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.84,
  });
}
