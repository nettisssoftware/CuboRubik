import { useEffect, useRef, useState } from "react";
import { isValidSavedGame, type SavedGameState } from "@/game/cube-math";

export type SavedGame = SavedGameState;
export type AppearanceTheme = "light" | "dark" | "system" | "custom";
export type GameSettings = {
  sfxEnabled: boolean; reducedMotion: boolean; cameraSensitivity: number;
  moveSensitivity: number; saveProgress: boolean; hapticsEnabled: boolean;
  savedGame: SavedGame | null;
  appearance: AppearanceTheme;
};
export const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true, reducedMotion: false, cameraSensitivity: 0.0052,
  moveSensitivity: 1, saveProgress: true, hapticsEnabled: true, savedGame: null,
  appearance: "light",
};
function readSettings(): GameSettings {
  try {
    const raw = localStorage.getItem("zun_cube_settings");
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const saveProgress = typeof parsed.saveProgress === "boolean" ? parsed.saveProgress : true;
    return {
      sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      reducedMotion: typeof parsed.reducedMotion === "boolean" ? parsed.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
      cameraSensitivity: typeof parsed.cameraSensitivity === "number" ? Math.min(0.01, Math.max(0.001, parsed.cameraSensitivity)) : DEFAULT_SETTINGS.cameraSensitivity,
      moveSensitivity: typeof parsed.moveSensitivity === "number" ? Math.min(2, Math.max(0.5, parsed.moveSensitivity)) : DEFAULT_SETTINGS.moveSensitivity,
      saveProgress, hapticsEnabled: typeof parsed.hapticsEnabled === "boolean" ? parsed.hapticsEnabled : DEFAULT_SETTINGS.hapticsEnabled,
      savedGame: saveProgress && isValidSavedGame(parsed.savedGame) ? parsed.savedGame : null,
      appearance: parsed.appearance === "dark" || parsed.appearance === "system" || parsed.appearance === "custom" || parsed.appearance === "light" ? parsed.appearance : DEFAULT_SETTINGS.appearance,
    };
  } catch { return DEFAULT_SETTINGS; }
}
export function useSettings() {
  const [settings, setSettings] = useState<GameSettings>(readSettings);
  const [isLoaded, setIsLoaded] = useState(false);
  const shouldPersist = useRef((() => { try { return localStorage.getItem("zun_cube_settings") !== null; } catch { return false; } })());
  useEffect(() => {
    if (shouldPersist.current) {
      try { localStorage.setItem("zun_cube_settings", JSON.stringify({ ...settings, savedGame: settings.saveProgress ? settings.savedGame : null })); }
      catch (error) { console.warn("No se pudieron guardar los ajustes localmente.", error); }
    }
    setIsLoaded(true);
  }, [settings]);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const applyAppearance = () => {
      const preference = settings.appearance;
      const effective = preference === "system" ? (media?.matches ? "dark" : "light") : preference === "custom" ? "custom" : preference;
      document.documentElement.dataset.theme = effective;
      const themeColor = effective === "dark" ? "#101116" : effective === "custom" ? "#fbf7eb" : "#ffffff";
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", themeColor);
    };
    applyAppearance();
    if (settings.appearance !== "system" || !media) return;
    media.addEventListener("change", applyAppearance);
    return () => media.removeEventListener("change", applyAppearance);
  }, [settings.appearance]);

  const updateSettings = (patch: Partial<GameSettings>) => { shouldPersist.current = true; setSettings(previous => ({ ...previous, ...patch })); };
  const updateSetting = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => updateSettings({ [key]: value } as Pick<GameSettings, K>);
  const clearAllData = () => { try { localStorage.removeItem("zun_cube_settings"); } catch (error) { console.warn("No se pudieron borrar los datos locales.", error); } };
  return { settings, updateSetting, updateSettings, clearAllData, isLoaded };
}
