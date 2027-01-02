import type { MeshPhysicalMaterial } from 'three';

/**
 * Tamaño óptimo de celda hexagonal (distancia entre caras paralelas del hexágono)
 * en unidades del simulador. ~15 celdas por cada placa GAN de 1.02 de ancho:
 * nítido en primer plano y estable sin moiré en cámara general/móvil.
 */
export const HONEYCOMB_CELL_SIZE = 0.068;

/** Mitad del ancho relativo del canal tallado respecto al radio de la celda. */
export const HONEYCOMB_GROOVE_HALF_WIDTH = 0.085;

/** Intensidad del micro-relieve normal en los bordes de los canales. */
export const HONEYCOMB_BUMP_STRENGTH = 0.28;

function replaceShaderChunk(source: string, chunk: string, replacement: string, stage: string): string {
  if (!source.includes(chunk)) {
    throw new Error(`[Honeycomb] No se encontró ${chunk} en el shader ${stage}.`);
  }
  return source.replace(chunk, replacement);
}

/**
 * Aplica canales hexagonales procedurales tipo panal de abejas (GAN honeycomb)
 * en espacio local del cubie mediante proyección triplanar.
 *
 * - 0 geometría extra y 0 operaciones CSG en arranque.
 * - El patrón queda anclado a cada pieza al girar las capas.
 * - Los canales no proyectan ni reciben sombras geométricas propias.
 */
export function applyGanHoneycombMaterial(material: MeshPhysicalMaterial): MeshPhysicalMaterial {
  material.customProgramCacheKey = () => 'gan-plastic-honeycomb-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoneycombScale = { value: 1 / HONEYCOMB_CELL_SIZE };
    shader.uniforms.uHoneycombHalfWidth = { value: HONEYCOMB_GROOVE_HALF_WIDTH };
    shader.uniforms.uHoneycombBump = { value: HONEYCOMB_BUMP_STRENGTH };

    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <common>',
      `#include <common>
varying vec3 vHoneycombLocalPos;
varying vec3 vHoneycombLocalNormal;`,
      'vertex',
    );
    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
vHoneycombLocalPos = position;
vHoneycombLocalNormal = normal;`,
      'vertex',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
uniform float uHoneycombScale;
uniform float uHoneycombHalfWidth;
uniform float uHoneycombBump;
varying vec3 vHoneycombLocalPos;
varying vec3 vHoneycombLocalNormal;

float ganHexDist(vec2 p) {
  p = abs(p);
  float c = dot(p, normalize(vec2(1.0, 1.7320508)));
  return max(c, p.x);
}

float ganHexEdgeDist(vec2 uv) {
  const vec2 r = vec2(1.0, 1.7320508);
  const vec2 h = r * 0.5;
  vec2 a = mod(uv, r) - h;
  vec2 b = mod(uv - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  return 0.5 - ganHexDist(gv);
}

float ganHoneycombGroove(vec3 localPos, vec3 localNormal) {
  vec3 blend = pow(abs(normalize(localNormal)), vec3(4.0));
  blend /= max(blend.x + blend.y + blend.z, 1e-5);

  float dX = ganHexEdgeDist(localPos.yz * uHoneycombScale);
  float dY = ganHexEdgeDist(localPos.xz * uHoneycombScale);
  float dZ = ganHexEdgeDist(localPos.xy * uHoneycombScale);
  float edgeDist = dX * blend.x + dY * blend.y + dZ * blend.z;

  float aa = max(fwidth(edgeDist) * 1.25, 0.008);
  return 1.0 - smoothstep(uHoneycombHalfWidth - aa, uHoneycombHalfWidth + aa, edgeDist);
}

vec3 ganHoneycombBumpNormal(vec3 surfNormal, vec3 viewPos, float height, float strength) {
  vec3 sigX = dFdx(viewPos);
  vec3 sigY = dFdy(viewPos);
  vec3 r1 = cross(sigY, surfNormal);
  vec3 r2 = cross(surfNormal, sigX);
  float det = dot(sigX, r1);
  if (abs(det) < 1e-8) return surfNormal;
  float dHdx = dFdx(height);
  float dHdy = dFdy(height);
  vec3 surfGrad = sign(det) * (dHdx * r1 + dHdy * r2);
  return normalize(abs(det) * surfNormal - surfGrad * strength);
}`,
      'fragment',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
float hcGroove = ganHoneycombGroove(vHoneycombLocalPos, vHoneycombLocalNormal);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.38, hcGroove * 0.92);`,
      'fragment',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, min(roughnessFactor + 0.34, 0.95), hcGroove);`,
      'fragment',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
normal = ganHoneycombBumpNormal(normal, -vViewPosition, -hcGroove, uHoneycombBump);`,
      'fragment',
    );
  };
  material.needsUpdate = true;
  return material;
}
