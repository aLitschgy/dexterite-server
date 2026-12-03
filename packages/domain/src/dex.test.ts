// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { DexQuerySchema, parseBoundingBox, periodIssues, TaxonSearchQuerySchema } from './dex.ts';
import { checkSchema } from './validation.ts';

describe('parseBoundingBox', () => {
  it('parses west,south,east,north', () => {
    expect(parseBoundingBox('2.2,48.8,2.5,48.9')).toEqual({
      west: 2.2,
      south: 48.8,
      east: 2.5,
      north: 48.9,
    });
    expect(parseBoundingBox(' -180 , -90 , 180 , 90 ')).toEqual({
      west: -180,
      south: -90,
      east: 180,
      north: 90,
    });
  });

  it.each([
    ['', 'empty'],
    ['1,2,3', 'three values'],
    ['1,2,3,4,5', 'five values'],
    ['a,2,3,4', 'not a number'],
    ['1,,3,4', 'missing value'],
    ['-181,0,10,10', 'longitude out of range'],
    ['0,-91,10,10', 'latitude out of range'],
    ['170,0,-170,10', 'crossing the antimeridian'],
    ['0,10,10,0', 'south above north'],
  ])('rejects %j (%s)', (value) => {
    expect(parseBoundingBox(value)).toEqual({ path: '/bbox', code: 'invalid' });
  });
});

describe('dex query', () => {
  it('accepts a group, a period and an area', () => {
    const query = { group: 'birds', from: '2026-01-01', to: '2026-12-31', bbox: '0,0,1,1' };
    expect(checkSchema(DexQuerySchema, query).ok).toBe(true);
    expect(periodIssues(query)).toEqual([]);
  });

  it('rejects an unknown group and a reversed period', () => {
    expect(checkSchema(DexQuerySchema, { group: 'plants' }).ok).toBe(false);
    expect(periodIssues({ from: '2026-02-01', to: '2026-01-31' })).toEqual([
      { path: '/to', code: 'beforeFrom' },
    ]);
  });
});

describe('search query', () => {
  it('needs at least two characters and a valid language', () => {
    expect(checkSchema(TaxonSearchQuerySchema, { q: 'pi', lang: 'fr' }).ok).toBe(true);
    expect(checkSchema(TaxonSearchQuerySchema, { q: 'p' })).toEqual({
      ok: false,
      issues: [{ path: '/q', code: 'minLength' }],
    });
    expect(checkSchema(TaxonSearchQuerySchema, { q: 'pic', lang: 'French' }).ok).toBe(false);
  });
});
