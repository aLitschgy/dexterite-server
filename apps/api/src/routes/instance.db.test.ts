// SPDX-License-Identifier: AGPL-3.0-only
import type {
  AdminOverview,
  AdminReference,
  Instance,
  InstanceSettings,
  Observation,
} from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packageVersion } from '../config.ts';
import { createTestApp, MAJOR, type TestApp, type TestClient } from '../../test/app.ts';
import type { Fetch } from '../services/geocoder.ts';

/** A Photon stand-in: answers /reverse, records the calls. */
function photon() {
  const calls: URL[] = [];
  const fetchImpl: Fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url);
    const body =
      url.searchParams.get('lang') === 'xx'
        ? { message: 'language not supported' }
        : {
            type: 'FeatureCollection',
            features: [{ properties: { name: 'Forêt de Fontainebleau', city: 'Fontainebleau' } }],
          };
    const status = url.searchParams.get('lang') === 'xx' ? 400 : 200;
    return Promise.resolve(Response.json(body, { status }));
  };
  return { calls, fetchImpl };
}

let t: TestApp;
let admin: TestClient;
let user: TestClient;
const geocoder = photon();
beforeAll(async () => {
  t = await createTestApp({ fetchImpl: geocoder.fetchImpl });
  admin = await t.admin('admin@example.org');
  user = t.client();
  await user.signUp('user@example.org');
});
afterAll(() => t.close());

describe('access', () => {
  it('is for administrators only', async () => {
    for (const [method, url] of [
      ['GET', '/api/v1/admin/overview'],
      ['GET', '/api/v1/admin/reference'],
      ['GET', '/api/v1/admin/instance'],
      ['PATCH', '/api/v1/admin/instance'],
    ] as const) {
      const body = method === 'PATCH' ? { name: 'x' } : undefined;
      expect((await t.client().request(method, url, body)).statusCode, url).toBe(401);
      expect((await user.request(method, url, body)).statusCode, url).toBe(403);
    }
  });
});

