// SPDX-License-Identifier: AGPL-3.0-only
import { type Kysely, sql } from 'kysely';

// Initial schema: reference taxa and names, accounts, sessions, manual observations.
// Photos, identifications, taxon media and the geographic prior come in phase 2.
// Only extensions shipped with the official PostgreSQL image (contrib modules) are used.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE EXTENSION IF NOT EXISTS unaccent;
    CREATE EXTENSION IF NOT EXISTS citext;

    -- unaccent() is only STABLE (it depends on the search path); this wrapper pins the
    -- dictionary so it can be used in indexes.
    CREATE FUNCTION search_normalize(text) RETURNS text
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
      RETURN lower(public.unaccent('public.unaccent'::regdictionary, $1));

    CREATE FUNCTION set_updated_at() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        NEW.updated_at = now();
        RETURN NEW;
      END
      $$;

    CREATE TABLE taxon (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      gbif_key integer NOT NULL UNIQUE,
      wikidata_qid text UNIQUE CHECK (wikidata_qid ~ '^Q[1-9][0-9]*$'),
      scientific_name text NOT NULL,
      authorship text,
      rank text NOT NULL
        CHECK (rank IN ('kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species')),
      parent_id integer REFERENCES taxon (id),
      display_group text CHECK (display_group IN (
        'amphibians', 'arachnids', 'birds', 'fishes', 'insects', 'mammals', 'molluscs',
        'other_invertebrates', 'reptiles')),
      iucn_status text CHECK (iucn_status IN ('EX', 'EW', 'CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE')),
      photo_observations integer NOT NULL DEFAULT 0 CHECK (photo_observations >= 0),
      CHECK ((rank = 'kingdom') = (parent_id IS NULL))
    );
    CREATE INDEX taxon_parent_id_idx ON taxon (parent_id);
    CREATE INDEX taxon_scientific_name_trgm_idx
      ON taxon USING gin (search_normalize(scientific_name) gin_trgm_ops);

    CREATE TABLE taxon_name (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      taxon_id integer NOT NULL REFERENCES taxon (id) ON DELETE CASCADE,
      lang text NOT NULL CHECK (lang ~ '^[a-z]{2,3}$'),
      name text NOT NULL CHECK (name <> ''),
      is_preferred boolean NOT NULL DEFAULT false,
      source text NOT NULL,
      author text,
      license text NOT NULL CHECK (license IN ('CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0')),
      UNIQUE (taxon_id, lang, name)
    );
    CREATE UNIQUE INDEX taxon_name_preferred_idx
      ON taxon_name (taxon_id, lang) WHERE is_preferred;
    CREATE INDEX taxon_name_search_trgm_idx
      ON taxon_name USING gin (search_normalize(name) gin_trgm_ops);

    CREATE TABLE app_user (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      email citext NOT NULL UNIQUE CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
      password_hash text,
      locale text CHECK (locale ~ '^[a-z]{2,3}$'),
      default_photo_license text NOT NULL DEFAULT 'all-rights-reserved' CHECK (
        default_photo_license IN ('CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'all-rights-reserved')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TRIGGER app_user_updated_at BEFORE UPDATE ON app_user
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();

    -- Only a hash of the session token is stored.
    CREATE TABLE session (
      token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
      user_id uuid NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    );
    CREATE INDEX session_user_id_idx ON session (user_id);
    CREATE INDEX session_expires_at_idx ON session (expires_at);

    CREATE TABLE observation (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      user_id uuid NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
      taxon_id integer NOT NULL REFERENCES taxon (id),
      observed_at timestamptz NOT NULL,
      -- WGS 84, in degrees.
      latitude double precision CHECK (latitude BETWEEN -90 AND 90),
      longitude double precision CHECK (longitude BETWEEN -180 AND 180),
      -- Radius of uncertainty of the location, in metres.
      location_precision integer CHECK (location_precision > 0),
      method text NOT NULL DEFAULT 'manual' CHECK (method IN ('manual', 'photo')),
      notes text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT observation_location_check CHECK ((latitude IS NULL) = (longitude IS NULL)),
      CONSTRAINT observation_location_precision_location_check
        CHECK (latitude IS NOT NULL OR location_precision IS NULL)
    );
    CREATE INDEX observation_user_taxon_idx ON observation (user_id, taxon_id);
    CREATE INDEX observation_user_observed_at_idx ON observation (user_id, observed_at);
    CREATE TRIGGER observation_updated_at BEFORE UPDATE ON observation
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();

    -- A user's dex: the distinct taxa of their observations.
    CREATE VIEW dex_entry AS
      SELECT
        user_id,
        taxon_id,
        min(observed_at) AS first_observed_at,
        max(observed_at) AS last_observed_at,
        count(*)::integer AS observation_count
      FROM observation
      GROUP BY user_id, taxon_id;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP VIEW dex_entry;
    DROP TABLE observation, session, app_user, taxon_name, taxon;
    DROP FUNCTION set_updated_at(), search_normalize(text);
  `.execute(db);
}
