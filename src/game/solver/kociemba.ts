type WorkerResponse =
  | { type: "ready" }
  | { type: "result"; id: number; algorithm: string }
  | { type: "error"; id?: number; message: string };

type PendingRequest = {
  resolve: (algorithm: string) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const DEFAULT_SOLVE_TIMEOUT_MS = 8000;

let worker: Worker | null = null;
let warmupSent = false;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

function clearPending(reason: Error): void {
  for (const [, entry] of pending) {
    clearTimeout(entry.timer);
    entry.reject(reason);
  }
  pending.clear();
}

function resetWorker(reason?: Error): void {
  if (worker) {
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
    worker = null;
  }
  warmupSent = false;
  if (reason) clearPending(reason);
}

function getWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (worker) return worker;

  try {
    const instance = new Worker(new URL("./kociemba.worker.ts", import.meta.url), {
      type: "module",
    });

    instance.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (!data || data.type === "ready") return;

      if (data.type === "result") {
        const entry = pending.get(data.id);
        if (!entry) return;
        pending.delete(data.id);
        clearTimeout(entry.timer);
        entry.resolve(data.algorithm);
        return;
      }

      if (data.type === "error") {
        if (typeof data.id === "number") {
          const entry = pending.get(data.id);
          if (!entry) return;
          pending.delete(data.id);
          clearTimeout(entry.timer);
          entry.reject(new Error(data.message));
        } else {
          // Error global de inicialización en el worker.
          resetWorker(new Error(data.message));
        }
      }
    };

    instance.onerror = (event) => {
      resetWorker(new Error(event.message || "Error inesperado en el worker de Kociemba."));
    };

    instance.onmessageerror = () => {
      resetWorker(new Error("No se pudo deserializar la respuesta del worker de Kociemba."));
    };

    worker = instance;
    return worker;
  } catch {
    worker = null;
    return null;
  }
}

/**
 * Inicializa en segundo plano las tablas de poda de min2phase.js dentro del Web Worker.
 * Es seguro llamarlo varias veces y en SSR.
 */
export function warmupKociemba(): void {
  if (warmupSent) return;
  const instance = getWorker();
  if (!instance) return;
  warmupSent = true;
  instance.postMessage({ type: "init" });
}

/**
 * Resuelve un estado URFDLB de 54 caracteres sin bloquear el hilo principal.
 */
export function solveWithKociemba(
  facelets: string,
  options?: { timeoutMs?: number },
): Promise<string> {
  if (facelets.length !== 54) {
    return Promise.reject(new Error("Kociemba requiere 54 facelets."));
  }

  const instance = getWorker();
  if (!instance) {
    return Promise.reject(new Error("Web Worker no disponible para Kociemba."));
  }

  const id = nextRequestId++;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_SOLVE_TIMEOUT_MS;

  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!pending.has(id)) return;
      resetWorker(new Error("Kociemba excedió el tiempo máximo de cálculo."));
    }, timeoutMs);

    pending.set(id, { resolve, reject, timer });

    try {
      instance.postMessage({ type: "solve", id, facelets });
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

export function disposeKociembaWorker(): void {
  resetWorker(new Error("Worker de Kociemba cerrado."));
}
