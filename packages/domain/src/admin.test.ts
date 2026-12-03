// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { SignUpSchema } from './account.ts';
import {
  INVITATION_MAX_USES,
  InvitationInputSchema,
  invitationInputIssues,
  invitationStatus,
} from './admin.ts';
import { checkSchema } from './validation.ts';

const NOW = new Date('2026-12-03T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

describe('invitation input', () => {
  it('accepts a number of uses, an expiry and an optional note', () => {
    const input = { maxUses: 10, expiresAt: at(7).toISOString() };
    expect(checkSchema(InvitationInputSchema, input).ok).toBe(true);
    expect(checkSchema(InvitationInputSchema, { ...input, note: 'Birding club' }).ok).toBe(true);
    expect(checkSchema(InvitationInputSchema, { ...input, note: null }).ok).toBe(true);
  });

  it('bounds the number of uses', () => {
    for (const maxUses of [0, INVITATION_MAX_USES + 1, 1.5]) {
      const input = { maxUses, expiresAt: at(7).toISOString() };
      expect(checkSchema(InvitationInputSchema, input).ok, String(maxUses)).toBe(false);
    }
  });

  it('needs an expiry in the future, within a year', () => {
    const issues = (days: number) =>
      invitationInputIssues({ maxUses: 1, expiresAt: at(days).toISOString() }, NOW);
    expect(issues(1)).toEqual([]);
    expect(issues(365)).toEqual([]);
    expect(issues(0)).toEqual([{ path: '/expiresAt', code: 'past' }]);
    expect(issues(-1)).toEqual([{ path: '/expiresAt', code: 'past' }]);
    expect(issues(366)).toEqual([{ path: '/expiresAt', code: 'tooFar' }]);
  });
});

describe('invitationStatus', () => {
  const base = { maxUses: 3, useCount: 1, expiresAt: at(2), revokedAt: null };

  it('is active while uses remain before the expiry', () => {
    expect(invitationStatus(base, NOW)).toBe('active');
  });

  it('is used up, expired or revoked, in this order of precedence', () => {
    expect(invitationStatus({ ...base, useCount: 3 }, NOW)).toBe('usedUp');
    expect(invitationStatus({ ...base, expiresAt: NOW }, NOW)).toBe('expired');
    expect(invitationStatus({ ...base, useCount: 3, expiresAt: at(-1) }, NOW)).toBe('usedUp');
    expect(invitationStatus({ ...base, useCount: 3, revokedAt: at(-1) }, NOW)).toBe('revoked');
  });
});

describe('sign-up', () => {
  it('needs an invitation token', () => {
    const credentials = { email: 'ada@example.org', password: 'x' };
    expect(checkSchema(SignUpSchema, credentials).ok).toBe(false);
    expect(checkSchema(SignUpSchema, { ...credentials, invitation: 'k7Q2' }).ok).toBe(true);
  });
});
