// SPDX-License-Identifier: AGPL-3.0-only
import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Workspace packages are resolved to their TypeScript sources, no build needed.
  ssr: { resolve: { conditions: ['@dexterite/source', ...defaultServerConditions] } },
  test: {
    projects: [
      { extends: true, test: { name: 'domain', root: 'packages/domain' } },
      { extends: true, test: { name: 'api', root: 'apps/api' } },
    ],
  },
});
