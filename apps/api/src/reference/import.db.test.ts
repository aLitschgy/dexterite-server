// SPDX-License-Identifier: AGPL-3.0-only
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from 'kysely';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type BundleContent, writeBundle, woodpeckers } from '../../test/bundle.ts';
import { createTestDatabase, type TestDatabase } from '../../test/database.ts';
import { BundleError, openBundle } from './bundle.ts';
import { importBundle, type ImportSummary } from './import.ts';

const MAJOR = 24779681;
const MINOR = 24779682;

let test: TestDatabase;
let client: pg.Client;

beforeEach(async () => {
  test = await createTestDatabase();
  client = new pg.Client({ connectionString: test.url });
  await client.connect();
});
afterEach(async () => {
  await client.end();
  await test.drop();
});

async function load(content: BundleContent): Promise<ImportSummary> {
  return importBundle(client, await openBundle(await writeBundle(content)));
}

async function taxa() {
  return test.db
    .selectFrom('taxon as t')
    .leftJoin('taxon as p', 'p.id', 't.parent_id')
    .select([
      't.id',
      't.gbif_key',
      'p.gbif_key as parent_key',
      't.rank',
      't.scientific_name',
      't.authorship',
      't.photo_observations',
      't.active',
    ])
    .orderBy('t.gbif_key')
    .execute();
}

async function names() {
  return test.db
    .selectFrom('taxon_name as n')
    .innerJoin('taxon as t', 't.id', 'n.taxon_id')
    .select(['t.gbif_key', 'n.lang', 'n.name', 'n.is_preferred', 'n.source', 'n.license'])
    .orderBy('t.gbif_key')
    .orderBy('n.lang')
    .orderBy('n.name')
    .execute();
}

async function observe(gbifKey: number): Promise<void> {
  const user = await test.db
    .insertInto('app_user')
    .values({ email: `user-${gbifKey}@example.org` })
    .returning('id')
    .executeTakeFirstOrThrow();
  await test.db
    .insertInto('observation')
    .values({
      user_id: user.id,
      taxon_id: sql<number>`(SELECT id FROM taxon WHERE gbif_key = ${gbifKey})`,
      observed_at: new Date(),
    })
    .execute();
}

describe('importBundle', () => {
  it('loads taxa, names, datasets and the release', async () => {
    const summary = await load({ version: '2026-12-03', ...woodpeckers() });
    expect(summary).toEqual({
      version: '2026-12-03',
      taxa: { inserted: 8, updated: 0, deactivated: 0, deleted: 0, kept: 0 },
      names: 4,
      datasets: 3,
    });

    const rows = await taxa();
    expect(rows.map((t) => [t.gbif_key, t.parent_key, t.rank])).toEqual([
      [1, null, 'kingdom'],
      [44, 1, 'phylum'],
      [212, 44, 'class'],
      [1212, 212, 'order'],
      [5404, 1212, 'family'],
      [2477968, 5404, 'genus'],
      [MAJOR, 2477968, 'species'],
      [MINOR, 2477968, 'species'],
    ]);
    expect(rows.find((t) => t.gbif_key === MAJOR)).toMatchObject({
      authorship: '(Linnaeus, 1758)',
      photo_observations: 500,
      active: true,
    });

    expect(await names()).toContainEqual({
      gbif_key: MAJOR,
      lang: 'en',
      name: 'Pied woodpecker, "great"',
      is_preferred: false,
      source: 'The Clements Checklist',
      license: 'CC-BY-4.0',
    });
    const datasets = await test.db.selectFrom('dataset').selectAll().orderBy('source').execute();
    expect(datasets.map((d) => d.source)).toEqual([
      'GBIF Backbone Taxonomy',
      'The Clements Checklist',
      'wikidata',
    ]);
    expect(datasets[0]).toMatchObject({ doi: '10.15468/39omei', url: null, license: 'CC-BY-4.0' });

    const release = await test.db
      .selectFrom('reference_release')
      .select(['version', 'format_version', 'manifest'])
      .executeTakeFirstOrThrow();
    expect(release).toMatchObject({ version: '2026-12-03', format_version: 1 });
    expect(release.manifest).toMatchObject({ format: 'dexterite-reference' });
  });

  it('is idempotent and keeps taxon ids and embeddings', async () => {
    await load(woodpeckers());
    const embedding = `[${Array.from({ length: 768 }, () => '0.5').join(',')}]`;
    await test.db
      .updateTable('taxon')
      .set({ text_embedding: embedding })
      .where('gbif_key', '=', MAJOR)
      .execute();
    const before = await taxa();

    const summary = await load(woodpeckers());
    expect(summary.taxa).toEqual({ inserted: 0, updated: 0, deactivated: 0, deleted: 0, kept: 0 });
    expect(await taxa()).toEqual(before);
    expect(await names()).toHaveLength(4);
    const kept = await test.db
      .selectFrom('taxon')
      .select('text_embedding')
      .where('gbif_key', '=', MAJOR)
      .executeTakeFirstOrThrow();
    expect(kept.text_embedding).not.toBeNull();
  });

  it('applies a new version: updates, removals and observed taxa', async () => {
    await load(woodpeckers());
    await observe(MINOR);

    const next = woodpeckers();
    // Dendrocopos minor left the bundle (observed: kept, inactive); a new genus and species
    // appear; the major woodpecker moves to the new genus and loses a name.
    next.taxa = next.taxa.filter((t) => t.gbif_key !== MINOR);
    next.taxa.push(
      { ...next.taxa[5], gbif_key: 9000, scientific_name: 'Picus', photo_observations: 10 },
      { ...next.taxa[6], gbif_key: 9001, parent_key: 9000, scientific_name: 'Picus viridis' },
    );
    const major = next.taxa.find((t) => t.gbif_key === MAJOR);
    if (major) major.parent_key = 9000;
    next.names = next.names.filter((n) => n.source === 'wikidata' && n.gbif_key === MAJOR);
    next.datasets = next.datasets.filter((d) => d.source !== 'The Clements Checklist');

    const summary = await load(next);
    expect(summary.taxa).toEqual({ inserted: 2, updated: 1, deactivated: 1, deleted: 0, kept: 1 });

    const rows = await taxa();
    expect(rows.find((t) => t.gbif_key === MAJOR)?.parent_key).toBe(9000);
    expect(rows.find((t) => t.gbif_key === MINOR)?.active).toBe(false);
    // The inactive taxon keeps its names.
    expect((await names()).map((n) => [n.gbif_key, n.name])).toEqual([
      [MAJOR, 'Great Spotted Woodpecker'],
      [MAJOR, 'Pic épeiche'],
      [MINOR, 'Pic épeichette'],
    ]);
    const sources = await test.db.selectFrom('dataset').select('source').execute();
    expect(sources.map((d) => d.source).sort()).toEqual(['GBIF Backbone Taxonomy', 'wikidata']);

    // Once nobody observes it any more, the next import deletes it.
    await test.db.deleteFrom('observation').execute();
    const later = await load(next);
    expect(later.taxa).toMatchObject({ deactivated: 0, deleted: 1, kept: 0 });
  });

  it('deletes unobserved branches leaves first', async () => {
    await load(woodpeckers());
    const next = woodpeckers();
    // Drop the genus and its two species: the species must go before the genus.
    next.taxa = next.taxa.filter((t) => typeof t.gbif_key === 'number' && t.gbif_key < 2477968);
    next.taxa.push({
      ...next.taxa[4],
      gbif_key: 9100,
      parent_key: 1212,
      scientific_name: 'Ramphastidae',
      rank: 'family',
    });
    next.names = [];
    next.datasets = next.datasets.slice(0, 1);
    const summary = await load(next);
    expect(summary.taxa).toMatchObject({ inserted: 1, deactivated: 3, deleted: 3, kept: 0 });
    expect((await taxa()).map((t) => t.gbif_key)).toEqual([1, 44, 212, 1212, 5404, 9100]);
  });
});

