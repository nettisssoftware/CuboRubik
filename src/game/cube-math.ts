export type Vec3 = [number, number, number];
export type Ori = [Vec3, Vec3, Vec3];
export type Axis = 0 | 1 | 2;
export type Layer = -1 | 0 | 1;
export type Dir = 1 | -1;
export type FaceColor = "R" | "O" | "W" | "Y" | "G" | "B";

export type Cubie = {
  home: Vec3;
  pos: Vec3;
  ori: Ori;
};

export type Move = {
  axis: Axis;
  layer: Layer;
  dir: Dir;
  /** 1 = cuarto de vuelta, 2 = medio giro. Si se omite, es un cuarto. */
  turns?: 1 | 2;
};

export type MoveHistoryEntry = {
  axis: Axis;
  layer: Layer;
  quarters: number;
};

export type SavedGameState = {
  history: MoveHistoryEntry[];
  phase: "playing" | "won";
};

export function isValidMoveHistory(value: unknown): value is MoveHistoryEntry[] {
  if (!Array.isArray(value)) return false;

  return value.every((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;

    const move = entry as Record<string, unknown>;
    return (
      (move.axis === 0 || move.axis === 1 || move.axis === 2) &&
      (move.layer === -1 || move.layer === 0 || move.layer === 1) &&
      Number.isInteger(move.quarters) &&
      (move.quarters === -2 ||
        move.quarters === -1 ||
        move.quarters === 1 ||
        move.quarters === 2)
    );
  });
}

export function isValidSavedGame(value: unknown): value is SavedGameState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const state = value as Record<string, unknown>;
  return (
    (state.phase === "playing" || state.phase === "won") &&
    isValidMoveHistory(state.history)
  );
}

const ID: Ori = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export function createSolved(): Cubie[] {
  const out: Cubie[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        out.push({
          home: [x, y, z],
          pos: [x, y, z],
          ori: [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ],
        });
      }
    }
  }
  return out;
}

/** Right-hand rotation. +π/2 matches `rotate90(..., +1)`. */
export function rotateAround(v: Vec3, axis: Axis, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = v[0];
  const y = v[1];
  const z = v[2];
  if (axis === 0) return [x, c * y - s * z, s * y + c * z];
  if (axis === 1) return [c * x + s * z, y, -s * x + c * z];
  return [c * x - s * y, s * x + c * y, z];
}

export function rotate90(v: Vec3, axis: Axis, dir: Dir): Vec3 {
  const x = v[0];
  const y = v[1];
  const z = v[2];
  if (axis === 0) return dir === 1 ? [x, -z, y] : [x, z, -y];
  if (axis === 1) return dir === 1 ? [z, y, -x] : [-z, y, x];
  return dir === 1 ? [-y, x, z] : [y, -x, z];
}

export function applyMove(cubies: Cubie[], move: Move): void {
  const steps = move.turns === 2 ? 2 : 1;
  const dir: Dir = steps === 2 ? 1 : move.dir;
  for (let step = 0; step < steps; step++) applyQuarter(cubies, move.axis, move.layer, dir);
}

function applyQuarter(cubies: Cubie[], axis: Axis, layer: Layer, dir: Dir): void {
  for (const c of cubies) {
    if (c.pos[axis] !== layer) continue;
    c.pos = rotate90(c.pos, axis, dir);
    c.ori = [
      rotate90(c.ori[0], axis, dir),
      rotate90(c.ori[1], axis, dir),
      rotate90(c.ori[2], axis, dir),
    ];
  }
}

/** `quarters` is a signed multiple of 90° (right-hand). Equivalent mod 4. */
export function applyQuarters(cubies: Cubie[], axis: Axis, layer: Layer, quarters: number): void {
  const q = normalizeQuarters(quarters);
  if (q === 0) return;
  const dir: Dir = q > 0 ? 1 : -1;
  for (let i = 0; i < Math.abs(q); i++) applyQuarter(cubies, axis, layer, dir);
}

/** Rotate the complete cube as three simultaneous, parallel layer turns. */
export function applyWholeRotation(cubies: Cubie[], axis: Axis, quarters: number): void {
  for (const layer of [-1, 0, 1] as const) {
    applyQuarters(cubies, axis, layer, quarters);
  }
}

export function faceColor(axis: Axis, sign: number): FaceColor {
  if (axis === 0) return sign > 0 ? "R" : "O";
  if (axis === 1) return sign > 0 ? "W" : "Y";
  return sign > 0 ? "G" : "B";
}

export function orientationDet(ori: Ori): number {
  const a = ori[0];
  const b = ori[1];
  const c = ori[2];
  const cx = b[1] * c[2] - b[2] * c[1];
  const cy = b[2] * c[0] - b[0] * c[2];
  const cz = b[0] * c[1] - b[1] * c[0];
  return a[0] * cx + a[1] * cy + a[2] * cz;
}

