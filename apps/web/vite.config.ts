// SPDX-License-Identifier: AGPL-3.0-only
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ['@dexterite/source', ...defaultClientConditions] },
  server: {
    // Keep the Host header: the API rejects unsafe requests whose Origin is another host.
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } },
  },
  // MapLibre 6 loads its worker from a file next to its module: do not pre-bundle it.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: {
    // MapLibre alone is about 1 MB; it is loaded with the map page only.
    chunkSizeWarningLimit: 1200,
  },
});
