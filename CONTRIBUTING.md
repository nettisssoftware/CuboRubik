# Guía de contribución / Contributing Guide

[English](#english)

Esta guía define cómo colaborar con ZŪN CUBE de forma técnica, transparente y respetuosa. Al participar, se espera que leas también el [Código de conducta](CODE_OF_CONDUCT.md), el [CLA](CONTRIBUTOR_LICENSE_AGREEMENT.md) y las condiciones de [derechos y atribución](COPYRIGHT.md).

## Español

### 1. Antes de empezar

- Revisa los Issues existentes y la documentación.
- Para cambios grandes, abre primero un Issue o discusión en el Pull Request para acordar el enfoque.
- No trabajes sobre funcionalidades o archivos sensibles sin coordinarlo con el mantenedor.
- No incluyas secretos, claves, tokens, credenciales ni datos personales.

### 2. Flujo de trabajo

1. Haz un fork del repositorio.
2. Crea una rama descriptiva desde `main`.
3. Mantén cada Pull Request enfocado en un propósito.
4. Actualiza documentación y pruebas cuando el cambio lo requiera.
5. Ejecuta las comprobaciones indicadas abajo.
6. Abre un Pull Request hacia `main` y completa la declaración de aceptación del CLA.

Nombres sugeridos: `feature/nombre`, `fix/nombre`, `docs/nombre`, `refactor/nombre`, `test/nombre`.

No envíes Pull Requests que mezclen cambios no relacionados. No reescribas ni fuerces el historial de ramas compartidas.

### 3. Reglas técnicas

- Respeta la arquitectura y las responsabilidades de cada módulo.
- Evita cambios fuera del alcance acordado.
- No añadas dependencias sin explicar su necesidad y coste.
- No cambies geometría, materiales, cámara, iluminación, controles o persistencia como efecto secundario de otra tarea.
- Mantén TypeScript estricto y el estilo existente.
- Añade o actualiza pruebas cuando modifiques lógica verificable.
- Describe claramente los cambios visuales y cómo se comprobaron.

### 4. Comprobaciones locales

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

Incluye en el Pull Request qué comandos ejecutaste y si alguno falló. No afirmes que una prueba pasó si no la ejecutaste.

### 5. Revisión y aceptación

- Todo cambio requiere revisión de los mantenedores.
- El mantenedor puede solicitar ajustes, pruebas, documentación o dividir el Pull Request.
- La aprobación técnica no implica transferencia de derechos de autor.
- La fusión no autoriza a borrar avisos de autoría ni a presentar el proyecto original como obra de otra persona.
- La inclusión de código requiere aceptar el [Contributor License Agreement](CONTRIBUTOR_LICENSE_AGREEMENT.md). Cada contribuyente conserva la titularidad de su aportación y concede únicamente los permisos definidos allí.

### 6. Atribución

Las versiones derivadas públicas deben identificar el proyecto original y señalar que han sido modificadas. Ejemplo:

> Basado en ZŪN CUBE, proyecto original desarrollado por NetTiss Software.  
> Modificaciones y ampliaciones: [nombre del colaborador/equipo].

No uses expresiones como «desarrollado originalmente por [colaborador]» para describir el simulador completo. Sí puedes identificarte como autor de una función, módulo o ampliación concreta que hayas creado.

### 7. Conducta

Sé respetuoso, argumenta con datos, acepta revisiones técnicas y no hostigues a otros participantes. Los desacuerdos se resuelven mediante discusión profesional y moderación del mantenedor.

## English

### 1. Before you start

- Review existing Issues and documentation.
- For substantial changes, open an Issue or discuss the approach in advance.
- Coordinate changes to sensitive functionality or files with the maintainer.
- Never commit secrets, keys, tokens, credentials or personal data.

### 2. Workflow

1. Fork the repository.
2. Create a descriptive branch from `main`.
3. Keep each Pull Request focused on one purpose.
4. Update documentation and tests when needed.
5. Run the checks listed below.
6. Open a Pull Request against `main` and complete the CLA acceptance declaration.

Suggested branch names: `feature/name`, `fix/name`, `docs/name`, `refactor/name`, `test/name`.

Do not combine unrelated changes in one Pull Request. Do not rewrite or force-push shared branch history.

### 3. Technical standards

- Respect module boundaries and architecture.
- Avoid changes outside the agreed scope.
- Explain the need and cost before adding dependencies.
- Do not change geometry, materials, camera, lighting, controls or persistence as an unrelated side effect.
- Follow the existing TypeScript conventions.
- Add or update tests when changing testable logic.
- Describe visual changes and how they were verified.

### 4. Local checks

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

State which commands you ran and whether any failed. Never claim a check passed if you did not run it.

### 5. Review and acceptance

- All changes require maintainer review.
- Maintainers may request revisions, tests, documentation or a smaller Pull Request.
- Technical approval does not transfer copyright.
- Merging does not authorize removal of authorship notices or misrepresentation of the original project.
- Code inclusion requires acceptance of the [Contributor License Agreement](CONTRIBUTOR_LICENSE_AGREEMENT.md). Each contributor retains ownership of their contribution and grants only the permissions defined there.

### 6. Attribution

Public derivative versions must identify the original project and state that they have been modified. Example:

> Based on ZŪN CUBE, originally developed by NetTiss Software.  
> Modifications and extensions by [contributor/team].

Do not describe the entire simulator as originally developed by a contributor. You may identify yourself as the author of a specific feature, module or extension you created.

### 7. Conduct

Be respectful, support technical arguments with evidence, accept technical review and do not harass participants. Resolve disagreements through professional discussion and maintainer moderation.
