// SPDX-License-Identifier: AGPL-3.0-only
// Loads a reference bundle into the database, in one transaction.
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import type pg from 'pg';
import { from as copyFrom } from 'pg-copy-streams';
import { BUNDLE_COLUMNS, type Bundle, type BundleFile, BundleError } from './bundle.ts';

const RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'] as const;

/** Types of the known staging columns; columns added by later bundles are loaded as text. */
const STAGING: Record<BundleFile, { table: string; types: Record<string, string> }> = {
  'taxon.csv.gz': {
    table: 'staging_taxon',
    types: { gbif_key: 'integer', parent_key: 'integer', photo_observations: 'integer' },
  },
  'taxon_name.csv.gz': {
    table: 'staging_taxon_name',
    types: { gbif_key: 'integer', is_preferred: 'boolean' },
  },
  'dataset.csv.gz': { table: 'staging_dataset', types: {} },
};

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

export interface ImportSummary {
  version: string;
  taxa: { inserted: number; updated: number; deactivated: number; deleted: number; kept: number };
  names: number;
  datasets: number;
}

async function count(client: pg.Client, query: string): Promise<number> {
  const { rows } = await client.query<{ n: number }>(`SELECT (${query})::integer AS n`);
  return rows[0]?.n ?? 0;
}

async function copyFile(client: pg.Client, bundle: Bundle, file: BundleFile): Promise<void> {
  const { table, types } = STAGING[file];
  const columns = bundle.manifest.files[file].columns;
  for (const column of columns) {
    if (!IDENTIFIER.test(column)) throw new BundleError(`${file}: invalid column name "${column}"`);
  }
  const definitions = columns.map((column) => `${column} ${types[column] ?? 'text'}`).join(', ');
  await client.query(`CREATE TEMP TABLE ${table} (${definitions}) ON COMMIT DROP`);
  // HEADER MATCH: PostgreSQL checks that the file header names these columns, in this order.
  const copy = client.query(
    copyFrom(`COPY ${table} (${columns.join(', ')}) FROM STDIN WITH (FORMAT csv, HEADER MATCH)`),
  );
  await pipeline(createReadStream(bundle.path(file)), createGunzip(), copy);

  const rows = await count(client, `SELECT count(*) FROM ${table}`);
  if (rows !== bundle.manifest.files[file].rows) {
    throw new BundleError(
      `${file}: ${rows} rows, the manifest announces ${bundle.manifest.files[file].rows}`,
    );
  }
}

/** Checks that need a readable message; the table constraints check the rest. */
async function validate(client: pg.Client): Promise<void> {
  const checks: [string, string][] = [
    ['taxa listed twice', 'SELECT count(*) - count(DISTINCT gbif_key) FROM staging_taxon'],
    [
      'taxa whose parent is missing from taxon.csv.gz',
      `SELECT count(*) FROM staging_taxon s
       WHERE s.parent_key IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM staging_taxon p WHERE p.gbif_key = s.parent_key)`,
    ],
    [
      'taxa whose parent does not have a higher rank',
      `SELECT count(*) FROM staging_taxon s JOIN staging_taxon p ON p.gbif_key = s.parent_key
       WHERE array_position($ranks, p.rank) >= array_position($ranks, s.rank)`,
    ],
    [
      'names of taxa missing from taxon.csv.gz',
      `SELECT count(*) FROM staging_taxon_name n
       WHERE NOT EXISTS (SELECT 1 FROM staging_taxon t WHERE t.gbif_key = n.gbif_key)`,
    ],
    [
      'names whose source is missing from dataset.csv.gz',
      `SELECT count(*) FROM staging_taxon_name n
       WHERE NOT EXISTS (SELECT 1 FROM staging_dataset d WHERE d.source = n.source)`,
    ],
  ];
  const ranks = `ARRAY[${RANKS.map((rank) => `'${rank}'`).join(', ')}]`;
  for (const [label, query] of checks) {
    const n = await count(client, query.replaceAll('$ranks', ranks));
    if (n > 0) throw new BundleError(`Invalid bundle: ${n} ${label}`);
  }
}

