// SPDX-License-Identifier: AGPL-3.0-only
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { admin, instance, user } from '../test/fixtures.ts';
import { renderPage } from '../test/render.tsx';
import { fakeApi } from '../test/server.ts';
import { initials } from './ProfileMenu.tsx';
import { Shell } from './Shell.tsx';

describe('initials', () => {
  it('uses the parts of the email name', () => {
    expect(initials('ada.lovelace@example.org')).toBe('AL');
    expect(initials('grace@example.org')).toBe('GR');
    expect(initials('@example.org')).toBe('?');
  });
});

describe('Shell', () => {
  it('opens the profile menu, without administration for a user', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', { body: user });
    renderPage(<Shell user={user} />);
    await userEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText(user.email)).toBeTruthy();
    expect(within(menu).queryByRole('menuitem', { name: /Administration/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
  });

  it('leads administrators to the administration', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', { body: admin });
    renderPage(<Shell user={admin} />, { routes: { '/admin': <p>Administration page</p> } });
    await userEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Administration/ }));
    expect(await screen.findByText('Administration page')).toBeTruthy();
  });

  it('offers to check off by name, photos not available yet', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', { body: user });
    renderPage(<Shell user={user} />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Check off' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Check off a species' });
    expect(
      within(dialog)
        .getByRole('link', { name: /Search by name/ })
        .getAttribute('href'),
    ).toBe('/search');
    const photos = within(dialog).getByText('Choose photos').closest('[aria-disabled]');
    expect(photos?.getAttribute('aria-disabled')).toBe('true');
    expect(photos?.textContent).toContain('Coming soon');
    // The camera belongs to the mobile app.
    expect(within(dialog).queryByText('Take a photo')).toBeNull();
  });

  it('shows the size of the dex and the server in the profile menu', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', { body: { entries: [], total: 142 } });
    renderPage(<Shell user={user} />);
    await userEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    const menu = await screen.findByRole('menu');
    expect(await within(menu).findByText(`142 species · ${location.host}`)).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Export my data' })).toBeTruthy();
  });
});
