// SPDX-License-Identifier: AGPL-3.0-only
import { Kysely, PostgresDialect, type RawBuilder, sql } from 'kysely';
import pg from 'pg';
import type { Database } from './schema.ts';

export type Db = Kysely<Database>;

export function createDatabase(
  connectionString: string,
  options: { maxConnections?: number } = {},
): Db {
  const pool = new pg.Pool({ connectionString, max: options.maxConnections ?? 10 });
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}

/** A WGS 84 point (longitude, latitude) as a PostGIS geography value. */
export function geographyPoint(longitude: number, latitude: number): RawBuilder<unknown> {
  return sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;
}
