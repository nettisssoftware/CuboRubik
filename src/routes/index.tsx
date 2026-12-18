import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { CubeApi, Phase } from "@/game/CubeStage";
import { SettingsMenu } from "@/components/ui/SettingsMenu";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus } from "lucide-react";
import { useSettings } from "@/components/ui/useSettings";

export const Route = createFileRoute("/")({ component: Home });
type StageComponent = typeof import("@/game/CubeStage").CubeStage;

type ClockMode = "hidden" | "inspection" | "running" | "stopped";
type ClockView = { mode: ClockMode; remainingMs: number; elapsedMs: number };
type ClockRuntime = { mode: ClockMode; inspectionEndsAt: number; startedAt: number; elapsedMs: number };

function Home() {
  const [phase, setPhase] = useState<Phase>("ready");
  const [hint, setHint] = useState(true);
  const [Stage, setStage] = useState<StageComponent | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const api = useRef<CubeApi | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const clockRef = useRef<ClockRuntime>({
    mode: "hidden",
    inspectionEndsAt: 0,
    startedAt: 0,
    elapsedMs: 0,
  });
  const [clock, setClock] = useState<ClockView>({
    mode: "hidden",
    remainingMs: 15000,
    elapsedMs: 0,
  });

  const resetClock = () => {
    clockRef.current = { mode: "hidden", inspectionEndsAt: 0, startedAt: 0, elapsedMs: 0 };
    setClock({ mode: "hidden", remainingMs: 15000, elapsedMs: 0 });
  };

  const startInspection = () => {
    const now = performance.now();
    clockRef.current = {
      mode: "inspection",
      inspectionEndsAt: now + 15000,
      startedAt: 0,
      elapsedMs: 0,
    };
    setClock({ mode: "inspection", remainingMs: 15000, elapsedMs: 0 });
  };

  const startSolveTimer = () => {
    const now = performance.now();
    clockRef.current.mode = "running";
    clockRef.current.startedAt = now;
    clockRef.current.elapsedMs = 0;
    setClock({ mode: "running", remainingMs: 0, elapsedMs: 0 });
  };

  const handleFirstMove = () => setHint(false);

  const handleValidStartMove = () => {
    if (clockRef.current.mode === "inspection") startSolveTimer();
  };

  const handlePhase = (nextPhase: Phase) => {
    setPhase(nextPhase);
    if (nextPhase === "scrambling") {
      resetClock();
    } else if (nextPhase === "playing" && clockRef.current.mode === "hidden") {
      startInspection();
    } else if (nextPhase === "won") {
      const runtime = clockRef.current;
      const elapsedMs = runtime.mode === "running"
        ? performance.now() - runtime.startedAt
        : runtime.elapsedMs;
      runtime.mode = "stopped";
      runtime.elapsedMs = elapsedMs;
      setClock({ mode: "stopped", remainingMs: 0, elapsedMs });
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      const runtime = clockRef.current;
      const now = performance.now();

      if (runtime.mode === "inspection") {
        const remainingMs = Math.max(0, runtime.inspectionEndsAt - now);
        if (remainingMs <= 0) {
          runtime.mode = "running";
          runtime.startedAt = now;
          runtime.elapsedMs = 0;
          setClock({ mode: "running", remainingMs: 0, elapsedMs: 0 });
        } else {
          setClock({ mode: "inspection", remainingMs, elapsedMs: 0 });
        }
      } else if (runtime.mode === "running") {
        runtime.elapsedMs = now - runtime.startedAt;
        setClock({ mode: "running", remainingMs: 0, elapsedMs: runtime.elapsedMs });
      }
    }, 10);

    return () => window.clearInterval(interval);
  }, []);

  const { settings, updateSetting, updateSettings, clearAllData, isLoaded } = useSettings();

  useEffect(() => {
    let live = true;
    void import("@/game/CubeStage").then(mod => { if (live) setStage(() => mod.CubeStage); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const current = api.current;
    if (!current) return;
    current.setSensitivity(settings.cameraSensitivity);
    current.setMoveSensitivity(settings.moveSensitivity);
    current.setSfxEnabled(settings.sfxEnabled);
    current.setReducedMotion(settings.reducedMotion);
    current.setHaptics(settings.hapticsEnabled);
  }, [settings.cameraSensitivity, settings.moveSensitivity, settings.sfxEnabled, settings.reducedMotion, settings.hapticsEnabled]);

  const handleSettingsChange = (patch: Partial<typeof settings>) => {
    if (patch.saveProgress === false) updateSettings({ ...patch, savedGame: null });
    else updateSettings(patch);
  };
  const handleSaveState = (state: any) => {
    if (settings.saveProgress) updateSetting("savedGame", state);
  };

  const handleMix = () => {
    if (!api.current) return;
    if (phaseRef.current === "ready") {
      api.current.start();
    } else if (phaseRef.current === "won") {
      api.current.replay();
    }
  };

  const inspectionSeconds = Math.max(0, Math.ceil(clock.remainingMs / 1000));
  const minutes = Math.floor(clock.elapsedMs / 60000);
  const seconds = Math.floor((clock.elapsedMs % 60000) / 1000);
  const centiseconds = Math.floor((clock.elapsedMs % 1000) / 10);
  const timerText = [minutes, seconds, centiseconds]
    .map(value => String(value).padStart(2, "0"))
    .join(":");

  return (
    <main className="arena">
      <div className="stage">
        {Stage && isLoaded ? <Stage
          settings={settings}
          onSaveState={handleSaveState}
          onReady={() => setSceneReady(true)}
          onPhase={handlePhase}
          onFirstMove={handleFirstMove}
          onValidStartMove={handleValidStartMove}
          onApi={next => {
            api.current = next;
            next.setSensitivity(settings.cameraSensitivity);
            next.setMoveSensitivity(settings.moveSensitivity);
            next.setSfxEnabled(settings.sfxEnabled);
            next.setReducedMotion(settings.reducedMotion);
            next.setHaptics(settings.hapticsEnabled);
            // La mezcla solo comienza mediante la acción explícita del usuario.
          }}
        /> : null}
      </div>
      {!sceneReady ? (
        <div className="scene-loader" role="status" aria-label="Cargando simulador">
          <span className="scene-loader-spinner" aria-hidden="true" />
        </div>
      ) : null}
      <div className="camera-controls" aria-label="Controles de cámara y zoom">
        <div className="camera-zoom" aria-label="Zoom">
          <button type="button" className="camera-control-btn " aria-label="Acercar" title="Acercar"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("zoom-in"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <Plus aria-hidden="true" />
          </button>
          <button type="button" className="camera-control-btn " aria-label="Alejar" title="Alejar"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("zoom-out"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <Minus aria-hidden="true" />
          </button>
        </div>
        <div className="camera-pad" aria-label="Perspectiva de cámara">
          <button type="button" className="camera-control-btn camera-up" aria-label="Mover perspectiva arriba" title="Mover perspectiva arriba"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("up"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <ArrowUp aria-hidden="true" />
          </button>
          <button type="button" className="camera-control-btn camera-left" aria-label="Mover perspectiva a la izquierda" title="Mover perspectiva a la izquierda"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("left"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <button type="button" className="camera-control-btn camera-right" aria-label="Mover perspectiva a la derecha" title="Mover perspectiva a la derecha"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("right"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <ArrowRight aria-hidden="true" />
          </button>
          <button type="button" className="camera-control-btn camera-down" aria-label="Mover perspectiva abajo" title="Mover perspectiva abajo"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); api.current?.setCameraControl("down"); }}
            onPointerUp={() => api.current?.setCameraControl(null)}
            onPointerCancel={() => api.current?.setCameraControl(null)}
            onLostPointerCapture={() => api.current?.setCameraControl(null)}>
            <ArrowDown aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="vignette" />
      <header className="app-header">
        <div className="app-brand">
          <img className="app-brand-logo" src="/zun-logo.png" alt="ZUN CUBE" />
          <span className="app-brand-name">ZŪN CUBE</span>
        </div>
        <SettingsMenu
          settings={settings}
          onChange={handleSettingsChange}
          onClear={clearAllData}
        />
      </header>
      {clock.mode !== "hidden" ? (
        <div
          className={`solve-clock ${clock.mode === "inspection"
            ? inspectionSeconds <= 10 ? "solve-clock--red" : "solve-clock--green"
            : clock.mode === "stopped" ? "solve-clock--stopped" : "solve-clock--green"}`}
          aria-live="off"
          aria-label={clock.mode === "inspection" ? `Inspección: ${inspectionSeconds} segundos` : `Cronómetro: ${timerText}`}
        >
          {clock.mode === "inspection" ? `00:${String(inspectionSeconds).padStart(2, "0")}s` : timerText}
        </div>
      ) : null}
      <div className="hud">
        <div className="hud-copy">
          {phase === "scrambling" ? <p className="status">Mezclando el cubo...</p> : null}
          {phase === "playing" ? <p className="status">{hint
            ? "Desliza una pieza para girarla. Arrastra el vacío para mover la cámara. Desplaza la vista con dos dedos."
            : "Arma las seis caras"}</p> : null}
          {phase === "ready" ? <button className="mix-button" type="button" onClick={handleMix}>Comenzar mezcla</button> : null}
          {phase === "won" ? <><p className="prompt" style={{ color: "var(--color-primary)", fontWeight: 600 }}>¡Cubo resuelto!</p>
            <button className="mix-button" type="button" onClick={handleMix}>Volver a jugar</button></> : null}
        </div>
      </div>
    </main>
  );
}
