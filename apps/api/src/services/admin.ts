// SPDX-License-Identifier: AGPL-3.0-only
// Administration: accounts of the instance and invitation links.
import { randomBytes } from 'node:crypto';
import {
  type AdminUserList,
  type AdminUserQuery,
  type Invitation,
  type InvitationInput,
  invitationInputIssues,
  type InvitationPreview,
  invitationStatus,
} from '@dexterite/domain';
import type { Db } from '../db/database.ts';
import type { AppUser } from '../db/schema.ts';
import * as invitations from '../data/invitations.ts';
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

  constructor(db: Db) {
    this.db = db;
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
