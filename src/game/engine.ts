import {
  AmbientLight,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  Texture,
  CanvasTexture,
  type Intersection,
} from "three";
import {
  applyQuarters,
  applyWholeRotation,
  createSolved,
  faceColor,
  isSolved,
  makeScramble,
  rotateAround,
  isValidSavedGame,
  type Axis,
  type Cubie,
  type Dir,
  type Layer,
  type Move,
  type MoveHistoryEntry,
  type Vec3,
} from "./cube-math";
import { createGanGeometries, ganRoll } from "./gan-skin";
import {
  createMagneticBoreGeometry,
  createMagnetGeometry,
  EDGE_BORE_LENGTH,
  EDGE_MAGNET_LENGTH,
  CORNER_CAVITY_DEPTH,
  CORNER_MAGNET_LENGTH,
  getCornerMagnetPlacement,
  getEdgeMagnetPlacement,
  toFaceLocal,
} from "./imanes";
import { createNucleoCore } from "./nucleo-cube";
import { FACE_HEX_GLOW } from "./palette";
import { createEscenario } from "./escenario";

export type Phase = "ready" | "scrambling" | "playing" | "won";

export type CameraControl = "up" | "down" | "left" | "right" | "zoom-in" | "zoom-out";

export type CubeApi = {
  start: () => void;
  setCameraControl: (control: CameraControl | null) => void;
  replay: () => void;
  setSensitivity: (val: number) => void;
  setMoveSensitivity: (val: number) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setHaptics: (enabled: boolean) => void;
};

type Hooks = {
  onPhase: (phase: Phase) => void;
  onFirstMove: () => void;
  onValidStartMove: () => void;
};

type Piece = Cubie & { mesh: Group };

type Basis = { piece: Piece; pos: Vec3; quat: Quaternion };

type Anim = {
  axis: Axis;
  layer: Layer | null;
  from: number;
  to: number;
  elapsed: number;
  dur: number;
  quarters: number;
  bases: Basis[];
  user: boolean;
  sound: boolean;
};

const SPACING = 1.03;
const AXIS_VEC = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

const TURN_MS = 0.18;
const SCRAMBLE_MS = 0.092;

