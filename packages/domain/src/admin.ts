// SPDX-License-Identifier: AGPL-3.0-only
// Administration: the accounts of the instance and the invitation links to sign up with.
import { type Static, type TSchema, Type } from 'typebox';
import { ROLES } from './account.ts';
import type { Issue } from './validation.ts';
import { LANGUAGE_CODE_PATTERN } from './language.ts';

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

export const INSTANCE_NAME_MAX_LENGTH = 80;
/** Session lengths offered by the administration, in days. */
export const SESSION_DAYS_CHOICES = [7, 30, 90] as const;
export const SESSION_DAYS_MAX = 365;

/** Instance settings, as the administration edits them. */
export const InstanceSettingsSchema = Type.Object(
  {
    name: nullable(Type.String({ maxLength: INSTANCE_NAME_MAX_LENGTH })),
    contactEmail: nullable(Type.String({ maxLength: 254 })),
    sessionDays: Type.Integer({ minimum: 1, maximum: SESSION_DAYS_MAX }),
    defaultLanguage: Type.String({ pattern: LANGUAGE_CODE_PATTERN }),
    /** Base address of a Photon-compatible reverse geocoder; null shows coordinates. */
    geocoderUrl: nullable(Type.String({ maxLength: 500 })),
    /** Settings fixed by an environment variable: the administration cannot change them. */
    locked: Type.Object(
      { sessionDays: Type.Boolean(), geocoderUrl: Type.Boolean() },
      { additionalProperties: false },
    ),
  },
  { $id: 'InstanceSettings', additionalProperties: false },
);
export type InstanceSettings = Static<typeof InstanceSettingsSchema>;

/** Body of a settings change: only the fields given are changed. */
export const InstanceSettingsPatchSchema = Type.Object(
  {
    name: Type.Optional(InstanceSettingsSchema.properties.name),
    contactEmail: Type.Optional(InstanceSettingsSchema.properties.contactEmail),
    sessionDays: Type.Optional(InstanceSettingsSchema.properties.sessionDays),
    defaultLanguage: Type.Optional(InstanceSettingsSchema.properties.defaultLanguage),
    geocoderUrl: Type.Optional(InstanceSettingsSchema.properties.geocoderUrl),
  },
  { $id: 'InstanceSettingsPatch', additionalProperties: false, minProperties: 1 },
);
export type InstanceSettingsPatch = Static<typeof InstanceSettingsPatchSchema>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Rules the schema cannot express. `languages` are those the instance offers. */
export function instanceSettingsIssues(
  patch: InstanceSettingsPatch,
  languages: readonly string[],
): Issue[] {
  const issues: Issue[] = [];
  if (typeof patch.contactEmail === 'string' && patch.contactEmail.trim() !== '') {
    if (!EMAIL.test(patch.contactEmail.trim()))
      issues.push({ path: '/contactEmail', code: 'email' });
  }
  if (patch.defaultLanguage !== undefined && !languages.includes(patch.defaultLanguage)) {
    issues.push({ path: '/defaultLanguage', code: 'unsupported' });
  }
  if (typeof patch.geocoderUrl === 'string' && patch.geocoderUrl.trim() !== '') {
    const url = URL.canParse(patch.geocoderUrl.trim()) ? new URL(patch.geocoderUrl.trim()) : null;
    if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      issues.push({ path: '/geocoderUrl', code: 'url' });
    }
  }
  return issues;
}

/** Versions of what runs on the instance. */
export const AppVersionSchema = Type.Object(
  {
    /** Version of the Dextérité server (semver). */
    app: Type.String(),
    /** Major version of the public API, as in its path. */
    api: Type.String(),
    /** Last database migration applied. */
    database: Type.String(),
    /** Format of the reference bundles this server imports. */
    referenceFormat: Type.Integer(),
  },
  { $id: 'AppVersion', additionalProperties: false },
);
export type AppVersion = Static<typeof AppVersionSchema>;

/** What an import of the reference data changed; null for imports made before it was kept. */
export const ReferenceChangesSchema = Type.Object(
  {
    inserted: Type.Integer(),
    updated: Type.Integer(),
    deactivated: Type.Integer(),
    deleted: Type.Integer(),
  },
  { $id: 'ReferenceChanges', additionalProperties: false },
);
export type ReferenceChanges = Static<typeof ReferenceChangesSchema>;

export const ReferenceReleaseSchema = Type.Object(
  {
    version: Type.String(),
    formatVersion: Type.Integer(),
    importedAt: Type.String({ format: 'date-time' }),
    changes: nullable(ReferenceChangesSchema),
  },
  { $id: 'ReferenceRelease', additionalProperties: false },
);
export type ReferenceRelease = Static<typeof ReferenceReleaseSchema>;

export const ReferenceCountsSchema = Type.Object(
  {
    /** Active species. */
    species: Type.Integer(),
    /** Active taxa of every rank. */
    taxa: Type.Integer(),
    commonNames: Type.Integer(),
    languages: Type.Integer(),
    /** Taxa that left the sources but are kept because someone observed them. */
    inactiveObserved: Type.Integer(),
  },
  { $id: 'ReferenceCounts', additionalProperties: false },
);
export type ReferenceCounts = Static<typeof ReferenceCountsSchema>;

/** The administration page of the reference data. */
export const AdminReferenceSchema = Type.Object(
  {
    /** The release in use, null before the first import. */
    current: nullable(ReferenceReleaseSchema),
    counts: ReferenceCountsSchema,
    /** Most recent first. */
    history: Type.Array(ReferenceReleaseSchema),
    /** False until updates can be fetched from the administration. */
    updateAvailable: Type.Boolean(),
  },
  { $id: 'AdminReference', additionalProperties: false },
);
export type AdminReference = Static<typeof AdminReferenceSchema>;

/** The overview page of the administration. */
export const AdminOverviewSchema = Type.Object(
  {
    users: Type.Object(
      { total: Type.Integer(), newThisMonth: Type.Integer() },
      { additionalProperties: false },
    ),
    /** Accounts that used a session in the last 30 days. */
    activeUsers: Type.Integer(),
    observations: Type.Object(
      { total: Type.Integer(), thisMonth: Type.Integer() },
      { additionalProperties: false },
    ),
    invitations: Type.Object(
      { active: Type.Integer(), joinedLast30Days: Type.Integer() },
      { additionalProperties: false },
    ),
    reference: Type.Object(
      {
        release: nullable(ReferenceReleaseSchema),
        species: Type.Integer(),
        commonNames: Type.Integer(),
        datasets: Type.Integer(),
      },
      { additionalProperties: false },
    ),
    version: AppVersionSchema,
    /** The three newest accounts. */
    recentUsers: Type.Array(AdminUserSchema),
  },
  { $id: 'AdminOverview', additionalProperties: false },
);
export type AdminOverview = Static<typeof AdminOverviewSchema>;
