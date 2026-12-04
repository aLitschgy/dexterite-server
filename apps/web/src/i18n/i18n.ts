// SPDX-License-Identifier: AGPL-3.0-only
// i18next setup. English is the source locale; other locales may leave keys out.
import { DEFAULT_LANGUAGE, type LanguageCode, pickLanguage } from '@dexterite/domain';
import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import fr from './locales/fr.json';

/** Languages the interface is translated into. */
export const UI_LANGUAGES: readonly LanguageCode[] = ['en', 'fr'];

export const resources = {
  en: { translation: en },
  fr: { translation: fr },
} as const;

export function createI18n(language: LanguageCode = DEFAULT_LANGUAGE): i18n {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...UI_LANGUAGES],
    interpolation: { escapeValue: false },
    returnNull: false,
    initAsync: false,
  });
  return instance;
}

/**
 * The UI language: the account setting, then the browser languages, among the languages both
 * translated and enabled on the instance; English otherwise. Species names use it too.
 */
export function chooseLanguage(
  accountLocale: string | null | undefined,
  browserLanguages: readonly string[],
  instanceLanguages: readonly LanguageCode[] | undefined,
): LanguageCode {
  const available = UI_LANGUAGES.filter(
    (code) => instanceLanguages === undefined || instanceLanguages.includes(code),
  );
  return pickLanguage([accountLocale, ...browserLanguages], available);
}
