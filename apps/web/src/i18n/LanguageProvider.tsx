// SPDX-License-Identifier: AGPL-3.0-only
import type { LanguageCode } from '@dexterite/domain';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { useAccount, useInstance } from '../api/hooks.ts';
import { chooseLanguage, createI18n } from './i18n.ts';

const LanguageContext = createContext<LanguageCode | null>(null);

function browserLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const instance = useInstance();
  const account = useAccount();
  const language = chooseLanguage(
    account.data?.locale,
    browserLanguages(),
    instance.data?.languages,
  );
  const [i18n] = useState(() => createI18n(language));

  useEffect(() => {
    if (i18n.language !== language) void i18n.changeLanguage(language);
    document.documentElement.lang = language;
  }, [i18n, language]);

  return (
    <I18nextProvider i18n={i18n}>
      <LanguageContext value={language}>{children}</LanguageContext>
    </I18nextProvider>
  );
}

/** The UI language, also used for species names. */
export function useLanguage(): LanguageCode {
  const language = useContext(LanguageContext);
  if (language === null) throw new Error('useLanguage must be used inside LanguageProvider');
  return language;
}
