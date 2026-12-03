// SPDX-License-Identifier: AGPL-3.0-only
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { instance, user } from '../test/fixtures.ts';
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
  it('opens the profile menu, with administration not available yet', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', { body: user });
    renderPage(<Shell user={user} />);
    await userEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText(user.email)).toBeTruthy();
    const admin = within(menu).getByRole('menuitem', { name: /Administration/ });
    expect(admin.getAttribute('aria-disabled')).toBe('true');
    expect(admin.textContent).toContain('Coming soon');
    expect(within(menu).getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
  });

  it('offers to check off by name, photos and camera not available yet', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', { body: user });
    renderPage(<Shell user={user} />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Add an observation' });
    expect(
      within(dialog)
        .getByRole('link', { name: /Check off by name/ })
        .getAttribute('href'),
    ).toBe('/search');
    const photos = within(dialog).getByText('Choose photos').closest('[aria-disabled]');
    expect(photos?.getAttribute('aria-disabled')).toBe('true');
    expect(photos?.textContent).toContain('Coming soon');
    expect(within(dialog).getByText('Take a photo').closest('[aria-disabled]')).toBeTruthy();
  });
});