class Sfx {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private disposed = false;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  unlock() {
    if (!this.enabled || this.disposed) return;
    try {
      const AC =
        window.AudioContext ||
        (
          window as unknown as {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;

      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      /* autoplay policies vary; the puzzle still works silent */
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
    if (!this.ctx) return;

    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(amp);
    amp.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  turn(soft: boolean) {
    if (!this.enabled) return;
    this.unlock();
    this.tone(soft ? 160 : 196, 0.05, "triangle", soft ? 0.018 : 0.045);
    this.tone(soft ? 340 : 480, 0.03, "square", soft ? 0.006 : 0.012);
  }

  win() {
    if (!this.enabled) return;
    this.unlock();
    [523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.2, "triangle", 0.045, i * 0.08));
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    const context = this.ctx;
    this.ctx = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
  }
}

export class CubeEngine {
  readonly cubeRoot = new Group();

  private readonly pieces: Piece[];
  private readonly camera: PerspectiveCamera;
  private cameraLight: DirectionalLight | null = null;
  private readonly dom: HTMLElement;
  private readonly hooks: Hooks;

  private readonly raycaster = new Raycaster();
  private readonly sfx = new Sfx();
  private readonly owned: Object3D[] = [];
  private readonly geos: { dispose: () => void }[] = [];
  private readonly mats: { dispose: () => void }[] = [];

  private readonly ndc = new Vector2();
  private readonly grab = new Vector3();
  private readonly tmpA = new Vector3();
  private readonly tmpB = new Vector3();
  private readonly tmpC = new Vector3();
  private readonly tmpN = new Vector3();
  private readonly tmpQ = new Quaternion();
  private readonly tmpQ2 = new Quaternion();
  private readonly screen = new Vector2();
  public onStateChange: (() => void) | null = null;

  phase: Phase = "ready";

  private queue: Move[] = [];
  private anim: Anim | null = null;

  // Textura del logo y recurso de imagen asíncrono.
  private readonly logoTexture: Texture;
  private logoImage: HTMLImageElement | null = null;
  private disposed = false;

  private history: MoveHistoryEntry[] = [];

  private retries = 0;
  private announcedMove = false;
  private announcedValidMove = false;

  private readonly theta = 0;
  private sens = 0.0052;
  private moveSens = 1;
  private readonly phi = 1.02;
  private cameraInitialized = false;
  private cameraControl: CameraControl | null = null;

  private vTheta = 0;
  private vPhi = 0;

  private time = 0;

  private pointers = new Map<number, { x: number; y: number; travel: number }>();

  private mode: "none" | "pending" | "slice" | "orbit" | "pinch" = "none";

  private downX = 0;
  private downY = 0;
  private downAt = 0;
  private orbiting = false;
  private slice: {
    axis: Axis;
    layer: Layer;
    bases: Basis[];
    angle: number;
    vel: number;
    lastAngle: number;
    lastT: number;
  } | null = null;

  private pendingPiece: Piece | null = null;

  private pinch: {
    midX: number;
    midY: number;
  } | null = null;

  private reduced: boolean;
  private systemReducedMotion = false;
  private hapticsEnabled = true;

  constructor(opts: { scene: Scene; camera: PerspectiveCamera; dom: HTMLElement; hooks: Hooks }) {
    this.camera = opts.camera;
    this.dom = opts.dom;
    this.hooks = opts.hooks;

    this.systemReducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.reduced = this.systemReducedMotion;

    // 1. CREACIÓN DEL CANVAS Y TEXTURA BLANCA BASE
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;

    // Fondo blanco inmediato para que la pieza nunca sea invisible
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 512, 512);

    this.logoTexture = new CanvasTexture(canvas);

    // Normalizar las coordenadas UV de la pieza central.
    // La geometría tiene un tamaño de 0.94 × 0.94.
    this.logoTexture.repeat.set(1 / 0.94, 1 / 0.94);
    this.logoTexture.offset.set(0.5, 0.5);

    this.logoTexture.needsUpdate = true;

    // 2. CARGA ASÍNCRONA DEL LOGO
    const img = new Image();
    this.logoImage = img;

    img.onload = () => {
      this.logoImage = null;
      img.onload = null;
      img.onerror = null;
      if (this.disposed) return;

      // El logo ocupará el 90 % de la superficie.
      const logoSize = 512 * 0.9;
      const offset = (512 - logoSize) / 2;

      // Dibujar el PNG centrado, conservando su transparencia.
      ctx.drawImage(img, offset, offset, logoSize, logoSize);

      // Actualizar la textura después de cargar la imagen.
      this.logoTexture.needsUpdate = true;
    };

    img.onerror = () => {
      this.logoImage = null;
      img.onload = null;
      img.onerror = null;
      if (!this.disposed) console.error("No se pudo cargar /zun-logo.png");
    };

    img.src = "/zun-logo.png";

    this.pieces = this.buildPieces();

    const escenario = createEscenario();
    opts.scene.add(escenario.group);
    this.owned.push(escenario.group);
    this.geos.push(...escenario.geometries);
    this.mats.push(...escenario.materials, ...escenario.textures);

    this.buildLights(opts.scene);
    opts.scene.add(this.cubeRoot);
    this.owned.push(this.cubeRoot);

    this.syncAll();
    this.hooks.onPhase(this.phase);
    this.publishDebug();
  }

  setViewport(w: number, h: number) {
    if (this.cameraInitialized || w < 2 || h < 2) return;

    const fov = (this.camera.fov * Math.PI) / 180;
    const aspect = w / h;
    const bound = 2.95;
    const fill = 0.82;

    const tanV = Math.tan(fov / 2);
    const tanH = tanV * aspect;

    const distV = bound / (tanV * fill);
    const distH = bound / (tanH * fill);
    const radius = Math.max(distV, distH);
    const sinPhi = Math.sin(this.phi);

    this.camera.position.set(
      radius * sinPhi * Math.sin(this.theta),
      radius * Math.cos(this.phi),
      radius * sinPhi * Math.cos(this.theta),
    );

    this.camera.up.set(
      -Math.cos(this.phi) * Math.sin(this.theta),
      Math.sin(this.phi),
      -Math.cos(this.phi) * Math.cos(this.theta),
    );
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld(true);
    this.cameraInitialized = true;
  }

  tick(dt: number) {
    const d = Math.min(dt, 0.05);

    this.time += d;
    this.updateCubeOrbit(d);
    this.updateCameraControl(d);
    this.updateMotion(d);

    const bob = this.phase === "ready" && !this.reduced ? Math.sin(this.time * 1.15) * 0.07 : 0;

    this.cubeRoot.position.y += (bob - this.cubeRoot.position.y) * (1 - Math.exp(-4 * d));
  }

  setCameraControl(control: CameraControl | null) {
    this.cameraControl = control;
  }

  private updateCameraControl(dt: number) {
    const control = this.cameraControl;
    if (!control || !this.cameraInitialized) return;

    const position = this.camera.position.clone();
    const speed = control.startsWith("zoom") ? 3.6 : 2.4;

    if (control === "left") position.x -= speed * dt;
    else if (control === "right") position.x += speed * dt;
    else if (control === "up") position.y += speed * dt;
    else if (control === "down") position.y -= speed * dt;
    else {
      const direction = position.clone().normalize();
      const amount = (control === "zoom-in" ? -1 : 1) * speed * dt;
      position.addScaledVector(direction, amount);
    }

    // Límites interiores: margen de seguridad respecto a paredes, piso y techo.
    position.x = clamp(position.x, -48.5, 48.5);
    position.y = clamp(position.y, -2.3, 92.0);
    position.z = clamp(position.z, -48.5, 48.5);

    // La cámara conserva una distancia mínima al volumen del cubo.
    const minDistance = 5.25;
    if (position.length() < minDistance) position.setLength(minDistance);

    this.camera.position.copy(position);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld(true);
  }

  start() {
    if (this.phase !== "ready") return;
    this.sfx.unlock();
    this.beginScramble();
  }

  replay() {
    if (this.phase !== "won") return;
    this.sfx.unlock();
    this.beginScramble();
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      this.phase === "scrambling" ||
      this.anim !== null ||
      this.queue.length > 0 ||
      this.slice !== null
    )
      return false;

    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.closest("input, textarea, select, button, [role='menu'], [role='dialog']"))
    )
      return false;

    let axis: Axis | null = null;
    let layer: Layer | null = null;
    let dir: Dir = 1;
    let wholeCube = false;

