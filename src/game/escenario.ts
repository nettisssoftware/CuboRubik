import {
  BoxGeometry,
  DoubleSide,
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
 * Habitación cúbica cerrada: piso blanco, cuatro paredes azules y techo oscuro.
 * La cámara permanece dentro de la habitación; el techo queda muy por encima
 * del encuadre habitual para no interferir visualmente con el cubo.
 */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = "escenario-habitacion-cubica";

  const geometries: BoxGeometry[] = [];
  const materials: MeshStandardMaterial[] = [];

  const floorY = -6.6;
  const floorThickness = 0.2;
  const floorTop = floorY + floorThickness / 2;
  const roomSize = 48;
  const wallThickness = 0.2;
  const wallY = floorTop + roomSize / 2;
  const wallLimit = roomSize / 2;
  const ceilingY = floorTop + roomSize + wallThickness / 2;

  const floorMaterial = new MeshStandardMaterial({
    color: "#F5F6F8",
    roughness: 0.82,
    metalness: 0,
  });
  const wallMaterial = new MeshStandardMaterial({
    color: "#2B5F91",
    roughness: 0.84,
    metalness: 0,
    side: DoubleSide,
  });
  const ceilingMaterial = new MeshStandardMaterial({
    color: "#171B24",
    roughness: 0.92,
    metalness: 0,
  });

  materials.push(floorMaterial, wallMaterial, ceilingMaterial);

  const floorGeometry = new BoxGeometry(roomSize, floorThickness, roomSize);
  geometries.push(floorGeometry);

  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.name = "escenario-piso-blanco";
  floor.position.set(0, floorY, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const sideGeometry = new BoxGeometry(wallThickness, roomSize, roomSize);
  geometries.push(sideGeometry);

  const leftWall = new Mesh(sideGeometry, wallMaterial);
  leftWall.name = "escenario-pared-izquierda";
  leftWall.position.set(-wallLimit, wallY, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new Mesh(sideGeometry, wallMaterial);
  rightWall.name = "escenario-pared-derecha";
  rightWall.position.set(wallLimit, wallY, 0);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const endGeometry = new BoxGeometry(roomSize, roomSize, wallThickness);
  geometries.push(endGeometry);

  const backWall = new Mesh(endGeometry, wallMaterial);
  backWall.name = "escenario-pared-trasera";
  backWall.position.set(0, wallY, -wallLimit);
  backWall.receiveShadow = true;
  group.add(backWall);

  const frontWall = new Mesh(endGeometry, wallMaterial);
  frontWall.name = "escenario-pared-frontal";
  frontWall.position.set(0, wallY, wallLimit);
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const ceilingGeometry = new BoxGeometry(roomSize, wallThickness, roomSize);
  geometries.push(ceilingGeometry);

  const ceiling = new Mesh(ceilingGeometry, ceilingMaterial);
  ceiling.name = "escenario-techo-oscuro";
  ceiling.position.set(0, ceilingY, 0);
  group.add(ceiling);

  return { group, geometries, materials };
}
