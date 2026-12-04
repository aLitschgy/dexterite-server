// SPDX-License-Identifier: AGPL-3.0-only
// API answers used by the component tests.
import type { Dex, DexEntry, Instance, TaxonSummary, User } from '@dexterite/domain';

export const instance: Instance = {
  languages: ['en', 'fr'],
  setupRequired: false,
  name: 'Les naturalistes du Val',
  contactEmail: null,
  defaultLanguage: 'en',
  version: '1.0.0',
};

export const user: User = {
  id: '01a23dbf-55ff-70a2-a53d-0564502db2ef',
  email: 'ada.lovelace@example.org',
  locale: 'en',
  defaultPhotoLicense: 'all-rights-reserved',
  role: 'user',
  createdAt: '2026-11-01T10:00:00Z',
};

export const admin: User = { ...user, email: 'grace.hopper@example.org', role: 'admin' };

export const greatSpotted: TaxonSummary = {
  id: 11,
  gbifKey: 2477968,
  rank: 'species',
  scientificName: 'Dendrocopos major',
  authorship: '(Linnaeus, 1758)',
  commonName: 'Great Spotted Woodpecker',
  displayGroup: 'birds',
  iucnStatus: 'LC',
};

export const lesserSpotted: TaxonSummary = {
  id: 12,
  gbifKey: 2477969,
  rank: 'species',
  scientificName: 'Dryobates minor',
  authorship: null,
  commonName: null,
  displayGroup: 'birds',
  iucnStatus: null,
};

export const fox: TaxonSummary = {
  id: 13,
  gbifKey: 5219243,
  rank: 'species',
  scientificName: 'Vulpes vulpes',
  authorship: null,
  commonName: 'Red Fox',
  displayGroup: 'mammals',
  iucnStatus: 'LC',
};

export function entry(taxon: TaxonSummary, lastObservedAt = '2026-12-01T09:00:00Z'): DexEntry {
  return { taxon, firstObservedAt: lastObservedAt, lastObservedAt, observationCount: 1 };
}

export const dex: Dex = {
  entries: [entry(greatSpotted), entry(lesserSpotted), entry(fox)],
  total: 3,
};
