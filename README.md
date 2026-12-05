# dexterite-server

API (Fastify), webapp (React) and shared `domain` package of Dextérité, an open-source app to
collect the animals you observe in the wild. Publishes the `alitschgy/dexterite` (app) and
`alitschgy/dexterite-db` images on Docker Hub and `openapi.json` with each release. Design and
roadmap: [`dexterite-deploy`](https://github.com/aLitschgy/dexterite-deploy/blob/main/docs/design.md).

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

Workflow, conventions and the Penpot design of the webapp: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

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

In the `app` image, the same command is `import-reference`, with the bundle mounted in the
container: `docker compose exec app import-reference /bundle/2026-12-03`.

The import checks the manifest, the SHA-256 and the header of every file, then runs in one
transaction (about 10 s for 322,000 taxa): on any error the database is left unchanged. It can
be re-run: unchanged rows are not rewritten. A taxon missing from a new bundle is deleted,
unless observations refer to it: it then stays, inactive, with its names. Taxon ids and text
embeddings are kept across imports. Each import is recorded in `reference_release`.

## Docker images

Each tag `vX.Y.Z` publishes two images on Docker Hub, for `linux/amd64` and `linux/arm64`
(`.github/workflows/release.yml`), and creates the GitHub release with `openapi.json`:

| Image                    | Content                                                              |
| ------------------------ | -------------------------------------------------------------------- |
| `alitschgy/dexterite`    | The API, which also serves the built webapp under `/` (`Dockerfile`) |
| `alitschgy/dexterite-db` | PostgreSQL 18 with PostGIS and pgvector (`docker/db/Dockerfile`)     |

Tags: `0.1.0`, `0.1` (and `1` from version 1). The deployment (compose file, Traefik, backups,
upgrades) lives in the `dexterite-deploy` repository. To build and test the images locally:

```sh
docker build --build-arg VERSION=0.1.0 -t alitschgy/dexterite:dev .
docker build -t alitschgy/dexterite-db:dev docker/db
scripts/smoke-image.sh alitschgy/dexterite:dev alitschgy/dexterite-db:dev 0.1.0
```

To release: set the version in the four `package.json` files, add its section to
`CHANGELOG.md`, run `pnpm openapi`, merge, then push the tag (`git tag v0.1.0 && git push
origin v0.1.0`). The workflow refuses a tag that does not match `package.json`.

## Configuration

| Variable                     | Default    | Meaning                                                                              |
| ---------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| `PORT`                       | `3000`     | API port                                                                             |
| `HOST`                       | `0.0.0.0`  | API listen address                                                                   |
| `LOG_LEVEL`                  | `info`     | Log level (`silent`, `error`, `info`, `debug`...)                                    |
| `DEXTERITE_LANGUAGES`        | `en,fr`    | Available languages (ISO 639 codes); English is always included                      |
| `DATABASE_URL`               | (required) | PostgreSQL connection string                                                         |
| `DEXTERITE_MIGRATE_ON_START` | `true`     | Apply pending migrations at startup                                                  |
| `DEXTERITE_SESSION_DAYS`     | (unset)    | Days (1–365) without activity after which a session expires; locks the admin setting |
| `DEXTERITE_GEOCODER_URL`     | (unset)    | Photon-compatible reverse geocoder for place names; locks the admin setting          |
| `DEXTERITE_VERSION`          | (package)  | Version shown in the administration; the release images set it                       |
| `DEXTERITE_SECURE_COOKIES`   | `true`     | Send the session cookie over HTTPS only (browsers accept it on `http://localhost`)   |
| `DEXTERITE_WEB_DIR`          | (unset)    | Folder of the built webapp, served under `/`; the image sets `/app/web`              |
| `DEXTERITE_TRUST_PROXY`      | `false`    | Trust `X-Forwarded-*` headers: set it behind a reverse proxy such as Traefik         |

Without `DEXTERITE_SESSION_DAYS` and `DEXTERITE_GEOCODER_URL`, administrators set the session
length (7, 30 or 90 days, 30 by default) and the geocoder in **Administration · Instance**, along
with the instance name, the contact email and the default language. A variable that is set wins:
the page then shows the setting read-only.

### Place names (optional reverse geocoder)

When an observation has a position, the server asks a reverse geocoder for a place name
("Bois de Vincennes, Paris") and stores it with the observation; the check-off sheet shows it
before saving. Without a geocoder, coordinates are shown. The server calls
`{url}/reverse?lat=…&lon=…&lang=…&limit=1` (the [Photon](https://github.com/komoot/photon) API),
with a 3 s timeout; a failure never blocks a check-off.

The geocoder receives the positions of observations: **prefer one you host**. The deployment
guide (`dexterite-deploy`) recommends a self-hosted Photon. Examples:

```sh
# Environment variable (locks the setting in the administration)
DEXTERITE_GEOCODER_URL=https://photon.example.org

# Self-hosted Photon in the same compose project (Photon listens on 2322)
DEXTERITE_GEOCODER_URL=http://photon:2322

# Or, without the variable: Administration · Instance · Reverse geocoder
#   https://photon.example.org
```

`https://photon.komoot.io` works for a try, but it is a public demo with a fair-use policy:
do not use it in production.

## API

The API lives under `/api/v1` and is described by [`openapi.json`](openapi.json) (OpenAPI 3.1),
generated from the route schemas; the schemas themselves come from `packages/domain`, shared with
the webapp. CI fails when the committed document is out of date:

```sh
pnpm openapi         # regenerate openapi.json
pnpm check:openapi   # check that it is up to date
```

| Area         | Routes                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts     | `POST /setup`; `GET /invitations/:token`; `POST /auth/signup`, `/auth/login`, `/auth/logout`; `GET`, `PATCH`, `DELETE /account`; `POST /account/password`; `GET /account/export` |
| Admin        | `GET /admin/overview`, `/admin/reference`; `GET`, `PATCH /admin/instance`; `GET /admin/users?q=&role=`; `GET`, `POST /admin/invitations`; `POST /admin/invitations/:id/revoke`   |
| Taxa         | `GET /taxa/search?q=&lang=`, `GET /taxa/:id`                                                                                                                                     |
| Observations | `POST`, `GET /observations`; `GET`, `PATCH`, `DELETE /observations/:id`; `GET /dex?group=&from=&to=&bbox=`                                                                       |
| Instance     | `GET /instance` (name, languages, version, setup needed), `GET /credits`; `GET /places/reverse?latitude=&longitude=&lang=`                                                       |

- **Accounts**: nobody can sign up on their own. On first launch, while the database has no
  account, the webapp opens a setup page that creates the first account, an administrator
  (`POST /setup`, refused once an account exists). **Do not expose a server to the internet
  before it is set up**: until then, whoever reaches it first becomes its administrator.
  Administrators then create invitation links (`/invite/<token>`), usable a given number of
  times (up to 1,000) until a date (up to a year ahead), and can revoke them. Sign-up needs a
  link that still works; its uses are counted in the same statement, so two sign-ups cannot
  take its last use. The last administrator cannot delete their account. Instances that had
  accounts before invitations existed make their oldest account administrator.
- **Sessions**: an opaque random token in an `HttpOnly`, `SameSite=Lax` cookie; the database
  stores only its SHA-256. A session expires after the configured number of days without use.
  Passwords are hashed with Argon2id. Writes from another origin are refused (`Origin` check).
- **Rate limiting**: the routes that check a password accept 10 attempts per minute and per IP.
- **Errors**: `{ "error": code, "message": text, "issues": [{ "path", "code" }] }`; `path` is a
  JSON pointer into the request and `code` a stable identifier the webapp translates.
- **Language of species names**: the `lang` parameter, then the account language, then
  `Accept-Language`, among `DEXTERITE_LANGUAGES`; English otherwise. A taxon without a name in
  that language comes with `commonName: null`: show its scientific name.
- **Search**: active species whose common name in that language, or scientific name, matches
  (trigrams, without accents or case); exact names first, then prefixes, then similarity, then
  the most photographed species on GBIF.

## Webapp

React 19 + Vite, in `apps/web`. It talks to the API of the server it is served from (same
origin, session cookie); `pnpm --filter @dexterite/web dev` proxies `/api` to the local API.

| Path                    | Content                                                                      |
| ----------------------- | ---------------------------------------------------------------------------- |
| `src/styles/tokens.css` | Design tokens of the Penpot file "Dextérité UI", as CSS variables            |
| `src/theme`             | Light (Catppuccin Latte) and dark (Mocha) themes; system by default          |
| `src/i18n`              | i18next; English is the source locale (`locales/en.json`), French translated |
| `src/api`               | API client and TanStack Query hooks                                          |
| `src/ui`                | Components: buttons, fields, sheets, skeletons, "Coming soon" badge…         |
| `src/features`          | Pages: login, setup, sign-up, dex, search, species, map, settings, admin…    |

- **Theme**: system, light or dark, kept in `localStorage` (`dexterite.theme`). An inline script
  in `index.html` applies it before the first paint.
- **Language**: the account setting, then the language picked on the login page, then the
  browser languages, then the default language of the instance, among the languages translated
  and enabled on the instance (`DEXTERITE_LANGUAGES`); English otherwise. Species names follow
  it: without a name in that language, the scientific name is shown.
- **Loading**: pages show skeletons while the server answers, after 150 ms (no flash on fast
  answers); the pulse stops with `prefers-reduced-motion`.
- **Administration**: for administrators, from the profile menu: overview (figures, versions of
  the app, API, database schema and bundle format), users and invitation links, reference data
  (current release, datasets, history) and instance settings. Account actions (roles, password
  reset, disabling, deletion) are not available yet.
- **Not available yet**: photos (gallery upload, identification) and the update of the
  reference data from the administration are shown with a "Coming soon" badge; the update
  button explains what it will do in a tooltip.
- **Logo**: the `dexterite` icon (`src/ui/icons/DexteriteIcon.tsx`), drawn from the Lucide
  `bird` icon (ISC); edit its paths there to change the logo everywhere.
- **Map**: MapLibre GL on OpenFreeMap tiles (OpenStreetMap data), loaded with the map page only.

```sh
pnpm test                        # includes the component tests (Vitest, jsdom)
pnpm --filter @dexterite/web exec playwright install chromium   # once
pnpm test:e2e                    # Playwright: mobile and desktop, dark and light
```

The end-to-end tests fake the API in the browser (`apps/web/e2e/fake-api.ts`): they need neither
the API nor a database.
