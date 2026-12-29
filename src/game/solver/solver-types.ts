import type { MoveHistoryEntry, Vec3 } from "../cube-math";

export type SolverFace = "U" | "R" | "F" | "D" | "L" | "B";
export type FaceNormalMap = Record<SolverFace, Vec3>;
export type FaceletConversion = { facelets: string; faceNormals: FaceNormalMap };
export type SolverResult = { moves: MoveHistoryEntry[]; source: "kociemba" | "history" };
