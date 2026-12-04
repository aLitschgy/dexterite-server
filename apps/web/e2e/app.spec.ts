// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import { FakeApi } from './fake-api.ts';
import { expectedTheme, isMobile, navigate } from './helpers.ts';

test('signs up with an invitation link, checks off a species and finds it in the dex, on the species page and the map', async ({
  page,
}) => {
  const api = new FakeApi();
  const invitation = api.addInvitation({ maxUses: 1 });
  await api.install(page);
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 48.85, longitude: 2.35 });

  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByText('No account? Ask an administrator for an invitation link.'),
  ).toBeVisible();
  await page.goto(`/invite/${invitation.token}`);
  await expect(page.getByText(/^You are invited to localhost/)).toBeVisible();
  await page.getByLabel('Email').fill('ada.lovelace@example.org');
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Your dex is empty' })).toBeVisible();
  await navigate(page, 'search');
  await page.getByRole('searchbox').fill('wood');
  await page.getByRole('button', { name: 'Check off Great Spotted Woodpecker' }).click();
  const dialog = page.getByRole('dialog', { name: 'Check off Great Spotted Woodpecker' });
  await dialog.getByRole('button', { name: 'Use my position' }).click();
  // The place name comes from the reverse geocoder of the instance.
  await expect(dialog.getByText(/Bois de Vincennes, Paris/)).toBeVisible();
  await dialog.getByRole('radio', { name: '10 m' }).click();
  await dialog.getByRole('button', { name: 'Add to my dex' }).click();
  await expect(page.getByText('Great Spotted Woodpecker is in your dex.')).toBeVisible();
  await expect(page.getByText('In your dex', { exact: true })).toBeVisible();
  expect(api.observations[0]?.location).toEqual({ latitude: 48.85, longitude: 2.35 });
  expect(api.observations[0]?.locationPrecision).toBe(10);

  await navigate(page, 'dex');
  await expect(page.locator('.dex-hero__count')).toHaveText('1');
  await page.getByRole('link', { name: /Great Spotted Woodpecker/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Great Spotted Woodpecker', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('wikidata · CC0-1.0')).toBeVisible();
  await page.getByRole('button', { name: /Bois de Vincennes, Paris · ±10 m/ }).click();
  await expect(page.getByText('Checked off by hand')).toBeVisible();
  await page.keyboard.press('Escape');

  await navigate(page, 'map');
  await expect(page.getByText('1 observation on the map')).toBeAttached();
  await expect(page.getByRole('region', { name: 'My map' }).first()).toBeVisible();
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
  await page.getByRole('button', { name: 'Check off' }).filter({ visible: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Check off a species' });
  const photos = sheet.locator('[aria-disabled="true"]', { hasText: 'Choose photos' });
  await expect(photos).toContainText('Coming soon');
  await expect(sheet.getByText('Take a photo')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Profile menu' }).click();
  await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
  // Administration is for administrators only.
  await expect(page.getByRole('menuitem', { name: /Administration/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/settings');
  // The web app always uses the server it is served from: it offers no way to change it.
  await expect(page.getByText(/Dextérité 1\.0\.0 · Connected/)).toBeVisible();
  await expect(page.getByText('Change server')).toHaveCount(0);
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
  await navigate(page, 'dex');
  // No French name for this species: its scientific name, in italics.
  await expect(page.locator('.species-card i', { hasText: 'Dryobates minor' })).toBeVisible();
});

test('sets up a new server: the first account is the administrator', async ({ page }) => {
  const api = new FakeApi({ setupRequired: true });
  await api.install(page);
  await page.goto('/login');
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole('heading', { name: 'Set up your server' })).toBeVisible();
  await page.getByLabel('Email').fill('admin@example.org');
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create administrator account' }).click();

  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
  await expect(page.getByRole('cell', { name: /^admin@example\.org/ })).toBeVisible();
  expect(api.user?.role).toBe('admin');
  await page.goto('/setup');
  await expect(page).not.toHaveURL(/\/setup$/);
});

test('creates an invitation link, copies it and revokes it', async ({ page }) => {
  const api = new FakeApi({ signedIn: true, role: 'admin' });
  api.addInvitation({ note: 'Old link', maxUses: 1, useCount: 1 });
  await api.install(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('menuitem', { name: /Administration/ }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page
    .getByRole('link', { name: /^Users/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.getByText('No active invitation link')).toBeVisible();

  // Actions on accounts are designed, not available yet.
  await page.getByRole('button', { name: 'Actions for ada.lovelace@example.org' }).click();
  await expect(page.getByRole('menuitem', { name: /Make administrator/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Create invitation link' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create an invitation link' });
  await dialog.getByRole('button', { name: /Increase/ }).click();
  await dialog.getByRole('radio', { name: '30 days' }).click();
  await dialog.getByLabel(/^Note/).fill('Birding club');
  await dialog.getByRole('button', { name: 'Create link' }).click();

  const ready = page.getByRole('dialog', { name: 'Invitation link ready' });
  await expect(ready.getByText('11 sign-ups')).toBeVisible();
  const url = await ready.getByLabel('Invitation link').inputValue();
  expect(url).toMatch(/\/invite\/tok1/);
  await ready.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await ready.getByRole('button', { name: 'Done' }).click();

  const row = page.getByRole('row', { name: /Birding club/ });
  await expect(row).toContainText('0 / 11 uses');
  await row.getByRole('button', { name: 'Revoke link' }).click();
  await page
    .getByRole('dialog', { name: 'Revoke this invitation link?' })
    .getByRole('button', { name: 'Revoke link' })
    .click();
  await expect(page.getByText('Link revoked')).toBeVisible();
  await expect(page.getByText('No active invitation link')).toBeVisible();
  await page.getByRole('radio', { name: 'All' }).last().click();
  await expect(page.getByRole('row', { name: /Birding club/ })).toContainText('Revoked');
  await expect(page.getByRole('row', { name: /Old link/ })).toContainText('Used up');
});

test('says when an invitation link no longer works', async ({ page }) => {
  const api = new FakeApi();
  const revoked = api.addInvitation({ revokedAt: new Date().toISOString() });
  await api.install(page);
  await page.goto(`/invite/${revoked.token}`);
  await expect(
    page.getByRole('heading', { name: 'This invitation link no longer works' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('shows the overview and the version, and saves the instance settings', async ({ page }) => {
  const api = new FakeApi({ signedIn: true, role: 'admin' });
  await api.install(page);
  await page.goto('/admin');
  await expect(page.getByText('Dextérité 1.0.0').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('41,233').first()).toBeVisible();

  await page.goto('/admin/reference');
  const check = page.getByRole('button', { name: 'Check for updates' });
  await check.click();
  await expect(page.getByRole('tooltip')).toContainText('Updating will download');
  await expect(page.getByText('+214 taxa · 37 updated · 2 kept inactive')).toBeVisible();

  await page.goto('/admin/instance');
  const geocoder = page.getByLabel('Reverse geocoder');
  await expect(geocoder).toHaveValue('https://photon.example.org');
  await page.getByLabel('Name', { exact: true }).fill('Club nature');
  await page.getByRole('radio', { name: 'Français' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  expect(api.settings).toMatchObject({ name: 'Club nature', defaultLanguage: 'fr' });
});

test('shows the credits without a session', async ({ page }) => {
  await new FakeApi().install(page);
  await page.goto('/login');
  await page.getByRole('link', { name: 'Credits' }).click();
  await expect(page).toHaveURL(/\/credits$/);
  await expect(page.getByText('GBIF Backbone Taxonomy')).toBeVisible();
});
