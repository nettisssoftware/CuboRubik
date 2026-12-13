import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from "three";

export type EscenarioBuild = {
  group: Group;
  geometries: BoxGeometry[];
  materials: MeshStandardMaterial[];
};

/**
 * Set de estudio abierto: piso blanco y tres paredes azules.
 * No crea luces, techo ni pared frontal. La iluminación procede del engine.
 */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = "escenario-estudio";

  const geometries: BoxGeometry[] = [];
  const materials: MeshStandardMaterial[] = [];

  const floorY = -1.78;
  const floorThickness = 0.2;
  const floorTop = floorY + floorThickness / 2;
  const wallHeight = 32;
  const wallThickness = 0.2;
  const roomWidth = 56;
  const roomDepth = 60;
  const wallY = floorTop + wallHeight / 2;

  const floorMaterial = new MeshStandardMaterial({
    color: "#F5F6F8",
    roughness: 0.82,
    metalness: 0,
  });
  const wallMaterial = new MeshStandardMaterial({
    color: "#2B5F91",
    roughness: 0.84,
    metalness: 0,
  });

  materials.push(floorMaterial, wallMaterial);

  const floorGeometry = new BoxGeometry(roomWidth, floorThickness, roomDepth);
  geometries.push(floorGeometry);

  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.name = "escenario-piso-blanco";
  floor.position.set(0, floorY, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const sideGeometry = new BoxGeometry(wallThickness, wallHeight, roomDepth);
  geometries.push(sideGeometry);

  const leftWall = new Mesh(sideGeometry, wallMaterial);
  leftWall.name = "escenario-pared-izquierda";
  leftWall.position.set(-roomWidth / 2, wallY, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new Mesh(sideGeometry, wallMaterial);
  rightWall.name = "escenario-pared-derecha";
  rightWall.position.set(roomWidth / 2, wallY, 0);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const backGeometry = new BoxGeometry(roomWidth, wallHeight, wallThickness);
  geometries.push(backGeometry);

  const backWall = new Mesh(backGeometry, wallMaterial);
  backWall.name = "escenario-pared-trasera";
  backWall.position.set(0, wallY, -roomDepth / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  return { group, geometries, materials };
}