describe('invalid bundles', () => {
  async function expectRejected(content: BundleContent, message: RegExp): Promise<void> {
    await load(woodpeckers());
    const before = { taxa: await taxa(), names: await names() };
    await expect(load(content)).rejects.toThrow(message);
    // Nothing changed.
    expect({ taxa: await taxa(), names: await names() }).toEqual(before);
  }

  it('rejects a file that does not match its checksum', async () => {
    const directory = await writeBundle(woodpeckers());
    await writeFile(join(directory, 'dataset.csv.gz'), 'corrupted');
    await expect(openBundle(directory)).rejects.toThrow(/dataset.csv.gz: SHA-256 mismatch/);
  });

  it('rejects another format version', async () => {
    const directory = await writeBundle({
      ...woodpeckers(),
      tamper: (manifest) => {
        manifest.format_version = 2;
      },
    });
    await expect(openBundle(directory)).rejects.toThrow(BundleError);
    await expect(openBundle(directory)).rejects.toThrow(/format version 2/);
  });

  it('rejects unexpected columns', async () => {
    const directory = await writeBundle({
      ...woodpeckers(),
      tamper: (manifest) => {
        const files = manifest.files as Record<string, { columns: string[] }>;
        files['taxon.csv.gz']?.columns.reverse();
      },
    });
    await expect(openBundle(directory)).rejects.toThrow(/taxon.csv.gz: expected columns/);
  });

  it('rejects a missing parent and leaves the database as it was', async () => {
    const content = woodpeckers();
    content.taxa = content.taxa.filter((t) => t.gbif_key !== 5404);
    await expectRejected(content, /parent is missing/);
  });

  it('rejects names without a credited source', async () => {
    const content = woodpeckers();
    content.datasets = content.datasets.filter((d) => d.source !== 'The Clements Checklist');
    await expectRejected(content, /source is missing from dataset.csv.gz/);
  });

  it('rejects a non-free name license through the table constraints', async () => {
    const content = woodpeckers();
    const name = content.names[0];
    if (name) name.license = 'CC-BY-NC-4.0';
    await expectRejected(content, /check constraint/);
  });

  it('rejects a row count that differs from the manifest', async () => {
    const content: BundleContent = {
      ...woodpeckers(),
      tamper: (manifest) => {
        const files = manifest.files as Record<string, { rows: number }>;
        const taxon = files['taxon.csv.gz'];
        if (taxon) taxon.rows += 1;
      },
    };
    await expectRejected(content, /the manifest announces 9/);
  });
});
