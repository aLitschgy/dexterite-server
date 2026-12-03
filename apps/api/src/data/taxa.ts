// SPDX-License-Identifier: AGPL-3.0-only
// Data access: taxa, their names and the credits of the reference data.
import type { Ancestor, CreditedName, LanguageCode, TaxonSummary } from '@dexterite/domain';
import { type Expression, sql } from 'kysely';
import type { Db } from '../db/database.ts';
import type { Dataset, Taxon } from '../db/schema.ts';

/**
 * The common name of a taxon in `lang`, as `pickCommonName` of the domain package chooses it:
 * the preferred name, otherwise the first in code point order ("C" collation), otherwise null.
 */
export function commonNameSql(taxonId: Expression<number>, lang: LanguageCode) {
  return sql<string | null>`(
    SELECT n.name FROM taxon_name n
    WHERE n.taxon_id = ${taxonId} AND n.lang = ${lang}
    ORDER BY n.is_preferred DESC, n.name COLLATE "C"
    LIMIT 1
  )`;
}

type SummaryRow = Pick<
  Taxon,
  'id' | 'gbif_key' | 'rank' | 'scientific_name' | 'authorship' | 'display_group' | 'iucn_status'
> & { common_name: string | null };

export function toTaxonSummary(row: SummaryRow): TaxonSummary {
  return {
    id: row.id,
    gbifKey: row.gbif_key,
    rank: row.rank,
    scientificName: row.scientific_name,
    authorship: row.authorship,
    commonName: row.common_name,
    displayGroup: row.display_group,
    iucnStatus: row.iucn_status,
  };
}

/** The columns of a `TaxonSummary`, for a query that has the taxon as `t`. */
export const SUMMARY_COLUMNS = [
  't.id',
  't.gbif_key',
  't.rank',
  't.scientific_name',
  't.authorship',
  't.display_group',
  't.iucn_status',
] as const;

export async function findTaxon(
  db: Db,
  id: number,
  lang: LanguageCode,
): Promise<(Taxon & { common_name: string | null }) | undefined> {
  return db
    .selectFrom('taxon as t')
    .selectAll('t')
    .select((eb) => commonNameSql(eb.ref('t.id'), lang).as('common_name'))
    .where('t.id', '=', id)
    .executeTakeFirst();
}

/** The ancestors of a taxon, from the kingdom down to its parent. */
export async function findAncestors(db: Db, id: number, lang: LanguageCode): Promise<Ancestor[]> {
  const { rows } = await sql<{
    id: number;
    rank: Ancestor['rank'];
    scientific_name: string;
    common_name: string | null;
  }>`
    WITH RECURSIVE ancestor AS (
      SELECT p.id, p.parent_id, 1 AS depth
      FROM taxon t JOIN taxon p ON p.id = t.parent_id WHERE t.id = ${id}
      UNION ALL
      SELECT p.id, p.parent_id, a.depth + 1
      FROM ancestor a JOIN taxon p ON p.id = a.parent_id
    )
    SELECT t.id, t.rank, t.scientific_name, ${commonNameSql(sql.ref('t.id'), lang)} AS common_name
    FROM ancestor a JOIN taxon t ON t.id = a.id
    ORDER BY a.depth DESC
  `.execute(db);
  return rows.map((row) => ({
    id: row.id,
    rank: row.rank,
    scientificName: row.scientific_name,
    commonName: row.common_name,
  }));
}

/** The common names of a taxon in `lang`, preferred first. */
export async function findNames(db: Db, id: number, lang: LanguageCode): Promise<CreditedName[]> {
  const rows = await db
    .selectFrom('taxon_name')
    .select(['name', 'is_preferred', 'source', 'author', 'license'])
    .where('taxon_id', '=', id)
    .where('lang', '=', lang)
    .orderBy('is_preferred', 'desc')
    .orderBy(sql`name COLLATE "C"`)
    .execute();
  return rows.map((row) => ({
    name: row.name,
    isPreferred: row.is_preferred,
    source: row.source,
    author: row.author,
    license: row.license,
  }));
}

export interface SearchRow extends SummaryRow {
  matched_name: string;
}

/**
 * Active species whose common name in `lang` or scientific name matches `query`. Ranked by
 * exact match, then prefix match, then trigram word similarity, then GBIF photographed
 * observations (a common species before a rare one with the same name).
 */
export async function searchTaxa(
  db: Db,
  query: string,
  lang: LanguageCode,
  limit: number,
): Promise<SearchRow[]> {
  // Folded into a constant at planning time (search_normalize is immutable), so that the
  // trigram indexes on the normalized names are used.
  const q = sql<string>`search_normalize(${query})`;
  const prefix = sql<string>`replace(replace(replace(${q}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%'`;
  const { rows } = await sql<SearchRow>`
    WITH matched AS (
      SELECT n.taxon_id, n.name, search_normalize(n.name) AS normalized
      FROM taxon_name n
      WHERE n.lang = ${lang} AND ${q} <% search_normalize(n.name)
      UNION ALL
      SELECT t.id, t.scientific_name, search_normalize(t.scientific_name)
      FROM taxon t
      WHERE ${q} <% search_normalize(t.scientific_name)
    ),
    scored AS (
      SELECT DISTINCT ON (taxon_id)
        taxon_id, name,
        normalized = ${q} AS is_exact,
        normalized LIKE ${prefix} AS is_prefix,
        word_similarity(${q}, normalized) AS score
      FROM matched
      ORDER BY taxon_id, is_exact DESC, is_prefix DESC, score DESC
    )
    SELECT t.id, t.gbif_key, t.rank, t.scientific_name, t.authorship, t.display_group,
           t.iucn_status, ${commonNameSql(sql.ref('t.id'), lang)} AS common_name,
           s.name AS matched_name
    FROM scored s JOIN taxon t ON t.id = s.taxon_id
    WHERE t.active AND t.rank = 'species'
    ORDER BY s.is_exact DESC, s.is_prefix DESC, s.score DESC, t.photo_observations DESC, t.id
    LIMIT ${limit}
  `.execute(db);
  return rows;
}

export function listDatasets(db: Db): Promise<Dataset[]> {
  return db.selectFrom('dataset').selectAll().orderBy('role').orderBy('title').execute();
}

export function latestRelease(db: Db): Promise<{ version: string; imported_at: Date } | undefined> {
  return db
    .selectFrom('reference_release')
    .select(['version', 'imported_at'])
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirst();
}