async function upsertTaxa(client: pg.Client): Promise<{ inserted: number; updated: number }> {
  let inserted = 0;
  let updated = 0;
  // Parents first: each rank finds the ids of the rank above.
  for (const rank of RANKS) {
    const { rows } = await client.query<{ inserted: number; updated: number }>(
      `WITH upserted AS (
         INSERT INTO taxon (gbif_key, parent_id, rank, scientific_name, authorship, wikidata_qid,
                            display_group, photo_observations, active)
         SELECT s.gbif_key, p.id, s.rank, s.scientific_name, s.authorship, s.wikidata_qid,
                s.display_group, s.photo_observations, true
         FROM staging_taxon s LEFT JOIN taxon p ON p.gbif_key = s.parent_key
         WHERE s.rank = $1
         ON CONFLICT (gbif_key) DO UPDATE SET
           parent_id = EXCLUDED.parent_id,
           rank = EXCLUDED.rank,
           scientific_name = EXCLUDED.scientific_name,
           authorship = EXCLUDED.authorship,
           wikidata_qid = EXCLUDED.wikidata_qid,
           display_group = EXCLUDED.display_group,
           photo_observations = EXCLUDED.photo_observations,
           active = true
         WHERE (taxon.parent_id, taxon.rank, taxon.scientific_name, taxon.authorship,
                taxon.wikidata_qid, taxon.display_group, taxon.photo_observations, taxon.active)
           IS DISTINCT FROM
               (EXCLUDED.parent_id, EXCLUDED.rank, EXCLUDED.scientific_name, EXCLUDED.authorship,
                EXCLUDED.wikidata_qid, EXCLUDED.display_group, EXCLUDED.photo_observations, true)
         RETURNING xmax = 0 AS is_new
       )
       SELECT count(*) FILTER (WHERE is_new)::integer AS inserted,
              count(*) FILTER (WHERE NOT is_new)::integer AS updated
       FROM upserted`,
      [rank],
    );
    inserted += rows[0]?.inserted ?? 0;
    updated += rows[0]?.updated ?? 0;
  }
  return { inserted, updated };
}

/**
 * Taxa absent from the bundle: deleted unless observations refer to them (or to one of their
 * descendants), in which case they stay, inactive, with their names.
 */
async function retireTaxa(
  client: pg.Client,
): Promise<{ deactivated: number; deleted: number; kept: number }> {
  const deactivated = await client.query(
    `UPDATE taxon SET active = false
     WHERE active AND NOT EXISTS (SELECT 1 FROM staging_taxon s WHERE s.gbif_key = taxon.gbif_key)`,
  );
  let deleted = 0;
  // Leaves first, so that no remaining taxon loses its parent.
  for (;;) {
    const result = await client.query(
      `DELETE FROM taxon t
       WHERE NOT t.active
         AND NOT EXISTS (SELECT 1 FROM observation o WHERE o.taxon_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM taxon c WHERE c.parent_id = t.id)`,
    );
    if (!result.rowCount) break;
    deleted += result.rowCount;
  }
  const kept = await count(client, 'SELECT count(*) FROM taxon WHERE NOT active');
  return { deactivated: deactivated.rowCount ?? 0, deleted, kept };
}

async function replaceNamesAndDatasets(client: pg.Client): Promise<void> {
  await client.query(
    `INSERT INTO dataset (source, title, role, license, doi, url)
     SELECT source, title, role, license, doi, url FROM staging_dataset
     ON CONFLICT (source) DO UPDATE SET
       title = EXCLUDED.title, role = EXCLUDED.role, license = EXCLUDED.license,
       doi = EXCLUDED.doi, url = EXCLUDED.url`,
  );
  // Names of the taxa in the bundle are replaced; inactive taxa keep theirs.
  await client.query('DELETE FROM taxon_name n USING taxon t WHERE t.id = n.taxon_id AND t.active');
  await client.query(
    `INSERT INTO taxon_name (taxon_id, lang, name, is_preferred, source, author, license)
     SELECT t.id, s.lang, s.name, s.is_preferred, s.source, s.author, s.license
     FROM staging_taxon_name s JOIN taxon t ON t.gbif_key = s.gbif_key`,
  );
  await client.query(
    `DELETE FROM dataset d
     WHERE NOT EXISTS (SELECT 1 FROM staging_dataset s WHERE s.source = d.source)
       AND NOT EXISTS (SELECT 1 FROM taxon_name n WHERE n.source = d.source)`,
  );
}

/**
 * Imports a checked bundle (see `openBundle`). Everything happens in one transaction: on any
 * error the database is left as it was. Concurrent imports wait for each other.
 */
export async function importBundle(client: pg.Client, bundle: Bundle): Promise<ImportSummary> {
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('dexterite:import-reference'))");
    for (const file of Object.keys(BUNDLE_COLUMNS) as BundleFile[]) {
      await copyFile(client, bundle, file);
    }
    await validate(client);

    const upserted = await upsertTaxa(client);
    const retired = await retireTaxa(client);
    await replaceNamesAndDatasets(client);
    const changes = {
      inserted: upserted.inserted,
      updated: upserted.updated,
      deactivated: retired.deactivated,
      deleted: retired.deleted,
    };
    await client.query(
      `INSERT INTO reference_release (version, format_version, manifest, changes)
        VALUES ($1, $2, $3, $4)`,
      [
        bundle.manifest.version,
        bundle.manifest.format_version,
        JSON.stringify(bundle.manifest),
        JSON.stringify(changes),
      ],
    );
    const summary: ImportSummary = {
      version: bundle.manifest.version,
      taxa: { ...upserted, ...retired },
      names: bundle.manifest.files['taxon_name.csv.gz'].rows,
      datasets: bundle.manifest.files['dataset.csv.gz'].rows,
    };
    await client.query('COMMIT');
    await client.query('ANALYZE taxon, taxon_name, dataset');
    return summary;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
