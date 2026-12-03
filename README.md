# dexterite-server

API (Fastify), webapp (React) and shared `domain` package of Dextérité, an open-source app to
collect the animals you observe in the wild. Publishes the `app` image on GHCR and
`openapi.json` with each release.

License: AGPL-3.0-only. Third-party licenses: [docs/LICENSES-THIRD-PARTY.md](docs/LICENSES-THIRD-PARTY.md).

## Layout

| Path              | Content                                                     |
| ----------------- | ----------------------------------------------------------- |
| `apps/api`        | Fastify API: routes, services and data access               |
| `apps/web`        | React + Vite webapp                                         |
| `packages/domain` | Types and validation rules shared by the API and the webapp |

## Requirements

Node 24 and pnpm 12 (installed directly, not through corepack).

## Development

```sh
pnpm install
docker compose -f compose.dev.yaml up -d --wait   # PostgreSQL + PostGIS + pgvector on :5432
export DATABASE_URL=postgres://dexterite:dexterite@localhost:5432/dexterite
pnpm --filter @dexterite/api dev   # API on http://localhost:3000, runs the TypeScript sources
pnpm --filter @dexterite/web dev   # webapp on http://localhost:5173, proxies /api to the API

pnpm test          # Vitest; the database tests start PostgreSQL with Testcontainers (Docker)
pnpm lint          # ESLint + Prettier check
pnpm typecheck
pnpm check:spdx    # every source file starts with an SPDX header
pnpm build
```

Set `DEXTERITE_DB_PORT` to publish the development database on another port.

Workspace packages export their TypeScript sources under the `@dexterite/source` condition, used
by the dev server, Vite and Vitest; builds use the compiled `dist/` output.

## Database

PostgreSQL 18 with PostGIS and pgvector: the image is built from [`docker/db`](docker/db).
Migrations live in `apps/api/src/db/migrations/` (one file per migration, listed in `index.ts`,
never renamed once released) and the Kysely table types in `apps/api/src/db/schema.ts`; a test
checks that both describe the same columns.

```sh
pnpm --filter @dexterite/api migrate        # apply pending migrations
pnpm --filter @dexterite/api migrate down   # revert the last one
```

The server applies pending migrations at startup unless `DEXTERITE_MIGRATE_ON_START=false`.

## Reference data

Taxa, common names and credited datasets come from a reference bundle built by
`dexterite-inference` (`uv run dexterite export bundle`, format described in its
`docs/reference-bundle.md`):

```sh
pnpm --filter @dexterite/api import-reference /path/to/bundle/2026-12-03
```

The import checks the manifest, the SHA-256 and the header of every file, then runs in one
transaction (about 10 s for 322,000 taxa): on any error the database is left unchanged. It can
be re-run: unchanged rows are not rewritten. A taxon missing from a new bundle is deleted,
unless observations refer to it: it then stays, inactive, with its names. Taxon ids and text
embeddings are kept across imports. Each import is recorded in `reference_release`.

## Configuration

| Variable              | Default   | Meaning                                                         |
| --------------------- | --------- | --------------------------------------------------------------- |
| `PORT`                | `3000`    | API port                                                        |
| `HOST`                | `0.0.0.0` | API listen address                                              |
| `LOG_LEVEL`           | `info`    | Log level (`silent`, `error`, `info`, `debug`...)               |
| `DEXTERITE_LANGUAGES` | `en,fr`   | Available languages (ISO 639 codes); English is always included |
