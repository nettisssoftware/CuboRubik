import { Quaternion, Vector3 } from "three";

/**
 * World-space orbit law.
 *
 * The environment axes are immutable:
 * - Y is the world's vertical axis.
 * - X is the world's horizontal axis.
 *
 * The cube orientation is reconstructed from two independent angles:
 * yaw around world Y and pitch around world X. No accumulated 3D delta is
 * applied, so an unwanted roll component cannot build up over time.
 */
export class CubeOrbit {
  private yaw = 0;
  private pitch = 0;

  private readonly worldUp = new Vector3(0, 1, 0);
  private readonly worldRight = new Vector3(1, 0, 0);
  private readonly yawRotation = new Quaternion();
  private readonly pitchRotation = new Quaternion();

  rotate(
    target: Quaternion,
    horizontalDelta: number,
    verticalDelta: number,
  ): Quaternion {
    if (
      !Number.isFinite(horizontalDelta) ||
      !Number.isFinite(verticalDelta)
    ) {
      return target;
    }

    if (horizontalDelta === 0 && verticalDelta === 0) return target;

    // Keep the angles bounded without changing their absolute directions.
    this.yaw = wrapAngle(this.yaw + horizontalDelta);
    this.pitch = wrapAngle(this.pitch + verticalDelta);

    this.yawRotation.setFromAxisAngle(this.worldUp, this.yaw);
    this.pitchRotation.setFromAxisAngle(this.worldRight, this.pitch);

    // Fixed world-axis composition: yaw * pitch. The cube never defines
    // the axes, and no third (roll) angle exists in this controller.
    target.copy(this.yawRotation).multiply(this.pitchRotation).normalize();

    return target;
  }
}

function wrapAngle(angle: number): number {
  const fullTurn = Math.PI * 2;
  return ((angle % fullTurn) + fullTurn) % fullTurn;
}
