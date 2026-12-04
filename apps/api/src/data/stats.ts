// SPDX-License-Identifier: AGPL-3.0-only
// Data access: figures of the administration (overview and reference data).
import type { ReferenceChanges, ReferenceRelease } from '@dexterite/domain';
import { sql } from 'kysely';
import type { Db } from '../db/database.ts';

const n = (value: unknown) => Number(value ?? 0);

export async function overviewCounts(db: Db) {
  const { rows } = await sql<Record<string, string>>`
    SELECT
      (SELECT count(*) FROM app_user) AS users,
      (SELECT count(*) FROM app_user WHERE created_at >= date_trunc('month', now())) AS users_month,
      (SELECT count(DISTINCT user_id) FROM session
        WHERE last_seen_at >= now() - interval '30 days') AS active_users,
      (SELECT count(*) FROM observation) AS observations,
      (SELECT count(*) FROM observation
        WHERE created_at >= date_trunc('month', now())) AS observations_month,
      (SELECT count(*) FROM invitation
        WHERE revoked_at IS NULL AND use_count < max_uses AND expires_at > now()) AS invitations,
      (SELECT count(*) FROM app_user
        WHERE invitation_id IS NOT NULL
          AND created_at >= now() - interval '30 days') AS joined_month,
      (SELECT count(*) FROM dataset) AS datasets
  `.execute(db);
  const row = rows[0] ?? {};
  return {
    users: n(row.users),
    usersThisMonth: n(row.users_month),
    activeUsers: n(row.active_users),
    observations: n(row.observations),
    observationsThisMonth: n(row.observations_month),
    activeInvitations: n(row.invitations),
    joinedLast30Days: n(row.joined_month),
    datasets: n(row.datasets),
  };
}

export async function referenceCounts(db: Db) {
  const { rows } = await sql<Record<string, string>>`
    SELECT
      (SELECT count(*) FROM taxon WHERE active AND rank = 'species') AS species,
      (SELECT count(*) FROM taxon WHERE active) AS taxa,
      (SELECT count(*) FROM taxon_name) AS names,
      (SELECT count(DISTINCT lang) FROM taxon_name) AS languages,
      (SELECT count(*) FROM taxon WHERE NOT active) AS inactive
  `.execute(db);
  const row = rows[0] ?? {};
  return {
    species: n(row.species),
    taxa: n(row.taxa),
    commonNames: n(row.names),
    languages: n(row.languages),
    inactiveObserved: n(row.inactive),
  };
}

function toChanges(value: unknown): ReferenceChanges | null {
  if (value === null || typeof value !== 'object') return null;
  const changes = value as Record<string, unknown>;
  return {
    inserted: n(changes.inserted),
    updated: n(changes.updated),
    deactivated: n(changes.deactivated),
    deleted: n(changes.deleted),
  };
}

/** Imports of the reference data, most recent first. */
export async function referenceHistory(db: Db, limit = 20): Promise<ReferenceRelease[]> {
  const rows = await db
    .selectFrom('reference_release')
    .select(['version', 'format_version', 'imported_at', 'changes'])
    .orderBy('imported_at', 'desc')
    .orderBy('id', 'desc')
    .limit(limit)
    .execute();
  return rows.map((row) => ({
    version: row.version,
    formatVersion: row.format_version,
    importedAt: row.imported_at.toISOString(),
    changes: toChanges(row.changes),
  }));
}

/** Name of the last migration applied; "none" on an empty database. */
export async function lastMigration(db: Db): Promise<string> {
  try {
    const { rows } = await sql<{ name: string }>`
      SELECT name FROM kysely_migration ORDER BY name DESC LIMIT 1
    `.execute(db);
    return rows[0]?.name ?? 'none';
  } catch {
    return 'none';
  }
}
