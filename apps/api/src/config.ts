// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { type LanguageCode, parseLanguages } from '@dexterite/domain';

export interface Config {
  host: string;
  port: number;
  logLevel: string;
  languages: readonly LanguageCode[];
  databaseUrl: string;
  /** Apply pending database migrations when the server starts. */
  migrateOnStart: boolean;
  /**
   * Days without activity after which a session expires, when fixed by DEXTERITE_SESSION_DAYS;
   * null lets the administration choose (30 days by default).
   */
  sessionDays: number | null;
  /**
   * Base address of a Photon-compatible reverse geocoder, when fixed by DEXTERITE_GEOCODER_URL;
   * null lets the administration set one (or none).
   */
  geocoderUrl: string | null;
  /** Version of the server, from DEXTERITE_VERSION (set by the image build) or package.json. */
  version: string;
  /** Send the session cookie over HTTPS only. Browsers also accept it on http://localhost. */
  secureCookies: boolean;
  /** Trust X-Forwarded-* headers (behind a reverse proxy such as Traefik). */
  trustProxy: boolean;
  /** Folder of the built webapp, served under `/` (DEXTERITE_WEB_DIR); null serves the API only. */
  webDir: string | null;
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  if (['true', '1', 'yes'].includes(value.toLowerCase())) return true;
  if (['false', '0', 'no'].includes(value.toLowerCase())) return false;
  throw new Error(`Invalid ${name}: "${value}" (expected true or false)`);
}

function parsePositiveInteger(name: string, value: string | undefined, max: number): number | null {
  if (value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) {
    throw new Error(`Invalid ${name}: "${value}" (expected an integer from 1 to ${String(max)})`);
  }
  return number;
}

function parseHttpUrl(name: string, value: string | undefined): string | null {
  if (value === undefined || value.trim() === '') return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`Invalid ${name}: "${value}" (expected an http or https address)`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Invalid ${name}: "${value}" (expected an http or https address)`);
  }
  return url.toString().replace(/\/$/, '');
}

/** The version in apps/api/package.json (next to both src/ and dist/). */
/** Version of the server package (the semver of this repository). */
export function packageVersion(): string {
  try {
    const file = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    const { version } = JSON.parse(file) as { version?: unknown };
    return typeof version === 'string' ? version : '0.0.0';
  } catch {
    return '0.0.0';
  }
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
    sessionDays: parsePositiveInteger('DEXTERITE_SESSION_DAYS', env.DEXTERITE_SESSION_DAYS, 365),
    geocoderUrl: parseHttpUrl('DEXTERITE_GEOCODER_URL', env.DEXTERITE_GEOCODER_URL),
    version: env.DEXTERITE_VERSION?.trim() || packageVersion(),
    secureCookies: parseBoolean('DEXTERITE_SECURE_COOKIES', env.DEXTERITE_SECURE_COOKIES, true),
    trustProxy: parseBoolean('DEXTERITE_TRUST_PROXY', env.DEXTERITE_TRUST_PROXY, false),
    webDir: env.DEXTERITE_WEB_DIR?.trim() || null,
  };
}
