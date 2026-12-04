// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { instance, user } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi } from '../../test/server.ts';
import { AuthPage } from './AuthPage.tsx';

const unauthenticated = { status: 401, body: { error: 'unauthenticated', message: 'No session' } };

describe('AuthPage', () => {
  it('logs in and goes to the dex', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('POST /auth/login', { body: user });
    renderPage(<AuthPage mode="login" />, {
      path: '/login',
      pattern: '/login',
      routes: { '/': <p>Dex page</p> },
    });

    await userEvent.type(screen.getByLabelText('Email'), 'ada.lovelace@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Dex page')).toBeTruthy();
    expect(api.calls.find((call) => call.path === '/auth/login')?.body).toEqual({
      email: 'ada.lovelace@example.org',
      password: 'correct horse battery',
    });
  });

  it('shows wrong credentials', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('POST /auth/login', {
        status: 401,
        body: { error: 'invalidCredentials', message: 'Invalid email or password' },
      });
    renderPage(<AuthPage mode="login" />, { path: '/login', pattern: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.');
  });

  it('checks the password length before signing up', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated);
    renderPage(<AuthPage mode="signup" />, { path: '/signup', pattern: '/signup' });
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('The password needs at least 10 characters.')).toBeTruthy();
    expect(api.calls.some((call) => call.path === '/auth/signup')).toBe(false);
  });

  it('says when the server does not accept new accounts', async () => {
    fakeApi()
      .on('GET /instance', { body: { ...instance, signup: 'closed' } })
      .on('GET /account', unauthenticated);
    renderPage(<AuthPage mode="signup" />, { path: '/signup', pattern: '/signup' });
    expect(await screen.findByText('This server does not accept new accounts.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
  });

  it('shows the server, and changing it as not available yet', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', unauthenticated);
    renderPage(<AuthPage mode="login" />, { path: '/login', pattern: '/login' });
    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeTruthy();
    });
    const change = screen.getByText('Change server').closest('[aria-disabled]');
    expect(change?.getAttribute('aria-disabled')).toBe('true');
    expect(change?.textContent).toContain('Coming soon');
  });
});
