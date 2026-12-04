// SPDX-License-Identifier: AGPL-3.0-only
import type { AccountExport } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, MAJOR, PASSWORD, type TestApp, type TestClient } from '../../test/app.ts';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

async function withObservation(email: string): Promise<{ client: TestClient; id: string }> {
  const client = t.client();
  const { id } = await client.signUp(email);
  const created = await client.post('/api/v1/observations', {
    taxonId: await t.taxonId(MAJOR),
    observedAt: '2026-05-01T08:00:00Z',
    location: { latitude: 48.85, longitude: 2.35 },
  });
  expect(created.statusCode).toBe(201);
  return { client, id };
}

describe('settings', () => {
  it('requires a session', async () => {
    const response = await t.client().get('/api/v1/account');
    expect(response.statusCode).toBe(401);
  });

  it('changes the language and the default photo license', async () => {
    const client = t.client();
    await client.signUp('settings@example.org');
    const response = await client.patch('/api/v1/account', {
      locale: 'fr',
      defaultPhotoLicense: 'CC-BY-4.0',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ locale: 'fr', defaultPhotoLicense: 'CC-BY-4.0' });
    expect((await client.patch('/api/v1/account', { locale: null })).json()).toMatchObject({
      locale: null,
    });
  });

  it('refuses a language the instance does not offer, and NC licenses', async () => {
    const client = t.client();
    await client.signUp('unsupported@example.org');
    const de = await client.patch('/api/v1/account', { locale: 'de' });
    expect(de.json()).toMatchObject({ issues: [{ path: '/locale', code: 'unsupported' }] });
    const nc = await client.patch('/api/v1/account', { defaultPhotoLicense: 'CC-BY-NC-4.0' });
    expect(nc.statusCode).toBe(400);
  });
});

describe('password change', () => {
  it('needs the current password and closes the other sessions', async () => {
    const client = t.client();
    await client.signUp('password@example.org');
    const other = t.client();
    await other.post('/api/v1/auth/login', { email: 'password@example.org', password: PASSWORD });

    const wrong = await client.post('/api/v1/account/password', {
      currentPassword: 'not it',
      newPassword: 'a brand new passphrase',
    });
    expect(wrong.json()).toMatchObject({ issues: [{ path: '/currentPassword', code: 'wrong' }] });

    const ok = await client.post('/api/v1/account/password', {
      currentPassword: PASSWORD,
      newPassword: 'a brand new passphrase',
    });
    expect(ok.statusCode).toBe(204);
    expect((await client.get('/api/v1/account')).statusCode).toBe(200);
    expect((await other.get('/api/v1/account')).statusCode).toBe(401);
    const login = await t.client().post('/api/v1/auth/login', {
      email: 'password@example.org',
      password: 'a brand new passphrase',
    });
    expect(login.statusCode).toBe(200);
  });
});

describe('export', () => {
  it('downloads the account and its observations', async () => {
    const { client } = await withObservation('export@example.org');
    const response = await client.get('/api/v1/account/export?lang=fr');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="dexterite-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    const data = response.json<AccountExport>();
    expect(data).toMatchObject({
      format: 'dexterite-account-export',
      formatVersion: 1,
      user: { email: 'export@example.org' },
      observations: [
        {
          taxon: { gbifKey: MAJOR, commonName: 'Pic épeiche' },
          location: { latitude: 48.85, longitude: 2.35 },
        },
      ],
    });
    expect(data.user).not.toHaveProperty('passwordHash');
  });
});

describe('deletion', () => {
  it('needs the password, then deletes the account, its sessions and observations', async () => {
    const { client, id } = await withObservation('delete@example.org');
    const wrong = await client.delete('/api/v1/account', { password: 'not it' });
    expect(wrong.json()).toMatchObject({ issues: [{ path: '/password', code: 'wrong' }] });

    const response = await client.delete('/api/v1/account', { password: PASSWORD });
    expect(response.statusCode).toBe(204);
    expect(client.cookie).toBeNull();
    const left = await Promise.all(
      (['app_user', 'session', 'observation'] as const).map((table) =>
        t.db
          .selectFrom(table)
          .select((eb) => eb.fn.countAll<string>().as('n'))
          .where(table === 'app_user' ? 'id' : 'user_id', '=', id)
          .executeTakeFirstOrThrow(),
      ),
    );
    expect(left.map((row) => Number(row.n))).toEqual([0, 0, 0]);
    // The observed taxon stays.
    expect(await t.taxonId(MAJOR)).toBeGreaterThan(0);
  });

  it('keeps the last administrator, who could not be replaced', async () => {
    const admin = await t.admin('only-admin@example.org');
    const refused = await admin.delete('/api/v1/account', { password: PASSWORD });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'lastAdmin' });

    const other = await t.admin('second-admin@example.org');
    expect((await other.delete('/api/v1/account', { password: PASSWORD })).statusCode).toBe(204);
  });
});
