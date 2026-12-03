// SPDX-License-Identifier: AGPL-3.0-only
// Taxonomy vocabularies, shared by the database schema, the API and the webapp.
import { type Static, Type } from 'typebox';

/** GBIF ranks kept in the reference, from the highest to the lowest. */
export const TAXON_RANKS = [
  'kingdom',
  'phylum',
  'class',
  'order',
  'family',
  'genus',
  'species',
] as const;
export type TaxonRank = (typeof TAXON_RANKS)[number];

/** Groups used to filter the dex (set on taxa from the class rank down). */
export const DISPLAY_GROUPS = [
  'amphibians',
  'arachnids',
  'birds',
  'fishes',
  'insects',
  'mammals',
  'molluscs',
  'other_invertebrates',
  'reptiles',
] as const;
export type DisplayGroup = (typeof DISPLAY_GROUPS)[number];

/** IUCN Red List categories. */
export const IUCN_STATUSES = ['EX', 'EW', 'CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE'] as const;
export type IucnStatus = (typeof IUCN_STATUSES)[number];

/** Licenses accepted for imported names and reference photos: no NC, no "research only". */
export const CONTENT_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'] as const;
export type ContentLicense = (typeof CONTENT_LICENSES)[number];

/** Licenses a user can put on their own photos; all rights reserved is the default. */
export const PHOTO_LICENSES = [...CONTENT_LICENSES, 'all-rights-reserved'] as const;
export type PhotoLicense = (typeof PHOTO_LICENSES)[number];
export const DEFAULT_PHOTO_LICENSE: PhotoLicense = 'all-rights-reserved';

/** Ranks at which a scientific name is written in italics (genus and below). */
export function isItalicRank(rank: TaxonRank): boolean {
  return rank === 'genus' || rank === 'species';
}

/** Whether `rank` is strictly higher than `other` in the hierarchy. */
export function isHigherRank(rank: TaxonRank, other: TaxonRank): boolean {
  return TAXON_RANKS.indexOf(rank) < TAXON_RANKS.indexOf(other);
}

export const TaxonRankSchema = Type.Enum(TAXON_RANKS, { $id: 'TaxonRank' });
export const DisplayGroupSchema = Type.Enum(DISPLAY_GROUPS, { $id: 'DisplayGroup' });
export const IucnStatusSchema = Type.Enum(IUCN_STATUSES, { $id: 'IucnStatus' });
export const PhotoLicenseSchema = Type.Enum(PHOTO_LICENSES, { $id: 'PhotoLicense' });

/** A taxon as listed by the search and the dex: names already resolved for one language. */
export const TaxonSummarySchema = Type.Object(
  {
    id: Type.Integer({ minimum: 1 }),
    gbifKey: Type.Integer({ minimum: 1 }),
    rank: TaxonRankSchema,
    scientificName: Type.String({ minLength: 1 }),
    authorship: Type.Union([Type.String(), Type.Null()]),
    /** Common name in the requested language, or null: then show the scientific name. */
    commonName: Type.Union([Type.String(), Type.Null()]),
    displayGroup: Type.Union([DisplayGroupSchema, Type.Null()]),
    iucnStatus: Type.Union([IucnStatusSchema, Type.Null()]),
  },
  { $id: 'TaxonSummary', additionalProperties: false },
);
export type TaxonSummary = Static<typeof TaxonSummarySchema>;

/** A higher taxon in the classification of a taxon. */
export const AncestorSchema = Type.Object(
  {
    id: Type.Integer({ minimum: 1 }),
    rank: TaxonRankSchema,
    scientificName: Type.String(),
    commonName: Type.Union([Type.String(), Type.Null()]),
  },
  { $id: 'Ancestor', additionalProperties: false },
);
export type Ancestor = Static<typeof AncestorSchema>;

/** A common name with its credits. */
export const CreditedNameSchema = Type.Object(
  {
    name: Type.String(),
    isPreferred: Type.Boolean(),
    source: Type.String(),
    author: Type.Union([Type.String(), Type.Null()]),
    license: Type.Enum(CONTENT_LICENSES),
  },
  { $id: 'CreditedName', additionalProperties: false },
);
export type CreditedName = Static<typeof CreditedNameSchema>;

export const TaxonDetailSchema = Type.Object(
  {
    taxon: TaxonSummarySchema,
    wikidataQid: Type.Union([Type.String(), Type.Null()]),
    /** Photographed observations on GBIF, summed over the species below a higher taxon. */
    photoObservations: Type.Integer({ minimum: 0 }),
    /** False when the taxon left the reference and is only kept because it is observed. */
    active: Type.Boolean(),
    /** From the kingdom down to the parent. */
    ancestors: Type.Array(AncestorSchema),
    /** Common names in the requested language. */
    names: Type.Array(CreditedNameSchema),
  },
  { $id: 'TaxonDetail', additionalProperties: false },
);
export type TaxonDetail = Static<typeof TaxonDetailSchema>;
