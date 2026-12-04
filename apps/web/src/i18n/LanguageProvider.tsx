// SPDX-License-Identifier: AGPL-3.0-only
import type { LanguageCode } from '@dexterite/domain';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { useAccount, useInstance } from '../api/hooks.ts';
import { chooseLanguage, createI18n, readChosenLanguage, writeChosenLanguage } from './i18n.ts';

const LanguageContext = createContext<LanguageCode | null>(null);
const ChooseLanguageContext = createContext<(language: LanguageCode) => void>(() => undefined);

function browserLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const instance = useInstance();
  const account = useAccount();
  const [chosen, setChosen] = useState(readChosenLanguage);
  const language = chooseLanguage(
    account.data?.locale,
    browserLanguages(),
    instance.data?.languages,
    {
      chosen,
      instanceDefault: instance.data?.defaultLanguage ?? null,
    },
  );
  const choose = useCallback((next: LanguageCode) => {
    writeChosenLanguage(next);
    setChosen(next);
  }, []);
  const [i18n] = useState(() => createI18n(language));

  useEffect(() => {
    if (i18n.language !== language) void i18n.changeLanguage(language);
    document.documentElement.lang = language;
  }, [i18n, language]);

  return (
    <I18nextProvider i18n={i18n}>
      <ChooseLanguageContext value={choose}>
        <LanguageContext value={language}>{children}</LanguageContext>
      </ChooseLanguageContext>
    </I18nextProvider>
  );
}

/** The UI language, also used for species names. */
export function useLanguage(): LanguageCode {
  const language = useContext(LanguageContext);
  if (language === null) throw new Error('useLanguage must be used inside LanguageProvider');
  return language;
}

/** Sets the UI language when nobody is logged in (the account setting wins otherwise). */
export function useChooseLanguage(): (language: LanguageCode) => void {
  return useContext(ChooseLanguageContext);
}
