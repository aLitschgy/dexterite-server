// SPDX-License-Identifier: AGPL-3.0-only
import type { AdminOverview, AdminReference, InstanceSettings } from '@dexterite/domain';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { admin, instance } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi } from '../../test/server.ts';
import { AdminInstancePage, settingsPatch } from './AdminInstancePage.tsx';
import { AdminOverviewPage } from './AdminOverviewPage.tsx';
import { AdminReferencePage, ReferenceUpdate } from './AdminReferencePage.tsx';

const release = {
  version: '2026-12-03',
  formatVersion: 1,
  importedAt: '2026-12-03T10:00:00Z',
  changes: { inserted: 214, updated: 37, deactivated: 2, deleted: 0 },
};

const settings: InstanceSettings = {
  name: 'Les naturalistes du Val',
  contactEmail: null,
  sessionDays: 30,
  defaultLanguage: 'en',
  geocoderUrl: null,
  locked: { sessionDays: false, geocoderUrl: false },
};

const overview: AdminOverview = {
  users: { total: 24, newThisMonth: 2 },
  activeUsers: 18,
  observations: { total: 3180, thisMonth: 412 },
  invitations: { active: 2, joinedLast30Days: 4 },
  reference: { release, species: 41233, commonNames: 128540, datasets: 3 },
  version: { app: '1.0.0', api: 'v1', database: '0004_instance_settings', referenceFormat: 1 },
  recentUsers: [
    {
      id: admin.id,
      email: admin.email,
      role: 'admin',
      createdAt: admin.createdAt,
      speciesCount: 142,
      lastSeenAt: null,
    },
  ],
};

function api() {
  return fakeApi()
    .on('GET /instance', { body: instance })
    .on('GET /account', { body: admin })
    .on('GET /admin/instance', { body: settings });
}

describe('AdminOverviewPage', () => {
  it('shows the figures, the reference data and the versions', async () => {
    api().on('GET /admin/overview', { body: overview });
    renderPage(<AdminOverviewPage />);
    expect(await screen.findByText('3,180')).toBeTruthy();
    expect(screen.getByText('+2 this month')).toBeTruthy();
    expect(
      screen.getByText(
        '4 people joined with a link in the last 30 days. Nobody can sign up without one.',
      ),
    ).toBeTruthy();
    // The version of the app, of the API, of the database schema and of the bundle format.
    expect(screen.getByText('1.0.0')).toBeTruthy();
    expect(screen.getByText('0004')).toBeTruthy();
    expect(screen.getByText('Dextérité 1.0.0')).toBeTruthy();
    expect(screen.getByText(admin.email)).toBeTruthy();
  });
});

describe('AdminReferencePage', () => {
  it('shows the release, its history, and the update as coming soon', async () => {
    const reference: AdminReference = {
      current: release,
      counts: {
        species: 41233,
        taxa: 52118,
        commonNames: 128540,
        languages: 14,
        inactiveObserved: 2,
      },
      history: [
        release,
        { ...release, version: '2026-06-02', importedAt: '2026-06-03T10:00:00Z', changes: null },
      ],
      updateAvailable: false,
    };
    const server = api()
      .on('GET /admin/reference', { body: reference })
      .on('GET /credits', { body: { release, datasets: [] } });
    renderPage(<AdminReferencePage />);
    expect(await screen.findByText('52,118')).toBeTruthy();
    expect(screen.getByText('+214 taxa · 37 updated · 2 kept inactive')).toBeTruthy();
    expect(screen.getByText('First import')).toBeTruthy();
    const check = screen.getByRole('button', { name: 'Check for updates' });
    // The tooltip says what an update does, for screen readers too.
    expect(check.getAttribute('aria-describedby')).toBe('update-soon-hint');
    expect(document.getElementById('update-soon-hint')?.textContent).toMatch(
      /^Coming soon\. Updating will download/,
    );
    await userEvent.click(check);
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/Updating will download/);
    expect(server.calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('shows a spinner until the update is done', () => {
    renderPage(<ReferenceUpdate available updating="2027-03-01" />);
    const status = screen.getByText('Updating to 2027-03-01…').closest('[role="status"]');
    expect(status).toBeTruthy();
    expect(status?.querySelector('.spinner')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Check for updates' })).toBeNull();
  });
});

describe('AdminInstancePage', () => {
  it('sends only what changed', async () => {
    const server = api().on('PATCH /admin/instance', (call) => ({
      body: { ...settings, ...(call.body as object) },
    }));
    renderPage(<AdminInstancePage />);
    const geocoder = await screen.findByLabelText('Reverse geocoder');
    await userEvent.type(geocoder, 'https://photon.example.org');
    await userEvent.click(screen.getByRole('radio', { name: '90 days' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(server.calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      sessionDays: 90,
      geocoderUrl: 'https://photon.example.org',
    });
  });

  it('shows the settings fixed by the environment as read-only', async () => {
    api().on('GET /admin/instance', {
      body: {
        ...settings,
        sessionDays: 7,
        geocoderUrl: 'https://geo.example.org',
        locked: { sessionDays: true, geocoderUrl: true },
      },
    });
    renderPage(<AdminInstancePage />);
    const geocoder = await screen.findByLabelText('Reverse geocoder');
    expect(geocoder.hasAttribute('readonly')).toBe(true);
    expect(screen.getByText('Set by DEXTERITE_GEOCODER_URL on the server.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: '7 days' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('settingsPatch', () => {
  it('leaves out locked settings', () => {
    const locked = { ...settings, locked: { sessionDays: true, geocoderUrl: true } };
    expect(
      settingsPatch(locked, {
        name: 'Les naturalistes du Val',
        contactEmail: ' admin@example.org ',
        sessionDays: 90,
        defaultLanguage: 'en',
        geocoderUrl: 'https://x.example.org',
      }),
    ).toEqual({ contactEmail: 'admin@example.org' });
  });
});
