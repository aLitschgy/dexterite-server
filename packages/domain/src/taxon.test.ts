// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { isHigherRank, isItalicRank, TaxonSummarySchema } from './taxon.ts';
import { checkSchema } from './validation.ts';

describe('ranks', () => {
  it('orders ranks from the kingdom down', () => {
    expect(isHigherRank('genus', 'species')).toBe(true);
    expect(isHigherRank('species', 'genus')).toBe(false);
    expect(isHigherRank('family', 'family')).toBe(false);
  });

  it('italicizes the genus and the species only', () => {
    expect(isItalicRank('species')).toBe(true);
    expect(isItalicRank('genus')).toBe(true);
    expect(isItalicRank('family')).toBe(false);
  });
});

describe('TaxonSummarySchema', () => {
  const taxon = {
    id: 1,
    gbifKey: 2477968,
    rank: 'species',
    scientificName: 'Dendrocopos major',
    authorship: '(Linnaeus, 1758)',
    commonName: null,
    displayGroup: 'birds',
    iucnStatus: 'LC',
  };

  it('accepts a taxon without a common name', () => {
    expect(checkSchema(TaxonSummarySchema, taxon).ok).toBe(true);
  });

  it('reports one issue per field, even for unions', () => {
    expect(checkSchema(TaxonSummarySchema, { ...taxon, commonName: 3 })).toEqual({
      ok: false,
      issues: [
        { path: '/commonName', code: 'type' },
        { path: '/commonName', code: 'anyOf' },
      ],
    });
  });
});
