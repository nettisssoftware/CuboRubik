import { Quaternion, Vector3 } from "three";

/**
 * Applies orbit gestures around the camera's screen-space axes.
 *
 * Horizontal input always rotates around camera-up; vertical input always
 * rotates around camera-right. The axes do not depend on the cube orientation,
 * so previous cube rotations cannot reverse the direction of a later gesture.
 */
export class CubeOrbit {
  private readonly screenRight = new Vector3(1, 0, 0);
  private readonly screenUp = new Vector3(0, 1, 0);
  private readonly horizontalRotation = new Quaternion();
  private readonly verticalRotation = new Quaternion();
  private readonly delta = new Quaternion();

  rotate(
    target: Quaternion,
    horizontalDelta: number,
    verticalDelta: number,
    cameraOrientation: Quaternion,
  ): Quaternion {
    if (
      !Number.isFinite(horizontalDelta) ||
      !Number.isFinite(verticalDelta) ||
      !Number.isFinite(cameraOrientation.x) ||
      !Number.isFinite(cameraOrientation.y) ||
      !Number.isFinite(cameraOrientation.z) ||
      !Number.isFinite(cameraOrientation.w)
    ) {
      return target;
    }

    if (horizontalDelta === 0 && verticalDelta === 0) return target;

    this.screenRight.set(1, 0, 0).applyQuaternion(cameraOrientation).normalize();
    this.screenUp.set(0, 1, 0).applyQuaternion(cameraOrientation).normalize();

    this.horizontalRotation.setFromAxisAngle(this.screenUp, horizontalDelta);
    this.verticalRotation.setFromAxisAngle(this.screenRight, verticalDelta);

    // Compose both screen-space movements, then apply them in world space.
    this.delta.copy(this.verticalRotation).multiply(this.horizontalRotation);
    target.premultiply(this.delta).normalize();

    return target;
  }
}
