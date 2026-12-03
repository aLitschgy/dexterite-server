// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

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
      signup: 'open',
      sessionDays: 30,
      secureCookies: true,
      trustProxy: false,
    });
  });

  it('reads the environment', () => {
    const config = loadConfig({
      DATABASE_URL,
      PORT: '8080',
      DEXTERITE_LANGUAGES: 'de',
      DEXTERITE_MIGRATE_ON_START: 'false',
      DEXTERITE_SIGNUP: 'Closed',
      DEXTERITE_SESSION_DAYS: '7',
      DEXTERITE_SECURE_COOKIES: 'no',
      DEXTERITE_TRUST_PROXY: '1',
    });
    expect(config).toMatchObject({
      signup: 'closed',
      sessionDays: 7,
      secureCookies: false,
      trustProxy: true,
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
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_SIGNUP: 'invite' })).toThrow(/SIGNUP/);
    expect(() => loadConfig({ DATABASE_URL, DEXTERITE_SESSION_DAYS: '0' })).toThrow(/SESSION/);
  });

  it('requires a database URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });
});
