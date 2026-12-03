// SPDX-License-Identifier: AGPL-3.0-only
// Data access: invitation links.
import type { Db } from '../db/database.ts';
import type { Invitation } from '../db/schema.ts';

/** An invitation and the email of the admin who created it. */
export type InvitationRow = Invitation & { created_by_email: string | null };

function selectInvitations(db: Db) {
  return db
    .selectFrom('invitation as i')
    .leftJoin('app_user as u', 'u.id', 'i.created_by')
    .selectAll('i')
    .select('u.email as created_by_email');
}

export async function insertInvitation(
  db: Db,
  values: {
    token: string;
    note: string | null;
    maxUses: number;
    expiresAt: Date;
    createdBy: string;
  },
): Promise<InvitationRow> {
  const { id } = await db
    .insertInto('invitation')
    .values({
      token: values.token,
      note: values.note,
      max_uses: values.maxUses,
      expires_at: values.expiresAt,
      created_by: values.createdBy,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return selectInvitations(db).where('i.id', '=', id).executeTakeFirstOrThrow();
}

/** Newest first; `activeOnly` keeps the links that still work. */
export function listInvitations(
  db: Db,
  options: { activeOnly: boolean },
): Promise<InvitationRow[]> {
  let query = selectInvitations(db);
  if (options.activeOnly) {
    query = query
      .where('i.revoked_at', 'is', null)
      .where('i.expires_at', '>', new Date())
      .whereRef('i.use_count', '<', 'i.max_uses');
  }
  return query.orderBy('i.created_at', 'desc').orderBy('i.id', 'desc').execute();
}

export function findInvitationById(db: Db, id: string): Promise<InvitationRow | undefined> {
  return selectInvitations(db).where('i.id', '=', id).executeTakeFirst();
}

/** The invitation of a token if the link still works. */
export function findUsableInvitation(db: Db, token: string): Promise<Invitation | undefined> {
  return db
    .selectFrom('invitation')
    .selectAll()
    .where('token', '=', token)
    .where('revoked_at', 'is', null)
    .where('expires_at', '>', new Date())
    .whereRef('use_count', '<', 'max_uses')
    .executeTakeFirst();
}

/**
 * Counts one use of a link that still works, in one statement so that two sign-ups cannot
 * both take its last use. Returns the invitation id, or undefined.
 */
export async function useInvitation(db: Db, token: string): Promise<string | undefined> {
  const row = await db
    .updateTable('invitation')
    .set((eb) => ({ use_count: eb('use_count', '+', 1) }))
    .where('token', '=', token)
    .where('revoked_at', 'is', null)
    .where('expires_at', '>', new Date())
    .whereRef('use_count', '<', 'max_uses')
    .returning('id')
    .executeTakeFirst();
  return row?.id;
}

/** Revokes a link; a link already revoked keeps its first date. */
export async function revokeInvitation(db: Db, id: string): Promise<void> {
  await db
    .updateTable('invitation')
    .set({ revoked_at: new Date() })
    .where('id', '=', id)
    .where('revoked_at', 'is', null)
    .execute();
}
