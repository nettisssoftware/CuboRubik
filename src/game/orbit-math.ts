import { Quaternion, Vector3 } from "three";

/**
 * Screen-stable orbit.
 *
 * The camera stays on the world's Z axis, so the screen axes are the room axes:
 * horizontal gestures rotate around world Y and vertical gestures around world X.
 * Each delta is applied to the orientation the cube already has. Rebuilding the
 * pose from two absolute angles made the vertical axis swing toward the camera
 * after a horizontal turn, so an upward drag rolled the cube or reversed it.
 */
export class CubeOrbit {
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

    this.pitchRotation.setFromAxisAngle(this.worldRight, verticalDelta);
    this.yawRotation.setFromAxisAngle(this.worldUp, horizontalDelta);

    // Left-multiply: the new gesture uses the screen axes, not the cube's axes.
    target.premultiply(this.pitchRotation);
    target.premultiply(this.yawRotation);
    target.normalize();

    return target;
  }
}
