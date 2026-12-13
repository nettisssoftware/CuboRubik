# ZŪN CUBE

**Interactive 3D web Rubik's Cube 3×3 simulator.**  
Original project by **NetTiss Software**.

ZŪN CUBE is a web-based 3×3 Rubik's Cube simulator built with React, TypeScript and Three.js. The repository welcomes responsible contributions: each author retains rights to their own contributions, while the origin of the original project must remain clearly acknowledged.

[Versión en español](README.md) · [Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [License](LICENSE) · [Copyright and attribution](COPYRIGHT.md)

## Project

- **Original development:** NetTiss Software.
- **Website:** https://cuborubikgame.vercel.app
- **Repository:** https://github.com/nettisssoftware/CuboRubik
- **Status:** in development.

## Features

- Interactive 3D simulation of a 3×3 Rubik's Cube.
- Layer turns and interaction controls.
- 3D environment and custom geometry.
- Experience, sound, motion and local-save settings.

Implementation details and features may change during development. Check the source code and repository history for the current state.

## Technology

- React 19 and TypeScript.
- Three.js and React Three Fiber.
- TanStack Start / TanStack Router.
- Vite 8 and Tailwind CSS 4.

Exact dependencies and versions are declared in `package.json` and `package-lock.json`.

## Requirements

- Node.js 22.12 or later in the 22.x line.
- npm, included with Node.js.
- Git.

## Local setup

```bash
git clone https://github.com/nettisssoftware/CuboRubik.git
cd CuboRubik
npm install
npm run dev
```

The development server starts on port 8080. Vite prints the available local URL.

## Checks

Run these commands before submitting a contribution:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch workflow, Pull Requests and contributor agreement.

## Authorship, contributions and license

The original project and its original copyright belong to **NetTiss Software**. Contributors retain copyright in their original contributions; they are not required to assign ownership of their code.

The project is distributed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)**. Modified versions that are conveyed or operated as network services must comply with the license, including applicable source-code availability, preservation of notices and identification of modifications.

Every derivative version must acknowledge the project's origin and must not falsely present the original project as someone else's creation. An appropriate attribution is:

> ZŪN CUBE — original project developed by NetTiss Software.  
> Modifications and extensions by [name or team].

Rights in each contribution remain with its author. Contributions are governed by the [Contributor License Agreement](CONTRIBUTOR_LICENSE_AGREEMENT.md) and the terms explained in [COPYRIGHT.md](COPYRIGHT.md).

The change from Apache License 2.0 to AGPL-3.0-only applies to the current version from this change onward. Earlier versions and copies distributed under Apache 2.0 retain the permissions granted under that license; this change is not retroactive. See [LICENSE-APACHE-2.0](LICENSE-APACHE-2.0).

The license does not grant rights to NetTiss Software's or ZŪN CUBE's trademarks, trade names, logos or visual identity.

## Responsible collaboration

Please read before participating:

- [Contributing guide](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md)
- [Project architecture](docs/ARCHITECTURE.md)

Contributions are submitted through Pull Requests. A proposal is not accepted until it has been reviewed and merged by the maintainers.

---

© NetTiss Software. Original ZŪN CUBE project.
