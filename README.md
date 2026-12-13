# ZŪN CUBE

**Simulador web interactivo de Rubik 3×3 en 3D.**  
Proyecto original de **NetTiss Software**.

ZŪN CUBE es un simulador web de cubo de Rubik 3×3 desarrollado con React, TypeScript y Three.js. El repositorio está abierto a contribuciones responsables: cada autor conserva los derechos sobre sus aportaciones y la procedencia del proyecto original debe permanecer visible.

[English version](README.en.md) · [Contribuir](CONTRIBUTING.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Licencia](LICENSE) · [Derechos y atribución](COPYRIGHT.md)

## Proyecto

- **Desarrollo original:** NetTiss Software.
- **Sitio web:** https://cuborubikgame.vercel.app
- **Repositorio:** https://github.com/nettisssoftware/CuboRubik
- **Estado:** en desarrollo.

## Funciones

- Simulación interactiva de un cubo de Rubik 3×3 en 3D.
- Giros de capas y controles de interacción.
- Escenario 3D y geometrías personalizadas.
- Ajustes de experiencia, sonido, movimiento y guardado local.

La implementación y las funciones pueden cambiar durante el desarrollo. Consulta el código y el historial del repositorio para conocer el estado exacto.

## Tecnologías

- React 19 y TypeScript.
- Three.js y React Three Fiber.
- TanStack Start / TanStack Router.
- Vite 8 y Tailwind CSS 4.

Las dependencias y versiones exactas están declaradas en `package.json` y `package-lock.json`.

## Requisitos

- Node.js 22.12 o posterior de la rama 22.
- npm incluido con Node.js.
- Git.

## Instalación local

```bash
git clone https://github.com/nettisssoftware/CuboRubik.git
cd CuboRubik
npm install
npm run dev
```

El servidor de desarrollo se inicia en el puerto 8080. Vite muestra la dirección local disponible.

## Comprobaciones

Antes de enviar una contribución, ejecuta:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) para el flujo de ramas, Pull Requests y aceptación del acuerdo de contribución.

## Autoría, contribuciones y licencia

El proyecto original y sus derechos de autor corresponden a **NetTiss Software**. Las personas colaboradoras conservan los derechos de autor sobre sus aportaciones originales; no se les exige ceder la propiedad de su código.

El proyecto se distribuye bajo **GNU Affero General Public License v3.0 (AGPL-3.0-only)**. Las versiones modificadas distribuidas o ejecutadas como servicio de red deben cumplir las obligaciones de la licencia, incluida la disponibilidad del código fuente correspondiente cuando corresponda, la conservación de avisos y la identificación de modificaciones.

Toda versión derivada debe reconocer el origen del proyecto y no puede presentarse engañosamente como creación original de otra persona. Una atribución apropiada es:

> ZŪN CUBE — proyecto original desarrollado por NetTiss Software.  
> Modificaciones y ampliaciones realizadas por [nombre o equipo].

Los derechos sobre cada contribución siguen perteneciendo a su autor. La incorporación de contribuciones se rige por el [Acuerdo de licencia de contribución](CONTRIBUTOR_LICENSE_AGREEMENT.md) y las condiciones explicadas en [COPYRIGHT.md](COPYRIGHT.md).

El cambio de Apache License 2.0 a AGPL-3.0-only se aplica a la versión actual desde este cambio. Las versiones y copias distribuidas anteriormente bajo Apache 2.0 conservan los permisos concedidos bajo esa licencia; el cambio no es retroactivo. Consulta [LICENSE-APACHE-2.0](LICENSE-APACHE-2.0).\n\nLa licencia no concede derechos sobre marcas, nombres comerciales, logotipos o identidad visual de NetTiss Software o ZŪN CUBE.

## Colaboración responsable

Lee antes de participar:

- [Guía para contribuir](CONTRIBUTING.md)
- [Código de conducta](CODE_OF_CONDUCT.md)
- [Seguridad](SECURITY.md)
- [Arquitectura del proyecto](docs/ARCHITECTURE.md)

Las contribuciones se proponen mediante Pull Requests. No se debe asumir que una propuesta está aceptada hasta que sea revisada y fusionada por el equipo mantenedor.

---

© NetTiss Software. Proyecto original ZŪN CUBE.
