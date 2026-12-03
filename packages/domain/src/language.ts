// SPDX-License-Identifier: AGPL-3.0-only

/** Language code as used for UI locales and species names (ISO 639, lower case). */
export type LanguageCode = string;

/** English is the source locale and is always available. */
export const DEFAULT_LANGUAGE: LanguageCode = 'en';

/** ISO 639-1 or 639-3 code, lower case; the same rule as the database checks. */
export const LANGUAGE_CODE_PATTERN = '^[a-z]{2,3}$';
const LANGUAGE_CODE = new RegExp(LANGUAGE_CODE_PATTERN);

/** Returns the primary language subtag of a BCP 47 tag ("fr-CA" gives "fr"), or null. */
export function primaryLanguage(tag: string): LanguageCode | null {
  const primary = tag.trim().split(/[-_]/, 1)[0]?.toLowerCase() ?? '';
  return LANGUAGE_CODE.test(primary) ? primary : null;
}

/**
 * Parses the instance languages (`DEXTERITE_LANGUAGES`, comma-separated ISO 639 codes).
 * English is always included, first. An empty or missing value gives English and French.
 */
export function parseLanguages(value: string | undefined): readonly LanguageCode[] {
  const raw = value?.trim() ? value.split(',') : ['en', 'fr'];
  const languages = new Set<LanguageCode>([DEFAULT_LANGUAGE]);
  for (const item of raw) {
    const code = item.trim().toLowerCase();
    if (code === '') continue;
    if (!LANGUAGE_CODE.test(code)) {
      throw new Error(`Invalid language code in DEXTERITE_LANGUAGES: "${item.trim()}"`);
    }
    languages.add(code);
  }
  return [...languages];
}

/** Parses an `Accept-Language` header into language tags, most preferred first. */
export function parseAcceptLanguage(header: string | undefined): string[] {
  if (!header) return [];
  return header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith('q='))
        ?.slice(2);
      const weight = q === undefined ? 1 : Number(q);
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.tag !== '' && entry.tag !== '*' && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
    .map((entry) => entry.tag);
}

/**
 * Picks the UI language: the first candidate (account setting, then `Accept-Language` or
 * browser locales) supported by the instance, otherwise English.
 */
export function pickLanguage(
  candidates: readonly (string | null | undefined)[],
  available: readonly LanguageCode[],
): LanguageCode {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const code = primaryLanguage(candidate);
    if (code !== null && available.includes(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}
