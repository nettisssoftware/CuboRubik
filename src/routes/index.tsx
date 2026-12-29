import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { CubeApi, Phase } from '@/game/CubeStage';
import { SettingsMenu } from '@/components/ui/SettingsMenu';
import { useSettings } from '@/components/ui/useSettings';

export const Route = createFileRoute('/')({ component: Home });
type StageComponent = typeof import('@/game/CubeStage').CubeStage;

type ClockMode = 'hidden' | 'inspection' | 'running' | 'stopped';
type ClockView = { mode: ClockMode; remainingMs: number; elapsedMs: number };
type ClockRuntime = { mode: ClockMode; inspectionEndsAt: number; startedAt: number; elapsedMs: number };

function Home() {
  const [phase, setPhase] = useState<Phase>('ready');
  const [hint, setHint] = useState(true);
  const [solverBusy, setSolverBusy] = useState(false);
  const [solverError, setSolverError] = useState<string | null>(null);
  const [solverSequence, setSolverSequence] = useState<string[] | null>(null);
  const [solverMoveIndex, setSolverMoveIndex] = useState(0);
  const [assisted, setAssisted] = useState(false);
  const [Stage, setStage] = useState<StageComponent | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [isLandscape, setIsLandscape] = useState(true);
  const [orientationReady, setOrientationReady] = useState(false);
  const api = useRef<CubeApi | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const clockRef = useRef<ClockRuntime>({
    mode: 'hidden',
    inspectionEndsAt: 0,
    startedAt: 0,
    elapsedMs: 0,
  });
  const [clock, setClock] = useState<ClockView>({
    mode: 'hidden',
    remainingMs: 15000,
    elapsedMs: 0,
  });

  useEffect(() => {
    const query = window.matchMedia('(orientation: landscape)');
    const updateOrientation = () => setIsLandscape(query.matches);
    updateOrientation();
    if (!window.matchMedia('(pointer: coarse)').matches) setOrientationReady(true);
    query.addEventListener('change', updateOrientation);
    window.addEventListener('resize', updateOrientation);
    return () => {
      query.removeEventListener('change', updateOrientation);
      window.removeEventListener('resize', updateOrientation);
    };
  }, []);

  const enterExperience = async (orientation: 'portrait' | 'landscape') => {
    // La solicitud parte del gesto del usuario; la desconexión de red no
    // modifica el estado de pantalla completa del documento.
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      // Fullscreen depende del soporte y las políticas del navegador/dispositivo.
    }

    try {
      const orientationApi = screen.orientation as ScreenOrientation & {
        lock?: (value: 'landscape') => Promise<void>;
      };
      if (orientation === 'landscape') await orientationApi.lock?.('landscape');
      else orientationApi.unlock();
    } catch {
      // Si el bloqueo no está disponible, el usuario puede girar manualmente.
    }

    setIsLandscape(orientation === 'landscape');
    setOrientationReady(true);
  };

  const resetClock = () => {
    clockRef.current = { mode: 'hidden', inspectionEndsAt: 0, startedAt: 0, elapsedMs: 0 };
    setClock({ mode: 'hidden', remainingMs: 15000, elapsedMs: 0 });
  };

  const startInspection = () => {
    const now = performance.now();
    clockRef.current = {
      mode: 'inspection',
      inspectionEndsAt: now + 15000,
      startedAt: 0,
      elapsedMs: 0,
    };
    setClock({ mode: 'inspection', remainingMs: 15000, elapsedMs: 0 });
  };

  const startSolveTimer = () => {
    const now = performance.now();
    clockRef.current.mode = 'running';
    clockRef.current.startedAt = now;
    clockRef.current.elapsedMs = 0;
    setClock({ mode: 'running', remainingMs: 0, elapsedMs: 0 });
  };

  const handleFirstMove = () => setHint(false);

  const handleValidStartMove = () => {
    if (clockRef.current.mode === 'inspection') startSolveTimer();
  };

  const handlePhase = (nextPhase: Phase) => {
    setPhase(nextPhase);
    if (nextPhase === 'scrambling') {
      setAssisted(false);
      setSolverError(null);
      setSolverSequence(null);
      setSolverMoveIndex(0);
      resetClock();
    } else if (nextPhase === 'playing' && clockRef.current.mode === 'hidden') {
      startInspection();
    } else if (nextPhase === 'won') {
      const runtime = clockRef.current;
      const elapsedMs = runtime.mode === 'running'
        ? performance.now() - runtime.startedAt
        : runtime.elapsedMs;
      runtime.mode = 'stopped';
      runtime.elapsedMs = elapsedMs;
      setClock({ mode: 'stopped', remainingMs: 0, elapsedMs });
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      const runtime = clockRef.current;
      const now = performance.now();

      if (runtime.mode === 'inspection') {
        const remainingMs = Math.max(0, runtime.inspectionEndsAt - now);
        if (remainingMs <= 0) {
          runtime.mode = 'running';
          runtime.startedAt = now;
          runtime.elapsedMs = 0;
          setClock({ mode: 'running', remainingMs: 0, elapsedMs: 0 });
        } else {
          setClock({ mode: 'inspection', remainingMs, elapsedMs: 0 });
        }
      } else if (runtime.mode === 'running') {
        runtime.elapsedMs = now - runtime.startedAt;
        setClock({ mode: 'running', remainingMs: 0, elapsedMs: runtime.elapsedMs });
      }
    }, 10);

    return () => window.clearInterval(interval);
  }, []);

  const { settings, updateSetting, updateSettings, clearAllData, isLoaded } = useSettings();

  useEffect(() => {
    let live = true;
    void import('@/game/CubeStage').then(mod => { if (live) setStage(() => mod.CubeStage); });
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
    if (settings.saveProgress) updateSetting('savedGame', state);
  };

  const handleMix = () => {
    if (!api.current) return;
    if (phaseRef.current === 'ready') {
      api.current.start();
    } else if (phaseRef.current === 'won') {
      api.current.replay();
    }
  };

  const handleSolver = async () => {
    if (!api.current || solverBusy || phaseRef.current !== 'playing') return;
    setSolverBusy(true);
    setSolverError(null);
    try {
      const accepted = await api.current.solve();
      if (!accepted) { setSolverError('No se pudo calcular una solución para este estado.'); return; }
      setAssisted(true);
      const runtime = clockRef.current;
      const elapsedMs = runtime.mode === 'running' ? performance.now() - runtime.startedAt : runtime.elapsedMs;
      runtime.mode = 'stopped';
      runtime.elapsedMs = elapsedMs;
      setClock({ mode: 'stopped', remainingMs: 0, elapsedMs });
    } catch {
      setSolverError('El solver no pudo completar el cálculo. Inténtalo nuevamente.');
    } finally {
      setSolverBusy(false);
    }
  };

  const inspectionSeconds = Math.max(0, Math.ceil(clock.remainingMs / 1000));
  const minutes = Math.floor(clock.elapsedMs / 60000);
  const seconds = Math.floor((clock.elapsedMs % 60000) / 1000);
  const centiseconds = Math.floor((clock.elapsedMs % 1000) / 10);
  const timerText = [minutes, seconds, centiseconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');

  return (
    <main className="arena">
      {!orientationReady ? (
        <div className="orientation-gate" role="dialog" aria-modal="true" aria-labelledby="orientation-title">
          <div className="orientation-card">
            <div className="orientation-symbol" aria-hidden="true">↻</div>
            <h1 id="orientation-title">ZŪN CUBE fue hecha para una pantalla en horizontal</h1>
            <p>La experiencia también puede continuar en posición vertical. Elige cómo quieres jugar.</p>
            <div className="orientation-actions">
              <button type="button" className="orientation-button orientation-button-secondary" onClick={() => void enterExperience('portrait')}>
                Continuar en pantalla vertical
              </button>
              <button type="button" className="orientation-button" onClick={() => void enterExperience('landscape')}>
                Cambiar a pantalla horizontal
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="stage">
        {Stage && isLoaded ? <Stage
          settings={settings}
          onSaveState={handleSaveState}
          onReady={() => setSceneReady(true)}
          onPhase={handlePhase}
          onFirstMove={handleFirstMove}
          onValidStartMove={handleValidStartMove}
          onSolverSequence={(moves, currentIndex) => {
            setSolverSequence(moves);
            setSolverMoveIndex(currentIndex);
          }}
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
      {solverSequence && solverSequence.length > 0 ? (
        <div className="solver-sequence" aria-label="Secuencia de movimientos de la solución" aria-live="off">
          {solverSequence.map((move, index) => (
            <span
              key={`${index}-${move}`}
              className={index === solverMoveIndex ? 'solver-move solver-move--current' : index < solverMoveIndex ? 'solver-move solver-move--done' : 'solver-move'}
              aria-current={index === solverMoveIndex ? 'step' : undefined}
            >
              {move}
            </span>
          ))}
        </div>
      ) : null}
      {clock.mode !== 'hidden' ? (
        <div
          className={`solve-clock ${clock.mode === 'inspection'
            ? inspectionSeconds <= 10 ? 'solve-clock--red' : 'solve-clock--green'
            : clock.mode === 'stopped' ? 'solve-clock--stopped' : 'solve-clock--green'}`}
          aria-live="off"
          aria-label={clock.mode === 'inspection' ? `Inspección: ${inspectionSeconds} segundos` : `Cronómetro: ${timerText}`}
        >
          {clock.mode === 'inspection' ? `00:${String(inspectionSeconds).padStart(2, '0')}s` : timerText}
        </div>
      ) : null}
      {sceneReady && phase === 'playing' ? (
        <div className="solver-control">
          {solverError ? <p className="solver-error" role="status">{solverError}</p> : null}
          <button className="solver-button" type="button" onClick={() => void handleSolver()}
            disabled={solverBusy} aria-label={solverBusy ? 'Calculando solución' : 'Resolver cubo automáticamente'}
            aria-busy={solverBusy} title="Resolver cubo">
            {solverBusy ? <span className="solver-spinner" aria-hidden="true" /> : '?'}
          </button>
        </div>
      ) : null}
      <div className="hud">
        <div className="hud-copy">
          {phase === 'scrambling' ? <p className="status">Mezclando el cubo. ¿Ya estás listo/a? 😃</p> : null}
          {phase === 'playing' ? <p className="status">{hint
            ? 'Desliza una pieza para girarla. Arrastra el vacío para mover el cubo.'
            : 'Arma el cubo'}</p> : null}
          {phase === 'ready' ? <button className="mix-button" type="button" onClick={handleMix}>Jugar</button> : null}
          {phase === 'won' ? <><p className="prompt" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{assisted ? 'Cubo resuelto con asistencia.' : '¡Lo haz logrado! 😃'}</p>
            <button className="mix-button" type="button" onClick={handleMix}>Jugar otra vez</button></> : null}
        </div>
      </div>
    </main>
  );
}
