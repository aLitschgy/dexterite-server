// SPDX-License-Identifier: AGPL-3.0-only
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ['@dexterite/source', ...defaultClientConditions] },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
