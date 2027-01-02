import min2phase from "min2phase.js";

type Min2PhaseApi = {
  initFull: () => void;
  solve: (facelets: string) => string;
};

type WorkerRequest =
  | { type: "init" }
  | { type: "solve"; id: number; facelets: string };

type WorkerResponse =
  | { type: "ready" }
  | { type: "result"; id: number; algorithm: string }
  | { type: "error"; id?: number; message: string };

type WorkerScope = {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

const scope = self as unknown as WorkerScope;
const solver = min2phase as unknown as Min2PhaseApi;

let initialized = false;

function ensureInitialized(): void {
  if (initialized) return;
  solver.initFull();
  initialized = true;
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (!message) return;

  if (message.type === "init") {
    try {
      ensureInitialized();
      scope.postMessage({ type: "ready" });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      scope.postMessage({ type: "error", message: `Error al inicializar Kociemba: ${detail}` });
    }
    return;
  }

  if (message.type === "solve") {
    try {
      if (message.facelets.length !== 54) {
        scope.postMessage({
          type: "error",
          id: message.id,
          message: "Kociemba requiere 54 facelets.",
        });
        return;
      }

      ensureInitialized();
      const solution = solver.solve(message.facelets);
      if (solution.startsWith("Error")) {
        scope.postMessage({
          type: "error",
          id: message.id,
          message: `Kociemba rechazó el estado: ${solution}`,
        });
        return;
      }

      scope.postMessage({
        type: "result",
        id: message.id,
        algorithm: solution.trim(),
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      scope.postMessage({
        type: "error",
        id: message.id,
        message: detail,
      });
    }
  }
};
