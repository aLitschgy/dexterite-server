// SPDX-License-Identifier: AGPL-3.0-only
import type { AdminUser, Invitation } from '@dexterite/domain';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { admin, instance } from '../../test/fixtures.ts';
import { renderPage } from '../../test/render.tsx';
import { fakeApi, type FakeApi } from '../../test/server.ts';
import { AdminUsersPage } from './AdminUsersPage.tsx';

const NOW = new Date('2026-12-03T21:30:00Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

const users: AdminUser[] = [
  {
    id: '01a23dbf-55ff-70a2-a53d-0564502db2f0',
    email: 'lea@example.org',
    role: 'user',
    createdAt: at(-2),
    speciesCount: 3,
    lastSeenAt: at(-2),
  },
  {
    id: '01a23dbf-55ff-70a2-a53d-0564502db2ef',
    email: admin.email,
    role: 'admin',
    createdAt: at(-270),
    speciesCount: 142,
    lastSeenAt: NOW.toISOString(),
  },
];

function invitation(values: Partial<Invitation>): Invitation {
  return {
    id: '01a23dbf-55ff-70a2-a53d-0564502db300',
    token: 'k7Q2mV9cR4tLx8PzA1nB3wxP',
    note: 'Birding club',
    maxUses: 10,
    useCount: 3,
    expiresAt: at(5),
    revokedAt: null,
    createdAt: at(-2),
    createdBy: admin.email,
    status: 'active',
    ...values,
  };
}

function setUp(invitations: Invitation[] = [invitation({})]): FakeApi {
  return fakeApi()
    .on('GET /instance', { body: instance })
    .on('GET /account', { body: admin })
    .on('GET /admin/users', { body: { items: users, total: 2 } })
    .on('GET /admin/invitations', ({ query }) => ({
      body:
        query.get('status') === 'active'
          ? invitations.filter((i) => i.status === 'active')
          : invitations,
    }));
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('AdminUsersPage', () => {
  it('lists the accounts, with their actions not available yet', async () => {
    setUp();
    renderPage(<AdminUsersPage />);
    expect(await screen.findByText('2 accounts · sign-up by invitation only')).toBeTruthy();
    const row = screen.getByRole('row', { name: /lea@example\.org/ });
    expect(within(row).getByText('2 days ago')).toBeTruthy();
    expect(within(row).getByText('User')).toBeTruthy();
    expect(screen.getAllByRole('row', { name: /grace\.hopper/ })[0]?.textContent).toContain('142');
    expect(screen.getByRole('radio', { name: /Disabled/ }).hasAttribute('disabled')).toBe(true);

    await userEvent.click(within(row).getByRole('button', { name: /Actions for lea/ }));
    const menu = await screen.findByRole('menu');
    for (const item of within(menu).getAllByRole('menuitem')) {
      expect(item.getAttribute('aria-disabled')).toBe('true');
      expect(item.textContent).toContain('Coming soon');
    }
  });

  it('filters the accounts by role', async () => {
    const api = setUp();
    renderPage(<AdminUsersPage />);
    await userEvent.click(await screen.findByRole('radio', { name: 'Admins' }));
    await waitFor(() => {
      expect(
        api.calls.some((c) => c.path === '/admin/users' && c.query.get('role') === 'admin'),
      ).toBe(true);
    });
  });

  it('lists the invitation links that still work, then all of them', async () => {
    setUp([
      invitation({}),
      invitation({
        id: '01a23dbf-55ff-70a2-a53d-0564502db301',
        token: 'Hd3sQ9xZ2bN4mL7kP1rT6v7K',
        note: 'Test link',
        status: 'revoked',
        revokedAt: at(-1),
      }),
    ]);
    renderPage(<AdminUsersPage />);
    const row = await screen.findByRole('row', { name: /Birding club/ });
    expect(row.textContent).toContain('localhost:3000/invite/k7Q2…wxP');
    expect(row.textContent).toContain('3 / 10 uses');
    expect(row.textContent).toContain('in 5 days');
    expect(screen.getByText('1 active · nobody can sign up without a valid link')).toBeTruthy();
    expect(screen.queryByRole('row', { name: /Test link/ })).toBeNull();

    await userEvent.click(screen.getAllByRole('radio', { name: 'All' })[1] as HTMLElement);
    const revoked = await screen.findByRole('row', { name: /Test link/ });
    expect(revoked.textContent).toContain('Revoked');
    expect(within(revoked).queryByRole('button', { name: 'Copy' })).toBeNull();
    expect(within(revoked).queryByRole('button', { name: 'Revoke link' })).toBeNull();
  });

  it('creates a link for a number of people and a validity, then shows it to copy', async () => {
    const created = invitation({ maxUses: 11, useCount: 0, expiresAt: at(30), note: 'Club' });
    const api = setUp([]).on('POST /admin/invitations', { status: 201, body: created });
    renderPage(<AdminUsersPage />);
    expect(await screen.findByText('No active invitation link')).toBeTruthy();
    const [create] = screen.getAllByRole('button', { name: 'Create invitation link' });
    await userEvent.click(create as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Create an invitation link' });
    await userEvent.click(within(dialog).getByRole('button', { name: /Increase/ }));
    await userEvent.click(within(dialog).getByRole('radio', { name: '30 days' }));
    expect(within(dialog).getByText(/^Expires on Jan 2, 2027/)).toBeTruthy();
    await userEvent.type(within(dialog).getByLabelText(/^Note/), ' Club ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create link' }));

    const ready = await screen.findByRole('dialog', { name: 'Invitation link ready' });
    expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
      maxUses: 11,
      expiresAt: at(30),
      note: 'Club',
    });
    expect(within(ready).getByLabelText<HTMLInputElement>('Invitation link').value).toBe(
      'http://localhost:3000/invite/k7Q2mV9cR4tLx8PzA1nB3wxP',
    );
    expect(within(ready).getByText('11 sign-ups')).toBeTruthy();
    expect(within(ready).getByText('Note: Club')).toBeTruthy();
  });

  it('asks before revoking a link', async () => {
    const api = setUp().on('POST /admin/invitations/01a23dbf-55ff-70a2-a53d-0564502db300/revoke', {
      body: invitation({ status: 'revoked', revokedAt: NOW.toISOString() }),
    });
    renderPage(<AdminUsersPage />);
    const row = await screen.findByRole('row', { name: /Birding club/ });
    await userEvent.click(within(row).getByRole('button', { name: 'Revoke link' }));
    const dialog = await screen.findByRole('dialog', { name: 'Revoke this invitation link?' });
    expect(api.calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke link' }));
    expect(await screen.findByText('Link revoked')).toBeTruthy();
    expect(api.calls.some((c) => c.path.endsWith('/revoke'))).toBe(true);
  });
});
