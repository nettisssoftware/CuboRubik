import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from "three";

export type EscenarioBuild = {
  group: Group;
  geometries: BoxGeometry[];
  materials: MeshStandardMaterial[];
  textures: CanvasTexture[];
};

function createMarbleTileTexture(): CanvasTexture {
  const size = 1024;
  const divisions = 4;
  const cell = size / divisions;
  const grout = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo crear la textura del piso.");

  ctx.fillStyle = "#92969c";
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < divisions; row++) {
    for (let col = 0; col < divisions; col++) {
      const x = col * cell + grout / 2;
      const y = row * cell + grout / 2;
      const tileSize = cell - grout;

      const base = ctx.createLinearGradient(x, y, x + tileSize, y + tileSize);
      base.addColorStop(0, "#ffffff");
      base.addColorStop(0.48, "#f3f4f3");
      base.addColorStop(1, "#e8eaeb");
      ctx.fillStyle = base;
      ctx.fillRect(x, y, tileSize, tileSize);

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, tileSize, tileSize);
      ctx.clip();

      for (let vein = 0; vein < 3; vein++) {
        const seed = row * 17 + col * 31 + vein * 13;
        const startX = x + (((seed * 37) % 100) / 100) * tileSize;
        const startY = y + (((seed * 53) % 100) / 100) * tileSize;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.bezierCurveTo(
          x + (((seed * 19 + 70) % 100) / 100) * tileSize,
          y + (((seed * 29 + 20) % 100) / 100) * tileSize,
          x + (((seed * 43 + 35) % 100) / 100) * tileSize,
          y + (((seed * 11 + 80) % 100) / 100) * tileSize,
          x + (((seed * 61 + 10) % 100) / 100) * tileSize,
          y + (((seed * 23 + 45) % 100) / 100) * tileSize,
        );
        ctx.strokeStyle = vein === 0 ? "rgba(125, 132, 140, 0.22)" : "rgba(165, 170, 176, 0.16)";
        ctx.lineWidth = vein === 0 ? 2.2 : 1.2;
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = "rgba(255,255,255,0.72)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Habitación cúbica cerrada con piso de losas de mármol blanco,
 * juntas grises de mortero, cuatro paredes azules y techo oscuro.
 */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = "escenario-habitacion-cubica";

  const geometries: BoxGeometry[] = [];
  const materials: MeshStandardMaterial[] = [];
  const textures: CanvasTexture[] = [];

  const floorY = -6.6;
  const floorThickness = 0.2;
  const floorTop = floorY + floorThickness / 2;
  const roomSize = 48;
  const wallThickness = 0.2;
  const wallY = floorTop + roomSize / 2;
  const wallLimit = roomSize / 2;
  const ceilingY = floorTop + roomSize + wallThickness / 2;

  const marbleTexture = createMarbleTileTexture();
  textures.push(marbleTexture);

  const floorMaterial = new MeshStandardMaterial({
    color: "#ffffff",
    map: marbleTexture,
    roughness: 0.0,
    metalness: 0.04,
    ior: 1.5,
    clearcoat: 0.9,
    clearcoatRoughness: 0.03,
    envMapIntensity: 0.84,
  });
  const groutMaterial = new MeshStandardMaterial({
    color: "#92969c",
    roughness: 0.82,
    metalness: 0,
  });
  const wallMaterial = new MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.84,
    metalness: 0,
    side: DoubleSide,
  });
  const ceilingMaterial = new MeshStandardMaterial({
    color: "#171B24",
    roughness: 0.92,
    metalness: 0,
  });

  materials.push(floorMaterial, groutMaterial, wallMaterial, ceilingMaterial);

  const floorGeometry = new BoxGeometry(roomSize, floorThickness, roomSize);
  geometries.push(floorGeometry);

  const floor = new Mesh(floorGeometry, groutMaterial);
  floor.name = "escenario-base-mortero";
  floor.position.set(0, floorY, 0);
  floor.castShadow = true;
  floor.receiveShadow = true;
  group.add(floor);

  const tileSurfaceGeometry = new BoxGeometry(roomSize, 0.012, roomSize);
  geometries.push(tileSurfaceGeometry);
  const tileSurface = new Mesh(tileSurfaceGeometry, floorMaterial);
  tileSurface.name = "escenario-losetas-marmol";
  tileSurface.position.set(0, floorTop + 0.006, 0);
  tileSurface.castShadow = true;
  tileSurface.receiveShadow = true;
  group.add(tileSurface);

  const sideGeometry = new BoxGeometry(wallThickness, roomSize, roomSize);
  geometries.push(sideGeometry);

  const leftWall = new Mesh(sideGeometry, wallMaterial);
  leftWall.name = "escenario-pared-izquierda";
  leftWall.position.set(-wallLimit, wallY, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new Mesh(sideGeometry, wallMaterial);
  rightWall.name = "escenario-pared-derecha";
  rightWall.position.set(wallLimit, wallY, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const endGeometry = new BoxGeometry(roomSize, roomSize, wallThickness);
  geometries.push(endGeometry);

  const backWall = new Mesh(endGeometry, wallMaterial);
  backWall.name = "escenario-pared-trasera";
  backWall.position.set(0, wallY, -wallLimit);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  const frontWall = new Mesh(endGeometry, wallMaterial);
  frontWall.name = "escenario-pared-frontal";
  frontWall.position.set(0, wallY, wallLimit);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const ceilingGeometry = new BoxGeometry(roomSize, wallThickness, roomSize);
  geometries.push(ceilingGeometry);

  const ceiling = new Mesh(ceilingGeometry, ceilingMaterial);
  ceiling.name = "escenario-techo-oscuro";
  ceiling.position.set(0, ceilingY, 0);
  ceiling.castShadow = true;
  ceiling.receiveShadow = true;
  group.add(ceiling);

  return { group, geometries, materials, textures };
}
