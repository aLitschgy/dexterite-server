// SPDX-License-Identifier: AGPL-3.0-only
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { dex, entry, fox, greatSpotted, instance, user } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi } from '../../test/server.ts';
import { countByGroup, DexPage } from './DexPage.tsx';

describe('countByGroup', () => {
  it('counts species per group, in the order of the groups', () => {
    expect(countByGroup([entry(fox), entry(greatSpotted), entry(greatSpotted)])).toEqual([
      ['birds', 2],
      ['mammals', 1],
    ]);
  });
});

describe('DexPage', () => {
  it('shows a skeleton, then the species', async () => {
    let release: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', async () => {
        await answered;
        return { body: dex };
      });
    renderPage(<DexPage />);
    expect(await screen.findByTestId('skeleton')).toBeTruthy();
    release();

    expect(await screen.findByText('Great Spotted Woodpecker')).toBeTruthy();
    expect(screen.queryByTestId('skeleton')).toBeNull();
    expect(screen.getByText('3')).toBeTruthy();
    // No common name in the UI language: the scientific name, never another language.
    expect(screen.getByText('Dryobates minor').tagName).toBe('I');
  });

  it('filters by group, with only the groups seen', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', { body: dex });
    renderPage(<DexPage />);
    const filter = await screen.findByRole('radiogroup', { name: 'Filter by group' });
    expect(
      within(filter)
        .getAllByRole('radio')
        .map((b) => b.textContent),
    ).toEqual(['All', 'Birds', 'Mammals']);
    await userEvent.click(within(filter).getByRole('radio', { name: 'Mammals' }));
    expect(screen.getByText('Red Fox')).toBeTruthy();
    expect(screen.queryByText('Great Spotted Woodpecker')).toBeNull();
  });

  it('asks for the period', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', { body: dex });
    renderPage(<DexPage />);
    await screen.findByText('Red Fox');
    await userEvent.click(screen.getByRole('radio', { name: 'This year' }));
    const last = api.calls.filter((call) => call.path === '/dex').at(-1);
    expect(last?.query.get('from')).toMatch(/^\d{4}-01-01$/);
    expect(last?.query.get('lang')).toBe('en');
  });

  it('invites to search when the dex is empty', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', { body: { entries: [], total: 0 } });
    renderPage(<DexPage />);
    expect(await screen.findByText('Your dex is empty')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Search' }).getAttribute('href')).toBe('/search');
  });

  it('shows photo identification as coming soon', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', { body: user })
      .on('GET /dex', { body: dex });
    renderPage(<DexPage />);
    const banner = (await screen.findByText(/Photo identification is coming soon/)).closest(
      '[aria-disabled]',
    );
    expect(banner?.getAttribute('aria-disabled')).toBe('true');
  });
});
