import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { CubeApi, LightingSettings, StickerSettings, Phase } from "@/game/CubeStage";
import { SettingsMenu } from "@/components/ui/SettingsMenu";
import { useSettings } from "@/components/ui/useSettings";

export const Route = createFileRoute("/")({ component: Home });
type StageComponent = typeof import("@/game/CubeStage").CubeStage;

const INITIAL_LIGHTING: LightingSettings = {
  ambient: 0,
  hemisphere: 0,
  camera: 0,
  fill: 0,
  rim: 0,
  shadows: 0,
};

const INITIAL_STICKERS: StickerSettings = {
  roughness: 0,
  metalness: 0,
  clearcoat: 0,
  clearcoatRoughness: 0,
  envMapIntensity: 0,
};

function Home() {
  const [phase, setPhase] = useState<Phase>("ready");
  const [hint, setHint] = useState(true);
  const [caseRemoved, setCaseRemoved] = useState(false);
  const [Stage, setStage] = useState<StageComponent | null>(null);
  const [lighting, setLighting] = useState<LightingSettings>(INITIAL_LIGHTING);
  const [stickers, setStickers] = useState<StickerSettings>(INITIAL_STICKERS);
  const api = useRef<CubeApi | null>(null);
  const pendingStart = useRef(false);
  const pendingReplay = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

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
    current.setLightingSettings(lighting);
    current.setStickerSettings(stickers);
    if (settings.theme === "custom") current.setCustomColors(settings.customColors);
    else current.setTheme(settings.theme);
  }, [settings.cameraSensitivity, settings.moveSensitivity, settings.sfxEnabled,
      settings.reducedMotion, settings.hapticsEnabled, settings.theme, settings.customColors, lighting, stickers]);

  const handleSettingsChange = (patch: Partial<typeof settings>) => {
    if (patch.saveProgress === false) updateSettings({ ...patch, savedGame: null });
    else updateSettings(patch);
  };
  const handleSaveState = (state: any) => {
    if (settings.saveProgress) updateSetting("savedGame", state);
  };

  const handleMix = () => {
    if (!caseRemoved || phaseRef.current === "scrambling" || phaseRef.current === "playing") return;
    if (phaseRef.current === "ready") {
      if (api.current) api.current.start();
      else pendingStart.current = true;
    } else if (phaseRef.current === "won") {
      if (api.current) api.current.replay();
      else pendingReplay.current = true;
    }
  };

  return (
    <main className="arena">
      <div className="stage">
        {Stage && isLoaded ? <Stage
          settings={settings}
          lighting={lighting}
          stickers={stickers}
          onSaveState={handleSaveState}
          onCaseStateChange={state => updateSetting("savedBox", state)}
          onCaseVisibilityChange={setCaseRemoved}
          onPhase={setPhase}
          onFirstMove={() => setHint(false)}
          onApi={next => {
            api.current = next;
            next.setSensitivity(settings.cameraSensitivity);
            next.setMoveSensitivity(settings.moveSensitivity);
            next.setSfxEnabled(settings.sfxEnabled);
            next.setReducedMotion(settings.reducedMotion);
            next.setHaptics(settings.hapticsEnabled);
            next.setLightingSettings(lighting);
            next.setStickerSettings(stickers);
            if (settings.theme === "custom") next.setCustomColors(settings.customColors);
            else next.setTheme(settings.theme);
            if (pendingStart.current) { pendingStart.current = false; next.start(); }
            else if (pendingReplay.current) { pendingReplay.current = false; next.replay(); }
          }}
        /> : null}
      </div>
      <div className="vignette" />
      <SettingsMenu
        settings={settings}
        lighting={lighting}
        onChange={handleSettingsChange}
        onLightingChange={setLighting}
        stickers={stickers}
        onStickerChange={setStickers}
        onClear={clearAllData}
      />
      <header className="hud">
        <div className="brand"><p className="wordmark">ZUN CUBE</p><p className="kicker">SIMULATOR 3×3</p></div>
        <div className="hud-copy">
          {phase === "ready" && caseRemoved ? <button className="mix-button" type="button" onClick={handleMix}>Comenzar mezcla</button> : null}
          {phase === "scrambling" ? <p className="status">Mezclando el cubo...</p> : null}
          {phase === "playing" ? <p className="status">{hint
            ? "Desliza una pieza para girarla. Arrastra el vacío para mover la cámara. Pellizca para acercar."
            : "Arma las seis caras"}</p> : null}
          {phase === "won" ? <><p className="prompt" style={{ color: "var(--color-primary)", fontWeight: 600 }}>¡Cubo resuelto!</p>
            {caseRemoved ? <button className="mix-button" type="button" onClick={handleMix}>Comenzar mezcla</button> : null}</> : null}
        </div>
      </header>
    </main>
  );
}
