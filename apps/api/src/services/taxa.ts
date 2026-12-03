// SPDX-License-Identifier: AGPL-3.0-only
// Taxa: search, species pages and credits.
import type { Credits, LanguageCode, TaxonDetail, TaxonSearchResult } from '@dexterite/domain';
import type { Db } from '../db/database.ts';
import * as taxa from '../data/taxa.ts';
import { notFound } from '../http/errors.ts';

export const DEFAULT_SEARCH_LIMIT = 20;

export class TaxonService {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async search(query: string, lang: LanguageCode, limit?: number): Promise<TaxonSearchResult[]> {
    const rows = await taxa.searchTaxa(this.db, query.trim(), lang, limit ?? DEFAULT_SEARCH_LIMIT);
    return rows.map((row) => ({ taxon: taxa.toTaxonSummary(row), matchedName: row.matched_name }));
  }

  async detail(id: number, lang: LanguageCode): Promise<TaxonDetail> {
    const taxon = await taxa.findTaxon(this.db, id, lang);
    if (!taxon) throw notFound('Taxon');
    const [ancestors, names] = await Promise.all([
      taxa.findAncestors(this.db, id, lang),
      taxa.findNames(this.db, id, lang),
    ]);
    return {
      taxon: taxa.toTaxonSummary(taxon),
      wikidataQid: taxon.wikidata_qid,
      photoObservations: taxon.photo_observations,
      active: taxon.active,
      ancestors,
      names,
    };
  }

  async credits(): Promise<Credits> {
    const [release, datasets] = await Promise.all([
      taxa.latestRelease(this.db),
      taxa.listDatasets(this.db),
    ]);
    return {
      release: release
        ? { version: release.version, importedAt: release.imported_at.toISOString() }
        : null,
      datasets: datasets.map((dataset) => ({
        source: dataset.source,
        title: dataset.title,
        role: dataset.role,
        license: dataset.license,
        doi: dataset.doi,
        url: dataset.url,
      })),
    };
  }
}
