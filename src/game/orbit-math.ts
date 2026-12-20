import { Quaternion, Vector3 } from 'three';

const SCENARIO_UP = new Vector3(0, 1, 0);
const SCENARIO_RIGHT = new Vector3(1, 0, 0);

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Two-axis free orbit referenced to the scenario coordinate system.
 *
 * Horizontal movement accumulates yaw around scenario Y. Vertical movement
 * accumulates pitch around scenario X. Pitch is composed before yaw so its
 * world-space axis does not rotate when the cube turns horizontally.
 */
export class CubeOrbit {
  private yaw = 0;
  private pitch = 0;
  private readonly base: Quaternion;
  private readonly yawRotation = new Quaternion();
  private readonly pitchRotation = new Quaternion();

  constructor(initialOrientation: Quaternion) {
    this.base = initialOrientation.clone();
  }

  rotate(
    target: Quaternion,
    horizontalDelta: number,
    verticalDelta: number,
  ): Quaternion {
    if (!Number.isFinite(horizontalDelta) || !Number.isFinite(verticalDelta)) {
      return target;
    }

    this.yaw = wrapAngle(this.yaw + horizontalDelta);
    this.pitch = wrapAngle(this.pitch + verticalDelta);

    this.yawRotation.setFromAxisAngle(SCENARIO_UP, this.yaw);
    this.pitchRotation.setFromAxisAngle(SCENARIO_RIGHT, this.pitch);

    // qPitch * qYaw keeps vertical gestures tied to scenario X even after
    // horizontal turns. Rebuilding from the base preserves path reversibility.
    return target
      .copy(this.pitchRotation)
      .multiply(this.yawRotation)
      .multiply(this.base)
      .normalize();
  }
}
