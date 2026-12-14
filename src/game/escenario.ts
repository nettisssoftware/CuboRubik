import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
} from "three";

export type EscenarioBuild = {
  group: Group;
  geometries: BoxGeometry[];
  materials: MeshStandardMaterial[];
  textures: CanvasTexture[];
};

/**
 * Habitación cúbica cerrada con un único acabado blanco estructural.
 * La profundidad se conserva mediante la iluminación y las sombras de la escena.
 */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = "escenario-habitacion-cubica";

  const geometries: BoxGeometry[] = [];
  const material = new MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.78,
    metalness: 0,
    side: DoubleSide,
  });
  const materials: MeshStandardMaterial[] = [material];
  const textures: CanvasTexture[] = [];

  // El suelo queda a 2 unidades del punto inferior aproximado del cubo.
  // Se desplaza la habitación completa para conservar sus dimensiones.
  const floorY = -3.6;
  const floorThickness = 0.2;
  const floorTop = floorY + floorThickness / 2;
  const roomSize = 100;
  const wallThickness = 0.2;
  const wallY = floorTop + roomSize / 2;
  const wallLimit = roomSize / 2;
  const ceilingY = floorTop + roomSize + wallThickness / 2;

  const floorGeometry = new BoxGeometry(roomSize, floorThickness, roomSize);
  geometries.push(floorGeometry);

  const floor = new Mesh(floorGeometry, material);
  floor.name = "escenario-suelo-blanco";
  floor.position.set(0, floorY, 0);
  floor.castShadow = true;
  floor.receiveShadow = true;
  group.add(floor);

  const sideGeometry = new BoxGeometry(wallThickness, roomSize, roomSize);
  geometries.push(sideGeometry);

  const leftWall = new Mesh(sideGeometry, material);
  leftWall.name = "escenario-pared-izquierda";
  leftWall.position.set(-wallLimit, wallY, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new Mesh(sideGeometry, material);
  rightWall.name = "escenario-pared-derecha";
  rightWall.position.set(wallLimit, wallY, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const endGeometry = new BoxGeometry(roomSize, roomSize, wallThickness);
  geometries.push(endGeometry);

  const backWall = new Mesh(endGeometry, material);
  backWall.name = "escenario-pared-trasera";
  backWall.position.set(0, wallY, -wallLimit);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  const frontWall = new Mesh(endGeometry, material);
  frontWall.name = "escenario-pared-frontal";
  frontWall.position.set(0, wallY, wallLimit);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const ceilingGeometry = new BoxGeometry(roomSize, wallThickness, roomSize);
  geometries.push(ceilingGeometry);

  const ceiling = new Mesh(ceilingGeometry, material);
  ceiling.name = "escenario-techo-blanco";
  ceiling.position.set(0, ceilingY, 0);
  ceiling.castShadow = true;
  ceiling.receiveShadow = true;
  group.add(ceiling);

  return { group, geometries, materials, textures };
}
