// SPDX-License-Identifier: AGPL-3.0-only
import type { Kysely } from 'kysely';
import { type MigrationResultSet, Migrator } from 'kysely/migration';
import { migrations } from './migrations/index.ts';

// Migrations run on any database type: they create the schema `schema.ts` describes.
function migrator<DB>(db: Kysely<DB>): Migrator {
  return new Migrator({
    db: db as Kysely<unknown>,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
}

function check({ error, results }: MigrationResultSet): string[] {
  if (error !== undefined) {
    const failed = results?.find((result) => result.status === 'Error');
    throw new Error(`Migration ${failed?.migrationName ?? '(unknown)'} failed`, { cause: error });
  }
  return (results ?? []).map((result) => result.migrationName);
}

/** Applies every pending migration; returns the names of the applied ones. */
export async function migrateToLatest<DB>(db: Kysely<DB>): Promise<string[]> {
  return check(await migrator(db).migrateToLatest());
}

/** Reverts the last applied migration; returns its name (none when nothing was applied). */
export async function migrateDown<DB>(db: Kysely<DB>): Promise<string[]> {
  return check(await migrator(db).migrateDown());
}
