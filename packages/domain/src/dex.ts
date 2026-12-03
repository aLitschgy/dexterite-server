// SPDX-License-Identifier: AGPL-3.0-only
// Search and dex queries.
import { type Static, Type } from 'typebox';
import { LANGUAGE_CODE_PATTERN } from './language.ts';
import { DisplayGroupSchema, TaxonSummarySchema } from './taxon.ts';
import type { Issue } from './validation.ts';

export const SEARCH_QUERY_MIN_LENGTH = 2;
export const SEARCH_QUERY_MAX_LENGTH = 100;
export const SEARCH_LIMIT_MAX = 50;

export const LanguageQuerySchema = Type.String({ pattern: LANGUAGE_CODE_PATTERN });

export const TaxonSearchQuerySchema = Type.Object(
  {
    q: Type.String({ minLength: SEARCH_QUERY_MIN_LENGTH, maxLength: SEARCH_QUERY_MAX_LENGTH }),
    /** Language of the names; defaults to the language of the request. */
    lang: Type.Optional(LanguageQuerySchema),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: SEARCH_LIMIT_MAX, default: 20 })),
  },
  { $id: 'TaxonSearchQuery', additionalProperties: false },
);
export type TaxonSearchQuery = Static<typeof TaxonSearchQuerySchema>;

/** A search result: the matched name may differ from the name shown (a synonym, another language). */
export const TaxonSearchResultSchema = Type.Object(
  {
    taxon: TaxonSummarySchema,
    matchedName: Type.String(),
  },
  { $id: 'TaxonSearchResult', additionalProperties: false },
);
export type TaxonSearchResult = Static<typeof TaxonSearchResultSchema>;

/** Map area: west, south, east and north, in degrees (WGS 84). */
export interface BoundingBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export const DexQuerySchema = Type.Object(
  {
    group: Type.Optional(DisplayGroupSchema),
    /** First day of the period, included (YYYY-MM-DD, in UTC). */
    from: Type.Optional(Type.String({ format: 'date' })),
    /** Last day of the period, included. */
    to: Type.Optional(Type.String({ format: 'date' })),
    /** "west,south,east,north": only observations inside this area. */
    bbox: Type.Optional(Type.String()),
    lang: Type.Optional(LanguageQuerySchema),
  },
  { $id: 'DexQuery', additionalProperties: false },
);
export type DexQuery = Static<typeof DexQuerySchema>;

export const DexEntrySchema = Type.Object(
  {
    taxon: TaxonSummarySchema,
    firstObservedAt: Type.String({ format: 'date-time' }),
    lastObservedAt: Type.String({ format: 'date-time' }),
    observationCount: Type.Integer({ minimum: 1 }),
  },
  { $id: 'DexEntry', additionalProperties: false },
);
export type DexEntry = Static<typeof DexEntrySchema>;

export const DexSchema = Type.Object(
  {
    /** Species seen, the most recently observed first. */
    entries: Type.Array(DexEntrySchema),
    total: Type.Integer({ minimum: 0 }),
  },
  { $id: 'Dex', additionalProperties: false },
);
export type Dex = Static<typeof DexSchema>;

/**
 * Parses a `bbox` parameter. West must be less than east: a map that crosses the antimeridian
 * sends two requests.
 */
export function parseBoundingBox(value: string): BoundingBox | Issue {
  const parts = value.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part)));
  const [west = Number.NaN, south = Number.NaN, east = Number.NaN, north = Number.NaN] = parts;
  const issue: Issue = { path: '/bbox', code: 'invalid' };
  if (parts.length !== 4 || ![west, south, east, north].every(Number.isFinite)) return issue;
  if (west < -180 || east > 180 || south < -90 || north > 90) return issue;
  if (west >= east || south >= north) return issue;
  return { west, south, east, north };
}

/** Checks a dex period: `from` must not be after `to`. */
export function periodIssues(query: Pick<DexQuery, 'from' | 'to'>): Issue[] {
  if (query.from !== undefined && query.to !== undefined && query.from > query.to) {
    return [{ path: '/to', code: 'beforeFrom' }];
  }
  return [];
}
