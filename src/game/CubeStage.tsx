import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { NoToneMapping, ACESFilmicToneMapping, type PerspectiveCamera as ThreeCamera } from "three";
import { CubeEngine, type CubeApi, type LightingSettings, type StickerSettings, type Phase } from "./engine";
import type { GameSettings } from "@/components/ui/useSettings";

type Props = {
  onPhase: (phase: Phase) => void;
  onFirstMove: () => void;
  onApi: (api: CubeApi) => void;
  settings: GameSettings;
  lighting: LightingSettings;
  stickers: StickerSettings;
  onSaveState: (state: any) => void;
  onCaseStateChange: (state: { removed: boolean; lidOpen: boolean }) => void;
  onCaseVisibilityChange: (removed: boolean) => void;
};

function Scene(props: Props) {
  const { gl, camera, scene, size } = useThree();
  const propsRef = useRef(props);
  propsRef.current = props;
  const engineRef = useRef<CubeEngine | null>(null);

  useEffect(() => {
    const engine = new CubeEngine({
      scene,
      camera: camera as ThreeCamera,
      dom: gl.domElement,
      hooks: {
        onPhase: (phase) => propsRef.current.onPhase(phase),
        onFirstMove: () => propsRef.current.onFirstMove(),
      },
    });
    engineRef.current = engine;
    const initialSettings = propsRef.current.settings;
    engine.initSettings({
      cameraSensitivity: initialSettings.cameraSensitivity,
      moveSensitivity: initialSettings.moveSensitivity,
      sfxEnabled: initialSettings.sfxEnabled,
      reducedMotion: initialSettings.reducedMotion,
      hapticsEnabled: initialSettings.hapticsEnabled,
      theme: initialSettings.theme,
      customColors: initialSettings.customColors,
    });
    engine.setLightingSettings(propsRef.current.lighting);
    engine.setStickerSettings(propsRef.current.stickers);
    engine.onStateChange = () => propsRef.current.onSaveState(engine.getSaveState());
    engine.onCaseStateChange = (state) => propsRef.current.onCaseStateChange(state);
    engine.onCaseVisibilityChange = (removed) => propsRef.current.onCaseVisibilityChange(removed);
    engine.setCaseState(initialSettings.savedBox);
    if (initialSettings.savedGame) engine.loadSaveState(initialSettings.savedGame);

    propsRef.current.onApi({
      start: () => engine.start(),
      replay: () => engine.replay(),
      setSensitivity: (value) => engine.setSensitivity(value),
      setMoveSensitivity: (value) => engine.setMoveSensitivity(value),
      setSfxEnabled: (enabled) => engine.setSfxEnabled(enabled),
      setReducedMotion: (enabled) => engine.setReducedMotion(enabled),
      setTheme: (theme) => engine.setTheme(theme),
      setCustomColors: (colors) => engine.setCustomColors(colors),
      setHaptics: (enabled) => engine.setHaptics(enabled),
      setLightingSettings: (settings) => engine.setLightingSettings(settings),
      setStickerSettings: (settings) => engine.setStickerSettings(settings),
    });

    const element = gl.domElement;
    const keydown = (event: KeyboardEvent) => engine.onKeyDown(event);
    const down = (event: PointerEvent) => engine.onPointerDown(event);
    const move = (event: PointerEvent) => engine.onPointerMove(event);
    const up = (event: PointerEvent) => engine.onPointerUp(event);
    const cancel = (event: PointerEvent) => engine.onPointerCancel(event);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      engine.onWheel(event);
    };
    const preventMenu = (event: Event) => event.preventDefault();
    const preventTouchScroll = (event: TouchEvent) => event.preventDefault();
    window.addEventListener("keydown", keydown);
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("contextmenu", preventMenu);
    element.addEventListener("touchmove", preventTouchScroll, { passive: false });

    return () => {
      window.removeEventListener("keydown", keydown);
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("contextmenu", preventMenu);
      element.removeEventListener("touchmove", preventTouchScroll);
      engine.dispose();
      engineRef.current = null;
    };
  }, [gl, camera, scene]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSensitivity(props.settings.cameraSensitivity);
    engine.setMoveSensitivity(props.settings.moveSensitivity);
    engine.setSfxEnabled(props.settings.sfxEnabled);
    engine.setReducedMotion(props.settings.reducedMotion);
    engine.setHaptics(props.settings.hapticsEnabled);
    engine.setLightingSettings(props.lighting);
    engine.setStickerSettings(props.stickers);
    if (props.settings.theme === "custom") engine.setCustomColors(props.settings.customColors);
    else engine.setTheme(props.settings.theme);
  }, [
    props.settings.cameraSensitivity,
    props.settings.moveSensitivity,
    props.settings.sfxEnabled,
    props.settings.reducedMotion,
    props.settings.hapticsEnabled,
    props.settings.theme,
    props.settings.customColors,
    props.lighting,
    props.stickers,
  ]);

  useFrame((_, dt) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setViewport(size.width, size.height);
    engine.tick(dt);
  });
  return null;
}

export function CubeStage(props: Props) {
  return (
    <Canvas
      shadows
      dpr={[1, 3]}
      camera={{ fov: 32, near: 1, far: 100, position: [4, 3.2, 10] }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: props.settings.theme === "neon" ? ACESFilmicToneMapping : NoToneMapping,
        powerPreference: "high-performance",
      }}
      onCreated={({ gl }) => {
        gl.transmissionResolutionScale = 0.5;
        gl.setClearColor(0x000000, 0);
      }}
    >
      <Scene {...props} />
    </Canvas>
  );
}

export type { CubeApi, LightingSettings, StickerSettings, Phase };
