// SPDX-License-Identifier: AGPL-3.0-only
// Session cookie, current user, request language and cross-site request checks.
import { type LanguageCode, parseAcceptLanguage, pickLanguage } from '@dexterite/domain';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import type { AppUser } from '../db/schema.ts';
import type { AccountService, SessionToken } from '../services/accounts.ts';
import { HttpError } from './errors.ts';

export const SESSION_COOKIE = 'dexterite_session';

declare module 'fastify' {
  interface FastifyRequest {
    /** The logged-in user, or null. */
    user: AppUser | null;
    /** The session token of the request, or null. */
    sessionToken: string | null;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Whether the Origin header names this host (default ports included or not). */
function isSameOrigin(origin: string, host: string): boolean {
  try {
    const url = new URL(origin);
    return url.host === new URL(`${url.protocol}//${host}`).host;
  } catch {
    return false;
  }
}

export function registerSessions(
  app: FastifyInstance,
  config: Config,
  accounts: AccountService,
): void {
  app.decorateRequest('user', null);
  app.decorateRequest('sessionToken', null);

  app.addHook('onRequest', async (request) => {
    // The cookie is SameSite=Lax; the Origin check also stops cross-site requests that a
    // browser would send without it (and old browsers that ignore SameSite).
    if (!SAFE_METHODS.has(request.method)) {
      const origin = request.headers.origin;
      if (origin !== undefined && !isSameOrigin(origin, request.host)) {
        throw new HttpError(403, 'crossOrigin', 'Cross-origin requests are not accepted');
      }
    }
    const token = request.cookies[SESSION_COOKIE];
    if (!token) return;
    const user = await accounts.authenticate(token);
    if (user) {
      request.user = user;
      request.sessionToken = token;
    }
  });
}

export function setSessionCookie(reply: FastifyReply, config: Config, session: SessionToken): void {
  void reply.setCookie(SESSION_COOKIE, session.token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    expires: session.expiresAt,
  });
}

export function clearSessionCookie(reply: FastifyReply, config: Config): void {
  void reply.clearCookie(SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
  });
}

/** The logged-in user and session token; 401 otherwise. */
export function requireUser(request: FastifyRequest): { user: AppUser; sessionToken: string } {
  if (!request.user || !request.sessionToken) {
    throw new HttpError(401, 'unauthenticated', 'Log in first');
  }
  return { user: request.user, sessionToken: request.sessionToken };
}

/**
 * The language of species names and messages: the `lang` parameter, then the account setting,
 * then `Accept-Language`, among the instance languages; English otherwise.
 */
export function requestLanguage(
  request: FastifyRequest,
  config: Config,
  lang?: string,
): LanguageCode {
  return pickLanguage(
    [lang, request.user?.locale, ...parseAcceptLanguage(request.headers['accept-language'])],
    config.languages,
  );
}
