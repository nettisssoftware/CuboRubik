import { Quaternion, Vector3 } from "three";

/**
 * Free orbit about the scenario's fixed axes.
 *
 * One pointer sample is a single world rotation with rotation vector
 * (vertical, horizontal, 0). Horizontal motion spins about scenario +Y and
 * vertical motion spins about scenario +X. The increment is left-multiplied
 * onto the live orientation, so the gesture never consults which face is in
 * front and neither axis is conjugated by the other.
 *
 * An absolute yaw/pitch rebuild cannot do this: the two angles do not commute,
 * so one of them is always carried by the other and the controls invert after
 * half a turn.
 */
export class CubeOrbit {
  private readonly axis = new Vector3();
  private readonly delta = new Quaternion();

  constructor(_initialOrientation: Quaternion) {
    // The engine passes the cube quaternion at startup. Samples apply to the
    // quaternion given to rotate(); this argument is not a pose to rebuild.
  }

  rotate(target: Quaternion, horizontalDelta: number, verticalDelta: number): Quaternion {
    if (!Number.isFinite(horizontalDelta) || !Number.isFinite(verticalDelta)) {
      return target;
    }

    const angle = Math.hypot(verticalDelta, horizontalDelta);
    // A zero axis would make setFromAxisAngle write NaN into every later sample.
    if (!(angle > 0)) return target;

    this.axis.set(verticalDelta / angle, horizontalDelta / angle, 0);
    this.delta.setFromAxisAngle(this.axis, angle);
    target.premultiply(this.delta);
    target.normalize();
    return target;
  }
}
