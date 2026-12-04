// SPDX-License-Identifier: AGPL-3.0-only
import { type LanguageCode, parseLanguages } from '@dexterite/domain';

export interface Config {
  host: string;
  port: number;
  logLevel: string;
  languages: readonly LanguageCode[];
  databaseUrl: string;
  /** Apply pending database migrations when the server starts. */
  migrateOnStart: boolean;
  /** Days without activity after which a session expires. */
  sessionDays: number;
  /** Send the session cookie over HTTPS only. Browsers also accept it on http://localhost. */
  secureCookies: boolean;
  /** Trust X-Forwarded-* headers (behind a reverse proxy such as Traefik). */
  trustProxy: boolean;
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  if (['true', '1', 'yes'].includes(value.toLowerCase())) return true;
  if (['false', '0', 'no'].includes(value.toLowerCase())) return false;
  throw new Error(`Invalid ${name}: "${value}" (expected true or false)`);
}

function parsePositiveInteger(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`Invalid ${name}: "${value}" (expected a positive integer)`);
  }
  return number;
}

/** Reads the configuration from environment variables; throws on invalid values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: "${env.PORT ?? ''}"`);
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required (e.g. postgres://user:password@db:5432/dexterite)');
  }
  return {
    host: env.HOST ?? '0.0.0.0',
    port,
    logLevel: env.LOG_LEVEL ?? 'info',
    languages: parseLanguages(env.DEXTERITE_LANGUAGES),
    databaseUrl,
    migrateOnStart: parseBoolean(
      'DEXTERITE_MIGRATE_ON_START',
      env.DEXTERITE_MIGRATE_ON_START,
      true,
    ),
    sessionDays: parsePositiveInteger('DEXTERITE_SESSION_DAYS', env.DEXTERITE_SESSION_DAYS, 30),
    secureCookies: parseBoolean('DEXTERITE_SECURE_COOKIES', env.DEXTERITE_SECURE_COOKIES, true),
    trustProxy: parseBoolean('DEXTERITE_TRUST_PROXY', env.DEXTERITE_TRUST_PROXY, false),
  };
}
