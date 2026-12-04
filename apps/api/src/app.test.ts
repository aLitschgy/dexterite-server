// SPDX-License-Identifier: AGPL-3.0-only
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createDatabase } from './db/database.ts';

describe('app without a database', async () => {
  // The pool connects lazily: this route never touches the database.
  const config = {
    ...loadConfig({ DATABASE_URL: 'postgres://localhost/unused' }),
    logLevel: 'silent',
  };
  const db = createDatabase(config.databaseUrl);
  const app = await buildApp({ config, db });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  it('answers ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('answers unknown routes with the API error format', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/nothing' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'notFound',
      message: 'Route GET /api/v1/nothing not found',
    });
  });
});

describe('app serving the webapp', async () => {
  const webDir = mkdtempSync(join(tmpdir(), 'dexterite-web-'));
  mkdirSync(join(webDir, 'assets'));
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><title>Dextérité</title>');
  writeFileSync(join(webDir, 'assets', 'index-abc123.js'), 'console.log(1);');
  const config = {
    ...loadConfig({ DATABASE_URL: 'postgres://localhost/unused', DEXTERITE_WEB_DIR: webDir }),
    logLevel: 'silent',
  };
  const db = createDatabase(config.databaseUrl);
  const app = await buildApp({ config, db });
  afterAll(async () => {
    await app.close();
    await db.destroy();
    rmSync(webDir, { recursive: true });
  });

  it('serves index.html at the root and on the pages of the app, never cached', async () => {
    for (const url of ['/', '/species/12', '/admin/instance?x=1']) {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode, url).toBe(200);
      expect(response.headers['content-type'], url).toMatch(/^text\/html/);
      expect(response.headers['cache-control'], url).toBe('no-cache');
      expect(response.body, url).toContain('<title>Dextérité</title>');
    }
  });

  it('caches the hashed assets for good', async () => {
    const response = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('keeps the API errors and the missing files as 404', async () => {
    const api = await app.inject({ method: 'GET', url: '/api/v1/nothing' });
    expect(api.statusCode).toBe(404);
    expect(api.json()).toMatchObject({ error: 'notFound' });
    expect((await app.inject({ method: 'GET', url: '/assets/gone.js' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/species/12' })).statusCode).toBe(404);
  });

  it('refuses a folder without the built app', () => {
    const empty = mkdtempSync(join(tmpdir(), 'dexterite-empty-'));
    const broken = { ...config, webDir: empty };
    return expect(buildApp({ config: broken, db })).rejects.toThrow(/DEXTERITE_WEB_DIR/);
  });
});
