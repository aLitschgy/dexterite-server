// SPDX-License-Identifier: AGPL-3.0-only
import type {
  ContentLicense,
  DatasetRole,
  DisplayGroup,
  IucnStatus,
  ObservationMethod,
  Role,
  PhotoLicense,
  TaxonRank,
} from '@dexterite/domain';
import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';

// Kysely types of the tables created by the migrations. Keep them in step with
// `migrations/`; the schema test checks the column names against the database.

/** A column the database fills in and that is never written directly. */
type ReadOnly<T> = ColumnType<T, never, never>;
/** A timestamp column with a default value. */
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;

/** Licenses of imported names. */
export type NameLicense = ContentLicense;

export interface TaxonTable {
  id: Generated<number>;
  gbif_key: number;
  wikidata_qid: string | null;
  scientific_name: string;
  authorship: string | null;
  rank: TaxonRank;
  parent_id: number | null;
  display_group: DisplayGroup | null;
  iucn_status: IucnStatus | null;
  photo_observations: ColumnType<number, number | undefined, number>;
  /** pgvector literal, e.g. "[0.1,0.2,...]". */
  text_embedding: string | null;
  /** false: absent from the last reference bundle, kept because it is observed. */
  active: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface TaxonNameTable {
  id: Generated<number>;
  taxon_id: number;
  lang: string;
  name: string;
  is_preferred: ColumnType<boolean, boolean | undefined, boolean>;
  source: string;
  author: string | null;
  license: NameLicense;
}

export interface DatasetTable {
  /** Identifier; `taxon_name.source` refers to it. */
  source: string;
  title: string;
  role: DatasetRole;
  license: NameLicense | null;
  doi: string | null;
  url: string | null;
}

export interface ReferenceReleaseTable {
  id: Generated<number>;
  version: string;
  format_version: number;
  manifest: ColumnType<unknown, string, string>;
  imported_at: Generated<Date>;
  /** What the import changed (ReferenceChanges); null for imports before 0004. */
  changes: ColumnType<unknown, string | null | undefined, string | null>;
}

export interface AppUserTable {
  id: Generated<string>;
  email: string;
  password_hash: string | null;
  locale: string | null;
  default_photo_license: ColumnType<PhotoLicense, PhotoLicense | undefined, PhotoLicense>;
  role: ColumnType<Role, Role | undefined, Role>;
  /** The invitation the account was created with; null for the first one. */
  invitation_id: string | null;
  created_at: Generated<Date>;
  updated_at: ReadOnly<Date>;
}

export interface InvitationTable {
  id: Generated<string>;
  token: string;
  note: string | null;
  max_uses: number;
  use_count: ColumnType<number, number | undefined, number>;
  expires_at: ColumnType<Date, Date | string, Date | string>;
  revoked_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_by: string | null;
  created_at: Generated<Date>;
}

export interface SessionTable {
  token_hash: Buffer;
  user_id: string;
  created_at: Generated<Date>;
  last_seen_at: Timestamp;
  expires_at: ColumnType<Date, Date | string, Date | string>;
}

export interface ObservationTable {
  id: Generated<string>;
  user_id: string;
  taxon_id: number;
  observed_at: ColumnType<Date, Date | string, Date | string>;
  /** PostGIS geography: write it with `geographyPoint()`, read it with ST_X / ST_Y. */
  location: ColumnType<unknown, unknown, unknown> | null;
  location_precision: number | null;
  method: ColumnType<ObservationMethod, ObservationMethod | undefined, ObservationMethod>;
  notes: string | null;
  /** From the reverse geocoder, when the instance has one. */
  place_name: string | null;
  created_at: Generated<Date>;
  updated_at: ReadOnly<Date>;
}

export interface InstanceSettingTable {
  id: ColumnType<boolean, never, never>;
  name: string | null;
  contact_email: string | null;
  session_days: number | null;
  default_language: string | null;
  geocoder_url: string | null;
  updated_at: ColumnType<Date, never, Date>;
}

export interface DexEntryView {
  user_id: ReadOnly<string>;
  taxon_id: ReadOnly<number>;
  first_observed_at: ReadOnly<Date>;
  last_observed_at: ReadOnly<Date>;
  observation_count: ReadOnly<number>;
}

export interface Database {
  taxon: TaxonTable;
  taxon_name: TaxonNameTable;
  dataset: DatasetTable;
  reference_release: ReferenceReleaseTable;
  app_user: AppUserTable;
  invitation: InvitationTable;
  session: SessionTable;
  observation: ObservationTable;
  instance_setting: InstanceSettingTable;
  dex_entry: DexEntryView;
}

export type Taxon = Selectable<TaxonTable>;
export type NewTaxon = Insertable<TaxonTable>;
export type TaxonName = Selectable<TaxonNameTable>;
export type NewTaxonName = Insertable<TaxonNameTable>;
export type Dataset = Selectable<DatasetTable>;
export type ReferenceRelease = Selectable<ReferenceReleaseTable>;
export type AppUser = Selectable<AppUserTable>;
export type NewAppUser = Insertable<AppUserTable>;
export type AppUserUpdate = Updateable<AppUserTable>;
export type Invitation = Selectable<InvitationTable>;
export type Session = Selectable<SessionTable>;
export type Observation = Selectable<ObservationTable>;
export type NewObservation = Insertable<ObservationTable>;
export type ObservationUpdate = Updateable<ObservationTable>;
export type DexEntry = Selectable<DexEntryView>;
