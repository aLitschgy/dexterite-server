// SPDX-License-Identifier: AGPL-3.0-only
// Administration: the accounts of the instance and the invitation links to sign up with.
import { type Static, type TSchema, Type } from 'typebox';
import { ROLES } from './account.ts';
import type { Issue } from './validation.ts';

const nullable = <S extends TSchema>(schema: S) => Type.Union([schema, Type.Null()]);
const DAY_MS = 24 * 60 * 60 * 1000;

export const INVITATION_MAX_USES = 1000;
export const INVITATION_NOTE_MAX_LENGTH = 200;
/** Longest validity of an invitation link, in days. */
export const INVITATION_MAX_DAYS = 365;
/** Validity choices offered by the webapp, in days, besides a custom date. */
export const INVITATION_VALIDITY_PRESETS = [1, 7, 30] as const;

export const INVITATION_STATUSES = ['active', 'usedUp', 'expired', 'revoked'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/** Body of a new invitation link. */
export const InvitationInputSchema = Type.Object(
  {
    maxUses: Type.Integer({ minimum: 1, maximum: INVITATION_MAX_USES }),
    expiresAt: Type.String({ format: 'date-time' }),
    /** For admins only: who the link is for. */
    note: Type.Optional(nullable(Type.String({ maxLength: INVITATION_NOTE_MAX_LENGTH }))),
  },
  { $id: 'InvitationInput', additionalProperties: false },
);
export type InvitationInput = Static<typeof InvitationInputSchema>;

/** Rules the schema cannot express: the expiry is in the future, within a year. */
export function invitationInputIssues(input: InvitationInput, now = new Date()): Issue[] {
  const expiresAt = Date.parse(input.expiresAt);
  if (expiresAt <= now.getTime()) return [{ path: '/expiresAt', code: 'past' }];
  if (expiresAt > now.getTime() + INVITATION_MAX_DAYS * DAY_MS) {
    return [{ path: '/expiresAt', code: 'tooFar' }];
  }
  return [];
}

export const InvitationSchema = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    /** Goes in the link: `<origin>/invite/<token>`. */
    token: Type.String(),
    note: nullable(Type.String()),
    maxUses: Type.Integer(),
    useCount: Type.Integer(),
    expiresAt: Type.String({ format: 'date-time' }),
    revokedAt: nullable(Type.String({ format: 'date-time' })),
    createdAt: Type.String({ format: 'date-time' }),
    /** Email of the admin who created it; null once that account is deleted. */
    createdBy: nullable(Type.String()),
    status: Type.Enum(INVITATION_STATUSES),
  },
  { $id: 'Invitation', additionalProperties: false },
);
export type Invitation = Static<typeof InvitationSchema>;

/** Whether a link still works; a revoked link stays revoked, then used up beats expired. */
export function invitationStatus(
  invitation: { maxUses: number; useCount: number; expiresAt: Date; revokedAt: Date | null },
  now = new Date(),
): InvitationStatus {
  if (invitation.revokedAt !== null) return 'revoked';
  if (invitation.useCount >= invitation.maxUses) return 'usedUp';
  if (invitation.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'active';
}

export const InvitationListQuerySchema = Type.Object(
  { status: Type.Optional(Type.Enum(['active', 'all'])) },
  { additionalProperties: false },
);
export type InvitationListQuery = Static<typeof InvitationListQuerySchema>;

/** What the sign-up page shows about a working link. */
export const InvitationPreviewSchema = Type.Object(
  { expiresAt: Type.String({ format: 'date-time' }) },
  { $id: 'InvitationPreview', additionalProperties: false },
);
export type InvitationPreview = Static<typeof InvitationPreviewSchema>;

export const ADMIN_USERS_PAGE_MAX = 100;

export const AdminUserQuerySchema = Type.Object(
  {
    /** Part of the email. */
    q: Type.Optional(Type.String({ maxLength: 254 })),
    role: Type.Optional(Type.Enum(ROLES)),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: ADMIN_USERS_PAGE_MAX })),
    offset: Type.Optional(Type.Integer({ minimum: 0 })),
  },
  { additionalProperties: false },
);
export type AdminUserQuery = Static<typeof AdminUserQuerySchema>;

export const AdminUserSchema = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    email: Type.String(),
    role: Type.Enum(ROLES),
    createdAt: Type.String({ format: 'date-time' }),
    /** Species in the dex. */
    speciesCount: Type.Integer(),
    /** Last use of a session; null when the user has none left. */
    lastSeenAt: nullable(Type.String({ format: 'date-time' })),
  },
  { $id: 'AdminUser', additionalProperties: false },
);
export type AdminUser = Static<typeof AdminUserSchema>;

export const AdminUserListSchema = Type.Object(
  { items: Type.Array(AdminUserSchema), total: Type.Integer() },
  { $id: 'AdminUserList', additionalProperties: false },
);
export type AdminUserList = Static<typeof AdminUserListSchema>;
