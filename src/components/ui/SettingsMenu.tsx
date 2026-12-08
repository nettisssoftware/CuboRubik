import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { FaceColor, GameSettings } from "@/components/ui/useSettings";
import type { LightingSettings, StickerSettings } from "@/game/engine";
import "@/components/ui/SettingsMenu.css";

type Props = {
  settings: GameSettings;
  lighting: LightingSettings;
  stickers: StickerSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onLightingChange: (settings: LightingSettings) => void;
  onStickerChange: (settings: StickerSettings) => void;
  onClear: () => void;
};

const THEMES = [
  { id: "classic", name: "Clásico", colors: ["#cd0009", "#0057d9", "#e2b800"] },
  { id: "neon", name: "Neón", colors: ["#ff003c", "#00b3ff", "#00ff41"] },
  { id: "pastel", name: "Pastel", colors: ["#ff5353", "#74d1ff", "#ffe05e"] },
  { id: "halloween", name: "Halloween", colors: ["#ff3300", "#0053cc", "#00cc44"] },
] as const;
const FACE_LABELS: Record<keyof FaceColor, string> = {
  W: "Blanco",
  Y: "Amarillo",
  R: "Rojo",
  O: "Naranja",
  G: "Verde",
  B: "Azul",
};

const THEME_PALETTES: Record<"classic" | "neon" | "pastel" | "halloween", FaceColor> = {
  classic: {
    R: "#cd0009",
    O: "#bc4e00",
    W: "#ffffff",
    Y: "#e2b800",
    G: "#009b48",
    B: "#0057d9",
  },
  neon: {
    R: "#ff003c",
    O: "#ff7b00",
    W: "#ffffff",
    Y: "#ffee00",
    G: "#00ff41",
    B: "#00b3ff",
  },
  pastel: {
    R: "#ff5353",
    O: "#ffa502",
    W: "#ffffff",
    Y: "#ffe05e",
    G: "#33ff87",
    B: "#74d1ff",
  },
  halloween: {
    R: "#ff3300",
    O: "#ff8c00",
    W: "#ffffff",
    Y: "#ffcc00",
    G: "#00cc44",
    B: "#0053cc",
  },
};

