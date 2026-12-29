import min2phase from "min2phase.js";

type Min2PhaseApi = { initFull: () => void; solve: (facelets: string) => string };
let initialized = false;

export function solveWithKociemba(facelets: string): string {
  if (facelets.length !== 54) throw new Error("Kociemba requiere 54 facelets.");
  const solver = min2phase as unknown as Min2PhaseApi;
  if (!initialized) {
    solver.initFull();
    initialized = true;
  }
  const solution = solver.solve(facelets);
  if (solution.startsWith("Error")) throw new Error("Kociemba rechazó el estado: " + solution);
  return solution.trim();
}
