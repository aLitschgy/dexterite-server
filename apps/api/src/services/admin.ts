// SPDX-License-Identifier: AGPL-3.0-only
// Administration: accounts of the instance and invitation links.
import { randomBytes } from 'node:crypto';
import {
  type AdminOverview,
  type AdminReference,
  type AdminUserList,
  type AppVersion,
  type AdminUserQuery,
  type Invitation,
  type InvitationInput,
  invitationInputIssues,
  type InvitationPreview,
  invitationStatus,
} from '@dexterite/domain';
import type { Db } from '../db/database.ts';
import type { AppUser } from '../db/schema.ts';
import type { Config } from '../config.ts';
import * as invitations from '../data/invitations.ts';
import * as stats from '../data/stats.ts';
import { BUNDLE_FORMAT_VERSION } from '../reference/bundle.ts';
import * as users from '../data/users.ts';
import { HttpError, invalid, notFound } from '../http/errors.ts';

const USERS_PAGE = 20;

function toInvitation(row: invitations.InvitationRow, now = new Date()): Invitation {
  return {
    id: row.id,
    token: row.token,
    note: row.note,
    maxUses: row.max_uses,
    useCount: row.use_count,
    expiresAt: row.expires_at.toISOString(),
    revokedAt: row.revoked_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    createdBy: row.created_by_email,
    status: invitationStatus(
      {
        maxUses: row.max_uses,
        useCount: row.use_count,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
      },
      now,
    ),
  };
}

/** 403 unless the user is an administrator. */
export function requireAdmin(user: AppUser): AppUser {
  if (user.role !== 'admin') throw new HttpError(403, 'forbidden', 'Administrators only');
  return user;
}

export class AdminService {
  private readonly db: Db;
  private readonly config: Config;

  constructor(db: Db, config: Config) {
    this.db = db;
    this.config = config;
  }

  async version(): Promise<AppVersion> {
    return {
      app: this.config.version,
      api: 'v1',
      database: await stats.lastMigration(this.db),
      referenceFormat: BUNDLE_FORMAT_VERSION,
    };
  }

  async overview(): Promise<AdminOverview> {
    const [counts, reference, history, version, recent] = await Promise.all([
      stats.overviewCounts(this.db),
      stats.referenceCounts(this.db),
      stats.referenceHistory(this.db, 1),
      this.version(),
      this.listUsers({ limit: 3 }),
    ]);
    return {
      users: { total: counts.users, newThisMonth: counts.usersThisMonth },
      activeUsers: counts.activeUsers,
      observations: { total: counts.observations, thisMonth: counts.observationsThisMonth },
      invitations: { active: counts.activeInvitations, joinedLast30Days: counts.joinedLast30Days },
      reference: {
        release: history[0] ?? null,
        species: reference.species,
        commonNames: reference.commonNames,
        datasets: counts.datasets,
      },
      version,
      recentUsers: recent.items,
    };
  }

  async reference(): Promise<AdminReference> {
    const [counts, history] = await Promise.all([
      stats.referenceCounts(this.db),
      stats.referenceHistory(this.db),
    ]);
    // Updating from the administration needs the bundles published with the releases.
    return { current: history[0] ?? null, counts, history, updateAvailable: false };
  }

  listUsers(query: AdminUserQuery): Promise<AdminUserList> {
    return users.listUsers(this.db, {
      ...query,
      limit: query.limit ?? USERS_PAGE,
      offset: query.offset ?? 0,
    });
  }

  async listInvitations(options: { activeOnly: boolean }): Promise<Invitation[]> {
    const now = new Date();
    const rows = await invitations.listInvitations(this.db, options);
    return rows.map((row) => toInvitation(row, now));
  }

  async createInvitation(admin: AppUser, input: InvitationInput): Promise<Invitation> {
    const issues = invitationInputIssues(input);
    if (issues.length > 0) throw invalid(issues);
    const note = input.note?.trim() ?? '';
    const row = await invitations.insertInvitation(this.db, {
      // 144 random bits, 24 URL-safe characters.
      token: randomBytes(18).toString('base64url'),
      note: note === '' ? null : note,
      maxUses: input.maxUses,
      expiresAt: new Date(input.expiresAt),
      createdBy: admin.id,
    });
    return toInvitation(row);
  }

  async revokeInvitation(id: string): Promise<Invitation> {
    await invitations.revokeInvitation(this.db, id);
    const row = await invitations.findInvitationById(this.db, id);
    if (!row) throw notFound('Invitation');
    return toInvitation(row);
  }

  /** For the sign-up page: 404 when the link does not work (any reason, to say no more). */
  async previewInvitation(token: string): Promise<InvitationPreview> {
    const invitation = await invitations.findUsableInvitation(this.db, token);
    if (!invitation) {
      throw new HttpError(404, 'invitationInvalid', 'This invitation link no longer works');
    }
    return { expiresAt: invitation.expires_at.toISOString() };
  }
}
