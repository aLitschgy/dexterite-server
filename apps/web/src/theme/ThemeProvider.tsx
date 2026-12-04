// SPDX-License-Identifier: AGPL-3.0-only
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import {
  applyTheme,
  readPreference,
  resolveTheme,
  systemIsDark,
  type Theme,
  type ThemePreference,
  watchSystemTheme,
  writePreference,
} from './theme.ts';

interface ThemeState {
  preference: ThemePreference;
  theme: Theme;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeState | null>(null);

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    readPreference(storage()),
  );
  const [dark, setDark] = useState(systemIsDark);

  useEffect(() => watchSystemTheme(setDark), []);

  const theme = resolveTheme(preference, dark);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo<ThemeState>(
    () => ({
      preference,
      theme,
      setPreference(next) {
        writePreference(storage(), next);
        setPreferenceState(next);
      },
    }),
    [preference, theme],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext);
  if (!state) throw new Error('useTheme must be used inside ThemeProvider');
  return state;
}
