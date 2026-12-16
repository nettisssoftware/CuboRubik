import {
  BufferGeometry, CylinderGeometry, Euler, Quaternion, Vector3,
} from "three";
import { Brush, Evaluator, SUBTRACTION } from "three-bvh-csg";
import type { Axis, Vec3 } from "./cube-math";
import { CUBE_SPACING, FACE_OFFSET, SHELL_RADIUS } from "./nucleo-cube";
import { ganRoll, type TileKind } from "./gan-skin";

export const MAGNET_RADIUS = 0.06;
export const EDGE_MAGNET_LENGTH = 0.90;
export const EDGE_BORE_LENGTH = 0.94;
export const CORNER_MAGNET_LENGTH = 0.03;
export const CORNER_CAVITY_DEPTH = 0.05;
export const MAGNET_RECESS = 0.02;
const CSG_EPSILON = 0.002;

export type MagneticPlacement = {
  axis: Axis;
  center: Vector3;
  direction: Vector3;
};
export type CornerMagnetPlacement = MagneticPlacement & {
  cavityCenter: Vector3;
};

function axisVector(axis: Axis, sign = 1): Vector3 {
  const v = new Vector3();
  v.setComponent(axis, sign);
  return v;
}
function worldCenter(home: Vec3): Vector3 {
  return new Vector3(home[0], home[1], home[2]).multiplyScalar(CUBE_SPACING);
}
function interfacePoint(edgeHome: Vec3, cornerHome: Vec3): Vector3 {
  return worldCenter(edgeHome).add(worldCenter(cornerHome)).multiplyScalar(0.5)
    .normalize().multiplyScalar(SHELL_RADIUS);
}

/** Una barra longitudinal por arista, centrada entre sus dos interfaces radiales. */
export function getEdgeMagnetPlacement(home: Vec3): MagneticPlacement {
  const axis = ([0, 1, 2] as Axis[]).find((a) => home[a] === 0);
  if (axis === undefined) throw new Error("La pieza indicada no es una arista.");
  const edgeCenter = worldCenter(home);
  const positive: Vec3 = [...home] as Vec3;
  const negative: Vec3 = [...home] as Vec3;
  positive[axis] = 1;
  negative[axis] = -1;
  const p1 = interfacePoint(home, positive);
  const p2 = interfacePoint(home, negative);
  const center = p1.add(p2).multiplyScalar(0.5).sub(edgeCenter);
  center.setComponent(axis, 0);
  return { axis, center, direction: axisVector(axis) };
}

/** Tres imanes azules por esquina, orientados hacia sus tres aristas vecinas. */
export function getCornerMagnetPlacement(home: Vec3, axis: Axis): CornerMagnetPlacement {
  const sign = home[axis];
  if (sign === 0 || home.filter((v) => v !== 0).length !== 3) {
    throw new Error("La pieza indicada no es una esquina o el eje no es válido.");
  }
  const edgeHome: Vec3 = [...home] as Vec3;
  edgeHome[axis] = 0;
  const point = interfacePoint(edgeHome, home);
  const inward = axisVector(axis, sign);
  const center = point.clone().addScaledVector(inward, 0.035).sub(worldCenter(home));
  const cavityCenter = point.clone()
    .addScaledVector(inward, CORNER_CAVITY_DEPTH / 2)
    .sub(worldCenter(home));
  return { axis, center, cavityCenter, direction: inward };
}

function faceQuaternion(home: Vec3, axis: Axis, kind: TileKind): Quaternion {
  const sign = home[axis];
  const euler = new Euler(0, 0, 0);
  if (axis === 0) euler.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (axis === 1) euler.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
  else if (sign < 0) euler.y = Math.PI;
  const orientation = new Quaternion().setFromEuler(euler);
  const roll = new Quaternion().setFromAxisAngle(
    new Vector3(0, 0, 1), ganRoll(home, axis, kind),
  );
  return orientation.multiply(roll);
}

/** Convierte posición y dirección del cubie al marco local de su cara GAN. */
export function toFaceLocal(
  home: Vec3, faceAxis: Axis, kind: TileKind,
  point: Vector3, direction: Vector3,
): { center: Vector3; direction: Vector3 } {
  const facePosition = axisVector(faceAxis, home[faceAxis] * FACE_OFFSET);
  const inverse = faceQuaternion(home, faceAxis, kind).invert();
  return {
    center: point.clone().sub(facePosition).applyQuaternion(inverse),
    direction: direction.clone().applyQuaternion(inverse).normalize(),
  };
}

/** Sustrae un cilindro cerrado del cuerpo: perforación real, no un decal superficial. */
export function createMagneticBoreGeometry(
  source: BufferGeometry, center: Vector3, direction: Vector3,
  length: number, label: string,
): BufferGeometry {
  const bodyBrush = new Brush(source.clone());
  const cutterGeometry = new CylinderGeometry(
    MAGNET_RADIUS, MAGNET_RADIUS, length + CSG_EPSILON * 2, 32, 1, false,
  );
  const rotation = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0), direction.clone().normalize(),
  );
  cutterGeometry.applyQuaternion(rotation);
  cutterGeometry.translate(center.x, center.y, center.z);
  const cutterBrush = new Brush(cutterGeometry);
  bodyBrush.updateMatrixWorld(true);
  cutterBrush.updateMatrixWorld(true);
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const geometry = evaluator.evaluate(bodyBrush, cutterBrush, SUBTRACTION).geometry;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.name = `gan-magnetic-bore-${label}`;
  geometry.userData = {
    ...source.userData,
    magneticBore: {
      center: center.toArray(),
      direction: direction.clone().normalize().toArray(),
      length, radius: MAGNET_RADIUS,
      booleanOperation: "body-minus-magnetic-cylinder",
    },
  };
  bodyBrush.geometry.dispose();
  cutterGeometry.dispose();
  return geometry;
}

export function createMagnetGeometry(length: number): CylinderGeometry {
  return new CylinderGeometry(MAGNET_RADIUS, MAGNET_RADIUS, length, 32, 1, false);
}