/**
 * A face is solved when every sticker pointing that way is the same color.
 * Centers may travel (middle-slice turns), so this is color uniformity — not
 * "pieces back in their start slots".
 */
export function isSolved(cubies: Cubie[]): boolean {
  const buckets = new Map<string, FaceColor[]>();
  for (const c of cubies) {
    for (const axis of [0, 1, 2] as const) {
      const sign = c.home[axis];
      if (sign === 0) continue;
      const color = faceColor(axis, sign);
      const pointed = c.ori[axis];
      const key = `${pointed[0] * sign},${pointed[1] * sign},${pointed[2] * sign}`;
      const list = buckets.get(key);
      if (list) list.push(color);
      else buckets.set(key, [color]);
    }
  }
  if (buckets.size !== 6) return false;

  const faceIds = new Set<FaceColor>();
  for (const list of buckets.values()) {
    if (list.length !== 9) return false;
    const first = list[0];
    if (!first) return false;
    faceIds.add(first);
    for (let i = 1; i < list.length; i++) if (list[i] !== first) return false;
  }

  // Six monochromatic faces are not enough if two faces share the same ID.
  return faceIds.size === 6;
}

const SCRAMBLE_FACES: { axis: Axis; layer: Layer }[] = [
  { axis: 0, layer: 1 },
  { axis: 0, layer: -1 },
  { axis: 1, layer: 1 },
  { axis: 1, layer: -1 },
  { axis: 2, layer: 1 },
  { axis: 2, layer: -1 },
];

/** Cuartos firmados en [-2, -1, 1, 2]. 0 si el giro no cambia nada. */
export function normalizeQuarters(quarters: number): number {
  if (!Number.isFinite(quarters)) return 0;
  const q = Math.trunc(quarters) % 4;
  if (q === 3) return -1;
  if (q === -3) return 1;
  if (q === -2 || q === -1 || q === 1 || q === 2) return q;
  return 0;
}

/** Cuartos que realmente aplica un movimiento, incluido el medio giro. */
export function moveQuarters(move: Move): number {
  if (move.turns === 2) return move.dir < 0 ? -2 : 2;
  return move.dir;
}

/**
 * Mezcla de caras externas, estilo velocidad: sin capas medias, sin repetir
 * la misma cara y sin tres giros seguidos en el mismo eje (R L R / U D U).
 * Un tercio de los movimientos son medios giros. Con un rng constante el
 * generador sigue avanzando, no se queda bloqueado.
 */
export function makeScramble(length = 20, rng: () => number = Math.random): Move[] {
  const moves: Move[] = [];
  let prevFace = -1;
  let prevAxis: Axis | -1 = -1;
  let prev2Axis: Axis | -1 = -1;
  let guard = 0;

  const legal = (face: number) => {
    if (face === prevFace) return false;
    const axis = SCRAMBLE_FACES[face]!.axis;
    if (axis === prevAxis && axis === prev2Axis) return false;
    return true;
  };

  while (moves.length < length && guard < length * 16) {
    guard++;
    let face = Math.floor(rng() * 6);
    if (face < 0 || face > 5) face = 0;
    let spins = 0;
    while (spins < 6 && !legal(face)) {
      face = (face + 1) % 6;
      spins++;
    }
    if (!legal(face)) continue;

    const spec = SCRAMBLE_FACES[face]!;
    const roll = rng();
    const turns: 1 | 2 = roll < 1 / 3 ? 2 : 1;
    const dir: Dir = turns === 2 ? (rng() < 0.5 ? -1 : 1) : roll < 2 / 3 ? 1 : -1;
    moves.push({
      axis: spec.axis,
      layer: spec.layer,
      dir,
      ...(turns === 2 ? { turns: 2 as const } : {}),
    });
    prev2Axis = prevAxis;
    prevAxis = spec.axis;
    prevFace = face;
  }

  return moves;
}

/**
 * Arranque inmediato (sin ease-in) y llegada con velocidad cero.
 * f(0) = 0, f(1) = 1, f'(0) > 0, f'(1) = 0.
 */
export function easeTurn(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) ** 2.15;
}

/**
 * A qué múltiplo de 90° debe caer la capa al soltar.
 * Un flick corto confirma el giro; un temblor sin velocidad vuelve a casa.
 * `angle` en radianes, `vel` en rad/s.
 */
export function snapTurnQuarters(angle: number, vel: number): number {
  const quarter = Math.PI / 2;
  const predicted = angle + vel * 0.048;
  let steps = Math.round(predicted / quarter);

  if (Math.abs(predicted) < 0.32 && Math.abs(vel) < 3.1) steps = 0;
  if (steps === 0 && Math.abs(vel) > 6.2) steps = Math.sign(vel) || 0;

  if (steps > 2) return 2;
  if (steps < -2) return -2;
  return steps;
}

export function identityOri(): Ori {
  return [
    [...ID[0]],
    [...ID[1]],
    [...ID[2]],
  ];
}
