// SPDX-License-Identifier: AGPL-3.0-only
// Data access: observations and the dex.
import type {
  BoundingBox,
  DexEntry,
  DisplayGroup,
  LanguageCode,
  Location,
  Observation,
  ObservationMethod,
} from '@dexterite/domain';
import { sql } from 'kysely';
import { type Db, geographyPoint } from '../db/database.ts';
import { commonNameSql, SUMMARY_COLUMNS, toTaxonSummary } from './taxa.ts';

/** Fields written by a create or an update. `location` null clears it. */
export interface ObservationValues {
  taxonId: number;
  observedAt: string;
  location: Location | null;
  locationPrecision: number | null;
  notes: string | null;
  /** From the reverse geocoder; null without a location or a geocoder. */
  placeName: string | null;
}

function selectObservations(db: Db, lang: LanguageCode) {
  return db
    .selectFrom('observation as o')
    .innerJoin('taxon as t', 't.id', 'o.taxon_id')
    .select(SUMMARY_COLUMNS)
    .select((eb) => [
      commonNameSql(eb.ref('t.id'), lang).as('common_name'),
      'o.id as observation_id',
      'o.user_id',
      'o.observed_at',
      sql<number | null>`ST_Y(o.location::geometry)`.as('latitude'),
      sql<number | null>`ST_X(o.location::geometry)`.as('longitude'),
      'o.location_precision',
      'o.method',
      'o.notes',
      'o.place_name',
      'o.created_at',
      'o.updated_at',
    ]);
}

type ObservationRow = Awaited<
  ReturnType<ReturnType<typeof selectObservations>['executeTakeFirstOrThrow']>
>;

function toObservation(row: ObservationRow): Observation {
  return {
    id: row.observation_id,
    taxon: toTaxonSummary(row),
    observedAt: row.observed_at.toISOString(),
    location:
      row.latitude === null || row.longitude === null
        ? null
        : { latitude: row.latitude, longitude: row.longitude },
    locationPrecision: row.location_precision,
    method: row.method,
    notes: row.notes,
    placeName: row.place_name,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function writtenColumns(values: ObservationValues) {
  return {
    taxon_id: values.taxonId,
    observed_at: values.observedAt,
    location: values.location
      ? geographyPoint(values.location.longitude, values.location.latitude)
      : null,
    location_precision: values.locationPrecision,
    notes: values.notes,
    place_name: values.location ? values.placeName : null,
  };
}

export async function insertObservation(
  db: Db,
  userId: string,
  method: ObservationMethod,
  values: ObservationValues,
): Promise<string> {
  const { id } = await db
    .insertInto('observation')
    .values({ user_id: userId, method, ...writtenColumns(values) })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** An observation of `userId`; undefined when it does not exist or belongs to someone else. */
export async function findObservation(
  db: Db,
  userId: string,
  id: string,
  lang: LanguageCode,
): Promise<Observation | undefined> {
  const row = await selectObservations(db, lang)
    .where('o.id', '=', id)
    .where('o.user_id', '=', userId)
    .executeTakeFirst();
  return row && toObservation(row);
}

export async function listObservations(
  db: Db,
  userId: string,
  options: { taxonId?: number; limit?: number; offset?: number; lang: LanguageCode },
): Promise<{ items: Observation[]; total: number }> {
  let items = selectObservations(db, options.lang).where('o.user_id', '=', userId);
  let total = db
    .selectFrom('observation as o')
    .select((eb) => eb.fn.countAll<string>().as('n'))
    .where('o.user_id', '=', userId);
  if (options.taxonId !== undefined) {
    items = items.where('o.taxon_id', '=', options.taxonId);
    total = total.where('o.taxon_id', '=', options.taxonId);
  }
  items = items.orderBy('o.observed_at', 'desc').orderBy('o.id', 'desc');
  if (options.limit !== undefined) items = items.limit(options.limit);
  if (options.offset) items = items.offset(options.offset);
  const [rows, count] = await Promise.all([items.execute(), total.executeTakeFirstOrThrow()]);
  return { items: rows.map(toObservation), total: Number(count.n) };
}

export async function updateObservation(
  db: Db,
  userId: string,
  id: string,
  values: ObservationValues,
): Promise<void> {
  await db
    .updateTable('observation')
    .set(writtenColumns(values))
    .where('id', '=', id)
    .where('user_id', '=', userId)
    .execute();
}

/** Returns false when there was no such observation of `userId`. */
export async function deleteObservation(db: Db, userId: string, id: string): Promise<boolean> {
  const result = await db
    .deleteFrom('observation')
    .where('id', '=', id)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return result.numDeletedRows > 0n;
}

export interface DexFilters {
  group?: DisplayGroup;
  /** Inclusive days, YYYY-MM-DD, in UTC. */
  from?: string;
  to?: string;
  bbox?: BoundingBox;
}

/** The taxa a user observed, with the observations that match the filters. */
export async function findDex(
  db: Db,
  userId: string,
  filters: DexFilters,
  lang: LanguageCode,
): Promise<DexEntry[]> {
  let query = db
    .selectFrom('observation as o')
    .innerJoin('taxon as t', 't.id', 'o.taxon_id')
    .select(SUMMARY_COLUMNS)
    .select((eb) => [
      commonNameSql(eb.ref('t.id'), lang).as('common_name'),
      eb.fn.min('o.observed_at').as('first_observed_at'),
      eb.fn.max('o.observed_at').as('last_observed_at'),
      eb.fn.countAll<string>().as('observation_count'),
    ])
    .where('o.user_id', '=', userId)
    .groupBy('t.id');
  if (filters.group !== undefined) query = query.where('t.display_group', '=', filters.group);
  if (filters.from !== undefined) {
    query = query.where(
      'o.observed_at',
      '>=',
      sql<Date>`${filters.from}::date::timestamp AT TIME ZONE 'UTC'`,
    );
  }
  if (filters.to !== undefined) {
    query = query.where(
      'o.observed_at',
      '<',
      sql<Date>`(${filters.to}::date + 1)::timestamp AT TIME ZONE 'UTC'`,
    );
  }
  if (filters.bbox !== undefined) {
    const { west, south, east, north } = filters.bbox;
    // A longitude/latitude rectangle, as on the map (a geography envelope would follow great
    // circles instead).
    query = query.where(
      sql<boolean>`ST_Intersects(o.location::geometry, ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326))`,
    );
  }
  const rows = await query
    .orderBy(sql`max(o.observed_at)`, 'desc')
    .orderBy('t.id')
    .execute();
  return rows.map((row) => ({
    taxon: toTaxonSummary(row),
    firstObservedAt: row.first_observed_at.toISOString(),
    lastObservedAt: row.last_observed_at.toISOString(),
    observationCount: Number(row.observation_count),
  }));
}
