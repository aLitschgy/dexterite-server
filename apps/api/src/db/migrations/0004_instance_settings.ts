// SPDX-License-Identifier: AGPL-3.0-only
import { type Kysely, sql } from 'kysely';

// Instance settings edited from the administration (one row), place names of observations
// (from an optional reverse geocoder), and what each reference import changed.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE instance_setting (
      id boolean PRIMARY KEY DEFAULT true CHECK (id),
      name text CHECK (length(name) BETWEEN 1 AND 80),
      contact_email text CHECK (length(contact_email) BETWEEN 3 AND 254),
      -- Null: the default of DEXTERITE_SESSION_DAYS.
      session_days integer CHECK (session_days BETWEEN 1 AND 365),
      -- Null: English.
      default_language text CHECK (default_language ~ '^[a-z]{2,3}$'),
      geocoder_url text CHECK (length(geocoder_url) BETWEEN 1 AND 500),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO instance_setting DEFAULT VALUES;

    ALTER TABLE observation
      ADD COLUMN place_name text CHECK (length(place_name) BETWEEN 1 AND 200);

    ALTER TABLE reference_release ADD COLUMN changes jsonb;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE reference_release DROP COLUMN changes;
    ALTER TABLE observation DROP COLUMN place_name;
    DROP TABLE instance_setting;
  `.execute(db);
}
