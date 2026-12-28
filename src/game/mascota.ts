import { Group, Mesh, MeshPhysicalMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const MASCOT_DIMENSIONS = {
  head: 1.05,
  eyeWidth: 0.18,
  eyeHeight: 0.25,
  eyeOffsetX: 0.15,
  mouthWidth: 0.36,
  mouthHeight: 0.1,
} as const;

const HEAD_X = 3.5;
const HEAD_Y = -1.975;
const CORNER_RADIUS = 0.09;

/** Personaje 3D independiente, con animación ambiental y reacción temporal al toque. */
export class Mascota {
  readonly root = new Group();
  private readonly head = new Group();
  private readonly leftEye: Mesh;
  private readonly rightEye: Mesh;
  private readonly mouth: Mesh;
  private readonly geometries: RoundedBoxGeometry[] = [];
  private readonly materials: MeshPhysicalMaterial[] = [];
  private elapsed = 0;
  private reactionRemaining = 0;
  private reactionStrength = 0;
  private reducedMotion = false;
  private disposed = false;

  constructor() {
    this.root.name = 'Mascota';
    this.root.position.set(HEAD_X, HEAD_Y, 0);
    this.head.name = 'MascotaHead';
    this.root.add(this.head);

    const yellow = new MeshPhysicalMaterial({ color: '#f5d52b', roughness: 0.48, metalness: 0, clearcoat: 0.16, clearcoatRoughness: 0.42 });
    const black = new MeshPhysicalMaterial({ color: '#090909', roughness: 0.34, metalness: 0, clearcoat: 0.08 });
    this.materials.push(yellow, black);

    const headGeometry = new RoundedBoxGeometry(1.05, 1.05, 1.05, 5, CORNER_RADIUS);
    this.geometries.push(headGeometry);
    const headMesh = new Mesh(headGeometry, yellow);
    headMesh.name = 'MascotaHeadMesh';
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.head.add(headMesh);

    const eyeGeometry = new RoundedBoxGeometry(0.18, 0.25, 0.035, 4, 0.035);
    this.geometries.push(eyeGeometry);
    this.leftEye = new Mesh(eyeGeometry, black);
    this.leftEye.name = 'MascotaEyeLeft';
    this.leftEye.position.set(-0.15, 0.12, 0.535);
    this.leftEye.castShadow = true;
    this.head.add(this.leftEye);
    this.rightEye = new Mesh(eyeGeometry, black);
    this.rightEye.name = 'MascotaEyeRight';
    this.rightEye.position.set(0.15, 0.12, 0.535);
    this.rightEye.castShadow = true;
    this.head.add(this.rightEye);

    const mouthGeometry = new RoundedBoxGeometry(0.36, 0.1, 0.032, 4, 0.045);
    this.geometries.push(mouthGeometry);
    this.mouth = new Mesh(mouthGeometry, black);
    this.mouth.name = 'MascotaMouth';
    this.mouth.position.set(0, -0.2, 0.536);
    this.mouth.castShadow = true;
    this.head.add(this.mouth);
  }

  update(dt: number) {
    if (this.disposed) return;
    const delta = Math.min(Math.max(dt, 0), 0.05);
    this.elapsed += delta;
    if (!this.reducedMotion) {
      const phase = this.elapsed * 1.25;
      this.root.position.y = HEAD_Y + Math.sin(phase) * 0.035;
      this.head.rotation.z = Math.sin(phase - 0.45) * 0.018;
    } else {
      this.root.position.y = HEAD_Y;
      this.head.rotation.z = 0;
    }
    this.reactionRemaining = Math.max(0, this.reactionRemaining - delta);
    const target = this.reactionRemaining > 0 ? 1 : 0;
    this.reactionStrength += (target - this.reactionStrength) * (1 - Math.exp(-delta * 9));
    const squint = 1 - this.reactionStrength * 0.38;
    this.leftEye.scale.y = squint;
    this.rightEye.scale.y = squint;
    this.mouth.scale.set(1 - this.reactionStrength * 0.12, 1 + this.reactionStrength * 0.28, 1);
    this.head.rotation.x = -this.reactionStrength * 0.045;
  }

  reactToTap() {
    if (!this.disposed) this.reactionRemaining = 1.8;
  }

  setReducedMotion(enabled: boolean) {
    this.reducedMotion = enabled;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
