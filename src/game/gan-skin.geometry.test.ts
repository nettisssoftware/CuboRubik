[stdout cut: the last 4000 of 5476 bytes]
 kind of ["center", "edge", "corner"] as const) {
      const body = geometries.body[kind];
      assert.equal(body.userData.booleanOperation, "body-minus-master-sphere");
      assert.equal(body.userData.masterRadius, shellRadius);
      assert.ok(body.index && body.index.count > 0);
      assert.ok(body.boundingBox);
      assert.ok(body.index.count / 3 < 2500, "la geometría debe mantener una carga moderada");
      assert.ok(Math.abs(body.boundingBox.min.x + 0.51) < 0.002);
      assert.ok(Math.abs(body.boundingBox.max.x - 0.51) < 0.002);
    }
  });


  it("alinea los 26 cubies con el centro geométrico del núcleo", () => {
    const euler = new Euler();
    const orient = new Quaternion();
    const roll = new Quaternion();
    const face = new Quaternion();
    const localZ = new Vector3(0, 0, 1);
    const origin = new Vector3();

    for (const cubie of cubies) {
      const home = cubie.home;
      const activeFaces = home.filter((value) => value !== 0).length;
      const kind = activeFaces === 1 ? "center" : activeFaces === 2 ? "edge" : "corner";
      const cubiePosition = new Vector3(home[0] * spacing, home[1] * spacing, home[2] * spacing);

      for (const axis of [0, 1, 2] as const) {
        const sign = home[axis];
        if (sign === 0) continue;

        euler.set(0, 0, 0);
        if (axis === 0) euler.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (axis === 1) euler.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
        else if (sign < 0) euler.y = Math.PI;

        orient.setFromEuler(euler);
        roll.setFromAxisAngle(localZ, ganRoll(home, axis, kind));
        face.copy(orient).multiply(roll);

        const anchor = kind === "center"
          ? new Vector3(0, 0, -(spacing + faceOffset))
          : kind === "edge"
            ? new Vector3(0, -spacing, -(spacing + faceOffset))
            : new Vector3(spacing, spacing, -(spacing + faceOffset));
        const facePosition = new Vector3();
        facePosition.setComponent(axis, sign * faceOffset);
        const worldAnchor = anchor.applyQuaternion(face).add(facePosition).add(cubiePosition);
        assert.ok(worldAnchor.distanceTo(origin) < 1e-8,
          `cubie ${home.join(",")} cara ${axis}: el centro de cavidad no coincide con el núcleo`);
      }
    }
  });

  it("la superficie interior coincide con la esfera y tiene normales cóncavas", () => {
    const samples = {
      center: [[0, 0], [0.2, 0.2], [0.4, 0.2]],
      edge: [[0, -0.4], [0.2, -0.3], [-0.2, -0.3]],
      corner: [[0.35, 0.35], [0.4, 0.4], [0.45, 0.45]],
    };

    for (const kind of Object.keys(samples) as (keyof typeof samples)[]) {
      const body = geometries.body[kind];
      const center = body.userData.cavityCenter;
      const mesh = new Mesh(body, new MeshBasicMaterial({ side: DoubleSide }));
      mesh.updateMatrixWorld(true);

      for (const [x, y] of samples[kind]) {
        const dx = x - center[0];
        const dy = y - center[1];
        const expectedZ = center[2] + Math.sqrt(shellRadius ** 2 - dx ** 2 - dy ** 2);
        assert.ok(expectedZ >= -0.69, `${kind}: muestra fuera del área de cavidad`);

        const ray = new Raycaster(new Vector3(x, y, -1.1), new Vector3(0, 0, 1));
        const hit = ray.intersectObject(mesh)[0];
        assert.ok(hit, `${kind}: no se encontró la superficie interior`);
        assert.ok(Math.abs(hit.point.z - expectedZ) < 0.001,
          `${kind}: error radial superior a 0.001 (${Math.abs(hit.point.z - expectedZ)})`);

        const radial = new Vector3(
          hit.point.x - center[0],
          hit.point.y - center[1],
          hit.point.z - center[2],
        ).normalize();
        assert.ok(hit.face);
        const normal = hit.face.normal.clone().normalize();
        assert.ok(normal.dot(radial) < -0.98, `${kind}: la normal no apunta hacia la cavidad`);
        assert.ok(hit.normal && hit.normal.dot(radial) < -0.98, `${kind}: la normal interpolada no apunta hacia la cavidad`);
      }
    }
  });
});