// SPDX-License-Identifier: AGPL-3.0-only
import type { Credits, TaxonDetail } from '@dexterite/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Row, woodpeckers } from '../../test/bundle.ts';
import { createTestApp, MAJOR, MINOR, type TestApp } from '../../test/app.ts';

let t: TestApp;
beforeAll(async () => {
  const bundle = woodpeckers();
  // A third species, with a name close to the major woodpecker's, more often photographed.
  const species = bundle.taxa.find((taxon) => taxon.gbif_key === MINOR) as Row;
  bundle.taxa.push({
    ...species,
    gbif_key: 9001,
    scientific_name: 'Dendrocopos syriacus',
    photo_observations: 900,
  });
  bundle.names.push({
    gbif_key: 9001,
    lang: 'fr',
    name: 'Pic syriaque',
    is_preferred: true,
    source: 'wikidata',
    author: null,
    license: 'CC0-1.0',
  });
  t = await createTestApp({ bundle });
});
afterAll(() => t.close());

async function search(query: string, headers: Record<string, string> = {}) {
  const response = await t.client().get(`/api/v1/taxa/search?${query}`, headers);
  expect(response.statusCode).toBe(200);
  return response.json<
    { taxon: { gbifKey: number; commonName: string | null }; matchedName: string }[]
  >();
}

describe('GET /taxa/search', () => {
  it('finds a species by its common name, without accents or case', async () => {
    const results = await search('q=PIC%20EPEICHE&lang=fr');
    expect(results[0]).toMatchObject({
      taxon: { gbifKey: MAJOR, commonName: 'Pic épeiche', rank: 'species' },
      matchedName: 'Pic épeiche',
    });
  });

  it('ranks an exact name, then a prefix, before a looser match', async () => {
    const results = await search('q=pic%20epeichette&lang=fr');
    expect(results.map((r) => r.taxon.gbifKey)[0]).toBe(MINOR);
    // "pic" is a prefix of all three: the most photographed comes first.
    expect((await search('q=pic&lang=fr')).map((r) => r.taxon.gbifKey)).toEqual([
      9001,
      MAJOR,
      MINOR,
    ]);
  });

  it('finds a species by its scientific name, and shows the name of the language', async () => {
    const results = await search('q=dendrocopos%20minor&lang=en');
    expect(results[0]).toMatchObject({
      taxon: { gbifKey: MINOR, commonName: null, scientificName: 'Dendrocopos minor' },
      matchedName: 'Dendrocopos minor',
    });
  });

  it('searches the names of the request language only', async () => {
    expect(await search('q=great%20spotted&lang=fr')).toEqual([]);
    const english = await search('q=great%20spotted', { 'accept-language': 'en-GB' });
    expect(english[0]?.taxon.commonName).toBe('Great Spotted Woodpecker');
    // An unsupported language falls back to English.
    const german = await search('q=great%20spotted', { 'accept-language': 'de' });
    expect(german[0]?.taxon.gbifKey).toBe(MAJOR);
  });

  it('returns species only, never inactive taxa', async () => {
    expect((await search('q=dendrocopos&lang=en')).every((r) => r.taxon.gbifKey !== 2477968)).toBe(
      true,
    );
    await t.db.updateTable('taxon').set({ active: false }).where('gbif_key', '=', 9001).execute();
    expect((await search('q=pic%20syriaque&lang=fr')).map((r) => r.taxon.gbifKey)).not.toContain(
      9001,
    );
    await t.db.updateTable('taxon').set({ active: true }).where('gbif_key', '=', 9001).execute();
  });

  it('treats LIKE wildcards as text and validates the query', async () => {
    expect(await search('q=%25%25%25&lang=fr')).toEqual([]);
    const short = await t.client().get('/api/v1/taxa/search?q=p');
    expect(short.json()).toMatchObject({ issues: [{ path: '/q', code: 'minLength' }] });
    expect((await search('q=pic&limit=1&lang=fr')).length).toBe(1);
  });
});

describe('GET /taxa/:id', () => {
  it('gives the classification and the credited names in the language', async () => {
    const response = await t.client().get(`/api/v1/taxa/${String(await t.taxonId(MAJOR))}?lang=en`);
    expect(response.statusCode).toBe(200);
    const detail = response.json<TaxonDetail>();
    expect(detail).toMatchObject({
      taxon: { gbifKey: MAJOR, commonName: 'Great Spotted Woodpecker' },
      wikidataQid: 'Q25334',
      photoObservations: 500,
      active: true,
    });
    expect(detail.ancestors.map((a) => a.scientificName)).toEqual([
      'Animalia',
      'Chordata',
      'Aves',
      'Piciformes',
      'Picidae',
      'Dendrocopos',
    ]);
    expect(detail.names).toEqual([
      {
        name: 'Great Spotted Woodpecker',
        isPreferred: true,
        source: 'wikidata',
        author: null,
        license: 'CC0-1.0',
      },
      {
        name: 'Pied woodpecker, "great"',
        isPreferred: false,
        source: 'The Clements Checklist',
        author: null,
        license: 'CC-BY-4.0',
      },
    ]);
  });

  it('answers 404 for an unknown taxon and 400 for an invalid id', async () => {
    expect((await t.client().get('/api/v1/taxa/999999')).statusCode).toBe(404);
    expect((await t.client().get('/api/v1/taxa/abc')).statusCode).toBe(400);
  });
});

describe('GET /credits', () => {
  it('lists the datasets and the reference release', async () => {
    const response = await t.client().get('/api/v1/credits');
    expect(response.statusCode).toBe(200);
    const credits = response.json<Credits>();
    expect(credits.release).toMatchObject({ version: 'test' });
    expect(credits.datasets).toContainEqual({
      source: 'GBIF Backbone Taxonomy',
      title: 'GBIF Backbone Taxonomy',
      role: 'taxonomy',
      license: 'CC-BY-4.0',
      doi: '10.15468/39omei',
      url: null,
    });
  });
});
