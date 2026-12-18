import { CanvasTexture, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, Vector2 } from 'three';

/** Ancho entre caras planas de cada hexágono, en unidades del cubo. */
export const PANAL_FLAT = 0.09;
/** Profundidad de la celda. Es relieve de normal, no un hueco booleano. */
export const PANAL_DEPTH = 0.01;

const RADIUS = PANAL_FLAT / Math.sqrt(3);
/** Rectángulo que repite el panal en punta: una columna y dos filas. */
export const PANAL_TILE_W = Math.sqrt(3) * RADIUS;
export const PANAL_TILE_H = 3 * RADIUS;
const INRADIUS = PANAL_FLAT / 2;

/** Altura del molde. 0 en la cresta, -PANAL_DEPTH en el fondo. Periódica en el azulejo. */
export function panalHeight(x: number, y: number): number {
  const u = x - Math.floor(x / PANAL_TILE_W) * PANAL_TILE_W;
  const v = y - Math.floor(y / PANAL_TILE_H) * PANAL_TILE_H;
  let best = Infinity;
  for (let row = -1; row <= 2; row++) {
    for (let col = -1; col <= 2; col++) {
      const cx = col * PANAL_TILE_W + (Math.abs(row % 2) === 1 ? PANAL_TILE_W / 2 : 0);
      const cy = row * (PANAL_TILE_H / 2);
      const distance = Math.hypot(u - cx, v - cy);
      if (distance < best) best = distance;
    }
  }
  const t = Math.min(best / INRADIUS, 1);
  const start = 0.72;
  if (t <= start) return -PANAL_DEPTH;
  const wall = (t - start) / (1 - start);
  const smooth = wall * wall * (3 - 2 * wall);
  return -PANAL_DEPTH * (1 - smooth);
}

/** Rugosidad física del molde: fondo rugoso y cresta lisa. */
export function panalRoughnessAt(x: number, y: number): number {
  const pit = (panalHeight(x, y) + PANAL_DEPTH) / PANAL_DEPTH;
  return 0.44 - 0.28 * pit;
}

function createPanalCanvases(): { normal: HTMLCanvasElement; roughness: HTMLCanvasElement } {
  const resolution = 512;
  const normalCanvas = document.createElement('canvas');
  const roughnessCanvas = document.createElement('canvas');
  normalCanvas.width = roughnessCanvas.width = resolution;
  normalCanvas.height = roughnessCanvas.height = resolution;
  const normalCtx = normalCanvas.getContext('2d');
  const roughnessCtx = roughnessCanvas.getContext('2d');
  if (!normalCtx || !roughnessCtx) throw new Error('No se pudo crear el lienzo del panal.');
  const normalImage = normalCtx.createImageData(resolution, resolution);
  const roughnessImage = roughnessCtx.createImageData(resolution, resolution);
  const stepX = PANAL_TILE_W / resolution;
  const stepY = PANAL_TILE_H / resolution;

  for (let py = 0; py < resolution; py++) {
    for (let px = 0; px < resolution; px++) {
      const x = (px + 0.5) * stepX;
      const y = (py + 0.5) * stepY;
      const dhdx = (panalHeight(x + stepX, y) - panalHeight(x - stepX, y)) / (2 * stepX);
      const dhdy = (panalHeight(x, y + stepY) - panalHeight(x, y - stepY)) / (2 * stepY);
      const nx = -dhdx;
      const ny = -dhdy;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz);
      const offset = (py * resolution + px) * 4;
      normalImage.data[offset] = Math.round((nx / length) * 127.5 + 127.5);
      normalImage.data[offset + 1] = Math.round((ny / length) * 127.5 + 127.5);
      normalImage.data[offset + 2] = Math.round((nz / length) * 127.5 + 127.5);
      normalImage.data[offset + 3] = 255;
      const rough = Math.round(panalRoughnessAt(x, y) * 255);
      roughnessImage.data[offset] = rough;
      roughnessImage.data[offset + 1] = rough;
      roughnessImage.data[offset + 2] = rough;
      roughnessImage.data[offset + 3] = 255;
    }
  }
  normalCtx.putImageData(normalImage, 0, 0);
  roughnessCtx.putImageData(roughnessImage, 0, 0);
  return { normal: normalCanvas, roughness: roughnessCanvas };
}

