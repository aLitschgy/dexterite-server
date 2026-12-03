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
pnpm --filter @dexterite/api dev   # API on http://localhost:3000, runs the TypeScript sources
pnpm --filter @dexterite/web dev   # webapp on http://localhost:5173, proxies /api to the API

pnpm test          # Vitest
pnpm lint          # ESLint + Prettier check
pnpm typecheck
pnpm check:spdx    # every source file starts with an SPDX header
pnpm build
```

Workspace packages export their TypeScript sources under the `@dexterite/source` condition, used
by the dev server, Vite and Vitest; builds use the compiled `dist/` output.

## Configuration

| Variable              | Default   | Meaning                                                         |
| --------------------- | --------- | --------------------------------------------------------------- |
| `PORT`                | `3000`    | API port                                                        |
| `HOST`                | `0.0.0.0` | API listen address                                              |
| `LOG_LEVEL`           | `info`    | Log level (`silent`, `error`, `info`, `debug`...)               |
| `DEXTERITE_LANGUAGES` | `en,fr`   | Available languages (ISO 639 codes); English is always included |
