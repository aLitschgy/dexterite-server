// SPDX-License-Identifier: AGPL-3.0-only
// Accounts: first-launch setup, sign-up by invitation, log-in, sessions, settings, deletion.
import { createHash, randomBytes } from 'node:crypto';
import {
  ACCOUNT_EXPORT_FORMAT,
  ACCOUNT_EXPORT_FORMAT_VERSION,
  type AccountExport,
  type Credentials,
  DEFAULT_LANGUAGE,
  type LanguageCode,
  normalizeEmail,
  passwordIssues,
  type SignUp,
  type User,
  type UserSettingsPatch,
} from '@dexterite/domain';
import { hash, verify } from '@node-rs/argon2';
import { sql } from 'kysely';
import type { Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import type { AppUser } from '../db/schema.ts';
import { useInvitation } from '../data/invitations.ts';
import { listObservations } from '../data/observations.ts';
import * as users from '../data/users.ts';
import { HttpError, invalid } from '../http/errors.ts';
import type { SettingsService } from './settings.ts';

/** A session token: sent to the browser in a cookie, stored only as its SHA-256. */
export interface SessionToken {
  token: string;
  expiresAt: Date;
}

/** Sessions seen less than this long ago are not written again on every request. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

// Argon2id with the library defaults (19 MiB, 2 passes), as recommended by OWASP.
const hashPassword = (password: string) => hash(password);

/** Compared against when the email is unknown, so that the answer takes as long. */
let dummyHash: Promise<string> | undefined;

export function toUser(user: AppUser): User {
  return {
    id: user.id,
    email: user.email,
    locale: user.locale,
    defaultPhotoLicense: user.default_photo_license,
    role: user.role,
    createdAt: user.created_at.toISOString(),
  };
}

const invalidCredentials = () =>
  new HttpError(401, 'invalidCredentials', 'Unknown email or wrong password');

export class AccountService {
  private readonly db: Db;
  private readonly config: Config;
  private readonly settings: SettingsService;

  constructor(db: Db, config: Config, settings: SettingsService) {
    this.db = db;
    this.config = config;
    this.settings = settings;
  }

  private async expiry(): Promise<Date> {
    const { sessionDays } = await this.settings.get();
    return new Date(Date.now() + sessionDays * DAY_MS);
  }

  private async openSession(userId: string): Promise<SessionToken> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = await this.expiry();
    await users.deleteSessions(this.db, userId, { expiredOnly: true });
    await users.insertSession(this.db, { tokenHash: hashToken(token), userId, expiresAt });
    return { token, expiresAt };
  }

  private async checkPassword(user: AppUser | undefined, password: string): Promise<AppUser> {
    if (user?.password_hash == null) {
      dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
      await verify(await dummyHash, password);
      throw invalidCredentials();
    }
    if (!(await verify(user.password_hash, password))) throw invalidCredentials();
    return user;
  }

  /** True until the first account exists. */
  async setupRequired(): Promise<boolean> {
    return !(await users.hasUsers(this.db));
  }

  private checkNewCredentials(credentials: Credentials): string {
    const email = normalizeEmail(credentials.email);
    const issues = passwordIssues(credentials.password, email);
    if (issues.length > 0) throw invalid(issues);
    return email;
  }

  /**
   * Creates the first account, an administrator, while the instance has none. The table lock
   * makes a second setup running at the same time wait, then fail.
   */
  async setUp(
    credentials: Credentials,
    language: LanguageCode,
  ): Promise<{ user: User; session: SessionToken }> {
    const email = this.checkNewCredentials(credentials);
    const passwordHash = await hashPassword(credentials.password);
    const created = await this.db.transaction().execute(async (trx) => {
      await sql`LOCK TABLE app_user IN SHARE ROW EXCLUSIVE MODE`.execute(trx);
      if (await users.hasUsers(trx)) return undefined;
      return users.insertUser(trx, {
        email,
        passwordHash,
        locale: language === DEFAULT_LANGUAGE ? null : language,
        role: 'admin',
      });
    });
    if (!created) {
      throw new HttpError(409, 'alreadySetUp', 'This instance already has an administrator');
    }
    return { user: toUser(created), session: await this.openSession(created.id) };
  }

  /**
   * Creates an account with an invitation link that still works, and counts one use of it.
   * `language` is the UI language at sign-up time, stored unless it is English.
   */
  async signUp(
    body: SignUp,
    language: LanguageCode,
  ): Promise<{ user: User; session: SessionToken }> {
    const email = this.checkNewCredentials(body);
    const passwordHash = await hashPassword(body.password);
    const created = await this.db.transaction().execute(async (trx) => {
      const invitationId = await useInvitation(trx, body.invitation);
      if (invitationId === undefined) {
        throw new HttpError(403, 'invitationInvalid', 'This invitation link no longer works', [
          { path: '/invitation', code: 'invalid' },
        ]);
      }
      const user = await users.insertUser(trx, {
        email,
        passwordHash,
        locale: language === DEFAULT_LANGUAGE ? null : language,
        invitationId,
      });
      // Throwing rolls the use of the link back.
      if (!user) {
        throw new HttpError(409, 'emailTaken', 'An account already uses this email', [
          { path: '/email', code: 'taken' },
        ]);
      }
      return user;
    });
    return { user: toUser(created), session: await this.openSession(created.id) };
  }

  async logIn(credentials: Credentials): Promise<{ user: User; session: SessionToken }> {
    const found = await users.findUserByEmail(this.db, normalizeEmail(credentials.email));
    const user = await this.checkPassword(found, credentials.password);
    return { user: toUser(user), session: await this.openSession(user.id) };
  }

  async logOut(token: string): Promise<void> {
    await users.deleteSession(this.db, hashToken(token));
  }

  /** The user of a session token, or null; extends the session while it is used. */
  async authenticate(token: string): Promise<AppUser | null> {
    const tokenHash = hashToken(token);
    const session = await users.findSession(this.db, tokenHash);
    if (!session) return null;
    if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await users.touchSession(this.db, tokenHash, await this.expiry());
    }
    return session.user;
  }

  async updateSettings(user: AppUser, patch: UserSettingsPatch): Promise<User> {
    if (patch.locale != null && !this.config.languages.includes(patch.locale)) {
      throw invalid([{ path: '/locale', code: 'unsupported' }]);
    }
    const values: Parameters<typeof users.updateUser>[2] = {};
    if (patch.locale !== undefined) values.locale = patch.locale;
    if (patch.defaultPhotoLicense !== undefined) {
      values.defaultPhotoLicense = patch.defaultPhotoLicense;
    }
    return toUser(await users.updateUser(this.db, user.id, values));
  }

  /** Changes the password and closes every other session of the user. */
  async changePassword(
    user: AppUser,
    currentToken: string,
    passwords: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    await this.checkPassword(user, passwords.currentPassword).catch((error: unknown) => {
      throw error instanceof HttpError
        ? invalid([{ path: '/currentPassword', code: 'wrong' }])
        : error;
    });
    const issues = passwordIssues(passwords.newPassword, user.email).map((issue) => ({
      ...issue,
      path: '/newPassword',
    }));
    if (issues.length > 0) throw invalid(issues);
    await users.updateUser(this.db, user.id, {
      passwordHash: await hashPassword(passwords.newPassword),
    });
    await users.deleteSessions(this.db, user.id, {
      expiredOnly: false,
      keep: hashToken(currentToken),
    });
  }

  /** Everything stored about the user, for download. */
  async export(user: AppUser, lang: LanguageCode): Promise<AccountExport> {
    const { items } = await listObservations(this.db, user.id, { lang });
    return {
      format: ACCOUNT_EXPORT_FORMAT,
      formatVersion: ACCOUNT_EXPORT_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      user: toUser(user),
      observations: items,
    };
  }

  async deleteAccount(user: AppUser, password: string): Promise<void> {
    await this.checkPassword(user, password).catch((error: unknown) => {
      throw error instanceof HttpError ? invalid([{ path: '/password', code: 'wrong' }]) : error;
    });
    // Without an administrator, nobody could invite anyone any more.
    if (user.role === 'admin' && (await users.countAdmins(this.db)) <= 1) {
      throw new HttpError(409, 'lastAdmin', 'The last administrator cannot delete their account');
    }
    await users.deleteUser(this.db, user.id);
  }
}
