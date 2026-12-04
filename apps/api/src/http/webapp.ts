// SPDX-License-Identifier: AGPL-3.0-only
// The built webapp, served by the API under `/` (the `app` image sets DEXTERITE_WEB_DIR).
// Routes of the single-page app have no file: they get index.html (see `isWebappRoute`).
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyRequest } from 'fastify';

/** Built files whose name carries a content hash: they never change. */
const IMMUTABLE = /[/\\]assets[/\\]/;

export async function registerWebapp(app: FastifyInstance, webDir: string): Promise<void> {
  const root = resolve(webDir);
  if (!existsSync(join(root, 'index.html'))) {
    throw new Error(`Invalid DEXTERITE_WEB_DIR: no index.html in ${root}`);
  }
  await app.register(fastifyStatic, {
    root,
    cacheControl: false,
    setHeaders: (response, path) => {
      response.header(
        'cache-control',
        IMMUTABLE.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });
}

/** A page of the webapp rather than a missing file of the API: answered with index.html. */
export function isWebappRoute(request: FastifyRequest): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const path = request.url.split('?')[0] ?? '';
  if (path === '/api' || path.startsWith('/api/')) return false;
  // A missing asset (a file name with an extension) stays a 404.
  return !/\.[a-z0-9]+$/i.test(path);
}
