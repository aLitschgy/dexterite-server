// SPDX-License-Identifier: AGPL-3.0-only
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';

describe('GET /api/health', async () => {
  const app = await buildApp({ ...loadConfig({}), logLevel: 'silent' });
  afterAll(() => app.close());

  it('answers ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });
});
