// SPDX-License-Identifier: AGPL-3.0-only
import type { ApiError, ObservationList } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, MAJOR, MINOR, type TestApp, type TestClient } from '../../test/app.ts';

let t: TestApp;
let major: number;
let minor: number;
beforeAll(async () => {
  t = await createTestApp();
  major = await t.taxonId(MAJOR);
  minor = await t.taxonId(MINOR);
});
afterAll(() => t.close());

async function user(email: string): Promise<TestClient> {
  const client = t.client();
  await client.signUp(email);
  return client;
}

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const LYON = { latitude: 45.764, longitude: 4.8357 };

describe('observations', () => {
  it('checks off a species by hand', async () => {
    const client = await user('create@example.org');
    const response = await client.post('/api/v1/observations?lang=fr', {
      taxonId: major,
      observedAt: '2026-05-01T10:15:00+02:00',
      location: PARIS,
      locationPrecision: 30,
      notes: '  Drumming.  ',
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      taxon: { id: major, commonName: 'Pic épeiche' },
      observedAt: '2026-05-01T08:15:00.000Z',
      location: PARIS,
      locationPrecision: 30,
      method: 'manual',
      notes: 'Drumming.',
    });
  });

  it('refuses invalid observations with one issue per field', async () => {
    const client = await user('invalid@example.org');
    const future = await client.post('/api/v1/observations', {
      taxonId: major,
      observedAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(future.json()).toMatchObject({ issues: [{ path: '/observedAt', code: 'inFuture' }] });

    const genus = await client.post('/api/v1/observations', {
      taxonId: await t.taxonId(2477968),
      observedAt: '2026-05-01T08:00:00Z',
    });
    expect(genus.json()).toMatchObject({ issues: [{ path: '/taxonId', code: 'notSpecies' }] });

    const unknown = await client.post('/api/v1/observations', {
      taxonId: 999999,
      observedAt: '2026-05-01T08:00:00Z',
    });
    expect(unknown.json()).toMatchObject({ issues: [{ path: '/taxonId', code: 'unknown' }] });

    const fields = await client.post('/api/v1/observations', {
      taxonId: 0,
      observedAt: 'yesterday',
      location: { latitude: 100, longitude: 0 },
    });
    expect(fields.statusCode).toBe(400);
    expect(fields.json<ApiError>().issues).toEqual(
      expect.arrayContaining([
        { path: '/taxonId', code: 'minimum' },
        { path: '/observedAt', code: 'format' },
        { path: '/location/latitude', code: 'maximum' },
      ]),
    );
  });

  it('refuses a species that left the reference', async () => {
    const client = await user('inactive@example.org');
    await t.db.updateTable('taxon').set({ active: false }).where('id', '=', minor).execute();
    const response = await client.post('/api/v1/observations', {
      taxonId: minor,
      observedAt: '2026-05-01T08:00:00Z',
    });
    await t.db.updateTable('taxon').set({ active: true }).where('id', '=', minor).execute();
    expect(response.json()).toMatchObject({ issues: [{ path: '/taxonId', code: 'inactive' }] });
  });

  it('lists, reads, changes and deletes the observations of the user only', async () => {
    const owner = await user('owner@example.org');
    const other = await user('other@example.org');
    const ids: string[] = [];
    for (const [taxonId, day] of [
      [major, '01'],
      [minor, '03'],
      [major, '02'],
    ] as const) {
      const response = await owner.post('/api/v1/observations', {
        taxonId,
        observedAt: `2026-04-${day}T12:00:00Z`,
        location: PARIS,
        locationPrecision: 10,
      });
      ids.push(response.json<{ id: string }>().id);
    }

    const list = (await owner.get('/api/v1/observations?limit=2')).json<ObservationList>();
    expect(list.total).toBe(3);
    expect(list.items.map((o) => o.observedAt.slice(0, 10))).toEqual(['2026-04-03', '2026-04-02']);
    const ofMajor = (
      await owner.get(`/api/v1/observations?taxonId=${String(major)}`)
    ).json<ObservationList>();
    expect(ofMajor.total).toBe(2);
    expect((await other.get('/api/v1/observations')).json()).toEqual({ items: [], total: 0 });

    const id = ids[0] ?? '';
    expect((await other.get(`/api/v1/observations/${id}`)).statusCode).toBe(404);
    expect((await other.patch(`/api/v1/observations/${id}`, { notes: 'mine' })).statusCode).toBe(
      404,
    );
    expect((await other.delete(`/api/v1/observations/${id}`)).statusCode).toBe(404);

    // Removing the location removes its precision.
    const changed = await owner.patch(`/api/v1/observations/${id}`, {
      taxonId: minor,
      location: null,
      notes: 'Seen from the train',
    });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      taxon: { id: minor },
      location: null,
      locationPrecision: null,
      notes: 'Seen from the train',
    });
    const precision = await owner.patch(`/api/v1/observations/${id}`, { locationPrecision: 5 });
    expect(precision.json()).toMatchObject({
      issues: [{ path: '/locationPrecision', code: 'requiresLocation' }],
    });
    expect((await owner.patch(`/api/v1/observations/${id}`, {})).statusCode).toBe(400);

    expect((await owner.delete(`/api/v1/observations/${id}`)).statusCode).toBe(204);
    expect((await owner.get(`/api/v1/observations/${id}`)).statusCode).toBe(404);
    expect((await owner.get('/api/v1/observations/not-a-uuid')).statusCode).toBe(400);
  });
});

