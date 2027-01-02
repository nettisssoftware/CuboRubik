import {
  BufferGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  type Material,
} from 'three';

/**
 * Núcleo esférico integral.
 *
 * La esfera comparte exactamente el radio SHELL_RADIUS usado por el molde
 * interior de centros, aristas y esquinas en gan-skin.ts. No hay brazos,
 * casquillos, anillos ni piezas auxiliares: solo una superficie esférica.
 */

/** Debe coincidir con SPACING en engine.ts. */
export const CUBE_SPACING = 1.04;

/** Debe coincidir con SIZE / 2 de gan-skin (SIZE = 0.94). */
export const FACE_OFFSET = 0.47;

/**
 * Radio común de contacto entre la esfera y las superficies interiores
 * moldeadas de las 12 aristas, 8 esquinas y 6 centros.
 */
export const SHELL_RADIUS = 1.26;

/** La tapa exterior y su bisel no se modifican al moldear el interior. */
export const EXTERIOR_Z = -0.05;

/**
 * Desactiva el antiguo tope de profundidad de gan-skin.ts.
 * La proyección radial debe llevar cada vértice interior hasta SHELL_RADIUS,
 * sin truncar la curvatura ni introducir una separación respecto de la esfera.
 */
export const MIN_INNER_Z = Number.POSITIVE_INFINITY;

/** Holgura mínima (0.002) respecto a SHELL_RADIUS para evitar penetración por teselado y z-fighting. */
const CORE_RADIUS = SHELL_RADIUS - 0.002;

export type NucleoBuild = {
  group: Group;
  /** Se conserva la interfaz para no alterar el motor; el núcleo no tiene brazos. */
  arms: Record<string, Group>;
  geometries: BufferGeometry[];
  materials: Material[];
};

export function createNucleoCore(): NucleoBuild {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const group = new Group();

  group.name = 'nucleo-esferico';
  group.userData.isNucleo = true;

  const coreMaterial = new MeshPhysicalMaterial({
    color: '#4f0000',
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  materials.push(coreMaterial);

  const sphereGeometry = new SphereGeometry(CORE_RADIUS, 64, 48);
  geometries.push(sphereGeometry);

  const sphere = new Mesh(sphereGeometry, coreMaterial);
  sphere.name = 'nucleo-esfera';
  sphere.renderOrder = 2;
  sphere.castShadow = false;
  sphere.receiveShadow = false;
  group.add(sphere);

  // El GAN 16 observado utiliza una esfera continua, sin brazos hacia centros.
  // El mapa vacío mantiene compatible la interfaz consumida por engine.ts.
  return {
    group,
    arms: {},
    geometries,
    materials,
  };
}
