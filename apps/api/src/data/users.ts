// SPDX-License-Identifier: AGPL-3.0-only
// Data access: accounts and sessions.
import type { PhotoLicense } from '@dexterite/domain';
import type { Db } from '../db/database.ts';
import type { AppUser } from '../db/schema.ts';

export function findUserByEmail(db: Db, email: string): Promise<AppUser | undefined> {
  // citext: the comparison ignores case.
  return db.selectFrom('app_user').selectAll().where('email', '=', email).executeTakeFirst();
}

export function findUserById(db: Db, id: string): Promise<AppUser | undefined> {
  return db.selectFrom('app_user').selectAll().where('id', '=', id).executeTakeFirst();
}

/** Inserts a user; returns undefined when the email is already taken. */
export function insertUser(
  db: Db,
  values: { email: string; passwordHash: string; locale: string | null },
): Promise<AppUser | undefined> {
  return db
    .insertInto('app_user')
    .values({ email: values.email, password_hash: values.passwordHash, locale: values.locale })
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
