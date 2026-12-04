// SPDX-License-Identifier: AGPL-3.0-only
import { defaultServerConditions } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

const DB_TESTS = 'src/**/*.db.test.ts';

export default defineConfig({
  // Workspace packages are resolved to their TypeScript sources, no build needed.
  ssr: { resolve: { conditions: ['@dexterite/source', ...defaultServerConditions] } },
  test: {
    projects: [
      { extends: true, test: { name: 'domain', root: 'packages/domain' } },
      {
        extends: true,
        test: { name: 'api', root: 'apps/api', exclude: [...configDefaults.exclude, DB_TESTS] },
      },
      {
        // Database tests: need Docker (PostgreSQL started by Testcontainers).
        extends: true,
        test: {
          name: 'api-db',
          root: 'apps/api',
          include: [DB_TESTS],
          globalSetup: ['test/global-setup.ts'],
          hookTimeout: 120_000,
        },
      },
      // Webapp components in jsdom (apps/web/vitest.config.ts).
      'apps/web',
    ],
  },
});
