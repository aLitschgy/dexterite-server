// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { type CommonNameCandidate, pickCommonName, taxonLabel } from './name.ts';

const names: CommonNameCandidate[] = [
  { lang: 'en', name: 'Pied Woodpecker', isPreferred: false },
  { lang: 'fr', name: 'Pic épeiche', isPreferred: true },
  { lang: 'en', name: 'Great Spotted Woodpecker', isPreferred: true },
  { lang: 'fr', name: 'Épeiche', isPreferred: false },
];

describe('pickCommonName', () => {
  it('prefers the preferred name of the language', () => {
    expect(pickCommonName(names, 'en')).toBe('Great Spotted Woodpecker');
    expect(pickCommonName(names, 'fr')).toBe('Pic épeiche');
  });

  it('otherwise takes the first name in a stable order', () => {
    const plain = names.map((n) => ({ ...n, isPreferred: false }));
    expect(pickCommonName(plain, 'en')).toBe('Great Spotted Woodpecker');
    expect(pickCommonName([...plain].reverse(), 'en')).toBe('Great Spotted Woodpecker');
  });

  it('never falls back to another language', () => {
    expect(pickCommonName(names, 'de')).toBeNull();
    expect(pickCommonName([], 'en')).toBeNull();
  });
});

describe('taxonLabel', () => {
  it('shows the common name above the scientific name', () => {
    expect(
      taxonLabel({
        scientificName: 'Dendrocopos major',
        rank: 'species',
        commonName: 'Pic épeiche',
      }),
    ).toEqual({
      title: 'Pic épeiche',
      titleItalic: false,
      subtitle: 'Dendrocopos major',
      subtitleItalic: true,
    });
  });

  it('shows the scientific name alone when there is no common name', () => {
    expect(
      taxonLabel({ scientificName: 'Dendrocopos major', rank: 'species', commonName: null }),
    ).toEqual({
      title: 'Dendrocopos major',
      titleItalic: true,
      subtitle: null,
      subtitleItalic: false,
    });
  });

  it('writes names above the genus upright', () => {
    expect(
      taxonLabel({ scientificName: 'Picidae', rank: 'family', commonName: null }),
    ).toMatchObject({ titleItalic: false });
  });
});
