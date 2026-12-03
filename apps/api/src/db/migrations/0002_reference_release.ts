// SPDX-License-Identifier: AGPL-3.0-only
import { type Kysely, sql } from 'kysely';

// Reference bundle import (format: dexterite-inference docs/reference-bundle.md): credited
// datasets, import history, and taxa kept only because a user observed them.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    -- Wikidata links some items to several GBIF keys.
    ALTER TABLE taxon DROP CONSTRAINT taxon_wikidata_qid_key;
    CREATE INDEX taxon_wikidata_qid_idx ON taxon (wikidata_qid);

    -- false: absent from the last imported bundle, kept because observations refer to it.
    ALTER TABLE taxon ADD COLUMN active boolean NOT NULL DEFAULT true;

    CREATE TABLE dataset (
      source text PRIMARY KEY,
      title text NOT NULL,
      role text NOT NULL CHECK (role IN ('taxonomy', 'counts', 'names')),
      license text CHECK (license IN ('CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0')),
      doi text,
      url text
    );
    INSERT INTO dataset (source, title, role)
      SELECT DISTINCT source, source, 'names' FROM taxon_name;
    ALTER TABLE taxon_name ADD FOREIGN KEY (source) REFERENCES dataset (source);
    CREATE INDEX taxon_name_source_idx ON taxon_name (source);

    CREATE TABLE reference_release (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      version text NOT NULL,
      format_version integer NOT NULL,
      manifest jsonb NOT NULL,
      imported_at timestamptz NOT NULL DEFAULT now()
    );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TABLE reference_release;
    ALTER TABLE taxon_name DROP CONSTRAINT taxon_name_source_fkey;
    DROP INDEX taxon_name_source_idx;
    DROP TABLE dataset;
    ALTER TABLE taxon DROP COLUMN active;
    DROP INDEX taxon_wikidata_qid_idx;
    ALTER TABLE taxon ADD CONSTRAINT taxon_wikidata_qid_key UNIQUE (wikidata_qid);
  `.execute(db);
}
