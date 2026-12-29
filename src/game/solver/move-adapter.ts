import type { Axis, Layer, MoveHistoryEntry } from "../cube-math";
import type { FaceNormalMap, SolverFace } from "./solver-types";

export function adaptKociembaMoves(algorithm: string, normals: FaceNormalMap): MoveHistoryEntry[] {
  if (!algorithm.trim()) return [];
  return algorithm.trim().split(/\s+/).map((token) => {
    const match = /^([URFDLB])([2']?)$/.exec(token);
    if (!match) throw new Error("Movimiento Kociemba no reconocido: " + token);
    const face = match[1] as SolverFace;
    const normal = normals[face];
    const axis = normal.findIndex((value) => value !== 0) as Axis;
    const layer = normal[axis] as Layer;
    const clockwise = layer > 0 ? -1 : 1;
    const suffix = match[2];
    const quarters = suffix === "2" ? 2 : suffix === "'" ? -clockwise : clockwise;
    return { axis, layer, quarters };
  });
}
