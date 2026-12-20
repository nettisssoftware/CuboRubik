import { Quaternion, Vector3 } from "three";

const SCENARIO_UP = new Vector3(0, 1, 0);
const SCENARIO_RIGHT = new Vector3(1, 0, 0);

/**
 * Two-parameter orbit in the scenario reference frame.
 *
 * Orientation = pitch(screen-horizontal X) * yaw(world Y) * initial orientation.
 * Horizontal input stays on scenario Y, while vertical input always uses the
 * same screen-horizontal axis regardless of the current yaw. Rebuilding from
 * these two parameters keeps the existing two-axis orbit model.
 *
 * Yaw and pitch are intentionally unbounded, so complete revolutions remain
 * possible. The same rotate() path is used by pointer input and inertia.
 */
export class CubeOrbit {
  private readonly base: Quaternion;
  private yaw = 0;
  private pitch = 0;
  private readonly yawRotation = new Quaternion();
  private readonly pitchRotation = new Quaternion();

  constructor(initialOrientation: Quaternion) {
    this.base = initialOrientation.clone().normalize();
  }

  rotate(target: Quaternion, horizontalDelta: number, verticalDelta: number): Quaternion {
    if (!Number.isFinite(horizontalDelta) || !Number.isFinite(verticalDelta)) {
      return target;
    }

    if (horizontalDelta === 0 && verticalDelta === 0) return target;

    this.yaw += horizontalDelta;
    this.pitch += verticalDelta;

    this.yawRotation.setFromAxisAngle(SCENARIO_UP, this.yaw);
    this.pitchRotation.setFromAxisAngle(SCENARIO_RIGHT, this.pitch);

    target.copy(this.pitchRotation).multiply(this.yawRotation).multiply(this.base).normalize();
    return target;
  }
}
