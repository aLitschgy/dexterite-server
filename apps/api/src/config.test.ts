// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({})).toEqual({
      host: '0.0.0.0',
      port: 3000,
      logLevel: 'info',
      languages: ['en', 'fr'],
    });
  });

  it('reads the environment', () => {
    const config = loadConfig({ PORT: '8080', DEXTERITE_LANGUAGES: 'de' });
    expect(config.port).toBe(8080);
    expect(config.languages).toEqual(['en', 'de']);
  });

  it('rejects an invalid port', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
  });
});
