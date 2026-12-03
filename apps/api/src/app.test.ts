// SPDX-License-Identifier: AGPL-3.0-only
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

  it('describes the instance', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/instance' });
    expect(response.json()).toEqual({ languages: ['en', 'fr'], signup: 'open' });
  });
});
