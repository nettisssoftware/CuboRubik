import { Quaternion, Vector3 } from 'three';

const SCENARIO_UP = new Vector3(0, 1, 0);
const SCENARIO_RIGHT = new Vector3(1, 0, 0);

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Two-axis free orbit anchored to the scenario coordinate system.
 *
 * Horizontal movement is yaw around scenario Y. Vertical movement is pitch
 * around the scenario's horizontal axis carried by the current yaw. Rebuilding
 * from the fixed base prevents local-axis drift and accumulated roll.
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

    // qYaw * qPitch composes the two scenario-referenced axes. Angles remain
    // independent, so reversing any accumulated pointer path restores its pose.
    return target
      .copy(this.yawRotation)
      .multiply(this.pitchRotation)
      .multiply(this.base)
      .normalize();
  }
}
