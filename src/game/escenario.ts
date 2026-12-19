import {
  BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, DoubleSide,
  Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three';

export type EscenarioBuild = {
  group: Group;
  geometries: BufferGeometry[];
  materials: MeshStandardMaterial[];
  textures: CanvasTexture[];
};

const ROOM_RADIUS = 11.2;
const FLOOR_Y = -3.5;
const CEILING_Y = 3.5;
const ROOM_HEIGHT = CEILING_Y - FLOOR_Y;

function createHoneycombTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  // La proporción coincide con la proporción física del cilindro (circunferencia/altura).
  canvas.width = 4096;
  canvas.height = 408;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear la textura geométrica del escenario.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#91c9e8';
  ctx.lineWidth = 2.4;

  // 120 columnas crean una repetición horizontal continua alrededor del cilindro.
  const stepX = canvas.width / 120;
  const radius = stepX / Math.sqrt(3);
  const stepY = 1.5 * radius;
  const rows = Math.ceil(canvas.height / stepY) + 2;

  for (let row = -1; row < rows; row++) {
    const y = row * stepY;
    const offsetX = row % 2 === 0 ? 0 : stepX / 2;
    for (let col = -1; col <= 120; col++) {
      const x = col * stepX + offsetX;
      ctx.beginPath();
      for (let side = 0; side < 6; side++) {
        const angle = Math.PI / 6 + (side * Math.PI) / 3;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (side === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createFloorGradient(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear el degradado del suelo.');

  const gradient = ctx.createRadialGradient(512, 512, 40, 512, 512, 512);
  gradient.addColorStop(0, '#d6ecf6');
  gradient.addColorStop(0.48, '#fee7bb');
  gradient.addColorStop(1, '#31cdff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 1024);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Entorno cilíndrico con panales planos; la iluminación permanece en CubeEngine. */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = 'escenario-cilindrico';
  const geometries: BufferGeometry[] = [];
  const materials: MeshStandardMaterial[] = [];
  const textures: CanvasTexture[] = [];

  const wallTexture = createHoneycombTexture();
  const floorTexture = createFloorGradient();
  textures.push(wallTexture, floorTexture);

  const wallMaterial = new MeshStandardMaterial({
    color: '#ffffff', map: wallTexture, roughness: 0.88, metalness: 0, side: DoubleSide,
  });
  const floorMaterial = new MeshStandardMaterial({
    color: '#ffffff', map: floorTexture, roughness: 0.76, metalness: 0.04, side: DoubleSide,
  });
  const ceilingMaterial = new MeshStandardMaterial({
    color: '#ffffff', roughness: 0.86, metalness: 0, side: DoubleSide,
  });
  materials.push(wallMaterial, floorMaterial, ceilingMaterial);

  const wallGeometry = new CylinderGeometry(ROOM_RADIUS, ROOM_RADIUS, ROOM_HEIGHT, 192, 1, true);
  geometries.push(wallGeometry);
  const wall = new Mesh(wallGeometry, wallMaterial);
  wall.name = 'escenario-pared-cilindrica-panal';
  wall.position.y = (FLOOR_Y + CEILING_Y) / 2;
  wall.castShadow = false;
  wall.receiveShadow = false;
  group.add(wall);

  const floorGeometry = new CircleGeometry(ROOM_RADIUS, 192);
  geometries.push(floorGeometry);
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.name = 'escenario-suelo-azul-degradado';
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.castShadow = false;
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingGeometry = new CircleGeometry(ROOM_RADIUS, 192);
  geometries.push(ceilingGeometry);
  const ceiling = new Mesh(ceilingGeometry, ceilingMaterial);
  ceiling.name = 'escenario-techo-blanco';
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEILING_Y;
  ceiling.castShadow = false;
  ceiling.receiveShadow = false;
  group.add(ceiling);

  return { group, geometries, materials, textures };
}