    if (e.key.startsWith("Arrow")) {
      wholeCube = true;
      if (e.shiftKey) {
        if (e.key === "ArrowRight") {
          axis = 2;
          dir = 1;
        } else if (e.key === "ArrowLeft") {
          axis = 2;
          dir = -1;
        }
      } else if (e.key === "ArrowUp") {
        axis = 0;
        dir = 1;
      } else if (e.key === "ArrowDown") {
        axis = 0;
        dir = -1;
      } else if (e.key === "ArrowRight") {
        axis = 1;
        dir = 1;
      } else if (e.key === "ArrowLeft") {
        axis = 1;
        dir = -1;
      }
    } else {
      const key = e.key.toUpperCase();
      const moves: Record<string, { axis: Axis; layer: Layer; dir: Dir }> = {
        R: { axis: 0, layer: 1, dir: 1 },
        L: { axis: 0, layer: -1, dir: -1 },
        U: { axis: 1, layer: 1, dir: -1 },
        D: { axis: 1, layer: -1, dir: 1 },
        F: { axis: 2, layer: 1, dir: -1 },
        B: { axis: 2, layer: -1, dir: 1 },
        M: { axis: 0, layer: 0, dir: -1 },
        E: { axis: 1, layer: 0, dir: 1 },
        S: { axis: 2, layer: 0, dir: -1 },
      };
      const move = moves[key];
      if (!move || this.phase !== "playing") return false;
      axis = move.axis;
      layer = move.layer;
      dir = move.dir;
      if (e.shiftKey) dir = (dir * -1) as Dir;
    }

    if (axis === null) return false;
    e.preventDefault();

