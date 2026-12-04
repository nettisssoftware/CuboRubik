[stdout cut: the last 4000 of 47163 bytes]
(meshPart.material.map) return; // Proteger logo

                if (meshPart.material instanceof MeshPhysicalMaterial) {
                  meshPart.material.color.set(newHex);
                  if (theme !== "classic") {
                    meshPart.material.emissive.set(newHex);
                    meshPart.material.emissiveIntensity = 0.15;
                  } else {
                    meshPart.material.emissive.set(0x000000);
                  }
                }
              }
            }
          });
        }
      });
    }
  }

  public setCustomColors(colors: Record<string, string>) {
    if (!hasDistinctFaceColors(colors)) {
      console.warn(
        "Paleta personalizada rechazada: cada cara necesita un ID y un HEX válido y visualmente distinto.",
      );
      return;
    }

    this.currentTheme = "custom";
    this.currentCustomColors = colors;
    this.applyCustomColors(colors);
  }

  public setTheme(theme: "classic" | "neon" | "halloween" | "pastel") {
    this.currentTheme = theme;
    this.currentCustomColors = null;
    this.applyTheme(theme);
  }

  public getSaveState() {
    if (this.phase !== "playing" && this.phase !== "won") return null;
    return {
      history: this.history,
      phase: this.phase,
    };
  }

  public loadSaveState(state: unknown) {
    if (!isValidSavedGame(state)) return;

    const history = state.history.map((move) => ({ ...move }));
    for (const move of history) {
      applyQuarters(this.pieces, move.axis, move.layer, move.quarters);
    }

    this.history = history;
    this.phase = state.phase;

    this.syncAll();
    this.hooks.onPhase(this.phase);

    if (this.phase === "won") {
      this.lookY = -1.15;
    }
  }

  // NUEVO: Método para inicializar todos los ajustes de golpe
  public initSettings(settings: {
    cameraSensitivity: number;
    moveSensitivity: number;
    sfxEnabled: boolean;
    reducedMotion: boolean;
    hapticsEnabled: boolean;
    theme: string;
    customColors?: Record<string, string>;
  }) {
    this.setSensitivity(settings.cameraSensitivity);
    this.setMoveSensitivity(settings.moveSensitivity);
    this.setSfxEnabled(settings.sfxEnabled);
    this.setReducedMotion(settings.reducedMotion);
    this.setHaptics(settings.hapticsEnabled);

    if (settings.theme === "custom" && settings.customColors) {
      this.setCustomColors(settings.customColors);
    } else {
      this.setTheme(settings.theme as any);
    }
  }
}

function pieceFromHit(hit: Intersection, pieces: Piece[]): Piece | null {
  let obj: Object3D | null = hit.object;

  while (obj) {
    if (obj.userData.isCubie === true && typeof obj.userData.cubieId === "number") {
      return pieces[obj.userData.cubieId as number] ?? null;
    }
    obj = obj.parent;
  }

  return null;
}

function dominant(n: Vector3): Axis {
  const ax = Math.abs(n.x);
  const ay = Math.abs(n.y);
  const az = Math.abs(n.z);

  if (ax > ay && ax > az) return 0;
  if (ay > az) return 1;

  return 2;
}

function quatFromOri(ori: Cubie["ori"], q: Quaternion, x: Vector3, y: Vector3, z: Vector3) {
  x.set(ori[0][0], ori[0][1], ori[0][2]);
  y.set(ori[1][0], ori[1][1], ori[1][2]);
  z.set(ori[2][0], ori[2][1], ori[2][2]);

  basisM.makeBasis(x, y, z);
  q.setFromRotationMatrix(basisM);
}

const basisM = new Matrix4();

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function snapQuarters(angle: number, vel: number): number {
  const q = Math.PI / 2;
  let guess = angle;

  if (Math.abs(vel) > 2.4) {
    guess += Math.sign(vel) * q * 0.42;
  }

  let steps = Math.round(guess / q);
  steps = clamp(steps, -2, 2);

  if (Math.abs(angle) < 0.2 && Math.abs(vel) < 2.4) {
    steps = 0;
  }

  return steps;
}

declare global {
  interface Window {
    __cubix?: {
      phase: () => string;
      solved: () => boolean;
      turns: () => number;
      solveAsPlayer: () => void;
    };
  }
}