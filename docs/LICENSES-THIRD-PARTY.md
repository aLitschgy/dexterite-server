# Third-party licenses: dependencies, models and datasets

Every new dependency, model and dataset adds a row here.
No NC (non-commercial) or "research only" clause is accepted.

Transitive npm dependencies are checked with `pnpm licenses list`: at the last check they were
under MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0, MPL-2.0 and CC-BY-4.0
(browser support data).

## Runtime dependencies

| Name      | Version | License | URL                                | Usage                         |
| --------- | ------- | ------- | ---------------------------------- | ----------------------------- |
| Fastify   | 5.12.8  | MIT     | https://github.com/fastify/fastify | HTTP API (`apps/api`)         |
| React     | 19.3.1  | MIT     | https://github.com/facebook/react  | Webapp UI (`apps/web`)        |
| React DOM | 19.3.1  | MIT     | https://github.com/facebook/react  | Webapp rendering (`apps/web`) |

## Development dependencies

| Name                      | Version | License    | URL                                                    | Usage                       |
| ------------------------- | ------- | ---------- | ------------------------------------------------------ | --------------------------- |
| TypeScript                | 6.0.3   | Apache-2.0 | https://github.com/microsoft/TypeScript                | Type checking and API build |
| Vite                      | 8.4.1   | MIT        | https://github.com/vitejs/vite                         | Webapp build and dev server |
| @vitejs/plugin-react      | 6.3.1   | MIT        | https://github.com/vitejs/vite-plugin-react            | React support in Vite       |
| Vitest                    | 5.1.2   | MIT        | https://github.com/vitest-dev/vitest                   | Tests                       |
| ESLint                    | 10.16.0 | MIT        | https://github.com/eslint/eslint                       | Linting                     |
| @eslint/js                | 10.0.1  | MIT        | https://github.com/eslint/eslint                       | ESLint recommended rules    |
| typescript-eslint         | 8.74.0  | MIT        | https://github.com/typescript-eslint/typescript-eslint | TypeScript lint rules       |
| eslint-plugin-react-hooks | 7.1.1   | MIT        | https://github.com/facebook/react                      | React hooks lint rules      |
| globals                   | 17.15.0 | MIT        | https://github.com/sindresorhus/globals                | Global variables for ESLint |
| Prettier                  | 3.10.1  | MIT        | https://github.com/prettier/prettier                   | Formatting                  |
| @types/node               | 24.19.4 | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped     | Node.js type definitions    |
| @types/react              | 19.3.3  | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped     | React type definitions      |
| @types/react-dom          | 19.3.0  | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped     | React DOM type definitions  |

## Models

None: identification runs in `dexterite-inference`.

## Datasets

None yet.
