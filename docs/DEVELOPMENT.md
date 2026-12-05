# Development guide

How to work on `dexterite-server`. The [README](../README.md) describes the layout, the
commands, the configuration and the API; this guide covers the workflow, the conventions and
the design of the webapp.

## Links

| What                    | Where                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI design (Penpot)      | [Dextérité UI](https://design.penpot.app/#/workspace?team-id=124ca123-b2be-80ce-8008-ea331fbfff07&file-id=eefcddd4-c46e-813b-8009-0a75dea59d81) (invite only) |
| Scope and architecture  | `docs/design.md` in the `dexterite-deploy` repository                                                                                                         |
| Phases and open tasks   | `docs/roadmap.md` in `dexterite-deploy`, and GitHub issues (one milestone per phase)                                                                          |
| Reference bundle format | `docs/reference-bundle.md` in the `dexterite-inference` repository                                                                                            |
| Public API              | [`openapi.json`](../openapi.json)                                                                                                                             |
| Third-party licenses    | [`LICENSES-THIRD-PARTY.md`](LICENSES-THIRD-PARTY.md)                                                                                                          |

## Getting started

1. Install Node 24 (see `.node-version`) and pnpm 12 directly, not through corepack.
2. `pnpm install`
3. Start the database: `docker compose -f compose.dev.yaml up -d --wait`, then
   `export DATABASE_URL=postgres://dexterite:dexterite@localhost:5432/dexterite`.
4. Import a reference bundle (see the README, "Reference data"), or the search stays empty.
5. Run the API (`pnpm --filter @dexterite/api dev`) and the webapp
   (`pnpm --filter @dexterite/web dev`), then open <http://localhost:5173>. The first visit
   opens the setup page, which creates the administrator account.

## Workflow

- Work phase by phase, following the roadmap. Each phase starts with a written plan; code
  comes after the plan is agreed.
- One branch per step, named `phase-<n>/<step>-<topic>` (e.g. `phase-1/06-web`), merged into
  `main` through a pull request.
- Tests are written before merging. CI (`.github/workflows/ci.yml`) runs, in order:
  `check:spdx`, `lint`, `typecheck`, `check:openapi`, `test`, `build`, then the Playwright
  tests and a smoke test of the Docker images. Run the same commands locally before pushing.

## Conventions

- **English everywhere**: code, comments, logs, error messages, commits, pull requests, docs.
- **SPDX header** `AGPL-3.0-only` at the top of every source file (`pnpm check:spdx`).
- **TypeScript strict**, ESLint and Prettier (`pnpm format` rewrites the files).
- **Layers**: routes, services and data access stay separate in `apps/api`; types and
  validation rules live in `packages/domain`, shared by the API and the webapp.
- **Dependencies**: pin exact versions and add a row (name, version, license, URL) to
  `LICENSES-THIRD-PARTY.md` for every new dependency, model or dataset. Anything with a
  non-commercial or "research only" clause is rejected.
- **Data**: never call the iNaturalist website API (use the AWS open data bucket and the
  taxonomy archive); store author, license and source with every imported name and image.
- **AI**: no AI-derived observation is saved without user validation; log `model_name` and
  `model_version`; user photos are never used to train, fine-tune or evaluate a model.
- **Migrations**: one file per migration, listed in `apps/api/src/db/migrations/index.ts`,
  never renamed once released; update `apps/api/src/db/schema.ts` in the same change.
- **API changes**: run `pnpm openapi` and commit `openapi.json`. The public API follows the
  repository's semver: a breaking change needs a major version.

## Frontend

### Design in Penpot

The UI is designed in the Penpot file
[**Dextérité UI**](https://design.penpot.app/#/workspace?team-id=124ca123-b2be-80ce-8008-ea331fbfff07&file-id=eefcddd4-c46e-813b-8009-0a75dea59d81).
It is private: ask the owner for an invitation to the team. Penpot is the source of truth for
the look of the webapp; change the design there first, then in the code.

| Page                   | Content                                                                    |
| ---------------------- | -------------------------------------------------------------------------- |
| `00 Foundations`       | Design tokens: Catppuccin palettes, semantic colours per mode, type, space |
| `01 Components`        | Components (TopBar, BottomBar, Pill, SpeciesCard, AddSheet, skeletons…)    |
| `02 Screens · Mobile`  | Mobile screens                                                             |
| `03 Screens · Desktop` | Desktop screens                                                            |

From design to code:

- **Tokens**: `apps/web/src/styles/tokens.css` mirrors the Penpot tokens; a token
  `color.surface` becomes the CSS variable `--color-surface`. Use the variables, never raw
  colours or sizes. When a token changes in Penpot, change it in this file.
- **Components**: CSS rules and components carry the name of their Penpot component in a
  comment (e.g. `/* Species card (Penpot "SpeciesCard") */` in `src/ui/ui.css`), so
  `grep -rn Penpot apps/web/src` finds the code of a component.
- **Icons**: Lucide (`lucide-react`). The logo is the `Icon / dexterite` component, copied in
  `src/ui/icons/DexteriteIcon.tsx`.

### Rules

- **Accessible components**: build on `react-aria-components`; keep focus, labels and keyboard
  use working, and respect `prefers-reduced-motion`.
- **Both themes**: check every screen in light (Latte) and dark (Mocha), on mobile and desktop;
  the Playwright tests run all four combinations.
- **Translations**: every string goes through i18next. Add the key to
  `src/i18n/locales/en.json` (source locale), then to the other locales (`fr.json`).
- **Species names**: show the name in the UI language; without one, show the scientific name
  (`src/ui/TaxonName.tsx`), never a name in another language.
- **Data fetching**: go through the client and TanStack Query hooks in `src/api`; reuse the
  types and validation of `@dexterite/domain`.
- **Tests**: component tests next to the component (Vitest, jsdom); end-to-end tests in
  `apps/web/e2e`, against the fake API in `e2e/fake-api.ts`; extend the fake API with each new
  route the webapp uses.
