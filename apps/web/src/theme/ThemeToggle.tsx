// SPDX-License-Identifier: AGPL-3.0-only
// Top bar button: switches between the light and the dark theme.
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from 'react-aria-components';
import { useTheme } from './ThemeProvider.tsx';

export function ThemeToggle() {
  const { t } = useTranslation();
  const { theme, setPreference } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <Button
      className="theme-toggle"
      aria-label={t(next === 'dark' ? 'nav.themeDark' : 'nav.themeLight')}
      onPress={() => {
        setPreference(next);
      }}
    >
      {theme === 'dark' ? <Moon aria-hidden size={18} /> : <Sun aria-hidden size={18} />}
    </Button>
  );
}
