import {
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
} from 'three';

export type EscenarioBuild = {
  group: Group;
  geometries: BufferGeometry[];
  materials: MeshPhysicalMaterial[];
  textures: [];
};

const ROOM_RADIUS = 11.2;
const FLOOR_Y = -3.5;
const CEILING_Y = 3.5;
const ROOM_HEIGHT = CEILING_Y - FLOOR_Y;
const CURVE_SEGMENTS = 256;

const OCEAN = new Color('#0A6E90');
const SKY = new Color('#7EC8EA');
const MIST = new Color('#F4F8FB');

const OCEAN_CENTER = new Vector3(-8.2, -2.4, -5.6);
const SKY_CENTER = new Vector3(8.4, 2.6, -4.2);
const MIST_CENTER = new Vector3(0.4, 1.8, 7.2);

function replaceShaderChunk(source: string, chunk: string, replacement: string, stage: string): string {
  if (!source.includes(chunk)) {
    throw new Error(`[Escenario] No se encontró ${chunk} en el shader ${stage}.`);
  }
  return source.replace(chunk, replacement);
}

/** Un solo campo de color en el mundo: pared, suelo y techo comparten el mismo degradado. */
function createMeshGradientMaterial(): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color: '#d7eaf3',
    roughness: 0.46,
    metalness: 0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.34,
    sheen: 0.62,
    sheenRoughness: 0.4,
    sheenColor: '#f7fbff',
    specularIntensity: 0.32,
    ior: 1.45,
    envMapIntensity: 0.42,
    side: DoubleSide,
    dithering: true,
  });
  material.name = 'escenario-mesh-gradient';
  material.customProgramCacheKey = () => 'escenario-mesh-gradient-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.escenarioOcean = { value: OCEAN };
    shader.uniforms.escenarioSky = { value: SKY };
    shader.uniforms.escenarioMist = { value: MIST };
    shader.uniforms.escenarioOceanCenter = { value: OCEAN_CENTER };
    shader.uniforms.escenarioSkyCenter = { value: SKY_CENTER };
    shader.uniforms.escenarioMistCenter = { value: MIST_CENTER };

    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <common>',
      '#include <common>\nvarying vec3 vEscenarioWorld;',
      'vertex',
    );
    shader.vertexShader = replaceShaderChunk(
      shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvEscenarioWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      'vertex',
    );

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
uniform vec3 escenarioOcean;
uniform vec3 escenarioSky;
uniform vec3 escenarioMist;
uniform vec3 escenarioOceanCenter;
uniform vec3 escenarioSkyCenter;
uniform vec3 escenarioMistCenter;
varying vec3 vEscenarioWorld;

float escenarioWeight(vec3 p, vec3 center, float sigma) {
  vec3 d = p - center;
  return exp(-dot(d, d) / (sigma * sigma));
}

vec3 escenarioMeshGradient(vec3 p) {
  float wOcean = escenarioWeight(p, escenarioOceanCenter, 14.5);
  float wSky = escenarioWeight(p, escenarioSkyCenter, 14.5);
  float wMist = escenarioWeight(p, escenarioMistCenter, 13.5);
  float sum = wOcean + wSky + wMist;
  return (escenarioOcean * wOcean + escenarioSky * wSky + escenarioMist * wMist) / sum;
}`,
      'fragment',
    );
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      '#include <color_fragment>',
      '#include <color_fragment>\n\tdiffuseColor.rgb = escenarioMeshGradient(vEscenarioWorld);',
      'fragment',
    );
  };
  return material;
}

/** Sala cilíndrica con un mesh gradient continuo. La iluminación permanece en CubeEngine. */
export function createEscenario(): EscenarioBuild {
  const group = new Group();
  group.name = 'escenario-cilindrico';
  const geometries: BufferGeometry[] = [];
  const material = createMeshGradientMaterial();

  const wallGeometry = new CylinderGeometry(
    ROOM_RADIUS,
    ROOM_RADIUS,
    ROOM_HEIGHT,
    CURVE_SEGMENTS,
    1,
    true,
  );
  geometries.push(wallGeometry);
  const wall = new Mesh(wallGeometry, material);
  wall.name = 'escenario-pared-cilindrica';
  wall.position.y = (FLOOR_Y + CEILING_Y) / 2;
  wall.castShadow = false;
  wall.receiveShadow = false;
  group.add(wall);

  const floorGeometry = new CircleGeometry(ROOM_RADIUS, CURVE_SEGMENTS);
  geometries.push(floorGeometry);
  const floor = new Mesh(floorGeometry, material);
  floor.name = 'escenario-suelo';
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.castShadow = false;
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingGeometry = new CircleGeometry(ROOM_RADIUS, CURVE_SEGMENTS);
  geometries.push(ceilingGeometry);
  const ceiling = new Mesh(ceilingGeometry, material);
  ceiling.name = 'escenario-techo';
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEILING_Y;
  ceiling.castShadow = false;
  ceiling.receiveShadow = false;
  group.add(ceiling);

  return { group, geometries, materials: [material], textures: [] };
}
