// SPDX-License-Identifier: AGPL-3.0-only
// Writes small reference bundles (format version 1) for the tests.
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { BUNDLE_COLUMNS, type BundleFile } from '../src/reference/bundle.ts';

type Value = string | number | boolean | null;
export type Row = Record<string, Value>;

export interface BundleContent {
  version?: string;
  taxa: Row[];
  names: Row[];
  datasets: Row[];
  /** Changes the manifest after it is built, to write broken bundles. */
  tamper?: (manifest: Record<string, unknown>) => void;
}

function field(value: Value): string {
  if (value === null) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csv(columns: readonly string[], rows: Row[]): string {
  const lines = [
    columns.join(','),
    ...rows.map((row) => columns.map((c) => field(row[c] ?? null)).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

export async function writeBundle(content: BundleContent): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'dexterite-bundle-'));
  const rowsByFile: Record<BundleFile, Row[]> = {
    'taxon.csv.gz': content.taxa,
    'taxon_name.csv.gz': content.names,
    'dataset.csv.gz': content.datasets,
  };
  const files: Record<string, unknown> = {};
  for (const [file, columns] of Object.entries(BUNDLE_COLUMNS)) {
    const rows = rowsByFile[file as BundleFile];
    const data = gzipSync(csv(columns, rows));
    await writeFile(join(directory, file), data);
    files[file] = {
      sha256: createHash('sha256').update(data).digest('hex'),
      rows: rows.length,
      columns: [...columns],
    };
  }
  const manifest: Record<string, unknown> = {
    format: 'dexterite-reference',
    format_version: 1,
    version: content.version ?? 'test',
    files,
  };
  content.tamper?.(manifest);
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
  return directory;
}

/** A small tree: Animalia > Chordata > Aves > Piciformes > Picidae > Dendrocopos > 2 species. */
export function woodpeckers(): Pick<BundleContent, 'taxa' | 'names' | 'datasets'> {
  const taxon = (
    gbif_key: number,
    parent_key: number | null,
    rank: string,
    scientific_name: string,
    extra: Row = {},
  ): Row => ({
    gbif_key,
    parent_key,
    rank,
    scientific_name,
    authorship: null,
    wikidata_qid: null,
    display_group: ['kingdom', 'phylum'].includes(rank) ? null : 'birds',
    photo_observations: 0,
    ...extra,
  });
  return {
    taxa: [
      taxon(1, null, 'kingdom', 'Animalia'),
      taxon(44, 1, 'phylum', 'Chordata'),
      taxon(212, 44, 'class', 'Aves'),
      taxon(1212, 212, 'order', 'Piciformes'),
      taxon(5404, 1212, 'family', 'Picidae'),
      taxon(2477968, 5404, 'genus', 'Dendrocopos'),
      taxon(2477968_1, 2477968, 'species', 'Dendrocopos major', {
        authorship: '(Linnaeus, 1758)',
        wikidata_qid: 'Q25334',
        photo_observations: 500,
      }),
      taxon(2477968_2, 2477968, 'species', 'Dendrocopos minor', { photo_observations: 30 }),
    ],
    names: [
      {
        gbif_key: 2477968_1,
        lang: 'fr',
        name: 'Pic épeiche',
        is_preferred: true,
        source: 'wikidata',
        author: null,
        license: 'CC0-1.0',
      },
      {
        gbif_key: 2477968_1,
        lang: 'en',
        name: 'Great Spotted Woodpecker',
        is_preferred: true,
        source: 'wikidata',
        author: null,
        license: 'CC0-1.0',
      },
      {
        gbif_key: 2477968_1,
        lang: 'en',
        name: 'Pied woodpecker, "great"',
        is_preferred: false,
        source: 'The Clements Checklist',
        author: null,
        license: 'CC-BY-4.0',
      },
      {
        gbif_key: 2477968_2,
        lang: 'fr',
        name: 'Pic épeichette',
        is_preferred: true,
        source: 'wikidata',
        author: null,
        license: 'CC0-1.0',
      },
    ],
    datasets: [
      {
        source: 'GBIF Backbone Taxonomy',
        title: 'GBIF Backbone Taxonomy',
        role: 'taxonomy',
        license: 'CC-BY-4.0',
        doi: '10.15468/39omei',
        url: null,
      },
      {
        source: 'wikidata',
        title: 'Wikidata',
        role: 'names',
        license: 'CC0-1.0',
        doi: null,
        url: 'https://www.wikidata.org',
      },
      {
        source: 'The Clements Checklist',
        title: 'The Clements Checklist',
        role: 'names',
        license: 'CC-BY-4.0',
        doi: '10.15468/3jnxf3',
        url: null,
      },
    ],
  };
}