describe('instance settings', () => {
  it('start empty, with the defaults', async () => {
    const settings = (await admin.get('/api/v1/admin/instance')).json<InstanceSettings>();
    expect(settings).toEqual({
      name: null,
      contactEmail: null,
      sessionDays: 30,
      defaultLanguage: 'en',
      geocoderUrl: null,
      locked: { sessionDays: false, geocoderUrl: false },
    });
  });

  it('are changed and shown on the public instance', async () => {
    const response = await admin.patch('/api/v1/admin/instance', {
      name: '  Les naturalistes du Val ',
      contactEmail: 'admin@example.org',
      sessionDays: 7,
      defaultLanguage: 'fr',
      geocoderUrl: 'https://photon.example.org/',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json<InstanceSettings>()).toMatchObject({
      name: 'Les naturalistes du Val',
      sessionDays: 7,
      geocoderUrl: 'https://photon.example.org',
    });
    const instance = (await t.client().get('/api/v1/instance')).json<Instance>();
    expect(instance).toMatchObject({
      name: 'Les naturalistes du Val',
      contactEmail: 'admin@example.org',
      defaultLanguage: 'fr',
      version: packageVersion(),
    });
  });

  it('use the session length for new sessions', async () => {
    const client = t.client();
    await client.signUp('short@example.org');
    const session = await t.db
      .selectFrom('session as s')
      .innerJoin('app_user as u', 'u.id', 's.user_id')
      .select('s.expires_at')
      .where('u.email', '=', 'short@example.org')
      .executeTakeFirstOrThrow();
    const days = (session.expires_at.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it('reject invalid values', async () => {
    const response = await admin.patch('/api/v1/admin/instance', {
      contactEmail: 'not an email',
      defaultLanguage: 'de',
      geocoderUrl: 'ftp://photon.example.org',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ issues: { path: string }[] }>().issues.map((i) => i.path)).toEqual([
      '/contactEmail',
      '/defaultLanguage',
      '/geocoderUrl',
    ]);
  });

  it('clear a value given empty', async () => {
    const response = await admin.patch('/api/v1/admin/instance', { name: ' ' });
    expect(response.json<InstanceSettings>().name).toBeNull();
  });
});

describe('place names', () => {
  it('come from the geocoder, in the language asked for', async () => {
    geocoder.calls.length = 0;
    const response = await user.get('/api/v1/places/reverse?latitude=48.4&longitude=2.7&lang=fr');
    expect(response.json()).toEqual({ name: 'Forêt de Fontainebleau, Fontainebleau' });
    const call = geocoder.calls[0];
    expect(`${call?.origin ?? ''}${call?.pathname ?? ''}`).toBe(
      'https://photon.example.org/reverse',
    );
    expect(call?.searchParams.get('lat')).toBe('48.4');
    expect(call?.searchParams.get('lang')).toBe('fr');
  });

  it('need a session', async () => {
    const response = await t.client().get('/api/v1/places/reverse?latitude=48.4&longitude=2.7');
    expect(response.statusCode).toBe(401);
  });

  it('are kept on observations, and follow a change of location', async () => {
    const taxonId = await t.taxonId(MAJOR);
    const created = (
      await user.post('/api/v1/observations?lang=fr', {
        taxonId,
        observedAt: new Date().toISOString(),
        location: { latitude: 48.4, longitude: 2.7 },
      })
    ).json<Observation>();
    expect(created.placeName).toBe('Forêt de Fontainebleau, Fontainebleau');
    const notes = (
      await user.patch(`/api/v1/observations/${created.id}`, { notes: 'Drumming' })
    ).json<Observation>();
    expect(notes.placeName).toBe('Forêt de Fontainebleau, Fontainebleau');
    const cleared = (
      await user.patch(`/api/v1/observations/${created.id}`, { location: null })
    ).json<Observation>();
    expect(cleared.placeName).toBeNull();
  });

  it('are null without a geocoder', async () => {
    await admin.patch('/api/v1/admin/instance', { geocoderUrl: '' });
    const response = await user.get('/api/v1/places/reverse?latitude=48.4&longitude=2.7');
    expect(response.json()).toEqual({ name: null });
  });
});

describe('overview and reference data', () => {
  it('give the figures of the instance', async () => {
    const overview = (await admin.get('/api/v1/admin/overview')).json<AdminOverview>();
    expect(overview.users.total).toBe(3);
    expect(overview.users.newThisMonth).toBe(3);
    expect(overview.activeUsers).toBe(3);
    expect(overview.observations).toEqual({ total: 1, thisMonth: 1 });
    expect(overview.recentUsers.map((u) => u.email)).toHaveLength(3);
    expect(overview.version).toEqual({
      app: packageVersion(),
      api: 'v1',
      database: '0004_instance_settings',
      referenceFormat: 1,
    });
    expect(overview.reference.release?.changes).toMatchObject({ deleted: 0 });
    expect(overview.reference.species).toBeGreaterThan(0);
  });

  it('list the imports of the reference data', async () => {
    const reference = (await admin.get('/api/v1/admin/reference')).json<AdminReference>();
    expect(reference.current).toEqual(reference.history[0]);
    expect(reference.history).toHaveLength(1);
    expect(reference.counts.species).toBeGreaterThan(0);
    expect(reference.updateAvailable).toBe(false);
  });
});

describe('environment variables', () => {
  it('lock the settings they fix', async () => {
    const fixed = await createTestApp({
      config: { sessionDays: 90, geocoderUrl: 'https://geo.example.org' },
    });
    try {
      const boss = await fixed.admin('boss@example.org');
      const settings = (await boss.get('/api/v1/admin/instance')).json<InstanceSettings>();
      expect(settings).toMatchObject({
        sessionDays: 90,
        geocoderUrl: 'https://geo.example.org',
        locked: { sessionDays: true, geocoderUrl: true },
      });
      const response = await boss.patch('/api/v1/admin/instance', { sessionDays: 7 });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ issues: [{ path: '/sessionDays', code: 'locked' }] });
    } finally {
      await fixed.close();
    }
  });
});
