# Third-party licenses: dependencies, models and datasets

Every new dependency, model and dataset adds a row here.
No NC (non-commercial) or "research only" clause is accepted.

Transitive npm dependencies are checked with `pnpm licenses list`: at the last check they were
under MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0, MPL-2.0, CC-BY-4.0
(browser support data) and Unlicense (tweetnacl, a development dependency of Testcontainers).

## Runtime dependencies

| Name                           | Version | License      | URL                                                      | Usage                                                                    |
| ------------------------------ | ------- | ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------ |
| Fastify                        | 5.12.8  | MIT          | https://github.com/fastify/fastify                       | HTTP API (`apps/api`)                                                    |
| React                          | 19.3.1  | MIT          | https://github.com/facebook/react                        | Webapp UI (`apps/web`)                                                   |
| React DOM                      | 19.3.1  | MIT          | https://github.com/facebook/react                        | Webapp rendering (`apps/web`)                                            |
| TypeBox                        | 1.4.7   | MIT          | https://github.com/sinclairzx81/typebox                  | Shared schemas and validation (`packages/domain`)                        |
| @fastify/cookie                | 11.1.5  | MIT          | https://github.com/fastify/fastify-cookie                | Session cookie (`apps/api`)                                              |
| @fastify/rate-limit            | 11.3.0  | MIT          | https://github.com/fastify/fastify-rate-limit            | Limits password attempts (`apps/api`)                                    |
| @fastify/static                | 11.0.0  | MIT          | https://github.com/fastify/fastify-static                | Serves the built webapp (`apps/api`)                                     |
| @fastify/swagger               | 9.9.5   | MIT          | https://github.com/fastify/fastify-swagger               | OpenAPI document (`apps/api`)                                            |
| @fastify/type-provider-typebox | 6.3.0   | MIT          | https://github.com/fastify/fastify-type-provider-typebox | Route types from TypeBox schemas (`apps/api`)                            |
| @node-rs/argon2                | 2.2.2   | MIT          | https://github.com/napi-rs/node-rs                       | Password hashing, Argon2id (`apps/api`)                                  |
| Kysely                         | 0.29.9  | MIT          | https://github.com/kysely-org/kysely                     | SQL query builder and migrations (`apps/api`)                            |
| pg (node-postgres)             | 8.23.1  | MIT          | https://github.com/brianc/node-postgres                  | PostgreSQL client (`apps/api`)                                           |
| pg-copy-streams                | 7.0.0   | MIT          | https://github.com/brianc/node-pg-copy-streams           | COPY of the reference bundle (`apps/api`)                                |
| React Router                   | 8.5.3   | MIT          | https://github.com/remix-run/react-router                | Webapp routing (`apps/web`)                                              |
| TanStack Query                 | 5.108.4 | MIT          | https://github.com/TanStack/query                        | Server state and caching (`apps/web`)                                    |
| i18next                        | 27.2.10 | MIT          | https://github.com/i18next/i18next                       | Translations (`apps/web`)                                                |
| react-i18next                  | 18.0.3  | MIT          | https://github.com/i18next/react-i18next                 | React bindings of i18next (`apps/web`)                                   |
| React Aria Components          | 1.23.0  | Apache-2.0   | https://github.com/adobe/react-spectrum                  | Accessible UI components (`apps/web`)                                    |
| Lucide React                   | 1.87.0  | ISC          | https://github.com/lucide-icons/lucide                   | Icons (`apps/web`); the `dexterite` logo is derived from its `bird` icon |
| @fontsource-variable/inter     | 5.3.0   | OFL-1.1      | https://github.com/fontsource/font-files                 | Inter font, self-hosted (`apps/web`)                                     |
| MapLibre GL JS                 | 6.20.0  | BSD-3-Clause | https://github.com/maplibre/maplibre-gl-js               | Observation map (`apps/web`)                                             |

## Container images

The published images are built on these bases. Each base image carries its own packages and
their licenses (Alpine and Debian packages).

| Name                                | Version | License                       | URL                                        | Usage                                                  |
| ----------------------------------- | ------- | ----------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| Node.js (`node:24-alpine`)          | 24      | MIT (Node.js), image MIT      | https://github.com/nodejs/docker-node      | Base of the `alitschgy/dexterite` image                |
| PostgreSQL (`postgres:18-trixie`)   | 18      | PostgreSQL License, image MIT | https://github.com/docker-library/postgres | Base of the `alitschgy/dexterite-db` image             |
| PostGIS (PostgreSQL apt repository) | 3.7.0   | GPL-2.0-or-later              | https://postgis.net                        | Geography types and queries (`alitschgy/dexterite-db`) |
| pgvector                            | 0.8.7   | PostgreSQL                    | https://github.com/pgvector/pgvector       | Vector search (`alitschgy/dexterite-db`)               |

