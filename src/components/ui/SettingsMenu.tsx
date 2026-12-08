import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { GameSettings } from "@/components/ui/useSettings";
import "@/components/ui/SettingsMenu.css";

type Props = { settings: GameSettings; onChange: (patch: Partial<GameSettings>) => void; onClear: () => void; };

export function SettingsMenu({ settings, onChange, onClear }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const handleChange = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) =>
    onChange({ [key]: value } as Pick<GameSettings, K>);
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

              <p className="section-title">Animación</p>
              <div className="settings-group"><div className="setting-row">
                <span>Reducir animaciones</span><label className="switch">
                  <input type="checkbox" checked={settings.reducedMotion} onChange={event => handleChange("reducedMotion", event.target.checked)} />
                  <span className="slider round"></span></label></div></div>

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
