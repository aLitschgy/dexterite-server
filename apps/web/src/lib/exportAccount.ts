// SPDX-License-Identifier: AGPL-3.0-only
// "Export my data": downloads the account export as a JSON file.
import { useState } from 'react';
import { api } from '../api/endpoints.ts';
import { useLanguage } from '../i18n/LanguageProvider.tsx';

export function useExportAccount(): { exporting: boolean; exportData: () => Promise<void> } {
  const language = useLanguage();
  const [exporting, setExporting] = useState(false);
  const exportData = async () => {
    setExporting(true);
    try {
      const data = await api.exportAccount(language);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dexterite-export-${data.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };
  return { exporting, exportData };
}
