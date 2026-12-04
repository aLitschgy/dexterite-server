// SPDX-License-Identifier: AGPL-3.0-only
// Observations and the dex of a user.
import {
  applyObservationPatch,
  type Dex,
  type DexQuery,
  type Issue,
  isObservableRank,
  type LanguageCode,
  type Location,
  type Observation,
  type ObservationList,
  type ObservationListQuery,
  type ObservationPatch,
  observationIssues,
  parseBoundingBox,
  periodIssues,
  validateObservationInput,
} from '@dexterite/domain';
import type { Db } from '../db/database.ts';
import * as observations from '../data/observations.ts';
import type { DexFilters } from '../data/observations.ts';
import { invalid, notFound } from '../http/errors.ts';
import type { GeocoderService } from './geocoder.ts';

const sameLocation = (a: Location | null | undefined, b: Location | null | undefined) =>
  (a ?? null) === null
    ? (b ?? null) === null
    : (b ?? null) !== null && a?.latitude === b?.latitude && a?.longitude === b?.longitude;

export class ObservationService {
  private readonly db: Db;
  private readonly geocoder: GeocoderService;

  constructor(db: Db, geocoder: GeocoderService) {
    this.db = db;
    this.geocoder = geocoder;
  }

  private placeName(location: Location | null | undefined, lang: LanguageCode) {
    return location ? this.geocoder.placeName(location, lang) : Promise.resolve(null);
  }

  /** The taxon must exist, be in the current reference and be a species. */
  private async checkTaxon(taxonId: number): Promise<void> {
    const taxon = await this.db
      .selectFrom('taxon')
      .select(['rank', 'active'])
      .where('id', '=', taxonId)
      .executeTakeFirst();
    let issue: Issue | null = null;
    if (!taxon) issue = { path: '/taxonId', code: 'unknown' };
    else if (!taxon.active) issue = { path: '/taxonId', code: 'inactive' };
    else if (!isObservableRank(taxon.rank)) issue = { path: '/taxonId', code: 'notSpecies' };
    if (issue) throw invalid([issue]);
  }

  private async get(userId: string, id: string, lang: LanguageCode): Promise<Observation> {
    const observation = await observations.findObservation(this.db, userId, id, lang);
    if (!observation) throw notFound('Observation');
    return observation;
  }

  /** A manual check-off. */
  async create(userId: string, body: unknown, lang: LanguageCode): Promise<Observation> {
    const result = validateObservationInput(body, new Date());
    if (!result.ok) throw invalid(result.issues);
    await this.checkTaxon(result.value.taxonId);
    const id = await observations.insertObservation(this.db, userId, 'manual', {
      ...result.value,
      placeName: await this.placeName(result.value.location, lang),
    });
    return this.get(userId, id, lang);
  }

  find(userId: string, id: string, lang: LanguageCode): Promise<Observation> {
    return this.get(userId, id, lang);
  }

  list(userId: string, query: ObservationListQuery, lang: LanguageCode): Promise<ObservationList> {
    return observations.listObservations(this.db, userId, {
      ...(query.taxonId !== undefined && { taxonId: query.taxonId }),
      ...(query.limit !== undefined && { limit: query.limit }),
      ...(query.offset !== undefined && { offset: query.offset }),
      lang,
    });
  }

  async update(
    userId: string,
    id: string,
    patch: ObservationPatch,
    lang: LanguageCode,
  ): Promise<Observation> {
    const current = await this.get(userId, id, lang);
    const next = applyObservationPatch(
      {
        taxonId: current.taxon.id,
        observedAt: current.observedAt,
        location: current.location,
        locationPrecision: current.locationPrecision,
        notes: current.notes,
      },
      patch,
    );
    const issues = observationIssues(next, new Date());
    if (issues.length > 0) throw invalid(issues);
    if (next.taxonId !== current.taxon.id) await this.checkTaxon(next.taxonId);
    await observations.updateObservation(this.db, userId, id, {
      taxonId: next.taxonId,
      observedAt: next.observedAt,
      location: next.location ?? null,
      locationPrecision: next.locationPrecision ?? null,
      notes: next.notes ?? null,
      placeName: sameLocation(next.location, current.location)
        ? current.placeName
        : await this.placeName(next.location, lang),
    });
    return this.get(userId, id, lang);
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await observations.deleteObservation(this.db, userId, id))) throw notFound('Observation');
  }

  async dex(userId: string, query: DexQuery, lang: LanguageCode): Promise<Dex> {
    const issues = periodIssues(query);
    const filters: DexFilters = {};
    if (query.bbox !== undefined) {
      const bbox = parseBoundingBox(query.bbox);
      if ('code' in bbox) issues.push(bbox);
      else filters.bbox = bbox;
    }
    if (issues.length > 0) throw invalid(issues);
    if (query.group !== undefined) filters.group = query.group;
    if (query.from !== undefined) filters.from = query.from;
    if (query.to !== undefined) filters.to = query.to;
    const entries = await observations.findDex(this.db, userId, filters, lang);
    return { entries, total: entries.length };
  }
}