function replaceShaderChunk(
  source: string,
  chunk: string,
  replacement: string,
  stage: 'vertex' | 'fragment',
): string {
  if (!source.includes(chunk)) {
    throw new Error(
      `[GAN Panal] No se encontró el bloque ${chunk} en el shader ${stage} de Three.js.`,
    );
  }
  return source.replace(chunk, replacement);
}

function repeatTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Plástico negro con el panal en el espacio del objeto, para que sobreviva a las booleanas. */
export function createPanalMaterial(): {
  material: MeshPhysicalMaterial;
  textures: CanvasTexture[];
} {
  const canvases = createPanalCanvases();
  const normalMap = repeatTexture(canvases.normal);
  const roughnessMap = repeatTexture(canvases.roughness);
  const material = new MeshPhysicalMaterial({
    color: '#505050',
    roughness: 0.6,
    metalness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.03,
    envMapIntensity: 0.84,
  });
  material.customProgramCacheKey = () => 'gan-panal-v2';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.panalNormalMap = { value: normalMap };
    shader.uniforms.panalRoughnessMap = { value: roughnessMap };
    shader.uniforms.panalTile = { value: new Vector2(PANAL_TILE_W, PANAL_TILE_H) };
    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <common>',
      '#include <common>\nvarying vec3 vPanalPos;\nvarying vec3 vPanalNormal;',
      'vertex',
    );
    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nvPanalNormal = objectNormal;',
      'vertex',
    );
    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPanalPos = position;',
      'vertex',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
uniform sampler2D panalNormalMap;
uniform sampler2D panalRoughnessMap;
uniform vec2 panalTile;
uniform mat3 normalMatrix;
varying vec3 vPanalPos;
varying vec3 vPanalNormal;

vec3 panalBlend(vec3 n) {
  vec3 weight = pow(abs(normalize(n)), vec3(6.0));
  return weight / (weight.x + weight.y + weight.z);
}

vec3 panalFromTangent(vec2 uv, vec3 tangent, vec3 bitangent, vec3 axisNormal) {
  vec3 sampled = texture2D(panalNormalMap, uv).xyz * 2.0 - 1.0;
  return normalize(tangent * sampled.x + bitangent * sampled.y + axisNormal * sampled.z);
}

vec3 panalNormal(vec3 pos, vec3 n) {
  vec3 weight = panalBlend(n);
  float sx = n.x < 0.0 ? -1.0 : 1.0;
  float sy = n.y < 0.0 ? -1.0 : 1.0;
  float sz = n.z < 0.0 ? -1.0 : 1.0;
  vec3 normalX = panalFromTangent(pos.yz / panalTile, vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, sx), vec3(sx, 0.0, 0.0));
  vec3 normalY = panalFromTangent(pos.zx / panalTile, vec3(0.0, 0.0, 1.0), vec3(sy, 0.0, 0.0), vec3(0.0, sy, 0.0));
  vec3 normalZ = panalFromTangent(pos.xy / panalTile, vec3(1.0, 0.0, 0.0), vec3(0.0, sz, 0.0), vec3(0.0, 0.0, sz));
  return normalize(normalX * weight.x + normalY * weight.y + normalZ * weight.z);
}

float panalRoughness(vec3 pos, vec3 n) {
  vec3 weight = panalBlend(n);
  float roughX = texture2D(panalRoughnessMap, pos.yz / panalTile).g;
  float roughY = texture2D(panalRoughnessMap, pos.zx / panalTile).g;
  float roughZ = texture2D(panalRoughnessMap, pos.xy / panalTile).g;
  return roughX * weight.x + roughY * weight.y + roughZ * weight.z;
}`,
      'fragment',
    );
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      'float roughnessFactor = roughness * panalRoughness(vPanalPos, vPanalNormal);',
      'fragment',
    );
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
	vec3 panalObjectNormal = panalNormal(vPanalPos, vPanalNormal);
	// Three.js actualiza normalMatrix para cada objeto y la carga como uniforme.
	normal = normalize(normalMatrix * panalObjectNormal);
	nonPerturbedNormal = normal;`,
      'fragment',
    );
  };
  return { material, textures: [normalMap, roughnessMap] };
}
