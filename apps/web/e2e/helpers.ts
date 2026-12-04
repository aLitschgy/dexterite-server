// SPDX-License-Identifier: AGPL-3.0-only
import type { Page, TestInfo } from '@playwright/test';

export function isMobile(testInfo: TestInfo): boolean {
  return testInfo.project.name.startsWith('mobile');
}

export function expectedTheme(testInfo: TestInfo): 'dark' | 'light' {
  return testInfo.project.name.endsWith('dark') ? 'dark' : 'light';
}

const NAMES = {
  dex: /^(My dex|Mon dex|Dex)$/,
  search: /^(Search|Recherche)$/,
  map: /^(Map|Carte)$/,
} as const;

/** Goes to a page of the main navigation: the bottom bar on mobile, the top bar on desktop. */
export async function navigate(page: Page, to: keyof typeof NAMES): Promise<void> {
  await page
    .getByRole('navigation', { name: /^(Main navigation|Navigation principale)$/ })
    .filter({ visible: true })
    .getByRole('link', { name: NAMES[to] })
    .click();
}
