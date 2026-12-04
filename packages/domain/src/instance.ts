// SPDX-License-Identifier: AGPL-3.0-only
// What the webapp needs to know about the instance, and the credits page.
import { type Static, Type } from 'typebox';
import { UserSchema } from './account.ts';
import { LANGUAGE_CODE_PATTERN } from './language.ts';
import { ObservationSchema } from './observation.ts';
import { CONTENT_LICENSES } from './taxon.ts';

export const InstanceSchema = Type.Object(
  {
    /** Languages of the UI and of species names; English first. */
    languages: Type.Array(Type.String({ pattern: LANGUAGE_CODE_PATTERN })),
    /** True until the first account exists: the webapp then shows the setup page. */
    setupRequired: Type.Boolean(),
    /** Name given by the administrators, shown on the login page; null when not set. */
    name: Type.Union([Type.String(), Type.Null()]),
    /** Who to contact about this instance; null when not set. */
    contactEmail: Type.Union([Type.String(), Type.Null()]),
    /** UI language used when the browser language is not one of `languages`. */
    defaultLanguage: Type.String({ pattern: LANGUAGE_CODE_PATTERN }),
    /** Version of the Dextérité server. */
    version: Type.String(),
  },
  { $id: 'Instance', additionalProperties: false },
);
export type Instance = Static<typeof InstanceSchema>;

export const DATASET_ROLES = ['taxonomy', 'counts', 'names'] as const;
export type DatasetRole = (typeof DATASET_ROLES)[number];

export const DatasetSchema = Type.Object(
  {
    source: Type.String(),
    title: Type.String(),
    role: Type.Enum(DATASET_ROLES),
    /** Null for data that is not redistributed, such as occurrence counts. */
    license: Type.Union([Type.Enum(CONTENT_LICENSES), Type.Null()]),
    doi: Type.Union([Type.String(), Type.Null()]),
    url: Type.Union([Type.String(), Type.Null()]),
  },
  { $id: 'Dataset', additionalProperties: false },
);
export type Dataset = Static<typeof DatasetSchema>;

export const CreditsSchema = Type.Object(
  {
    /** The reference data release in use, null before the first import. */
    release: Type.Union([
      Type.Object(
        { version: Type.String(), importedAt: Type.String({ format: 'date-time' }) },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    datasets: Type.Array(DatasetSchema),
  },
  { $id: 'Credits', additionalProperties: false },
);
export type Credits = Static<typeof CreditsSchema>;

export const ACCOUNT_EXPORT_FORMAT = 'dexterite-account-export';
export const ACCOUNT_EXPORT_FORMAT_VERSION = 1;

/** Everything stored about a user (GDPR access and portability). */
export const AccountExportSchema = Type.Object(
  {
    format: Type.Literal(ACCOUNT_EXPORT_FORMAT),
    formatVersion: Type.Literal(ACCOUNT_EXPORT_FORMAT_VERSION),
    exportedAt: Type.String({ format: 'date-time' }),
    user: UserSchema,
    observations: Type.Array(ObservationSchema),
  },
  { $id: 'AccountExport', additionalProperties: false },
);
export type AccountExport = Static<typeof AccountExportSchema>;

/** Query of the place name of a position (reverse geocoding). */
export const PlaceQuerySchema = Type.Object(
  {
    latitude: Type.Number({ minimum: -90, maximum: 90 }),
    longitude: Type.Number({ minimum: -180, maximum: 180 }),
    lang: Type.Optional(Type.String({ pattern: LANGUAGE_CODE_PATTERN })),
  },
  { additionalProperties: false },
);
export type PlaceQuery = Static<typeof PlaceQuerySchema>;

/** The place name of a position; null when the instance has no geocoder or it found none. */
export const PlaceSchema = Type.Object(
  { name: Type.Union([Type.String(), Type.Null()]) },
  { $id: 'Place', additionalProperties: false },
);
export type Place = Static<typeof PlaceSchema>;
