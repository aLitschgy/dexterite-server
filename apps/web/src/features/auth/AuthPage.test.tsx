// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { admin, instance, user } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi } from '../../test/server.ts';
import { AppRoutes } from '../../app/App.tsx';
import { InvitePage, LoginPage } from './AuthPage.tsx';

const unauthenticated = { status: 401, body: { error: 'unauthenticated', message: 'No session' } };

describe('AuthPage', () => {
  it('logs in and goes to the dex', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('POST /auth/login', { body: user });
    renderPage(<LoginPage />, {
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
    renderPage(<LoginPage />, { path: '/login', pattern: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.');
  });

  it('says that accounts come from an invitation link', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', unauthenticated);
    renderPage(<LoginPage />, { path: '/login', pattern: '/login' });
    expect(
      await screen.findByText('No account? Ask an administrator for an invitation link.'),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Create/ })).toBeNull();
  });

  it('shows the server, without offering to change it', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', unauthenticated);
    renderPage(<LoginPage />, { path: '/login', pattern: '/login' });
    await waitFor(() => {
      expect(screen.getByText(`Les naturalistes du Val · ${location.host}`)).toBeTruthy();
    });
    expect(screen.queryByText('Change server')).toBeNull();
  });

  it('switches the language before logging in', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', unauthenticated);
    renderPage(<LoginPage />, { path: '/login', pattern: '/login' });
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Français' }));
    expect(await screen.findByRole('heading', { name: 'Bon retour' })).toBeTruthy();
    expect(localStorage.getItem('dexterite.language')).toBe('fr');
    localStorage.removeItem('dexterite.language');
  });
});

describe('SetupPage', () => {
  it('opens on a new instance, creates the administrator and goes to the users page', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: { ...instance, setupRequired: true } })
      .on('GET /account', unauthenticated)
      .on('POST /setup', { status: 201, body: admin })
      .on('GET /admin/users', { body: { items: [], total: 0 } })
      .on('GET /admin/invitations', { body: [] });
    renderPage(<AppRoutes />, { path: '/search' });
    expect(await screen.findByRole('heading', { name: 'Set up your server' })).toBeTruthy();
    expect(screen.getByText(/do not expose a server to the internet/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Email'), 'grace.hopper@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create administrator account' }));
    expect(await screen.findByRole('heading', { name: 'Users', level: 1 })).toBeTruthy();
    expect(api.calls.find((call) => call.path === '/setup')?.body).toEqual({
      email: 'grace.hopper@example.org',
      password: 'correct horse battery',
    });
  });

  it('is closed once the instance has an account', async () => {
    fakeApi().on('GET /instance', { body: instance }).on('GET /account', unauthenticated);
    renderPage(<AppRoutes />, { path: '/setup' });
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  });
});

describe('InvitePage', () => {
  const route = { path: '/invite/k7Q2mV9cR4tLx8PzA1nB3wxP', pattern: '/invite/:token' };

  it('signs up with the token of the link', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('GET /invitations/k7Q2mV9cR4tLx8PzA1nB3wxP', {
        body: { expiresAt: '2026-12-10T21:30:00Z' },
      })
      .on('POST /auth/signup', { status: 201, body: user });
    renderPage(<InvitePage />, { ...route, routes: { '/': <p>Dex page</p> } });
    expect(await screen.findByText('Link valid until Dec 10, 2026')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Email'), 'ada.lovelace@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Dex page')).toBeTruthy();
    expect(api.calls.find((call) => call.path === '/auth/signup')?.body).toEqual({
      email: 'ada.lovelace@example.org',
      password: 'correct horse battery',
      invitation: 'k7Q2mV9cR4tLx8PzA1nB3wxP',
    });
  });

  it('checks the password length before signing up', async () => {
    const api = fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('GET /invitations/k7Q2mV9cR4tLx8PzA1nB3wxP', {
        body: { expiresAt: '2026-12-10T21:30:00Z' },
      });
    renderPage(<InvitePage />, route);
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('The password needs at least 10 characters.')).toBeTruthy();
    expect(api.calls.some((call) => call.path === '/auth/signup')).toBe(false);
  });

  it('says when the link no longer works', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('GET /invitations/k7Q2mV9cR4tLx8PzA1nB3wxP', {
        status: 404,
        body: { error: 'invitationInvalid', message: 'No longer works' },
      });
    renderPage(<InvitePage />, route);
    expect(
      await screen.findByRole('heading', { name: 'This invitation link no longer works' }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  it('says so too when the link stops working before the form is sent', async () => {
    fakeApi()
      .on('GET /instance', { body: instance })
      .on('GET /account', unauthenticated)
      .on('GET /invitations/k7Q2mV9cR4tLx8PzA1nB3wxP', {
        body: { expiresAt: '2026-12-10T21:30:00Z' },
      })
      .on('POST /auth/signup', {
        status: 403,
        body: { error: 'invitationInvalid', message: 'No longer works' },
      });
    renderPage(<InvitePage />, route);
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(
      await screen.findByRole('heading', { name: 'This invitation link no longer works' }),
    ).toBeTruthy();
  });
});
