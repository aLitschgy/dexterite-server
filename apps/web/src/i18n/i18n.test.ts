// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { chooseLanguage, createI18n } from './i18n.ts';

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keys(child as object, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('chooseLanguage', () => {
  it('prefers the account setting', () => {
    expect(chooseLanguage('fr', ['en-GB'], ['en', 'fr'])).toBe('fr');
  });

  it('then follows the browser languages', () => {
    expect(chooseLanguage(null, ['de-DE', 'fr-CA', 'en'], ['en', 'fr'])).toBe('fr');
  });

  it('falls back to English for unsupported languages', () => {
    expect(chooseLanguage('de', ['es-ES'], ['en', 'fr', 'de'])).toBe('en');
  });

  it('only uses languages enabled on the instance', () => {
    expect(chooseLanguage('fr', ['fr-FR'], ['en'])).toBe('en');
  });
});

describe('locales', () => {
  it('has no French key that English lacks', () => {
    const source = new Set(keys(en));
    expect(keys(fr).filter((key) => !source.has(key))).toEqual([]);
  });

  it('falls back to English for missing keys', () => {
    const i18n = createI18n('fr');
    expect(i18n.t('app.name')).toBe('Dextérité');
    expect(i18n.t('nav.search')).toBe('Recherche');
  });

  it('pluralises the species count', () => {
    const i18n = createI18n('en');
    expect(i18n.t('dex.species', { count: 1 })).toBe('1 species');
    expect(i18n.t('dex.seenTimes', { count: 1 })).toBe('Seen once');
    expect(i18n.t('dex.seenTimes', { count: 3 })).toBe('Seen 3 times');
  });
});
