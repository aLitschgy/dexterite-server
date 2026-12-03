// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { parseAcceptLanguage, parseLanguages, pickLanguage, primaryLanguage } from './language.ts';

describe('primaryLanguage', () => {
  it('keeps the primary subtag in lower case', () => {
    expect(primaryLanguage('fr-CA')).toBe('fr');
    expect(primaryLanguage('EN_gb')).toBe('en');
  });

  it('rejects anything that is not a language code', () => {
    expect(primaryLanguage('*')).toBeNull();
    expect(primaryLanguage('')).toBeNull();
    expect(primaryLanguage('english')).toBeNull();
  });
});

describe('parseLanguages', () => {
  it('defaults to English and French', () => {
    expect(parseLanguages(undefined)).toEqual(['en', 'fr']);
    expect(parseLanguages('  ')).toEqual(['en', 'fr']);
  });

  it('always includes English first, without duplicates', () => {
    expect(parseLanguages('fr, DE ,fr')).toEqual(['en', 'fr', 'de']);
    expect(parseLanguages('de,en')).toEqual(['en', 'de']);
  });

  it('rejects invalid codes', () => {
    expect(() => parseLanguages('fr,french')).toThrow(/french/);
  });
});

describe('parseAcceptLanguage', () => {
  it('orders tags by weight, then by position', () => {
    expect(parseAcceptLanguage('de;q=0.5, fr-FR, en;q=0.8, es')).toEqual([
      'fr-FR',
      'es',
      'en',
      'de',
    ]);
  });

  it('drops wildcards and zero weights', () => {
    expect(parseAcceptLanguage('*, it;q=0, fr;q=abc')).toEqual([]);
    expect(parseAcceptLanguage(undefined)).toEqual([]);
  });
});

describe('pickLanguage', () => {
  const available = ['en', 'fr'];

  it('takes the first supported candidate', () => {
    expect(pickLanguage([null, 'de-DE', 'fr-BE', 'en'], available)).toBe('fr');
  });

  it('falls back to English', () => {
    expect(pickLanguage(['de', undefined], available)).toBe('en');
    expect(pickLanguage([], available)).toBe('en');
  });
});
