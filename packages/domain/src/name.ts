// SPDX-License-Identifier: AGPL-3.0-only
// Which name to show for a taxon.
import type { LanguageCode } from './language.ts';
import { isItalicRank, type TaxonRank } from './taxon.ts';

export interface CommonNameCandidate {
  lang: LanguageCode;
  name: string;
  isPreferred: boolean;
}

/**
 * The common name of a taxon in `lang`: the preferred one, otherwise the first in code point
 * order (so the choice depends neither on the order of the rows nor on the runtime locale).
 * Null when the taxon has no name in that language: never fall back to another language.
 */
export function pickCommonName(
  names: readonly CommonNameCandidate[],
  lang: LanguageCode,
): string | null {
  let best: CommonNameCandidate | null = null;
  for (const candidate of names) {
    if (candidate.lang !== lang) continue;
    if (
      best === null ||
      (candidate.isPreferred && !best.isPreferred) ||
      (candidate.isPreferred === best.isPreferred && candidate.name < best.name)
    ) {
      best = candidate;
    }
  }
  return best?.name ?? null;
}

export interface TaxonLabel {
  /** Main line: the common name, or the scientific name when there is none. */
  title: string;
  /** Whether the title is a scientific name, to be written in italics. */
  titleItalic: boolean;
  /** Second line: the scientific name under a common name, null otherwise. */
  subtitle: string | null;
  subtitleItalic: boolean;
}

/** How to show a taxon given its common name in the UI language (see `pickCommonName`). */
export function taxonLabel(taxon: {
  scientificName: string;
  rank: TaxonRank;
  commonName: string | null;
}): TaxonLabel {
  const italic = isItalicRank(taxon.rank);
  if (taxon.commonName === null) {
    return {
      title: taxon.scientificName,
      titleItalic: italic,
      subtitle: null,
      subtitleItalic: false,
    };
  }
  return {
    title: taxon.commonName,
    titleItalic: false,
    subtitle: taxon.scientificName,
    subtitleItalic: italic,
  };
}
