// SPDX-License-Identifier: AGPL-3.0-only
// Data access: accounts and sessions.
import type { AdminUser, AdminUserQuery, PhotoLicense, Role } from '@dexterite/domain';
import { sql } from 'kysely';
import type { Db } from '../db/database.ts';
import type { AppUser } from '../db/schema.ts';

export function findUserByEmail(db: Db, email: string): Promise<AppUser | undefined> {
  // citext: the comparison ignores case.
  return db.selectFrom('app_user').selectAll().where('email', '=', email).executeTakeFirst();
}

export function findUserById(db: Db, id: string): Promise<AppUser | undefined> {
  return db.selectFrom('app_user').selectAll().where('id', '=', id).executeTakeFirst();
}

/** Whether the instance has at least one account. */
export async function hasUsers(db: Db): Promise<boolean> {
  const row = await db.selectFrom('app_user').select('id').limit(1).executeTakeFirst();
  return row !== undefined;
}

export async function countAdmins(db: Db): Promise<number> {
  const row = await db
    .selectFrom('app_user')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('role', '=', 'admin')
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

/** Inserts a user; returns undefined when the email is already taken. */
export function insertUser(
  db: Db,
  values: {
    email: string;
    passwordHash: string;
    locale: string | null;
    role?: Role;
    invitationId?: string;
  },
): Promise<AppUser | undefined> {
  return db
    .insertInto('app_user')
    .values({
      email: values.email,
      password_hash: values.passwordHash,
      locale: values.locale,
      ...(values.role !== undefined && { role: values.role }),
      ...(values.invitationId !== undefined && { invitation_id: values.invitationId }),
    })
    .onConflict((conflict) => conflict.column('email').doNothing())
    .returningAll()
    .executeTakeFirst();
}

export function updateUser(
  db: Db,
  id: string,
  values: {
    locale?: string | null;
    defaultPhotoLicense?: PhotoLicense;
    passwordHash?: string;
  },
): Promise<AppUser> {
  return db
    .updateTable('app_user')
    .set({
      ...(values.locale !== undefined && { locale: values.locale }),
      ...(values.defaultPhotoLicense !== undefined && {
        default_photo_license: values.defaultPhotoLicense,
      }),
      ...(values.passwordHash !== undefined && { password_hash: values.passwordHash }),
    })
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** Deletes a user; sessions and observations go with it (ON DELETE CASCADE). */
export async function deleteUser(db: Db, id: string): Promise<void> {
  await db.deleteFrom('app_user').where('id', '=', id).execute();
}

export async function insertSession(
  db: Db,
  values: { tokenHash: Buffer; userId: string; expiresAt: Date },
): Promise<void> {
  await db
    .insertInto('session')
    .values({ token_hash: values.tokenHash, user_id: values.userId, expires_at: values.expiresAt })
    .execute();
}

/** The session and its user, if the session exists and has not expired. */
export async function findSession(
  db: Db,
  tokenHash: Buffer,
): Promise<{ user: AppUser; lastSeenAt: Date } | undefined> {
  const row = await db
    .selectFrom('session as s')
    .innerJoin('app_user as u', 'u.id', 's.user_id')
    .selectAll('u')
    .select('s.last_seen_at')
    .where('s.token_hash', '=', tokenHash)
    .where('s.expires_at', '>', new Date())
    .executeTakeFirst();
  if (!row) return undefined;
  const { last_seen_at: lastSeenAt, ...user } = row;
  return { user, lastSeenAt };
}

export async function touchSession(db: Db, tokenHash: Buffer, expiresAt: Date): Promise<void> {
  await db
    .updateTable('session')
    .set({ last_seen_at: new Date(), expires_at: expiresAt })
    .where('token_hash', '=', tokenHash)
    .execute();
}

export async function deleteSession(db: Db, tokenHash: Buffer): Promise<void> {
  await db.deleteFrom('session').where('token_hash', '=', tokenHash).execute();
}

/** Deletes the expired sessions of a user, and all the others but `keep` if given. */
export async function deleteSessions(
  db: Db,
  userId: string,
  options: { expiredOnly: boolean; keep?: Buffer },
): Promise<void> {
  let query = db.deleteFrom('session').where('user_id', '=', userId);
  if (options.expiredOnly) query = query.where('expires_at', '<=', new Date());
  if (options.keep) query = query.where('token_hash', '!=', options.keep);
  await query.execute();
}

/** Accounts for the administration page, newest first, with their dex size and last visit. */
export async function listUsers(
  db: Db,
  query: Required<Pick<AdminUserQuery, 'limit' | 'offset'>> & Pick<AdminUserQuery, 'q' | 'role'>,
): Promise<{ items: AdminUser[]; total: number }> {
  let filtered = db.selectFrom('app_user as u');
  if (query.q !== undefined && query.q.trim() !== '') {
    // Escape the LIKE wildcards: the search is for a plain part of the email.
    const pattern = `%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
    filtered = filtered.where(sql<boolean>`u.email ILIKE ${pattern}`);
  }
  if (query.role !== undefined) filtered = filtered.where('u.role', '=', query.role);

  const [rows, count] = await Promise.all([
    filtered
      .select((eb) => [
        'u.id',
        'u.email',
        'u.role',
        'u.created_at',
        eb
          // Only species can be checked off: one dex entry is one species.
          .selectFrom('dex_entry as d')
          .whereRef('d.user_id', '=', 'u.id')
          .select((inner) => inner.fn.countAll<string>().as('count'))
          .as('species_count'),
        eb
          .selectFrom('session as s')
          .whereRef('s.user_id', '=', 'u.id')
          .select((inner) => inner.fn.max('s.last_seen_at').as('last_seen_at'))
          .as('last_seen_at'),
      ])
      .orderBy('u.created_at', 'desc')
      .orderBy('u.id', 'desc')
      .limit(query.limit)
      .offset(query.offset)
      .execute(),
    filtered.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirstOrThrow(),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      createdAt: row.created_at.toISOString(),
      speciesCount: Number(row.species_count ?? 0),
      lastSeenAt: row.last_seen_at === null ? null : new Date(row.last_seen_at).toISOString(),
    })),
    total: Number(count.count),
  };
}
