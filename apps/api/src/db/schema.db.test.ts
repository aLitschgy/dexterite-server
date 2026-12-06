// SPDX-License-Identifier: AGPL-3.0-only
import {
  CONTENT_LICENSES,
  DISPLAY_GROUPS,
  IUCN_STATUSES,
  OBSERVATION_METHODS,
  PHOTO_LICENSES,
  TAXON_RANKS,
} from '@dexterite/domain';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../test/database.ts';
import type { Db } from './database.ts';
import { migrateDown, migrateToLatest } from './migrate.ts';
import { migrations } from './migrations/index.ts';
import type { Database } from './schema.ts';

// Every column of every table and view, as declared in `schema.ts`. The mapped type makes
// the compiler reject a missing or unknown column; the test compares it with the database.
const COLUMNS: { [T in keyof Database]: Record<keyof Database[T], true> } = {
  taxon: {
    id: true,
    gbif_key: true,
    wikidata_qid: true,
    scientific_name: true,
    authorship: true,
    rank: true,
    parent_id: true,
    display_group: true,
    iucn_status: true,
    photo_observations: true,
    active: true,
  },
  taxon_name: {
    id: true,
    taxon_id: true,
    lang: true,
    name: true,
    is_preferred: true,
    source: true,
    author: true,
    license: true,
  },
  dataset: { source: true, title: true, role: true, license: true, doi: true, url: true },
  reference_release: {
    id: true,
    version: true,
    format_version: true,
    manifest: true,
    imported_at: true,
    changes: true,
  },
  app_user: {
    id: true,
    email: true,
    password_hash: true,
    locale: true,
    default_photo_license: true,
    role: true,
    invitation_id: true,
    created_at: true,
    updated_at: true,
  },
  invitation: {
    id: true,
    token: true,
    note: true,
    max_uses: true,
    use_count: true,
    expires_at: true,
    revoked_at: true,
    created_by: true,
    created_at: true,
  },
  session: {
    token_hash: true,
    user_id: true,
    created_at: true,
    last_seen_at: true,
    expires_at: true,
  },
  observation: {
    id: true,
    user_id: true,
    taxon_id: true,
    observed_at: true,
    latitude: true,
    longitude: true,
    location_precision: true,
    method: true,
    notes: true,
    place_name: true,
    created_at: true,
    updated_at: true,
  },
  instance_setting: {
    id: true,
    name: true,
    contact_email: true,
    session_days: true,
    default_language: true,
    geocoder_url: true,
    updated_at: true,
  },
  dex_entry: {
    user_id: true,
    taxon_id: true,
    first_observed_at: true,
    last_observed_at: true,
    observation_count: true,
  },
};

describe('migrations', () => {
  let empty: TestDatabase;
  beforeAll(async () => {
    empty = await createTestDatabase({ empty: true });
  });
  afterAll(() => empty.drop());

  it('apply, revert and apply again on an empty database', async () => {
    const all = Object.keys(migrations);
    expect(await migrateToLatest(empty.db)).toEqual(all);
    for (const name of [...all].reverse()) {
      expect(await migrateDown(empty.db)).toEqual([name]);
    }
    expect(await migrateToLatest(empty.db)).toEqual(all);
    expect(await migrateToLatest(empty.db)).toEqual([]);
  });

  it('makes the oldest account administrator on an instance that has accounts', async () => {
    expect(await migrateDown(empty.db)).toEqual(['0004_instance_settings']);
    expect(await migrateDown(empty.db)).toEqual(['0003_invitations']);
    await sql`
      INSERT INTO app_user (email, created_at) VALUES
        ('second@example.org', '2026-02-01'), ('first@example.org', '2026-01-01')
    `.execute(empty.db);
    expect(await migrateToLatest(empty.db)).toEqual(['0003_invitations', '0004_instance_settings']);
    const roles = await empty.db
      .selectFrom('app_user')
      .select(['email', 'role'])
      .orderBy('email')
      .execute();
    expect(roles).toEqual([
      { email: 'first@example.org', role: 'admin' },
      { email: 'second@example.org', role: 'user' },
    ]);
  });
});

