import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { NoToneMapping, PCFSoftShadowMap, type PerspectiveCamera as ThreeCamera } from "three";
import { CubeEngine, type CubeApi, type Phase } from "./engine";
import type { GameSettings } from "@/components/ui/useSettings";

type Props = {
  onPhase: (phase: Phase) => void;
  onFirstMove: () => void;
  onValidStartMove: () => void;
  onSolverSequence: (moves: string[] | null, currentIndex: number) => void;
  onApi: (api: CubeApi) => void;
  settings: GameSettings;
  onSaveState: (state: any) => void;
  onReady: () => void;
};

function Scene(props: Props) {
  const { gl, camera, scene, size, invalidate } = useThree();
  const propsRef = useRef(props);
  propsRef.current = props;
  const engineRef = useRef<CubeEngine | null>(null);
  const readyRafRef = useRef<number | null>(null);
  const readyNotifiedRef = useRef(false);

  useEffect(() => {
    const engine = new CubeEngine({
      scene,
      camera: camera as ThreeCamera,
      dom: gl.domElement,
      hooks: {
        onPhase: (phase) => propsRef.current.onPhase(phase),
        onFirstMove: () => propsRef.current.onFirstMove(),
        onValidStartMove: () => propsRef.current.onValidStartMove(),
        onSolverSequence: (moves, currentIndex) => propsRef.current.onSolverSequence(moves, currentIndex),
      },
    });
    engineRef.current = engine;
    engine.onNeedsRender = () => invalidate();
    const initialSettings = propsRef.current.settings;
    engine.initSettings({
      cameraSensitivity: initialSettings.cameraSensitivity,
      moveSensitivity: initialSettings.moveSensitivity,
      sfxEnabled: initialSettings.sfxEnabled,
      reducedMotion: initialSettings.reducedMotion,
      hapticsEnabled: initialSettings.hapticsEnabled,
    });
    engine.onStateChange = () => propsRef.current.onSaveState(engine.getSaveState());
    if (initialSettings.savedGame) engine.loadSaveState(initialSettings.savedGame);

    propsRef.current.onApi({
      start: () => {
        engine.start();
        invalidate();
      },
      replay: () => {
        engine.replay();
        invalidate();
      },
      setSensitivity: (value) => engine.setSensitivity(value),
      setMoveSensitivity: (value) => engine.setMoveSensitivity(value),
      setSfxEnabled: (enabled) => engine.setSfxEnabled(enabled),
      setReducedMotion: (enabled) => engine.setReducedMotion(enabled),
      setHaptics: (enabled) => engine.setHaptics(enabled),
      solve: () => {
        invalidate();
        return engine.solve();
      },
    });

    const element = gl.domElement;
    const keydown = (event: KeyboardEvent) => {
      if (engine.onKeyDown(event)) invalidate();
    };
    const down = (event: PointerEvent) => {
      engine.onPointerDown(event);
      invalidate();
    };
    const move = (event: PointerEvent) => {
      engine.onPointerMove(event);
      if (engine.isActive()) invalidate();
    };
    const up = (event: PointerEvent) => {
      engine.onPointerUp(event);
      invalidate();
    };
    const cancel = (event: PointerEvent) => {
      engine.onPointerCancel(event);
      invalidate();
    };
    const preventMenu = (event: Event) => event.preventDefault();
    const preventTouchScroll = (event: TouchEvent) => event.preventDefault();
    window.addEventListener("keydown", keydown);
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    element.addEventListener("contextmenu", preventMenu);
    element.addEventListener("touchmove", preventTouchScroll, { passive: false });
    invalidate();

    return () => {
      window.removeEventListener("keydown", keydown);
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      element.removeEventListener("contextmenu", preventMenu);
      element.removeEventListener("touchmove", preventTouchScroll);
      if (readyRafRef.current !== null) cancelAnimationFrame(readyRafRef.current);
      readyRafRef.current = null;
      engine.onNeedsRender = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [gl, camera, scene, invalidate]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setViewport(size.width, size.height);
    invalidate();
  }, [size.width, size.height, invalidate]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSensitivity(props.settings.cameraSensitivity);
    engine.setMoveSensitivity(props.settings.moveSensitivity);
    engine.setSfxEnabled(props.settings.sfxEnabled);
    engine.setReducedMotion(props.settings.reducedMotion);
    engine.setHaptics(props.settings.hapticsEnabled);
  }, [
    props.settings.cameraSensitivity,
    props.settings.moveSensitivity,
    props.settings.sfxEnabled,
    props.settings.reducedMotion,
    props.settings.hapticsEnabled,
  ]);

  useFrame((_, dt) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.tick(dt);
    if (engine.isActive()) invalidate();
    // El overlay se retira después de que al menos un frame del cubo ya se dibujó.
    if (!readyNotifiedRef.current && readyRafRef.current === null) {
      readyRafRef.current = requestAnimationFrame(() => {
        readyRafRef.current = null;
        if (engineRef.current && !readyNotifiedRef.current) {
          readyNotifiedRef.current = true;
          propsRef.current.onReady();
        }
      });
    }
  });
  return null;
}

export function CubeStage(props: Props) {
  return (
    <Canvas
      frameloop="demand"
      shadows
      dpr={[1, 2]}
      camera={{ fov: 48, near: 0.1, far: 100, position: [0, 0.25, 9.4] }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: NoToneMapping,
        powerPreference: "high-performance",
      }}
      onCreated={({ gl }) => {
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = PCFSoftShadowMap;
        gl.shadowMap.autoUpdate = true;
        gl.transmissionResolutionScale = 0.5;
        gl.setClearColor(0x000000, 0);
      }}
    >
      <Scene {...props} />
    </Canvas>
  );
}

export type { CubeApi, Phase };