describe('GET /dex', () => {
  let client: TestClient;
  beforeAll(async () => {
    client = await user('dex@example.org');
    for (const [taxonId, observedAt, location] of [
      [major, '2025-12-31T23:30:00Z', PARIS],
      [major, '2026-03-10T09:00:00Z', LYON],
      [minor, '2026-06-01T07:00:00Z', null],
    ] as const) {
      const response = await client.post('/api/v1/observations', { taxonId, observedAt, location });
      expect(response.statusCode).toBe(201);
    }
  });

  async function dex(query = '') {
    const response = await client.get(`/api/v1/dex${query}`);
    expect(response.statusCode).toBe(200);
    return response.json<{
      total: number;
      entries: {
        taxon: { id: number; commonName: string | null };
        firstObservedAt: string;
        lastObservedAt: string;
        observationCount: number;
      }[];
    }>();
  }

  it('lists the species seen, the most recent first', async () => {
    const all = await dex('?lang=fr');
    expect(all.total).toBe(2);
    expect(all.entries).toEqual([
      {
        taxon: expect.objectContaining({ id: minor, commonName: 'Pic épeichette' }) as object,
        firstObservedAt: '2026-06-01T07:00:00.000Z',
        lastObservedAt: '2026-06-01T07:00:00.000Z',
        observationCount: 1,
      },
      {
        taxon: expect.objectContaining({ id: major, commonName: 'Pic épeiche' }) as object,
        firstObservedAt: '2025-12-31T23:30:00.000Z',
        lastObservedAt: '2026-03-10T09:00:00.000Z',
        observationCount: 2,
      },
    ]);
  });

  it('filters by period, in UTC days, both ends included', async () => {
    const year = await dex('?from=2026-01-01&to=2026-12-31');
    expect(year.entries.map((e) => [e.taxon.id, e.observationCount])).toEqual([
      [minor, 1],
      [major, 1],
    ]);
    const lastDay = await dex('?from=2025-12-31&to=2025-12-31');
    expect(lastDay.entries.map((e) => e.taxon.id)).toEqual([major]);
    const reversed = await client.get('/api/v1/dex?from=2026-02-01&to=2026-01-01');
    expect(reversed.json()).toMatchObject({ issues: [{ path: '/to', code: 'beforeFrom' }] });
  });

  it('filters by area and by group', async () => {
    const paris = await dex('?bbox=2,48,3,49');
    expect(paris.entries).toMatchObject([{ taxon: { id: major }, observationCount: 1 }]);
    expect((await dex('?bbox=-10,40,10,50')).total).toBe(1);
    const invalid = await client.get('/api/v1/dex?bbox=3,48,2,49');
    expect(invalid.json()).toMatchObject({ issues: [{ path: '/bbox', code: 'invalid' }] });

    expect((await dex('?group=birds')).total).toBe(2);
    expect((await dex('?group=mammals')).total).toBe(0);
    expect((await client.get('/api/v1/dex?group=plants')).statusCode).toBe(400);
  });

  it('requires a session', async () => {
    expect((await t.client().get('/api/v1/dex')).statusCode).toBe(401);
  });
});