describe('schema', () => {
  let test: TestDatabase;
  let db: Db;

  beforeAll(async () => {
    test = await createTestDatabase();
    db = test.db;
  });
  afterAll(() => test.drop());

  async function insertTaxon(
    gbifKey: number,
    rank: Database['taxon']['rank'],
    parentId: number | null,
  ): Promise<number> {
    const { id } = await db
      .insertInto('taxon')
      .values({ gbif_key: gbifKey, scientific_name: `Taxon ${gbifKey}`, rank, parent_id: parentId })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  }

  async function insertUser(email: string): Promise<string> {
    const { id } = await db
      .insertInto('app_user')
      .values({ email })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  }

  let kingdom: number;
  let species: number;
  beforeAll(async () => {
    kingdom = await insertTaxon(1, 'kingdom', null);
    species = await insertTaxon(2, 'species', kingdom);
  });

  it('matches the Kysely types', async () => {
    const rows = await db
      .selectFrom('information_schema.columns' as never)
      .select(['table_name' as never, 'column_name' as never])
      .where('table_schema' as never, '=', 'public' as never)
      .execute();
    const actual: Record<string, string[]> = {};
    for (const row of rows as { table_name: string; column_name: string }[]) {
      (actual[row.table_name] ??= []).push(row.column_name);
    }
    for (const [table, columns] of Object.entries(COLUMNS)) {
      expect(actual[table]?.sort(), table).toEqual(Object.keys(columns).sort());
    }
  });

  it('checks the same vocabularies as the domain package', async () => {
    const { rows } = await sql<{ table: string; definition: string }>`
      SELECT conrelid::regclass::text AS table, pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
      WHERE contype = 'c' AND connamespace = 'public'::regnamespace
    `.execute(db);
    // The values listed by the CHECK constraint on `table`.`column`.
    function values(table: string, column: string): string[] {
      const definition = rows.find(
        (row) => row.table === table && row.definition.startsWith(`CHECK ((${column} = ANY`),
      )?.definition;
      return [...(definition ?? '').matchAll(/'([^']*)'::text/g)].map((match) => match[1] ?? '');
    }
    expect(values('taxon', 'rank')).toEqual(TAXON_RANKS);
    expect(values('taxon', 'display_group')).toEqual(DISPLAY_GROUPS);
    expect(values('taxon', 'iucn_status')).toEqual(IUCN_STATUSES);
    expect(values('taxon_name', 'license')).toEqual(CONTENT_LICENSES);
    expect(values('dataset', 'license')).toEqual(CONTENT_LICENSES);
    expect(values('app_user', 'default_photo_license').sort()).toEqual([...PHOTO_LICENSES].sort());
    expect(values('observation', 'method')).toEqual(OBSERVATION_METHODS);
  });

  it('has the extensions it needs', async () => {
    const { rows } = await sql<{ extname: string }>`SELECT extname FROM pg_extension`.execute(db);
    expect(rows.map((row) => row.extname)).toEqual(
      expect.arrayContaining(['pg_trgm', 'unaccent', 'citext']),
    );
  });

  it('normalizes search text without accents or case', async () => {
    const { rows } = await sql<{ value: string }>`
      SELECT search_normalize('Pic Épeiche, Œdémère') AS value`.execute(db);
    expect(rows[0]?.value).toBe('pic epeiche, oedemere');
  });

  it('requires a parent for every rank but the kingdom', async () => {
    await expect(insertTaxon(3, 'species', null)).rejects.toThrow(/check constraint/);
    await expect(insertTaxon(4, 'kingdom', kingdom)).rejects.toThrow(/check constraint/);
  });

  it('keeps one preferred name per taxon and language', async () => {
    await db
      .insertInto('dataset')
      .values({ source: 'wikidata', title: 'Wikidata', role: 'names', license: 'CC0-1.0' })
      .execute();
    const name = { taxon_id: species, source: 'wikidata', license: 'CC0-1.0' } as const;
    await db
      .insertInto('taxon_name')
      .values([
        { ...name, lang: 'fr', name: 'Pic épeiche', is_preferred: true },
        { ...name, lang: 'fr', name: 'Pic à tête rouge' },
        { ...name, lang: 'en', name: 'Great spotted woodpecker', is_preferred: true },
      ])
      .execute();
    await expect(
      db
        .insertInto('taxon_name')
        .values({ ...name, lang: 'fr', name: 'Épeiche', is_preferred: true })
        .execute(),
    ).rejects.toThrow(/taxon_name_preferred_idx/);
  });

  it('accepts only free licenses for names', async () => {
    await expect(
      db
        .insertInto('taxon_name')
        .values({
          taxon_id: species,
          lang: 'en',
          name: 'Woodpecker',
          source: 'some dataset',
          license: 'CC-BY-NC-4.0' as never,
        })
        .execute(),
    ).rejects.toThrow(/check constraint/);
  });

  it('treats emails case-insensitively', async () => {
    await insertUser('Alice@Example.org');
    await expect(insertUser('alice@example.ORG')).rejects.toThrow(/app_user_email_key/);
  });

  it('stores observations with a location and aggregates them into the dex', async () => {
    const user = await insertUser('dex@example.org');
    await db
      .insertInto('observation')
      .values([
        {
          user_id: user,
          taxon_id: species,
          observed_at: '2026-05-01T08:00:00Z',
          latitude: 48.58,
          longitude: 7.75,
          location_precision: 50,
        },
        { user_id: user, taxon_id: species, observed_at: '2026-04-12T10:30:00Z' },
      ])
      .execute();

    const located = await db
      .selectFrom('observation')
      .select(['longitude', 'latitude'])
      .where('user_id', '=', user)
      .where('latitude', 'is not', null)
      .executeTakeFirstOrThrow();
    expect(located).toEqual({ longitude: 7.75, latitude: 48.58 });

    const dex = await db.selectFrom('dex_entry').selectAll().where('user_id', '=', user).execute();
    expect(dex).toEqual([
      {
        user_id: user,
        taxon_id: species,
        first_observed_at: new Date('2026-04-12T10:30:00Z'),
        last_observed_at: new Date('2026-05-01T08:00:00Z'),
        observation_count: 2,
      },
    ]);
  });

  it('rejects half a location and coordinates out of range', async () => {
    const user = await insertUser('coordinates@example.org');
    const observation = { user_id: user, taxon_id: species, observed_at: new Date() };
    for (const location of [
      { latitude: 48.58 },
      { longitude: 7.75 },
      { latitude: 91, longitude: 7.75 },
      { latitude: 48.58, longitude: -180.5 },
    ]) {
      await expect(
        db
          .insertInto('observation')
          .values({ ...observation, ...location })
          .execute(),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it('rejects a location precision without a location', async () => {
    const user = await insertUser('precision@example.org');
    await expect(
      db
        .insertInto('observation')
        .values({
          user_id: user,
          taxon_id: species,
          observed_at: new Date(),
          location_precision: 10,
        })
        .execute(),
    ).rejects.toThrow(/check constraint/);
  });

  it('updates updated_at on change', async () => {
    const user = await insertUser('updated@example.org');
    const before = await db
      .selectFrom('app_user')
      .select('updated_at')
      .where('id', '=', user)
      .executeTakeFirstOrThrow();
    const after = await db
      .updateTable('app_user')
      .set({ locale: 'fr' })
      .where('id', '=', user)
      .returning('updated_at')
      .executeTakeFirstOrThrow();
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });

  it('deletes the sessions and observations of a deleted account, but never an observed taxon', async () => {
    const user = await insertUser('deleted@example.org');
    await db
      .insertInto('session')
      .values({
        token_hash: Buffer.alloc(32, 1),
        user_id: user,
        expires_at: '2030-01-01T00:00:00Z',
      })
      .execute();
    await db
      .insertInto('observation')
      .values({ user_id: user, taxon_id: species, observed_at: new Date() })
      .execute();

    await expect(db.deleteFrom('taxon').where('id', '=', species).execute()).rejects.toThrow(
      /foreign key/,
    );

    await db.deleteFrom('app_user').where('id', '=', user).execute();
    const remaining = await sql<{ sessions: number; observations: number }>`
      SELECT
        (SELECT count(*)::integer FROM session WHERE user_id = ${user}) AS sessions,
        (SELECT count(*)::integer FROM observation WHERE user_id = ${user}) AS observations
    `.execute(db);
    expect(remaining.rows[0]).toEqual({ sessions: 0, observations: 0 });
  });
});
