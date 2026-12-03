// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  CredentialsSchema,
  normalizeEmail,
  passwordIssues,
  UserSettingsPatchSchema,
} from './account.ts';
import { checkSchema } from './validation.ts';

describe('credentials', () => {
  it('accepts an email and a password', () => {
    expect(checkSchema(CredentialsSchema, { email: 'ada@example.org', password: 'x' }).ok).toBe(
      true,
    );
  });

  it('rejects an email without @ or with spaces', () => {
    for (const email of ['ada.example.org', 'ada lovelace@example.org', '@example.org']) {
      expect(checkSchema(CredentialsSchema, { email, password: 'x' }).ok, email).toBe(false);
    }
  });

  it('trims emails', () => {
    expect(normalizeEmail('  Ada@Example.org ')).toBe('Ada@Example.org');
  });
});

describe('passwordIssues', () => {
  it('needs ten characters, as the user sees them', () => {
    expect(passwordIssues('short')).toEqual([{ path: '/password', code: 'tooShort' }]);
    expect(passwordIssues('correct horse')).toEqual([]);
    // Nine emoji: 18 UTF-16 units, but nine characters.
    expect(passwordIssues('🐦'.repeat(9))).toEqual([{ path: '/password', code: 'tooShort' }]);
  });

  it('rejects the email as password', () => {
    expect(passwordIssues('Ada@example.org', 'ada@example.org')).toEqual([
      { path: '/password', code: 'sameAsEmail' },
    ]);
  });
});

describe('settings', () => {
  it('changes the locale or the photo license', () => {
    expect(checkSchema(UserSettingsPatchSchema, { locale: null }).ok).toBe(true);
    expect(checkSchema(UserSettingsPatchSchema, { defaultPhotoLicense: 'CC-BY-4.0' }).ok).toBe(
      true,
    );
  });

  it('rejects an empty change and NC licenses', () => {
    expect(checkSchema(UserSettingsPatchSchema, {}).ok).toBe(false);
    expect(checkSchema(UserSettingsPatchSchema, { defaultPhotoLicense: 'CC-BY-NC-4.0' }).ok).toBe(
      false,
    );
  });
});