## Development dependencies

| Name                         | Version | License    | URL                                                      | Usage                                |
| ---------------------------- | ------- | ---------- | -------------------------------------------------------- | ------------------------------------ |
| TypeScript                   | 6.0.3   | Apache-2.0 | https://github.com/microsoft/TypeScript                  | Type checking and API build          |
| Vite                         | 8.4.1   | MIT        | https://github.com/vitejs/vite                           | Webapp build and dev server          |
| @vitejs/plugin-react         | 6.3.1   | MIT        | https://github.com/vitejs/vite-plugin-react              | React support in Vite                |
| Vitest                       | 5.1.2   | MIT        | https://github.com/vitest-dev/vitest                     | Tests                                |
| ESLint                       | 10.16.0 | MIT        | https://github.com/eslint/eslint                         | Linting                              |
| @eslint/js                   | 10.0.1  | MIT        | https://github.com/eslint/eslint                         | ESLint recommended rules             |
| typescript-eslint            | 8.74.0  | MIT        | https://github.com/typescript-eslint/typescript-eslint   | TypeScript lint rules                |
| eslint-plugin-react-hooks    | 7.1.1   | MIT        | https://github.com/facebook/react                        | React hooks lint rules               |
| globals                      | 17.15.0 | MIT        | https://github.com/sindresorhus/globals                  | Global variables for ESLint          |
| Prettier                     | 3.10.1  | MIT        | https://github.com/prettier/prettier                     | Formatting                           |
| @types/node                  | 24.19.4 | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped       | Node.js type definitions             |
| @types/react                 | 19.3.3  | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped       | React type definitions               |
| @types/react-dom             | 19.3.0  | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped       | React DOM type definitions           |
| Testcontainers               | 12.2.2  | MIT        | https://github.com/testcontainers/testcontainers-node    | PostgreSQL for the database tests    |
| @testcontainers/postgresql   | 12.2.2  | MIT        | https://github.com/testcontainers/testcontainers-node    | PostgreSQL module of Testcontainers  |
| @types/pg                    | 8.23.1  | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped       | pg type definitions                  |
| @types/pg-copy-streams       | 1.2.5   | MIT        | https://github.com/DefinitelyTyped/DefinitelyTyped       | pg-copy-streams type definitions     |
| Playwright Test              | 1.65.2  | Apache-2.0 | https://github.com/microsoft/playwright                  | Webapp end-to-end tests              |
| Testing Library (React)      | 16.3.3  | MIT        | https://github.com/testing-library/react-testing-library | Webapp component tests               |
| Testing Library (DOM)        | 10.4.2  | MIT        | https://github.com/testing-library/dom-testing-library   | Queries of the component tests       |
| Testing Library (user-event) | 14.6.14 | MIT        | https://github.com/testing-library/user-event            | User interactions in component tests |
| jsdom                        | 31.0.1  | MIT        | https://github.com/jsdom/jsdom                           | DOM for the component tests          |

## Design assets

| Name               | Version | License | URL                                   | Usage                                                        |
| ------------------ | ------- | ------- | ------------------------------------- | ------------------------------------------------------------ |
| Catppuccin palette | 1.8.0   | MIT     | https://github.com/catppuccin/palette | Colours of the light (Latte) and dark (Mocha) themes, copied |

## Models

None: identification runs in `dexterite-inference`.

## Datasets

Not stored in this repository: loaded into the database from the reference bundle built by
`dexterite-inference` (`import-reference`). The `dataset` table lists every credited source of
the imported bundle, with its license and DOI.

| Name                                             | Version                             | License                                                       | URL                                    | Usage                                                                             |
| ------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------- |
| GBIF Backbone Taxonomy                           | 2023-08-28                          | CC-BY-4.0                                                     | https://doi.org/10.15468/39omei        | Taxa and hierarchy (GBIF key as pivot identifier)                                 |
| Wikidata                                         | snapshot of the bundle (2026-12-02) | CC0-1.0                                                       | https://www.wikidata.org               | Common names (P1843 and labels), Wikidata items                                   |
| GBIF vernacular names (Backbone source datasets) | with the Backbone                   | CC0-1.0 or CC-BY-4.0 per dataset, NC excluded                 | https://www.gbif.org                   | Fallback common names; each name keeps its source dataset                         |
| GBIF.org occurrence counts                       | snapshot of the bundle (2026-12-02) | Counts only, no record redistributed                          | https://www.gbif.org/occurrence/search | Species selection and search ranking                                              |
| OpenStreetMap, through OpenFreeMap tiles         | live tiles                          | ODbL-1.0 (data), OpenMapTiles schema BSD-3-Clause / CC-BY-4.0 | https://openfreemap.org                | Background of the map, loaded by the browser, attributed on the map, never stored |
