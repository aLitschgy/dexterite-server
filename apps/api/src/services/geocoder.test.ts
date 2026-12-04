// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { placeLabel } from './geocoder.ts';

describe('placeLabel', () => {
  it('names the place and its town', () => {
    expect(placeLabel({ name: 'Parc de Sceaux', city: 'Sceaux', country: 'France' })).toBe(
      'Parc de Sceaux, Sceaux',
    );
  });

  it('falls back on the street, then on larger areas', () => {
    expect(placeLabel({ street: 'Rue des Lilas', housenumber: '3', county: 'Essonne' })).toBe(
      '3 Rue des Lilas, Essonne',
    );
    expect(placeLabel({ state: 'Bretagne' })).toBe('Bretagne');
  });

  it('does not repeat a name, and gives null without one', () => {
    expect(placeLabel({ name: 'Paris', city: 'Paris' })).toBe('Paris');
    expect(placeLabel({})).toBeNull();
  });
});
