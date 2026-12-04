// SPDX-License-Identifier: AGPL-3.0-only
// Accounts: credentials and settings.
import { type Static, Type } from 'typebox';
import { LANGUAGE_CODE_PATTERN } from './language.ts';
import { PhotoLicenseSchema } from './taxon.ts';
import type { Issue } from './validation.ts';

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 10;
/** Upper bound, so that hashing a password stays cheap. */
export const PASSWORD_MAX_LENGTH = 256;

/**
 * Same rule as the database check, something@something without spaces, once trimmed (see
 * `normalizeEmail`).
 */
export const EMAIL_PATTERN = '^\\s*[^@\\s]+@[^@\\s]+\\s*$';

/** Admins manage accounts and invitations; the first account of an instance is one. */
export const ROLES = ['user', 'admin'] as const;
export type Role = (typeof ROLES)[number];

const credentials = {
  email: Type.String({ pattern: EMAIL_PATTERN, maxLength: EMAIL_MAX_LENGTH }),
  password: Type.String({ minLength: 1, maxLength: PASSWORD_MAX_LENGTH }),
};

export const CredentialsSchema = Type.Object(credentials, {
  $id: 'Credentials',
  additionalProperties: false,
});
export type Credentials = Static<typeof CredentialsSchema>;

/** Signing up needs an invitation token, from the link an admin shared. */
export const SignUpSchema = Type.Object(
  { ...credentials, invitation: Type.String({ minLength: 1, maxLength: 128 }) },
  { $id: 'SignUp', additionalProperties: false },
);
export type SignUp = Static<typeof SignUpSchema>;

export const UserSettingsSchema = Type.Object(
  {
    /** UI and species names language; null follows the browser. */
    locale: Type.Union([Type.String({ pattern: LANGUAGE_CODE_PATTERN }), Type.Null()]),
    defaultPhotoLicense: PhotoLicenseSchema,
  },
  { $id: 'UserSettings', additionalProperties: false },
);
export type UserSettings = Static<typeof UserSettingsSchema>;

export const UserSettingsPatchSchema = Type.Partial(UserSettingsSchema, {
  $id: 'UserSettingsPatch',
  additionalProperties: false,
  minProperties: 1,
});
export type UserSettingsPatch = Static<typeof UserSettingsPatchSchema>;

export const UserSchema = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    email: Type.String(),
    locale: UserSettingsSchema.properties.locale,
    defaultPhotoLicense: PhotoLicenseSchema,
    role: Type.Enum(ROLES),
    createdAt: Type.String({ format: 'date-time' }),
  },
  { $id: 'User', additionalProperties: false },
);
export type User = Static<typeof UserSchema>;

export const PasswordChangeSchema = Type.Object(
  {
    currentPassword: Type.String({ maxLength: PASSWORD_MAX_LENGTH }),
    newPassword: Type.String({ maxLength: PASSWORD_MAX_LENGTH }),
  },
  { $id: 'PasswordChange', additionalProperties: false },
);
export type PasswordChange = Static<typeof PasswordChangeSchema>;

/** Deleting an account asks for its password again. */
export const AccountDeletionSchema = Type.Object(
  { password: Type.String({ maxLength: PASSWORD_MAX_LENGTH }) },
  { $id: 'AccountDeletion', additionalProperties: false },
);
export type AccountDeletion = Static<typeof AccountDeletionSchema>;

/** Emails are compared without case (citext) and stored trimmed. */
export function normalizeEmail(email: string): string {
  return email.trim();
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Rules for a new password. Length is counted in user-perceived characters, not UTF-16 units.
 * No composition rules: length matters, and the user may use a passphrase.
 */
export function passwordIssues(password: string, email?: string): Issue[] {
  const length = [...graphemes.segment(password)].length;
  if (length < PASSWORD_MIN_LENGTH) return [{ path: '/password', code: 'tooShort' }];
  if (email !== undefined && password.trim().toLowerCase() === email.trim().toLowerCase()) {
    return [{ path: '/password', code: 'sameAsEmail' }];
  }
  return [];
}
