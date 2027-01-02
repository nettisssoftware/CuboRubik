import { faceColor, type Cubie, type FaceColor, type Vec3 } from "../cube-math.ts";
import type { FaceletConversion, FaceNormalMap, SolverFace } from "./solver-types";

const COLOR_FACE: Record<FaceColor, SolverFace> = {
  W: "U", R: "R", G: "F", Y: "D", O: "L", B: "B",
};
const OFFSETS: Record<SolverFace, number> = { U: 0, R: 9, F: 18, D: 27, L: 36, B: 45 };

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function stickerNormal(cubie: Cubie, axis: 0 | 1 | 2): Vec3 {
  const sign = cubie.home[axis];
  return cubie.ori[axis].map((value) => value * sign) as Vec3;
}
function isUnitAxis(v: Vec3): boolean {
  return v.filter((n) => n !== 0).length === 1 && v.some((n) => Math.abs(n) === 1);
}
function faceForNormal(v: Vec3): SolverFace | null {
  if (!isUnitAxis(v)) return null;
  if (v[1] !== 0) return v[1] > 0 ? "U" : "D";
  if (v[0] !== 0) return v[0] > 0 ? "R" : "L";
  return v[2] > 0 ? "F" : "B";
}
function faceletIndex(face: SolverFace, p: Vec3): number | null {
  const [x, y, z] = p;
  let row = 0;
  let col = 0;
  switch (face) {
    case "U": row = z + 1; col = x + 1; break;
    case "R": row = 1 - y; col = 1 - z; break;
    case "F": row = 1 - y; col = x + 1; break;
    case "D": row = 1 - z; col = x + 1; break;
    case "L": row = 1 - y; col = z + 1; break;
    case "B": row = 1 - y; col = 1 - x; break;
  }
  if (![row, col].every((n) => Number.isInteger(n) && n >= 0 && n <= 2)) return null;
  return OFFSETS[face] + row * 3 + col;
}

/** Converts simulator cubies to Kociemba URFDLB facelet order.
 * Only rigid global center orientations are supported; other states use history.
 */
export function convertToFacelets(cubies: Cubie[]): FaceletConversion {
  const centers = cubies.filter((c) => c.home.filter(Boolean).length === 1);
  if (centers.length !== 6) throw new Error("Se requieren seis centros.");

  const faceNormals = {} as FaceNormalMap;
  for (const center of centers) {
    const axis = center.home.findIndex(Boolean) as 0 | 1 | 2;
    const color = faceColor(axis, center.home[axis]!);
    const face = COLOR_FACE[color];
    const normal = stickerNormal(center, axis);
    if (!isUnitAxis(normal)) throw new Error("Centro con orientación inválida.");
    faceNormals[face] = normal;
  }

  const faces: SolverFace[] = ["U", "R", "F", "D", "L", "B"];
  if (faces.some((face) => !faceNormals[face])) throw new Error("Centros incompletos.");
  const { U: up, R: right, F: front, D: down, L: left, B: back } = faceNormals;
  const cross = [
    right[1] * up[2] - right[2] * up[1],
    right[2] * up[0] - right[0] * up[2],
    right[0] * up[1] - right[1] * up[0],
  ] as Vec3;
  if (dot(right, left) !== -1 || dot(up, down) !== -1 ||
      dot(front, back) !== -1 || dot(cross, front) !== 1) {
    throw new Error("Los centros no representan una rotación rígida.");
  }

  const canonical = (v: Vec3): Vec3 => [dot(v, right), dot(v, up), dot(v, front)];
  const facelets = Array<string>(54).fill("");
  for (const cubie of cubies) {
    const position = canonical(cubie.pos);
    for (const axis of [0, 1, 2] as const) {
      const sign = cubie.home[axis];
      if (sign === 0) continue;
      const face = faceForNormal(canonical(stickerNormal(cubie, axis)));
      if (!face) throw new Error("Pegatina con orientación inválida.");
      const index = faceletIndex(face, position);
      if (index === null || facelets[index] !== "") throw new Error("Facelet duplicado o inválido.");
      facelets[index] = COLOR_FACE[faceColor(axis, sign)];
    }
  }
  if (facelets.some((value) => !value)) throw new Error("Facelets incompletos.");
  return { facelets: facelets.join(""), faceNormals };
}
