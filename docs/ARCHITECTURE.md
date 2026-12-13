# Arquitectura del proyecto / Project Architecture

[English](#english)

## Español

Este documento describe las responsabilidades observadas en la estructura actual. Debe actualizarse cuando cambie la arquitectura.

### Capas principales

- `src/routes/`: rutas y composición de páginas de la aplicación.
- `src/components/`: componentes de interfaz, ajustes y elementos reutilizables.
- `src/game/CubeStage.tsx`: integra React Three Fiber con el motor; conecta cámara, escena, eventos de teclado/puntero, ajustes y callbacks de estado.
- `src/game/engine.ts`: orquesta el ciclo del simulador, estado de juego, piezas, interacción, animaciones, sonido y construcción de escena.
- `src/game/cube-math.ts`: estado lógico del cubo, movimientos y operaciones matemáticas.
- `src/game/gan-skin.ts`: geometrías y perfiles de las piezas.
- `src/game/nucleo-cube.ts`: construcción del núcleo interno.
- `src/game/escenario.ts`: geometría, materiales y texturas del entorno 3D.
- `src/lib/`: utilidades y lógica compartida, incluida la infraestructura de multijugador cuando corresponda.

### Flujo de escena

1. `CubeStage` crea la escena React Three Fiber y construye `CubeEngine`.
2. El motor inicializa el escenario y los elementos del cubo.
3. Los eventos de teclado y puntero se delegan al motor.
4. El motor aplica la lógica de movimiento y anima la representación 3D.
5. Los cambios de estado se notifican a la interfaz para actualizar controles y persistencia.

### Límites de responsabilidad

- La lógica matemática no debe depender de materiales ni de la presentación visual.
- Las geometrías del cubo no deben cambiarse como efecto secundario de ajustes de interfaz.
- El escenario debe mantener separada la construcción del entorno de la lógica de movimientos.
- Los cambios de cámara, iluminación, materiales, geometría y controles deben tener alcance explícito y revisarse como cambios técnicos independientes cuando sea posible.

### Comandos del proyecto

Los scripts reales se definen en `package.json`:

- `npm run dev`: servidor de desarrollo.
- `npm run typecheck`: comprobación TypeScript.
- `npm run lint`: ESLint.
- `npm test`: pruebas Node incluidas en el proyecto.
- `npm run build`: compilación de producción.

## English

This document describes responsibilities observed in the current structure. Update it when the architecture changes.

### Main layers

- `src/routes/`: application routes and page composition.
- `src/components/`: UI components, settings and reusable elements.
- `src/game/CubeStage.tsx`: integrates React Three Fiber with the engine; connects camera, scene, keyboard/pointer events, settings and state callbacks.
- `src/game/engine.ts`: orchestrates the simulator lifecycle, game state, pieces, interaction, animation, sound and scene construction.
- `src/game/cube-math.ts`: logical cube state, moves and mathematical operations.
- `src/game/gan-skin.ts`: piece geometries and profiles.
- `src/game/nucleo-cube.ts`: internal core construction.
- `src/game/escenario.ts`: 3D environment geometry, materials and textures.
- `src/lib/`: shared utilities and logic, including multiplayer infrastructure where applicable.

### Scene flow

1. `CubeStage` creates the React Three Fiber scene and constructs `CubeEngine`.
2. The engine initializes the environment and cube elements.
3. Keyboard and pointer events are delegated to the engine.
4. The engine applies move logic and animates the 3D representation.
5. State changes are reported to the UI to update controls and persistence.

### Responsibility boundaries

- Mathematical logic should not depend on materials or visual presentation.
- Cube geometry should not change as a side effect of UI adjustments.
- Environment construction should remain separate from move logic.
- Camera, lighting, material, geometry and control changes should have explicit scope and, where possible, be reviewed as independent technical changes.

### Project commands

Actual scripts are defined in `package.json`:

- `npm run dev`: development server.
- `npm run typecheck`: TypeScript check.
- `npm run lint`: ESLint.
- `npm test`: Node tests included in the project.
- `npm run build`: production build.
