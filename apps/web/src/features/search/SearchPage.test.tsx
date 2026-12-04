// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { entry, fox, greatSpotted, instance, user } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi } from '../../test/server.ts';
import { precisionFor } from './CheckOffSheet.tsx';
import { SearchPage } from './SearchPage.tsx';

function api() {
  return fakeApi()
    .on('GET /instance', { body: instance })
    .on('GET /account', { body: user })
    .on('GET /dex', { body: { entries: [entry(fox)], total: 1 } })
    .on('GET /taxa/search', {
      body: [
        { taxon: greatSpotted, matchedName: 'Great Spotted Woodpecker' },
        { taxon: fox, matchedName: 'Renard roux' },
      ],
    });
}

describe('SearchPage', () => {
  it('waits for two characters', async () => {
    const server = api();
    renderPage(<SearchPage />, { path: '/search' });
    await userEvent.type(screen.getByRole('searchbox'), 'p');
    expect(screen.getByText('Type at least 2 characters.')).toBeTruthy();
    expect(server.calls.some((call) => call.path === '/taxa/search')).toBe(false);
  });

  it('lists results, marks the species already seen and checks one off', async () => {
    const server = api().on('POST /observations', (call) => ({
      status: 201,
      body: { id: 'x', taxon: greatSpotted, ...(call.body as object) },
    }));
    renderPage(<SearchPage />, { path: '/search?q=wood' });

    expect(await screen.findByText('Great Spotted Woodpecker')).toBeTruthy();
    expect(screen.getByText('Matched “Renard roux”')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('In your dex')).toBeTruthy();
    });

    expect(screen.getByText('2 results · English names and scientific names')).toBeTruthy();
    // Already in the dex: nothing to press.
    expect(screen.queryByRole('button', { name: 'Check off Red Fox' })).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Check off Great Spotted Woodpecker' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Check off Great Spotted Woodpecker',
    });
    await userEvent.type(within(dialog).getByLabelText('Notes'), '  Drumming on an oak ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to my dex' }));

    expect(await screen.findByText('Great Spotted Woodpecker is in your dex.')).toBeTruthy();
    const body = server.calls.find((call) => call.method === 'POST')?.body as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({ taxonId: greatSpotted.id, notes: 'Drumming on an oak' });
    expect(body).not.toHaveProperty('location');
    expect(Date.parse(body.observedAt as string)).toBeLessThanOrEqual(Date.now());
  });

  it('shows the date errors of the server', async () => {
    api().on('POST /observations', {
      status: 400,
      body: {
        error: 'validation',
        message: 'x',
        issues: [{ path: '/observedAt', code: 'inFuture' }],
      },
    });
    renderPage(<SearchPage />, { path: '/search?q=wood' });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Check off Great Spotted Woodpecker' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to my dex' }));
    expect(await within(dialog).findByText('The date cannot be in the future.')).toBeTruthy();
  });
});

describe('CheckOffSheet', () => {
  it('sends the position of the browser with the chosen precision, and shows the place', async () => {
    const server = api()
      .on('GET /places/reverse', { body: { name: 'Bois de Vincennes, Paris' } })
      .on('POST /observations', (call) => ({
        status: 201,
        body: { id: 'x', taxon: greatSpotted, ...(call.body as object) },
      }));
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: { latitude: 48.83, longitude: 2.43, accuracy: 40 },
          } as GeolocationPosition);
        },
      },
    });
    renderPage(<SearchPage />, { path: '/search?q=wood' });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Check off Great Spotted Woodpecker' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Use my position' }));
    // 40 m of accuracy: the 100 m choice.
    expect(within(dialog).getByRole('radio', { name: '100 m' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(await within(dialog).findByText(/Bois de Vincennes, Paris/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('radio', { name: '1 km' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to my dex' }));
    await screen.findByText('Great Spotted Woodpecker is in your dex.');
    expect(server.calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      location: { latitude: 48.83, longitude: 2.43 },
      locationPrecision: 1000,
    });
  });
});

describe('precisionFor', () => {
  it('takes the smallest choice that covers the accuracy', () => {
    expect(precisionFor(4)).toBe(10);
    expect(precisionFor(10)).toBe(10);
    expect(precisionFor(65)).toBe(100);
    expect(precisionFor(5000)).toBe(1000);
  });
});