    if (wholeCube) {
      this.animateWholeRotation(axis, dir);
    } else if (layer !== null) {
      this.enqueueQuarters(axis, layer, dir, true, true);
    }
    return true;
  }

  private animateWholeRotation(axis: Axis, dir: Dir) {
    if (this.anim || this.queue.length > 0 || this.slice) return;
    this.anim = {
      axis,
      layer: null,
      from: 0,
      to: (dir * Math.PI) / 2,
      elapsed: 0,
      dur: this.reduced ? 0.04 : TURN_MS,
      quarters: dir,
      bases: this.capture(axis, null),
      user: this.phase === "playing",
      sound: true,
    };
  }

  onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

    this.dom.setPointerCapture?.(e.pointerId);

    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      travel: 0,
    });

    this.vTheta = 0;
    this.vPhi = 0;
    if (this.pointers.size >= 2) {
      const touchesCube = [...this.pointers.values()].some(
        (point) => this.pick(point.x, point.y) !== null,
      );
      this.cancelSlice(false);
      this.mode = touchesCube ? "none" : "pinch";
      this.orbiting = !touchesCube;
      if (touchesCube) this.pinch = null;
      else this.capturePinch();
      return;
    }

    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downAt = performance.now();
    const hit = this.pick(e.clientX, e.clientY);

    if (e.button === 2 || e.button === 1) {
      this.mode = hit ? "none" : "orbit";
      this.orbiting = !hit;
      return;
    }

    if (!hit) {
      this.mode = "orbit";
      this.orbiting = true;
      return;
    }

    if (!hit.piece) {
      this.mode = "none";
      this.orbiting = false;
      return;
    }

    if (
      this.phase !== "playing" ||
      this.anim !== null ||
      this.queue.length > 0 ||
      this.slice !== null
    ) {
      this.mode = "none";
      this.orbiting = false;
      return;
    }

    this.pendingPiece = hit.piece;
    this.cubeRoot.updateMatrixWorld(true);
    this.grab.copy(hit.point);
    this.cubeRoot.worldToLocal(this.grab);
    this.mode = "pending";
  }

  onPointerMove(e: PointerEvent) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;

    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;

    p.x = e.clientX;
    p.y = e.clientY;
    p.travel += Math.hypot(dx, dy);

    if (this.pointers.size >= 2) {
      this.updatePinch();
      return;
    }

    if (this.mode === "orbit") {
      this.orbitBy(dx, dy);
      return;
    }

    if (this.mode === "pending") {
      const tdx = e.clientX - this.downX;
      const tdy = e.clientY - this.downY;
      const dist = Math.hypot(tdx, tdy);

      if (dist < 11) return;

      const choice = this.chooseAxis(tdx, tdy, dist);

      if (choice === "wait") return;

      if (choice === null || !this.pendingPiece) {
        // Un gesto ambiguo iniciado sobre el cubo no se convierte en órbita.
        this.mode = "none";
        this.orbiting = false;
        this.pendingPiece = null;
        return;
      }

      this.beginSlice(choice.axis, choice.layer);
      this.accumulate(dx, dy);
      return;
    }

    if (this.mode === "slice") this.accumulate(dx, dy);
  }

  onPointerUp(e: PointerEvent) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);

    if (!p) return;

    if (this.pointers.size === 0) {
      if (this.mode === "slice") this.releaseSlice();

      this.mode = "none";
      this.orbiting = false;
      this.pinch = null;
      this.pendingPiece = null;

      return;
    }

    if (this.mode === "pinch" && this.pointers.size === 1) {
      const rest = this.pointers.values().next().value;

      this.mode = "orbit";
      this.orbiting = true;
      this.pinch = null;

      if (rest) {
        this.downX = rest.x;
        this.downY = rest.y;
      }
    }
  }

  onPointerCancel(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;

    // A cancelled pointer is not a successful release: return any active slice.
    this.cancelSlice(false);
    this.pendingPiece = null;
    this.downAt = 0;
    this.pinch = null;
    this.vTheta = 0;
    this.vPhi = 0;

    if (this.pointers.size >= 2) {
      this.mode = "pinch";
      this.capturePinch();
      this.orbiting = true;
      return;
    }

    if (this.pointers.size === 1) {
      const remaining = this.pointers.values().next().value;
      this.mode = "orbit";
      this.orbiting = true;
      if (remaining) {
        this.downX = remaining.x;
        this.downY = remaining.y;
      }
      return;
    }

    this.mode = "none";
    this.orbiting = false;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cameraControl = null;

    if (this.logoImage) {
      this.logoImage.onload = null;
      this.logoImage.onerror = null;
      this.logoImage = null;
    }
    this.logoTexture.dispose();
    this.sfx.dispose();

    // La luz pertenece a esta instancia del motor, aunque sea hija de la cámara.
    // Se retira al destruir el motor, pero permanece unida a la cámara durante su vida útil.
    if (this.cameraLight) {
      this.camera.remove(this.cameraLight);
      this.cameraLight = null;
    }

    for (const obj of this.owned) {
      obj.parent?.remove(obj);
    }

    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();

    if (window.__cubix) delete window.__cubix;
  }

  solveAsPlayer() {
    if (this.anim || this.mode === "slice") return;

    const hist = this.history.splice(0);

    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i]!;
      applyQuarters(this.pieces, h.axis, h.layer, -h.quarters);
    }

    applyQuarters(this.pieces, 1, 1, 1);

    this.history = [{ axis: 1, layer: 1, quarters: 1 }];

    this.syncAll();

    this.queue = [];
    this.phase = "playing";
    this.hooks.onPhase(this.phase);

    this.enqueueQuarters(1, 1, -1, true, true);
  }

  private beginScramble() {
    this.cancelSlice(true);
    this.announcedValidMove = false;

    this.queue = [];
    this.anim = null;
    this.history = [];

    this.phase = "scrambling";
    this.hooks.onPhase(this.phase);
    this.onStateChange?.();

    this.queue.push(...makeScramble(this.reduced ? 16 : 24));
    this.pump();
  }

  private declareWin() {
    this.phase = "won";
    this.sfx.win();
    this.triggerHaptic([45, 35, 90]);

    this.hooks.onPhase(this.phase);
    if (this.onStateChange) this.onStateChange();
  }

  private enqueueQuarters(
    axis: Axis,
    layer: Layer,
    quarters: number,
    user: boolean,
    sound: boolean,
  ) {
    const q = ((quarters % 4) + 4) % 4;
    if (q === 0) return;

    const dir: Dir = q === 3 ? -1 : 1;
    const steps = q === 3 ? 1 : q;

    for (let i = 0; i < steps; i++) {
      this.queue.push({ axis, layer, dir });
    }

    if (!this.anim) this.pumpUser = user;

    this.pumpSound = sound;
    this.pump();

    this.pumpUser = false;
    this.pumpSound = true;
  }

  private pumpUser = false;
  private pumpSound = true;

  private pump(): boolean {
    if (this.anim || this.queue.length === 0) return false;

    const move = this.queue.shift()!;
    const user = this.pumpUser && this.phase === "playing";
    const dur = this.phase === "scrambling" ? SCRAMBLE_MS : TURN_MS;

    const anim: Anim = {
      axis: move.axis,
      layer: move.layer,
      from: 0,
      to: (move.dir * Math.PI) / 2,
      elapsed: 0,
      dur: this.reduced ? Math.min(0.04, dur) : dur,
      quarters: move.dir,
      bases: this.capture(move.axis, move.layer),
      user,
      sound: this.pumpSound,
    };
    this.anim = anim;
    this.announceValidStartMove(anim);

    return true;
  }

  private updateMotion(dt: number) {
    if (this.slice) {
      this.pose(this.slice.bases, this.slice.axis, this.slice.angle);
      return;
    }

    if (!this.anim) return;

    const anim = this.anim;

    anim.elapsed += dt;

    const t = Math.min(1, anim.elapsed / anim.dur);
    const e = easeInOutCubic(t);
    const angle = anim.from + (anim.to - anim.from) * e;

    this.pose(anim.bases, anim.axis, angle);

    if (t < 1) return;

    this.commitAnim(anim);
  }

  private commitAnim(anim: Anim) {
    if (anim.quarters !== 0) {
      if (anim.layer === null) {
        applyWholeRotation(this.pieces, anim.axis, anim.quarters);
        for (const layer of [-1, 0, 1] as const) {
          this.history.push({ axis: anim.axis, layer, quarters: anim.quarters });
        }
      } else {
        applyQuarters(this.pieces, anim.axis, anim.layer, anim.quarters);
        this.history.push({
          axis: anim.axis,
          layer: anim.layer,
          quarters: anim.quarters,
        });
      }

      if (anim.sound) this.sfx.turn(this.phase === "scrambling");
      if (anim.user) this.triggerHaptic(12);

      if (anim.user && !this.announcedMove) {
        this.announcedMove = true;
        this.hooks.onFirstMove();
      }
    }

    this.syncAll();
    this.anim = null;

    const more = this.pump();
    if (more) return;

    if (this.phase === "scrambling") {
      if (isSolved(this.pieces) && this.retries < 1) {
        this.retries += 1;
        this.queue.push(...makeScramble(16));
        this.pump();
        return;
      }

      this.retries = 0;
      this.phase = "playing";
      this.hooks.onPhase(this.phase);
      this.onStateChange?.();

      return;
    }

    if (this.phase === "playing" && anim.user && anim.quarters !== 0 && isSolved(this.pieces)) {
      this.declareWin();
    }

    if (this.onStateChange) this.onStateChange();
  }

  private announceValidStartMove(anim: Anim) {
    if (
      this.announcedValidMove ||
      !anim.user ||
      anim.layer === null ||
      Math.abs(anim.quarters) !== 1
    ) return;

    this.announcedValidMove = true;
    this.hooks.onValidStartMove();
  }

  private beginSlice(axis: Axis, layer: Layer) {
    this.slice = {
      axis,
      layer,
      bases: this.capture(axis, layer),
      angle: 0,
      vel: 0,
      lastAngle: 0,
      lastT: performance.now(),
    };

    this.mode = "slice";
    this.orbiting = false;
  }

  private accumulate(dx: number, dy: number) {
    const slice = this.slice;
    if (!slice) return;

    const point = this.rotatedGrab(slice.axis, slice.angle);
    const axis = AXIS_VEC[slice.axis];

    this.tmpC.crossVectors(axis, point);

    const radius = this.tmpC.length();
    if (radius < 0.08) return;

    this.tmpC.multiplyScalar(1 / radius);

    this.worldDirToScreen(point, this.tmpC);

    const pxPerWorld = this.screen.length() / 0.25;
    if (pxPerWorld < 0.4) return;

    const pixels = (dx * this.screen.x + dy * this.screen.y) / this.screen.length();

    const dAngle = (pixels / pxPerWorld / radius) * this.moveSens;

    slice.angle = clamp(slice.angle + dAngle, -Math.PI * 1.2, Math.PI * 1.2);

    const now = performance.now();
    const dt = (now - slice.lastT) / 1000;

    if (dt > 0.001 && dt < 0.08) {
      const inst = (slice.angle - slice.lastAngle) / dt;
      slice.vel = slice.vel * 0.55 + inst * 0.45;
    }

    slice.lastAngle = slice.angle;
    slice.lastT = now;
  }

  private releaseSlice() {
    const slice = this.slice;
    if (!slice) return;

    const quarters = snapQuarters(slice.angle, slice.vel);
    const target = (quarters * Math.PI) / 2;

    this.slice = null;

    if (Math.abs(target - slice.angle) < 0.001 && quarters === 0) {
      this.syncAll();
      return;
    }

    const anim: Anim = {
      axis: slice.axis,
      layer: slice.layer,
      from: slice.angle,
      to: target,
      elapsed: 0,
      dur: this.reduced ? 0.04 : Math.max(0.14, TURN_MS * Math.abs(target - slice.angle) / (Math.PI / 2)),
      quarters,
      bases: slice.bases,
      user: true,
      sound: quarters !== 0,
    };
    this.anim = anim;
    this.announceValidStartMove(anim);
  }

  private cancelSlice(instant: boolean) {
    if (!this.slice) return;

    const slice = this.slice;
    this.slice = null;

    if (instant || Math.abs(slice.angle) < 0.02) {
      this.syncAll();
      return;
    }

    this.anim = {
      axis: slice.axis,
      layer: slice.layer,
      from: slice.angle,
      to: 0,
      elapsed: 0,
      dur: 0.12,
      quarters: 0,
      bases: slice.bases,
      user: false,
      sound: false,
    };
  }

  private chooseAxis(
    tdx: number,
    tdy: number,
    dist: number,
  ): { axis: Axis; layer: Layer } | "wait" | null {
    const piece = this.pendingPiece;
    if (!piece) return null;

    const normal = this.hitNormalFromGrab(piece);
    const faceAxis = dominant(normal);

    let best: { axis: Axis; score: number } | null = null;
    let second = 0;

    for (const axis of [0, 1, 2] as const) {
      if (axis === faceAxis) continue;

      this.tmpC.crossVectors(AXIS_VEC[axis], this.grab);

      if (this.tmpC.lengthSq() < 1e-6) continue;

      this.tmpC.normalize();
      this.worldDirToScreen(this.grab, this.tmpC);

      const sl = this.screen.length();
      if (sl < 0.5) continue;

      const score = (tdx * this.screen.x + tdy * this.screen.y) / sl;

      const abs = Math.abs(score);

      if (!best || abs > Math.abs(best.score)) {
        if (best) second = Math.abs(best.score);
        best = { axis, score };
      } else if (abs > second) {
        second = abs;
      }
    }

    if (!best) return null;

    if (Math.abs(best.score) < dist * 0.28) {
      return dist < 30 ? "wait" : null;
    }

    if (dist < 26 && second > 0 && Math.abs(best.score) < second * 1.25) {
      return "wait";
    }

    return {
      axis: best.axis,
      layer: piece.pos[best.axis] as Layer,
    };
  }

  private hitNormalFromGrab(piece: Piece): Vector3 {
    this.cubeRoot.updateMatrixWorld(true);
    this.tmpN.copy(this.grab);
    this.cubeRoot.localToWorld(this.tmpN);
    piece.mesh.worldToLocal(this.tmpN);

    const ax = Math.abs(this.tmpN.x);
    const ay = Math.abs(this.tmpN.y);
    const az = Math.abs(this.tmpN.z);

    if (ax > ay && ax > az) {
      this.tmpA.set(Math.sign(this.tmpN.x) || 1, 0, 0);
    } else if (ay > az) {
      this.tmpA.set(0, Math.sign(this.tmpN.y) || 1, 0);
    } else {
      this.tmpA.set(0, 0, Math.sign(this.tmpN.z) || 1);
    }

    this.tmpA.transformDirection(piece.mesh.matrixWorld);
    this.cubeRoot.getWorldQuaternion(this.tmpQ).invert();
    return this.tmpA.applyQuaternion(this.tmpQ);
  }

  private rotatedGrab(axis: Axis, angle: number): Vector3 {
    const r = rotateAround([this.grab.x, this.grab.y, this.grab.z], axis, angle);

    return this.tmpB.set(r[0], r[1], r[2]);
  }

  private worldDirToScreen(point: Vector3, dir: Vector3) {
    this.cubeRoot.updateMatrixWorld(true);
    this.tmpA.copy(point);
    this.cubeRoot.localToWorld(this.tmpA);
    this.tmpA.project(this.camera);

    this.tmpN.copy(point).addScaledVector(dir, 0.25);
    this.cubeRoot.localToWorld(this.tmpN);
    this.tmpN.project(this.camera);

    const w = this.dom.clientWidth || 1;
    const h = this.dom.clientHeight || 1;

    this.screen.set((this.tmpN.x - this.tmpA.x) * 0.5 * w, -(this.tmpN.y - this.tmpA.y) * 0.5 * h);
  }

  /**
   * Círculo invisible en coordenadas CSS-pixel. Su radio se deriva de la
   * proyección de las ocho esquinas del volumen del cubo: responde a zoom,
   * perspectiva, orientación y tamaño del viewport sin usar medidas fijas.
   */
  private orbitBy(dx: number, dy: number) {
    const now = performance.now();
    const dt = Math.max(0.008, (now - this.downAt) / 1000);

    this.downAt = now;
    this.rotateCubeBy(dx, dy);

    this.vTheta = clamp((dx * this.sens) / dt, -2.2, 2.2);
    this.vPhi = clamp((dy * this.sens) / dt, -2.2, 2.2);
    this.orbiting = true;
  }

  private rotateCubeBy(dx: number, dy: number) {
    this.rotateCubeByAngles(dx * this.sens, dy * this.sens);
  }

  private rotateCubeByAngles(horizontalAngle: number, verticalAngle: number) {
    this.camera.getWorldDirection(this.tmpA);
    this.tmpC.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();
    this.tmpB.crossVectors(this.tmpA, this.tmpC).normalize();

    this.tmpQ.setFromAxisAngle(this.tmpC, horizontalAngle);
    this.tmpQ2.setFromAxisAngle(this.tmpB, verticalAngle);

    this.cubeRoot.quaternion.premultiply(this.tmpQ);
    this.cubeRoot.quaternion.premultiply(this.tmpQ2);
    this.cubeRoot.quaternion.normalize();
  }

  private updateCubeOrbit(dt: number) {
    if (this.orbiting) return;

    if (Math.abs(this.vTheta) < 0.0001 && Math.abs(this.vPhi) < 0.0001) {
      this.vTheta = 0;
      this.vPhi = 0;
      return;
    }

    this.rotateCubeByAngles(this.vTheta * dt, this.vPhi * dt);

    const damp = Math.exp(-3.4 * dt);
    this.vTheta *= damp;
    this.vPhi *= damp;
  }

  private capturePinch() {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return;

    const a = pts[0]!;
    const b = pts[1]!;

    this.pinch = {
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  }

  private updatePinch() {
    if (!this.pinch) this.capturePinch();

    const pinch = this.pinch;
    if (!pinch) return;

    const pts = [...this.pointers.values()];
    if (pts.length < 2) return;

    const a = pts[0]!;
    const b = pts[1]!;

    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;

    const dx = midX - pinch.midX;
    const dy = midY - pinch.midY;
    pinch.midX = midX;
    pinch.midY = midY;

    this.rotateCubeBy(dx, dy);
    this.orbiting = true;
  }



  private capture(axis: Axis, layer: Layer | null): Basis[] {
    const list: Basis[] = [];

    for (const piece of this.pieces) {
      if (layer !== null && piece.pos[axis] !== layer) continue;

      list.push({
        piece,
        pos: [piece.pos[0], piece.pos[1], piece.pos[2]],
        quat: piece.mesh.quaternion.clone(),
      });
    }

    return list;
  }

  private pose(bases: Basis[], axis: Axis, angle: number) {
    this.tmpQ.setFromAxisAngle(AXIS_VEC[axis], angle);

    for (const b of bases) {
      const p = rotateAround(b.pos, axis, angle);

      b.piece.mesh.position.set(p[0] * SPACING, p[1] * SPACING, p[2] * SPACING);

      b.piece.mesh.quaternion.copy(this.tmpQ).multiply(b.quat);
    }
  }

  private syncAll() {
    for (const piece of this.pieces) {
      piece.mesh.position.set(
        piece.pos[0] * SPACING,
        piece.pos[1] * SPACING,
        piece.pos[2] * SPACING,
      );
      quatFromOri(piece.ori, piece.mesh.quaternion, this.tmpA, this.tmpB, this.tmpC);
    }

  }

  private pick(
    clientX: number,
    clientY: number,
  ): { piece: Piece | null; point: Vector3 } | null {
    const rect = this.dom.getBoundingClientRect();

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.ndc, this.camera);

    this.cubeRoot.updateMatrixWorld(true);

    const hits = this.raycaster.intersectObjects(this.cubeRoot.children, true);
    const hit = hits[0];
    if (!hit) return null;

    return {
      piece: pieceFromHit(hit, this.pieces),
      point: hit.point.clone(),
    };
  }

  private buildPieces(): Piece[] {
    const gan = createGanGeometries();
    this.geos.push(...gan.all);

    const nucleo = createNucleoCore();
    this.geos.push(...nucleo.geometries);
    this.mats.push(...nucleo.materials);
    this.cubeRoot.add(nucleo.group);

    const plastic = new MeshPhysicalMaterial({
      color: "#101010",
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.2,
    });
    this.mats.push(plastic);

    const stickerMats = new Map<string, MeshPhysicalMaterial>();
    for (const [id, hex] of Object.entries(FACE_HEX_GLOW)) {
      const mat = new MeshPhysicalMaterial({
        color: hex,
        roughness: 0.00,
        metalness: 0.04,
        ior: 1.5,
        clearcoat: 0.90,
        clearcoatRoughness: 0.03,
        envMapIntensity: 0.84,
      });
      stickerMats.set(id, mat);
      this.mats.push(mat);
    }

    const edgeMagnetGeometry = createMagnetGeometry(EDGE_MAGNET_LENGTH);
    const cornerMagnetGeometry = createMagnetGeometry(CORNER_MAGNET_LENGTH);
    const edgeMagnetMaterial = new MeshPhysicalMaterial({
      color: "#00f05a",
      roughness: 0.14,
      metalness: 0.88,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      emissive: "#00a83c",
      emissiveIntensity: 0.22,
    });
    const cornerMagnetMaterial = new MeshPhysicalMaterial({
      color: "#145cff",
      roughness: 0.14,
      metalness: 0.88,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      emissive: "#0739d8",
      emissiveIntensity: 0.22,
    });
    this.geos.push(edgeMagnetGeometry, cornerMagnetGeometry);
    this.mats.push(edgeMagnetMaterial, cornerMagnetMaterial);
    const magnetAxis = new Vector3(0, 1, 0);

    // Las orientaciones GAN normalizan los marcos locales: basta con tres
    // variantes CSG compartidas para cubrir las 12 aristas y las 24 esquinas.
    const edgeTemplateHome: Vec3 = [1, 1, 0];
    const edgeTemplatePlacement = getEdgeMagnetPlacement(edgeTemplateHome);
    const edgeTemplateLocal = toFaceLocal(
      edgeTemplateHome, 0, "edge",
      edgeTemplatePlacement.center, edgeTemplatePlacement.direction,
    );
    const edgeBoredGeometry = createMagneticBoreGeometry(
      gan.body.edge, edgeTemplateLocal.center, edgeTemplateLocal.direction,
      EDGE_BORE_LENGTH, "edge-shared",
    );

    const cornerTemplateHome: Vec3 = [1, 1, 1];
    const cornerAPlacement = getCornerMagnetPlacement(cornerTemplateHome, 0);
    const cornerALocal = toFaceLocal(
      cornerTemplateHome, 1, "corner",
      cornerAPlacement.cavityCenter, cornerAPlacement.direction,
    );
    const cornerABoredGeometry = createMagneticBoreGeometry(
      gan.body.corner, cornerALocal.center, cornerALocal.direction,
      CORNER_CAVITY_DEPTH, "corner-a-shared",
    );
    const cornerBPlacement = getCornerMagnetPlacement(cornerTemplateHome, 1);
    const cornerBLocal = toFaceLocal(
      cornerTemplateHome, 2, "corner",
      cornerBPlacement.cavityCenter, cornerBPlacement.direction,
    );
    const cornerBBoredGeometry = createMagneticBoreGeometry(
      gan.body.corner, cornerBLocal.center, cornerBLocal.direction,
      CORNER_CAVITY_DEPTH, "corner-b-shared",
    );
    this.geos.push(edgeBoredGeometry, cornerABoredGeometry, cornerBBoredGeometry);

    return createSolved().map((data, id) => {
      const mesh = new Group();
      mesh.userData.isCubie = true;
      mesh.userData.cubieId = id;

      const activeFaces = data.home.filter((v) => v !== 0).length;
      let kind: "center" | "edge" | "corner" = "center";
      if (activeFaces === 2) kind = "edge";
      if (activeFaces === 3) kind = "corner";

      for (const axis of [0, 1, 2] as const) {
        const sign = data.home[axis];
        if (sign === 0) continue;

        const color = faceColor(axis, sign);
        let mat = stickerMats.get(color)!;

        if (color === "W" && kind === "center") {
          mat = new MeshPhysicalMaterial({
            color: "#ffffff",
            map: this.logoTexture,
            roughness: 0.00,
            metalness: 0.04,
            ior: 1.5,
            clearcoat: 0.90,
            clearcoatRoughness: 0.03,
            envMapIntensity: 0.84,
          });

          // Registrar el material para su gestión.
          this.mats.push(mat);
        }

        const face = new Group();

        let bodyGeometry = gan.body[kind];
        if (kind === "edge") {
          const placement = getEdgeMagnetPlacement(data.home);
          // La barra atraviesa el volumen de una sola de las dos placas GAN.
          const boreFaceAxis = ((placement.axis + 1) % 3) as Axis;
          if (axis === boreFaceAxis) bodyGeometry = edgeBoredGeometry;
        } else if (kind === "corner") {
          // Cada esquina distribuye sus tres cavidades entre sus tres caras.
          const interfaceAxis = ((axis + 2) % 3) as Axis;
          const placement = getCornerMagnetPlacement(data.home, interfaceAxis);
          const local = toFaceLocal(
            data.home, axis, kind, placement.cavityCenter, placement.direction,
          );
          bodyGeometry = local.center.x < local.center.y
            ? cornerABoredGeometry
            : cornerBBoredGeometry;
        }
        const body = new Mesh(bodyGeometry, plastic);
        body.position.z = 0;
        face.add(body);

        const sticker = new Mesh(gan.sticker[kind], mat);
        sticker.userData.stickerColor = color;
        sticker.position.z = 0;

        const offset = 0.94 / 2;
        if (axis === 0) {
          face.position.x = sign * offset;
          face.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else if (axis === 1) {
          face.position.y = sign * offset;
          face.rotation.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else {
          face.position.z = sign * offset;
          if (sign < 0) face.rotation.y = Math.PI;
        }

        const roll = ganRoll(data.home, axis, kind);
        if (roll) face.rotateZ(roll);

        face.add(sticker);
        mesh.add(face);
      }

      if (kind === "edge") {
        const placement = getEdgeMagnetPlacement(data.home);
        const magnet = new Mesh(edgeMagnetGeometry, edgeMagnetMaterial);
        magnet.position.copy(placement.center);
        magnet.quaternion.setFromUnitVectors(magnetAxis, placement.direction);
        magnet.name = "iman-verde-longitudinal";
        magnet.userData.magneticRole = "edge";
        mesh.add(magnet);
      } else if (kind === "corner") {
        for (const axis of [0, 1, 2] as const) {
          if (data.home[axis] === 0) continue;
          const placement = getCornerMagnetPlacement(data.home, axis);
          const magnet = new Mesh(cornerMagnetGeometry, cornerMagnetMaterial);
          magnet.position.copy(placement.center);
          magnet.quaternion.setFromUnitVectors(magnetAxis, placement.direction);
          magnet.name = `iman-azul-esquina-${axis}`;
          magnet.userData.magneticRole = "corner";
          mesh.add(magnet);
        }
      }

      if (activeFaces === 1) {
        const centerAxis = data.home.findIndex((value) => value !== 0);
        const centerSign = data.home[centerAxis]!;
        const arm = nucleo.arms[`${centerAxis}:${centerSign}`];
        if (arm) {
          arm.position.set(
            -data.home[0] * SPACING,
            -data.home[1] * SPACING,
            -data.home[2] * SPACING,
          );
          mesh.add(arm);
        }
      }

      mesh.traverse((object) => {
        if (object instanceof Mesh) object.castShadow = true;
      });

      this.cubeRoot.add(mesh);
      return { ...data, mesh };
    });
  }

  public setHaptics(enabled: boolean) {
    this.hapticsEnabled = enabled;
    if (!enabled && typeof navigator !== "undefined" && typeof navigator.vibrate === "function")
      navigator.vibrate(0);
  }

  private triggerHaptic(pattern: number | number[]) {
    if (
      !this.hapticsEnabled ||
      typeof navigator === "undefined" ||
      typeof navigator.vibrate !== "function"
    )
      return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* Unsupported vibration API. */
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfx.setEnabled(enabled);
  }

  public setReducedMotion(enabled: boolean) {
    this.reduced = this.systemReducedMotion || enabled;
  }

  private buildLights(scene: Scene) {
    const amb = new AmbientLight("#ffffff", 0.88);
    const hemi = new HemisphereLight("#ffffff", "#ffffff", 0.88);

    this.cameraLight = new DirectionalLight("#ffffff", 0.90);
    this.cameraLight.position.set(0, 0, 1); // Un poco adelante de la cámara
    this.camera.add(this.cameraLight); // La luz permanece como hija de la cámara.
    scene.add(this.camera); // La cámara debe estar en la escena

    const fill = new DirectionalLight("#9fdfff", 0.38);
    fill.position.set(-7, 3.2, -4);

    const rim = new DirectionalLight("#ffb25a", 0.38);
    rim.position.set(-2, 4, -8);

    const shadowLight = new DirectionalLight("#ffffff", 0.38);
    shadowLight.position.set(5, 35, 7);
    shadowLight.target.position.set(0, 17, 0);
    shadowLight.castShadow = true;
    shadowLight.shadow.mapSize.width = 2048;
    shadowLight.shadow.mapSize.height = 2048;
    shadowLight.shadow.camera.left = -26;
    shadowLight.shadow.camera.right = 26;
    shadowLight.shadow.camera.top = 26;
    shadowLight.shadow.camera.bottom = -26;
    shadowLight.shadow.camera.near = 0.1;
    shadowLight.shadow.camera.far = 80;
    shadowLight.shadow.camera.updateProjectionMatrix();
    shadowLight.shadow.bias = -0.0005;
    shadowLight.shadow.normalBias = 0.02;

    scene.add(shadowLight.target);
    this.owned.push(shadowLight.target);

    for (const obj of [hemi, amb, fill, rim, shadowLight]) {
      scene.add(obj);
      this.owned.push(obj);
    }

    // cameraLight se conserva como hija de la cámara y se retira explícitamente en dispose().
  }

  private publishDebug() {
    window.__cubix = {
      phase: () => this.phase,
      solved: () => isSolved(this.pieces),
      turns: () => this.history.length,
      solveAsPlayer: () => this.solveAsPlayer(),
    };
  }

  public setSensitivity(val: number) {
    this.sens = clamp(val, 0.001, 0.01);
  }

  public setMoveSensitivity(val: number) {
    this.moveSens = clamp(val, 0.5, 2);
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

  }

  public initSettings(settings: {
    cameraSensitivity: number;
    moveSensitivity: number;
    sfxEnabled: boolean;
    reducedMotion: boolean;
    hapticsEnabled: boolean;
  }) {
    this.setSensitivity(settings.cameraSensitivity);
    this.setMoveSensitivity(settings.moveSensitivity);
    this.setSfxEnabled(settings.sfxEnabled);
    this.setReducedMotion(settings.reducedMotion);
    this.setHaptics(settings.hapticsEnabled);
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

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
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