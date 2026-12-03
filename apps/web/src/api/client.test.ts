// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';
import { ApiError, buildUrl, request } from './client.ts';

describe('buildUrl', () => {
  it('skips empty parameters', () => {
    expect(buildUrl('/dex', { lang: 'fr', group: undefined, from: '', bbox: null })).toBe(
      '/api/v1/dex?lang=fr',
    );
    expect(buildUrl('/taxa/search', { q: 'pic épeiche', limit: 20 })).toBe(
      '/api/v1/taxa/search?q=pic+%C3%A9peiche&limit=20',
    );
  });
});

describe('request', () => {
  it('sends JSON with the session cookie', async () => {
    const fetch = vi.fn(() => Promise.resolve(Response.json({ id: 1 })));
    vi.stubGlobal('fetch', fetch);
    await expect(request('/observations', { method: 'POST', body: { a: 1 } })).resolves.toEqual({
      id: 1,
    });
    expect(fetch).toHaveBeenCalledWith('/api/v1/observations', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('returns undefined for 204', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 204 })));
    await expect(request('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('turns API errors into ApiError with their issues', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        Response.json(
          {
            error: 'validation',
            message: 'Invalid body',
            issues: [{ path: '/password', code: 'tooShort' }],
          },
          { status: 400 },
        ),
      ),
    );
    const error = await request('/auth/signup', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'validation' });
    expect((error as ApiError).issueCodes('/password')).toEqual(['tooShort']);
  });

  it('reports network failures with status 0', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(request('/instance')).rejects.toMatchObject({ status: 0, code: 'network' });
  });

  it('handles error responses that are not JSON', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('Bad gateway', { status: 502 })));
    await expect(request('/instance')).rejects.toMatchObject({ status: 502, code: 'http' });
  });
});
