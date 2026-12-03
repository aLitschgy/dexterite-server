// SPDX-License-Identifier: AGPL-3.0-only
import type { AdminUserList, Invitation } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, MAJOR, PASSWORD, type TestApp, type TestClient } from '../../test/app.ts';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

let t: TestApp;
let admin: TestClient;
let user: TestClient;
beforeAll(async () => {
  t = await createTestApp();
  admin = await t.admin('admin@example.org');
  user = t.client();
  await user.signUp('user@example.org');
});
afterAll(() => t.close());

describe('access', () => {
  it('is for administrators only', async () => {
    const routes = [
      ['GET', '/api/v1/admin/users'],
      ['GET', '/api/v1/admin/invitations'],
      ['POST', '/api/v1/admin/invitations'],
    ] as const;
    for (const [method, url] of routes) {
      const body = method === 'POST' ? { maxUses: 1, expiresAt: inDays(1) } : undefined;
      expect((await t.client().request(method, url, body)).statusCode, url).toBe(401);
      const forbidden = await user.request(method, url, body);
      expect(forbidden.statusCode, url).toBe(403);
      expect(forbidden.json(), url).toMatchObject({ error: 'forbidden' });
    }
  });
});

describe('invitations', () => {
  let created: Invitation;

  it('creates a link', async () => {
    const expiresAt = inDays(7);
    const response = await admin.post('/api/v1/admin/invitations', {
      maxUses: 2,
      expiresAt,
      note: '  Birding club ',
    });
    expect(response.statusCode).toBe(201);
    created = response.json<Invitation>();
    expect(created).toMatchObject({
      maxUses: 2,
      useCount: 0,
      expiresAt,
      note: 'Birding club',
      revokedAt: null,
      createdBy: 'admin@example.org',
      status: 'active',
    });
    expect(created.token).toMatch(/^[\w-]{24}$/);
  });

  it('refuses an expiry in the past or more than a year ahead', async () => {
    for (const [days, code] of [
      [-1, 'past'],
      [400, 'tooFar'],
    ] as const) {
      const response = await admin.post('/api/v1/admin/invitations', {
        maxUses: 1,
        expiresAt: inDays(days),
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ issues: [{ path: '/expiresAt', code }] });
    }
  });

  it('counts sign-ups, then lists the link as used up', async () => {
    for (const email of ['one@example.org', 'two@example.org']) {
      const response = await t
        .client()
        .post('/api/v1/auth/signup', { email, password: PASSWORD, invitation: created.token });
      expect(response.statusCode).toBe(201);
    }
    const all = (await admin.get('/api/v1/admin/invitations')).json<Invitation[]>();
    expect(all.find((i) => i.id === created.id)).toMatchObject({ useCount: 2, status: 'usedUp' });
    const active = (await admin.get('/api/v1/admin/invitations?status=active')).json<
      Invitation[]
    >();
    expect(active.map((i) => i.id)).not.toContain(created.id);
  });

  it('revokes a link: nobody can sign up with it any more', async () => {
    const link = (
      await admin.post('/api/v1/admin/invitations', { maxUses: 5, expiresAt: inDays(1) })
    ).json<Invitation>();
    const response = await admin.post(`/api/v1/admin/invitations/${link.id}/revoke`);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'revoked' });
    const revokedAt = response.json<Invitation>().revokedAt;
    expect(revokedAt).not.toBeNull();

    const again = await admin.post(`/api/v1/admin/invitations/${link.id}/revoke`);
    expect(again.json<Invitation>().revokedAt).toBe(revokedAt);
    const signUp = await t.client().post('/api/v1/auth/signup', {
      email: 'late@example.org',
      password: PASSWORD,
      invitation: link.token,
    });
    expect(signUp.statusCode).toBe(403);
    const unknown = await admin.post(
      '/api/v1/admin/invitations/00000000-0000-7000-8000-000000000000/revoke',
    );
    expect(unknown.statusCode).toBe(404);
  });
});

describe('users', () => {
  it('lists accounts newest first, with their dex size and last visit', async () => {
    await user.post('/api/v1/observations', {
      taxonId: await t.taxonId(MAJOR),
      observedAt: '2026-05-01T08:00:00Z',
    });
    const list = (await admin.get('/api/v1/admin/users')).json<AdminUserList>();
    expect(list.total).toBe(4);
    expect(list.items.map((u) => u.email)).toEqual([
      'two@example.org',
      'one@example.org',
      'user@example.org',
      'admin@example.org',
    ]);
    expect(list.items.find((u) => u.email === 'user@example.org')).toMatchObject({
      role: 'user',
      speciesCount: 1,
    });
    expect(list.items.find((u) => u.email === 'admin@example.org')?.lastSeenAt).not.toBeNull();
  });

  it('filters by role and email, and pages', async () => {
    const admins = (await admin.get('/api/v1/admin/users?role=admin')).json<AdminUserList>();
    expect(admins.items.map((u) => u.email)).toEqual(['admin@example.org']);

    const byEmail = (await admin.get('/api/v1/admin/users?q=ONE')).json<AdminUserList>();
    expect(byEmail.items.map((u) => u.email)).toEqual(['one@example.org']);
    // LIKE wildcards are plain characters.
    expect((await admin.get('/api/v1/admin/users?q=%25')).json<AdminUserList>().total).toBe(0);

    const page = (await admin.get('/api/v1/admin/users?limit=2&offset=2')).json<AdminUserList>();
    expect(page).toMatchObject({ total: 4 });
    expect(page.items.map((u) => u.email)).toEqual(['user@example.org', 'admin@example.org']);
  });
});
