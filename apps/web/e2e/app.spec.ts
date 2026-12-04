// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import { FakeApi } from './fake-api.ts';
import { expectedTheme, isMobile, navigate } from './helpers.ts';

test('signs up, checks off a species and finds it in the dex, on the species page and the map', async ({
  page,
}) => {
  const api = new FakeApi();
  await api.install(page);
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 48.85, longitude: 2.35 });

  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: 'No account yet? Create one' }).click();
  await page.getByLabel('Email').fill('ada.lovelace@example.org');
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Your dex is empty' })).toBeVisible();
  await navigate(page, 'Search');
  await page.getByRole('searchbox').fill('wood');
  await page.getByRole('button', { name: 'Check off' }).click();
  const dialog = page.getByRole('dialog', { name: 'Check off Great Spotted Woodpecker' });
  await dialog.getByRole('button', { name: 'Use my location' }).click();
  await expect(dialog.getByText('48.85000, 2.35000')).toBeVisible();
  await dialog.getByRole('button', { name: 'Check off' }).click();
  await expect(page.getByText('Great Spotted Woodpecker is in your dex.')).toBeVisible();
  await expect(page.getByText('In your dex', { exact: true })).toBeVisible();
  expect(api.observations[0]?.location).toEqual({ latitude: 48.85, longitude: 2.35 });

  await navigate(page, 'My dex');
  await expect(page.locator('.dex-hero__count')).toHaveText('1');
  await page.getByRole('link', { name: /Great Spotted Woodpecker/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Great Spotted Woodpecker', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('wikidata · CC0-1.0')).toBeVisible();
  await expect(page.getByText('Checked off by hand')).toBeVisible();

  await navigate(page, 'Map');
  await expect(page.getByText('1 observation on the map')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Map' }).first()).toBeVisible();
});

test('shows skeletons while the server answers', async ({ page }) => {
  const api = new FakeApi({ signedIn: true });
  api.addObservation(13);
  await api.install(page);
  await page.goto('/');
  api.delay = 1500;
  await page.goto('/');
  await expect(page.getByTestId('skeleton').first()).toBeVisible();
  await expect(page.locator('.bone').first()).toBeVisible();
  await expect(page.getByText('Red Fox')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('skeleton')).toHaveCount(0);
});

test('shows the features that are not ready as coming soon', async ({ page }) => {
  await new FakeApi({ signedIn: true }).install(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Add' }).filter({ visible: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Add an observation' });
  const photos = sheet.locator('[aria-disabled="true"]', { hasText: 'Choose photos' });
  await expect(photos).toContainText('Coming soon');
  await expect(sheet.locator('[aria-disabled="true"]', { hasText: 'Take a photo' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Profile menu' }).click();
  await expect(page.getByRole('menuitem', { name: /Administration/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.keyboard.press('Escape');

  await page.goto('/settings');
  await expect(page.locator('[aria-disabled="true"]', { hasText: 'Change server' })).toContainText(
    'Coming soon',
  );
});

test('follows the system theme before the first paint, and keeps the chosen theme', async ({
  page,
}, testInfo) => {
  await new FakeApi({ signedIn: true }).install(page);
  await page.goto('/settings');
  const system = expectedTheme(testInfo);
  await expect(page.locator('html')).toHaveAttribute('data-theme', system);

  const other = system === 'dark' ? 'Light' : 'Dark';
  await page.getByRole('radio', { name: other }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', other.toLowerCase());

  // Set by the inline script of index.html, before the app loads.
  await page.route('**/src/main.tsx', (route) => route.abort());
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', other.toLowerCase());
});

test('uses the layout of the device', async ({ page }, testInfo) => {
  await new FakeApi({ signedIn: true }).install(page);
  await page.goto('/');
  const tabBar = page.locator('.tabbar');
  const topNav = page.locator('.topbar__nav');
  if (isMobile(testInfo)) {
    await expect(tabBar).toBeVisible();
    await expect(topNav).toBeHidden();
  } else {
    await expect(tabBar).toBeHidden();
    await expect(topNav).toBeVisible();
  }
});

test('switches the interface to French, species names included', async ({ page }) => {
  const api = new FakeApi({ signedIn: true });
  api.addObservation(12);
  await api.install(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: /Language/ }).click();
  await page.getByRole('option', { name: 'Français' }).click();
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
  expect(api.user?.locale).toBe('fr');
  await navigate(page, 'Mon dex');
  // No French name for this species: its scientific name, in italics.
  await expect(page.locator('.species-card i', { hasText: 'Dryobates minor' })).toBeVisible();
});
