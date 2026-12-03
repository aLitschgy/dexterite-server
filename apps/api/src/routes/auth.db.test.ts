// SPDX-License-Identifier: AGPL-3.0-only
import type { ApiError } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../../test/app.ts';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

describe('sign-up and log-in', () => {
  it('creates an account, sets a session cookie and remembers the language', async () => {
    const client = t.client();
    const response = await client.post(
      '/api/v1/auth/signup',
      { email: ' Ada@Example.org ', password: PASSWORD },
      { 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.5' },
    );
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      email: 'Ada@Example.org',
      locale: 'fr',
      defaultPhotoLicense: 'all-rights-reserved',
    });
    const cookie = response.cookies.find((c) => c.name === 'dexterite_session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect((await client.get('/api/v1/account')).json()).toMatchObject({
      email: 'Ada@Example.org',
    });
    // Only the hash of the token is stored.
    const session = await t.db.selectFrom('session').select('token_hash').executeTakeFirstOrThrow();
    expect(session.token_hash.toString('base64url')).not.toBe(cookie?.value);
  });

  it('refuses a taken email, whatever its case', async () => {
    const response = await t.client().post('/api/v1/auth/signup', {
      email: 'ada@example.org',
      password: PASSWORD,
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: 'emailTaken' });
  });

  it('refuses a short password and reports every invalid field', async () => {
    const short = await t.client().post('/api/v1/auth/signup', {
      email: 'bob@example.org',
      password: 'short',
    });
    expect(short.statusCode).toBe(400);
    expect(short.json()).toMatchObject({
      error: 'validation',
      issues: [{ path: '/password', code: 'tooShort' }],
    });

    const empty = await t.client().post('/api/v1/auth/signup', {});
    expect(empty.json<ApiError>().issues).toEqual([
      { path: '/email', code: 'required' },
      { path: '/password', code: 'required' },
    ]);
  });

  it('logs in with the right password only, with the same answer for an unknown email', async () => {
    const client = t.client();
    const wrong = await client.post('/api/v1/auth/login', {
      email: 'ada@example.org',
      password: 'wrong password',
    });
    const unknown = await client.post('/api/v1/auth/login', {
      email: 'nobody@example.org',
      password: PASSWORD,
    });
    expect([wrong.statusCode, unknown.statusCode]).toEqual([401, 401]);
    expect(wrong.json()).toEqual(unknown.json());
    expect(client.cookie).toBeNull();

    const ok = await client.post('/api/v1/auth/login', {
      email: 'ADA@example.org',
      password: PASSWORD,
    });
    expect(ok.statusCode).toBe(200);
    expect(client.cookie).not.toBeNull();
  });

  it('logs out: the session no longer works', async () => {
    const client = t.client();
    await client.post('/api/v1/auth/login', { email: 'ada@example.org', password: PASSWORD });
    const cookie = client.cookie;
    expect((await client.post('/api/v1/auth/logout')).statusCode).toBe(204);
    expect(client.cookie).toBeNull();
    client.cookie = cookie;
    expect((await client.get('/api/v1/account')).statusCode).toBe(401);
  });

  it('ignores an expired session', async () => {
    const client = t.client();
    await client.signUp('expired@example.org');
    await t.db
      .updateTable('session')
      .set({ expires_at: new Date(Date.now() - 1000) })
      .execute();
    const response = await client.get('/api/v1/account');
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: 'unauthenticated' });
  });

  it('rejects cross-origin writes', async () => {
    const response = await t
      .client()
      .post(
        '/api/v1/auth/login',
        { email: 'ada@example.org', password: PASSWORD },
        { origin: 'https://evil.example' },
      );
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: 'crossOrigin' });
    const sameOrigin = await t
      .client()
      .post(
        '/api/v1/auth/login',
        { email: 'ada@example.org', password: PASSWORD },
        { origin: 'http://localhost:80', host: 'localhost:80' },
      );
    expect(sameOrigin.statusCode).toBe(200);
  });
});

describe('closed sign-up and rate limiting', () => {
  let closed: TestApp;
  beforeAll(async () => {
    closed = await createTestApp({ config: { signup: 'closed' } });
  });
  afterAll(() => closed.close());

  it('refuses new accounts when sign-up is closed', async () => {
    const response = await closed.client().post('/api/v1/auth/signup', {
      email: 'ada@example.org',
      password: PASSWORD,
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: 'signupClosed' });
    expect((await closed.client().get('/api/v1/instance')).json()).toEqual({
      languages: ['en', 'fr'],
      signup: 'closed',
    });
  });

  it('limits password attempts', async () => {
    const client = closed.client();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt++) {
      const response = await client.post('/api/v1/auth/login', {
        email: 'ada@example.org',
        password: 'guess',
      });
      statuses.push(response.statusCode);
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