export function SettingsMenu({ settings, lighting, stickers, onChange, onLightingChange, onStickerChange, onClear }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const handleChange = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) =>
    onChange({ [key]: value } as Pick<GameSettings, K>);
  const handleColorChange = (face: keyof FaceColor, color: string) =>
    onChange({ customColors: { ...settings.customColors, [face]: color }, theme: "custom" });
  const handleLightingChange = (key: keyof LightingSettings, value: number) =>
    onLightingChange({ ...lighting, [key]: value });
  const handleStickerChange = (key: keyof StickerSettings, value: number) =>
    onStickerChange({ ...stickers, [key]: value });
  const handleThemeChange = (theme: keyof typeof THEME_PALETTES) =>
    onChange({ theme, customColors: THEME_PALETTES[theme] });
  const handleClear = () => {
    if (
      !window.confirm(
        "¿Seguro que quieres borrar todo tu progreso y ajustes? Esta acción no se puede deshacer.",
      )
    )
      return;
    onClear();
    window.location.reload();
  };

  return (
    <>
      <button
        className="settings-menu-btn"
        onClick={() => setIsOpen(true)}
        aria-label="Abrir ajustes"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6h16M4 12h16M4 18h16"></path>
        </svg>
      </button>
      {isOpen && (
        <div className="settings-overlay" onClick={() => setIsOpen(false)}>
          <div className="settings-panel" onClick={(event) => event.stopPropagation()}>
            <div className="settings-header">
              <button
                className="back-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar ajustes"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <h2>Ajustes</h2>
              <div style={{ width: 32 }} />
            </div>
            <div className="settings-content">
              <p className="section-title">Audio</p>
              <div className="settings-group">
                <div className="setting-row">
                  <span>Efectos de sonido</span>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={settings.sfxEnabled}
                      onChange={(event) => handleChange("sfxEnabled", event.target.checked)}
                    />
                    <span className="slider round"></span>
                  </label>
                </div>
              </div>

              <p className="section-title">Aspecto visual y temas</p>
              <div className="settings-group">
                <div className="setting-row column">
                  <span className="row-label">Tema de colores</span>
                  <div className="theme-grid">
                    {THEMES.map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        className={`theme-btn ${settings.theme === theme.id ? "active" : ""}`}
                        aria-pressed={settings.theme === theme.id}
                        onClick={() => handleThemeChange(theme.id)}
                      >
                        <div className="theme-preview">
                          {theme.colors.map((color) => (
                            <span key={color} style={{ background: color }} />
                          ))}
                        </div>
                        <span className="theme-name">{theme.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="setting-row column">
                  <span className="row-label">Colores personalizados</span>
                  <div className="color-picker-grid">
                    {(Object.entries(settings.customColors) as [keyof FaceColor, string][]).map(
                      ([face, hex]) => (
                        <div key={face} className="color-cube-wrapper">
                          {face === "W" ? (
                            <div
                              className="color-cube locked"
                              style={{ background: hex }}
                              title="El centro blanco está protegido"
                            >
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#333"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                              </svg>
                            </div>
                          ) : (
                            <label
                              className="color-cube"
                              style={{ background: hex }}
                              title={FACE_LABELS[face]}
                            >
                              <input
                                type="color"
                                value={hex}
                                aria-label={`Color ${FACE_LABELS[face]}`}
                                onChange={(event) => handleColorChange(face, event.target.value)}
                              />
                            </label>
                          )}
                          <span className="color-label">{face}</span>
                        </div>
                      ),
                    )}
                  </div>
                  <p className="helper-text">
                    Los cambios se aplican al cubo inmediatamente. Al elegir un color personalizado
                    se activa el tema Personalizado.
                  </p>
                </div>
                <div className="setting-row">
                  <span>Reducir animaciones</span>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={settings.reducedMotion}
                      onChange={(event) => handleChange("reducedMotion", event.target.checked)}
                    />
                    <span className="slider round"></span>
                  </label>
                </div>
              </div>

              <p className="section-title">Ajustes de iluminación</p>
              <div className="settings-group">
                {([
                  ["ambient", "Luz ambiental"],
                  ["hemisphere", "Luz hemisférica"],
                  ["camera", "Luz principal (cámara)"],
                  ["fill", "Luz de relleno azul"],
                  ["rim", "Luz de contorno naranja"],
                  ["shadows", "Luz de sombras"],
                ] as const).map(([key, label]) => (
                  <div className="setting-row column" key={key}>
                    <div className="row-header">
                      <span className="row-label">{label}</span>
                      <span className="value-badge">{lighting[key].toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={lighting[key]}
                      aria-label={label}
                      onChange={(event) => handleLightingChange(key, Number(event.target.value))}
                      className="slider-range"
                    />
                  </div>
                ))}
                <p className="helper-text lighting-experiment-note">
                  Controles experimentales: los cambios se aplican inmediatamente y se restablecen al recargar la página.
                </p>
              </div>

              <p className="section-title">Ajustes de piezas</p>
              <div className="settings-group">
                {([
                  ["roughness", "Rugosidad (roughness)"],
                  ["metalness", "Metallicidad (metalness)"],
                  ["clearcoat", "Capa de barniz (clearcoat)"],
                  ["clearcoatRoughness", "Rugosidad del barniz"],
                  ["envMapIntensity", "Intensidad del mapa ambiental"],
                ] as const).map(([key, label]) => (
                  <div className="setting-row column" key={key}>
                    <div className="row-header">
                      <span className="row-label">{label}</span>
                      <span className="value-badge">{stickers[key].toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={stickers[key]}
                      aria-label={label}
                      onChange={(event) => handleStickerChange(key, Number(event.target.value))}
                      className="slider-range"
                    />
                  </div>
                ))}
                <p className="helper-text lighting-experiment-note">
                  Controles experimentales: los cambios se aplican inmediatamente y se restablecen al recargar la página.
                </p>
              </div>

              <p className="section-title">Interacción y control</p>
              <div className="settings-group">
                <div className="setting-row column">
                  <div className="row-header">
                    <span className="row-label">Sensibilidad de la cámara</span>
                    <span className="value-badge">
                      {(settings.cameraSensitivity * 1000).toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.001"
                    max="0.01"
                    step="0.0005"
                    value={settings.cameraSensitivity}
                    aria-label="Sensibilidad de la cámara"
                    onChange={(event) =>
                      handleChange("cameraSensitivity", Number(event.target.value))
                    }
                    className="slider-range"
                  />
                  <p className="helper-text">
                    Controla la velocidad de giro de la cámara al arrastrar o usar el gesto de
                    pellizco.
                  </p>
                </div>
                <div className="setting-row column">
                  <div className="row-header">
                    <span className="row-label">Sensibilidad de giros</span>
                    <span className="value-badge">
                      {Math.round(settings.moveSensitivity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.1"
                    value={settings.moveSensitivity}
                    aria-label="Sensibilidad de griros"
                    onChange={(event) =>
                      handleChange("moveSensitivity", Number(event.target.value))
                    }
                    className="slider-range"
                  />
                  <p className="helper-text">
                    Ajusta cuánto recorrido del dedo o del ratón se necesita para girar una capa del
                    cubo.
                  </p>
                </div>
                <div className="setting-row">
                  <span>Vibración háptica</span>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={settings.hapticsEnabled}
                      onChange={(event) => handleChange("hapticsEnabled", event.target.checked)}
                    />
                    <span className="slider round"></span>
                  </label>
                </div>
              </div>

              <p className="section-title">Datos y Avisos legales</p>
              <div className="settings-group">
                <div className="setting-row">
                  <span>Guardar progreso en local</span>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={settings.saveProgress}
                      onChange={(event) =>
                        onChange({
                          saveProgress: event.target.checked,
                          ...(event.target.checked ? {} : { savedGame: null }),
                        })
                      }
                    />
                    <span className="slider round"></span>
                  </label>
                </div>
                <div className="setting-row">
                  <button className="danger-text-btn" type="button" onClick={handleClear}>
                    Borrar progreso guardado en local
                  </button>
                </div>
                <div className="setting-row">
                  <Link className="legal-settings-link" to="/privacidad">
                    Política de Privacidad <span aria-hidden="true">›</span>
                  </Link>
                </div>
                <div className="setting-row">
                  <Link className="legal-settings-link" to="/terminos">
                    Términos y Condiciones <span aria-hidden="true">›</span>
                  </Link>
                </div>
                <div className="setting-row">
                  <Link className="legal-settings-link" to="/contacto">
                    Contacto <span aria-hidden="true">›</span>
                  </Link>
                </div>
              </div>
            </div>
            <footer className="settings-brand-footer">
              <span className="settings-brand-symbol" aria-label="尊">
                尊
              </span>
              <span className="settings-brand-name">ZUN CUBE (Beta) </span>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
