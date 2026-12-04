// SPDX-License-Identifier: AGPL-3.0-only
import type { ApiError } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packageVersion } from '../config.ts';
import { createTestApp, PASSWORD, type TestApp } from '../../test/app.ts';

const DAY = 24 * 60 * 60 * 1000;

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

// The tests of this file run in order: the instance starts without any account.
describe('first launch', () => {
  it('asks for setup while there is no account', async () => {
    expect((await t.client().get('/api/v1/instance')).json()).toEqual({
      languages: ['en', 'fr'],
      setupRequired: true,
      name: null,
      contactEmail: null,
      defaultLanguage: 'en',
      version: packageVersion(),
    });
  });

  it('checks the password of the first account', async () => {
    const response = await t
      .client()
      .post('/api/v1/setup', { email: 'admin@example.org', password: 'short' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ issues: [{ path: '/password', code: 'tooShort' }] });
  });

  it('creates the first account as administrator, logged in', async () => {
    const client = t.client();
    const response = await client.post(
      '/api/v1/setup',
      { email: 'admin@example.org', password: PASSWORD },
      { 'accept-language': 'fr' },
    );
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      email: 'admin@example.org',
      role: 'admin',
      locale: 'fr',
    });
    expect((await client.get('/api/v1/account')).json()).toMatchObject({ role: 'admin' });
    expect((await t.client().get('/api/v1/instance')).json()).toMatchObject({
      setupRequired: false,
    });
  });

  it('cannot run again', async () => {
    const response = await t
      .client()
      .post('/api/v1/setup', { email: 'intruder@example.org', password: PASSWORD });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: 'alreadySetUp' });
  });
});

describe('sign-up', () => {
  it('needs an invitation', async () => {
    const response = await t
      .client()
      .post('/api/v1/auth/signup', { email: 'ada@example.org', password: PASSWORD });
    expect(response.statusCode).toBe(400);
    expect(response.json<ApiError>().issues).toEqual([{ path: '/invitation', code: 'required' }]);
  });

  it('creates an account with a link, counts the use and remembers the language', async () => {
    const invitation = await t.invitation({ maxUses: 2 });
    const client = t.client();
    const response = await client.post(
      '/api/v1/auth/signup',
      { email: ' Ada@Example.org ', password: PASSWORD, invitation },
      { 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.5' },
    );
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      email: 'Ada@Example.org',
      locale: 'fr',
      role: 'user',
      defaultPhotoLicense: 'all-rights-reserved',
    });
    const cookie = response.cookies.find((c) => c.name === 'dexterite_session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect((await client.get('/api/v1/account')).json()).toMatchObject({
      email: 'Ada@Example.org',
    });
    const row = await t.db
      .selectFrom('invitation')
      .select(['id', 'use_count'])
      .where('token', '=', invitation)
      .executeTakeFirstOrThrow();
    expect(row.use_count).toBe(1);
    const user = await t.db
      .selectFrom('app_user')
      .select('invitation_id')
      .where('email', '=', 'ada@example.org')
      .executeTakeFirstOrThrow();
    expect(user.invitation_id).toBe(row.id);
    // Only the hash of the session token is stored.
    const sessions = await t.db.selectFrom('session').select('token_hash').execute();
    expect(sessions.map((s) => s.token_hash.toString('base64url'))).not.toContain(cookie?.value);
  });

  it('refuses a link that no longer works', async () => {
    const links = {
      unknown: 'not-a-token',
      usedUp: await t.invitation({ maxUses: 1, useCount: 1 }),
      expired: await t.invitation({ expiresAt: new Date(Date.now() - 1000) }),
      revoked: await t.invitation({ revokedAt: new Date() }),
    };
    for (const [name, invitation] of Object.entries(links)) {
      const response = await t.client().post('/api/v1/auth/signup', {
        email: `${name}@example.org`,
        password: PASSWORD,
        invitation,
      });
      expect(response.statusCode, name).toBe(403);
      expect(response.json(), name).toMatchObject({ error: 'invitationInvalid' });
      const preview = await t.client().get(`/api/v1/invitations/${invitation}`);
      expect(preview.statusCode, name).toBe(404);
    }
    const count = await t.db
      .selectFrom('app_user')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where(
        'email',
        'in',
        Object.keys(links).map((name) => `${name}@example.org`),
      )
      .executeTakeFirstOrThrow();
    expect(Number(count.n)).toBe(0);
  });

  it('shows when a working link expires', async () => {
    const expiresAt = new Date(Date.now() + 3 * DAY);
    const invitation = await t.invitation({ expiresAt });
    const response = await t.client().get(`/api/v1/invitations/${invitation}`);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ expiresAt: expiresAt.toISOString() });
  });

  it('lets one person only take the last use of a link', async () => {
    const invitation = await t.invitation({ maxUses: 1 });
    const responses = await Promise.all(
      ['race1@example.org', 'race2@example.org'].map((email) =>
        t.client().post('/api/v1/auth/signup', { email, password: PASSWORD, invitation }),
      ),
    );
    expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 403]);
  });

  it('refuses a taken email, whatever its case, without using the link', async () => {
    const invitation = await t.invitation({ maxUses: 1 });
    const response = await t.client().post('/api/v1/auth/signup', {
      email: 'ada@example.org',
      password: PASSWORD,
      invitation,
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: 'emailTaken' });
    expect((await t.client().get(`/api/v1/invitations/${invitation}`)).statusCode).toBe(200);
  });

  it('refuses a short password and reports every invalid field', async () => {
    const short = await t.client().post('/api/v1/auth/signup', {
      email: 'bob@example.org',
      password: 'short',
      invitation: await t.invitation(),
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
      { path: '/invitation', code: 'required' },
    ]);
  });
});

describe('log-in', () => {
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

  it('limits password attempts', async () => {
    const client = t.client();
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

describe('concurrent setup', () => {
  let fresh: TestApp;
  beforeAll(async () => {
    fresh = await createTestApp();
  });
  afterAll(() => fresh.close());

  it('creates one administrator only', async () => {
    const responses = await Promise.all(
      ['one@example.org', 'two@example.org', 'three@example.org'].map((email) =>
        fresh.client().post('/api/v1/setup', { email, password: PASSWORD }),
      ),
    );
    expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    const admins = await fresh.db.selectFrom('app_user').select('role').execute();
    expect(admins).toEqual([{ role: 'admin' }]);
  });
});
