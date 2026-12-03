// SPDX-License-Identifier: AGPL-3.0-only
// What the webapp needs to know about the instance, and the credits page.
import { type Static, Type } from 'typebox';
import { UserSchema } from './account.ts';
import { LANGUAGE_CODE_PATTERN } from './language.ts';
import { ObservationSchema } from './observation.ts';
import { CONTENT_LICENSES } from './taxon.ts';

export const SIGNUP_MODES = ['open', 'closed'] as const;
export type SignupMode = (typeof SIGNUP_MODES)[number];

export const InstanceSchema = Type.Object(
  {
    /** Languages of the UI and of species names; English first. */
    languages: Type.Array(Type.String({ pattern: LANGUAGE_CODE_PATTERN })),
    signup: Type.Enum(SIGNUP_MODES),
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
