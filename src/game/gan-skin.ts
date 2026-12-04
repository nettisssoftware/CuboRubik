[stdout cut: the last 4000 of 8404 bytes]
ew SphereGeometry(SHELL_RADIUS, CAVITY_WIDTH_SEGMENTS, CAVITY_HEIGHT_SEGMENTS);
  const bodyBrush = new Brush(base);
  const sphereBrush = new Brush(sphere);
  sphereBrush.position.set(center[0], center[1], center[2]);
  bodyBrush.updateMatrixWorld(true); sphereBrush.updateMatrixWorld(true);
  const evaluator = new Evaluator(); evaluator.useGroups = false;
  const geometry = evaluator.evaluate(bodyBrush, sphereBrush, SUBTRACTION).geometry;
  geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.name = `gan-body-spherical-cavity-${kind}`;
  geometry.userData = { kind, masterRadius: SHELL_RADIUS, cavityCenter: center, booleanOperation: "body-minus-master-sphere" };
  base.dispose(); sphere.dispose();
  return geometry;
}

function extrudeBody(loop: Pt[], depth: number): ExtrudeGeometry {
  const geo = new ExtrudeGeometry(shapeFrom(loop), {
    depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04,
    bevelSegments: 2, curveSegments: 4,
  });
  geo.translate(0, 0, -depth - 0.04);
  return geo;
}

function cleanPolygon(loop: Pt[]): Pt[] {
  const result: Pt[] = [];
  for (const point of loop) {
    const previous = result[result.length - 1];
    if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 1e-9) result.push(point);
  }
  if (result.length > 1) {
    const first = result[0]!, last = result[result.length - 1]!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) result.pop();
  }
  return result;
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