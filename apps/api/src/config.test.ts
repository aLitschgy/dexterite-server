// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { loadConfig, packageVersion } from './config.ts';

const DATABASE_URL = 'postgres://dexterite@localhost/dexterite';

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      host: '0.0.0.0',
      port: 3000,
      logLevel: 'info',
      languages: ['en', 'fr'],
      databaseUrl: DATABASE_URL,
      migrateOnStart: true,
      sessionDays: null,
      geocoderUrl: null,
      version: packageVersion(),
      secureCookies: true,
      trustProxy: false,
      webDir: null,
    });
  });

  it('reads the environment', () => {
    const config = loadConfig({
      DATABASE_URL,
      PORT: '8080',
      DEXTERITE_LANGUAGES: 'de',
      DEXTERITE_MIGRATE_ON_START: 'false',
      DEXTERITE_SESSION_DAYS: '7',
      DEXTERITE_SECURE_COOKIES: 'no',
      DEXTERITE_TRUST_PROXY: '1',
      DEXTERITE_GEOCODER_URL: 'https://photon.example.org/',
      DEXTERITE_VERSION: '1.2.3',
      DEXTERITE_WEB_DIR: '/app/web',
    });
    expect(config).toMatchObject({
      sessionDays: 7,
      geocoderUrl: 'https://photon.example.org',
      version: '1.2.3',
      secureCookies: false,
      trustProxy: true,
      webDir: '/app/web',
    });
    expect(config.port).toBe(8080);
    expect(config.languages).toEqual(['en', 'de']);
    expect(config.migrateOnStart).toBe(false);
  });

  it('rejects invalid values', () => {
    expect(() => loadConfig({ DATABASE_URL, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_MIGRATE_ON_START: 'maybe' })).toThrow(
      /DEXTERITE_MIGRATE_ON_START/,
    );
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_SESSION_DAYS: '0' })).toThrow(/SESSION/);
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_SESSION_DAYS: '400' })).toThrow(/SESSION/);
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_GEOCODER_URL: 'ftp://x' })).toThrow(
      /GEOCODER/,
    );
  });

  it('requires a database URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });
});
