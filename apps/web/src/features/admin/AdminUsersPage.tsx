// SPDX-License-Identifier: AGPL-3.0-only
// Administration of the accounts, and of the invitation links that are the only way to sign up.
import type { AdminUser, Invitation, Role } from '@dexterite/domain';
import {
  Ban,
  Clock,
  Copy,
  EyeOff,
  Link2,
  Lock,
  MoreHorizontal,
  Search,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Input,
  Label,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  SearchField,
  Separator,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { useAdminUsers, useInvitations } from '../../api/hooks.ts';
import { initials } from '../../app/ProfileMenu.tsx';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber, formatRelative } from '../../lib/format.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { SoonBadge } from '../../ui/Soon.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { useDebounced } from '../search/useDebounced.ts';
import {
  NewInvitationSheet,
  RevokeInvitationSheet,
  useCopyInvitation,
} from './InvitationSheets.tsx';

const PAGE = 20;

function TableSkeleton({ rows }: { rows: number }) {
  return (
    <SkeletonRegion className="admin-table admin-table--skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="admin-table__skeleton-row">
          <Bone width={36} height={36} radius="var(--radius-pill)" />
          <span className="admin-table__skeleton-text">
            <Bone width="40%" height={14} />
            <Bone width="25%" height={10} />
          </span>
          <Bone width={56} height={14} />
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** Actions on an account: designed, not available yet. */
function UserActions({ user }: { user: AdminUser }) {
  const { t } = useTranslation();
  const items = [
    { id: 'admin', icon: Shield, label: t('admin.users.actions.makeAdmin') },
    { id: 'password', icon: Lock, label: t('admin.users.actions.resetPassword') },
    { id: 'disable', icon: EyeOff, label: t('admin.users.actions.disable') },
  ];
  return (
    <MenuTrigger>
      <IconButton
        icon={MoreHorizontal}
        label={t('admin.users.actions.label', { email: user.email })}
      />
      <Popover className="menu-popover" placement="bottom end" offset={6}>
        <Menu
          className="menu"
          aria-label={t('admin.users.actions.label', { email: user.email })}
          disabledKeys={['admin', 'password', 'disable', 'delete']}
        >
          {items.map(({ id, icon: Icon, label }) => (
            <MenuItem key={id} id={id} className="menu__item" textValue={label}>
              <Icon aria-hidden size={18} />
              {label}
              <SoonBadge />
            </MenuItem>
          ))}
          <Separator className="menu__separator" />
          <MenuItem
            id="delete"
            className="menu__item menu__item--danger"
            textValue={t('admin.users.actions.delete')}
          >
            <Trash2 aria-hidden size={18} />
            {t('admin.users.actions.delete')}
            <SoonBadge />
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function UsersSection({ onInvite }: { onInvite: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const [role, setRole] = useState<Role | 'all'>('all');
  const [offset, setOffset] = useState(0);
  const users = useAdminUsers({
    limit: PAGE,
    offset,
    ...(q === '' ? {} : { q }),
    ...(role === 'all' ? {} : { role }),
  });
  const total = users.data?.total ?? 0;

  return (
    <section className="admin-section" aria-labelledby="admin-users-title">
      <div className="admin-header">
        <div>
          <h1 id="admin-users-title">{t('admin.users.title')}</h1>
          <p className="muted">
            {users.data
              ? t('admin.users.subtitle', {
                  count: total,
                  formatted: formatNumber(total, language),
                })
              : t('admin.users.inviteOnly')}
          </p>
        </div>
      </div>
      <div className="admin-toolbar">
        <SearchField
          className="search-field admin-toolbar__search"
          value={text}
          onChange={(value) => {
            setText(value);
            setOffset(0);
          }}
        >
          <Label className="visually-hidden">{t('admin.users.search')}</Label>
          <Search aria-hidden size={18} className="search-field__icon" />
          <Input className="search-field__input" placeholder={t('admin.users.search')} />
        </SearchField>
        <ToggleButtonGroup
          className="chips"
          aria-label={t('admin.users.filter')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[role]}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (key === 'all' || key === 'admin') {
              setRole(key);
              setOffset(0);
            }
          }}
        >
          <ToggleButton id="all" className="chip">
            {t('admin.users.all')}
          </ToggleButton>
          <ToggleButton id="admin" className="chip">
            {t('admin.users.admins')}
          </ToggleButton>
          <ToggleButton id="disabled" className="chip" isDisabled>
            {t('admin.users.disabled')}
            <SoonBadge />
          </ToggleButton>
        </ToggleButtonGroup>
        <Button icon={Link2} onPress={onInvite} className="admin-toolbar__action">
          {t('admin.invitations.new')}
        </Button>
      </div>

      {users.isPending ? (
        <TableSkeleton rows={5} />
      ) : users.isError ? (
        <ErrorState
          error={users.error}
          onRetry={() => {
            void users.refetch();
          }}
        />
      ) : users.data.items.length === 0 ? (
        <p className="empty-inline">{t('admin.users.empty')}</p>
      ) : (
        <>
          <table className={['admin-table', users.isPlaceholderData ? 'is-stale' : ''].join(' ')}>
            <thead>
              <tr>
                <th scope="col">{t('admin.users.columns.account')}</th>
                <th scope="col">{t('admin.users.columns.role')}</th>
                <th scope="col">{t('admin.users.columns.species')}</th>
                <th scope="col">{t('admin.users.columns.lastSeen')}</th>
                <th scope="col">{t('admin.users.columns.status')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('admin.users.columns.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.items.map((user) => (
                <tr key={user.id}>
                  <td className="admin-table__primary">
                    <span className="avatar avatar--sm" aria-hidden>
                      {initials(user.email)}
                    </span>
                    <span className="admin-table__stack">
                      <strong>{user.email}</strong>
                      <span className="faint">
                        {t('admin.users.joined', { date: formatDate(user.createdAt, language) })}
                      </span>
                    </span>
                  </td>
                  <td data-label={t('admin.users.columns.role')}>
                    <span className={`role-badge role-badge--${user.role}`}>
                      {t(`admin.users.roles.${user.role}`)}
                    </span>
                  </td>
                  <td data-label={t('admin.users.columns.species')} className="admin-table__number">
                    {formatNumber(user.speciesCount, language)}
                  </td>
                  <td data-label={t('admin.users.columns.lastSeen')}>
                    {user.lastSeenAt === null ? '—' : formatRelative(user.lastSeenAt, language)}
                  </td>
                  <td data-label={t('admin.users.columns.status')}>
                    <span className="status status--active">{t('admin.users.active')}</span>
                  </td>
                  <td className="admin-table__actions">
                    <UserActions user={user} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="admin-pagination">
            <span className="faint">
              {t('admin.users.range', {
                from: offset + 1,
                to: offset + users.data.items.length,
                total,
              })}
            </span>
            <span className="admin-pagination__buttons">
              <Button
                variant="secondary"
                size="sm"
                isDisabled={offset === 0}
                onPress={() => {
                  setOffset(Math.max(0, offset - PAGE));
                }}
              >
                {t('admin.users.previous')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isDisabled={offset + PAGE >= total}
                onPress={() => {
                  setOffset(offset + PAGE);
                }}
              >
                {t('admin.users.next')}
              </Button>
            </span>
          </div>
        </>
      )}
    </section>
  );
}

/** "dex.example.org/invite/k7Q2…xP9" */
function shortLink(token: string): string {
  return `${window.location.host}/invite/${token.slice(0, 4)}…${token.slice(-3)}`;
}

function InvitationRow({
  invitation,
  onRevoke,
}: {
  invitation: Invitation;
  onRevoke: (invitation: Invitation) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const copy = useCopyInvitation();
  const active = invitation.status === 'active';
  const note = invitation.note ?? t('admin.invitations.noNote');
  return (
    <tr className={active ? undefined : 'is-inactive'}>
      <td className="admin-table__primary">
        <span className="admin-table__tile" aria-hidden>
          <Link2 size={18} />
        </span>
        <span className="admin-table__stack">
          <strong>{shortLink(invitation.token)}</strong>
          <span className="faint">
            {invitation.createdBy === null
              ? note
              : t('admin.invitations.noteBy', { note, email: invitation.createdBy })}
          </span>
        </span>
        {active && (
          <IconButton
            icon={Copy}
            label={t('admin.invitations.copy')}
            className="admin-table__copy"
            onPress={() => {
              copy(invitation);
            }}
          />
        )}
      </td>
      <td data-label={t('admin.invitations.columns.uses')}>
        <span className="uses">
          <strong>
            {t('admin.invitations.usesValue', {
              used: invitation.useCount,
              count: invitation.maxUses,
            })}
          </strong>
          <span className="uses__track" aria-hidden>
            <span
              className="uses__bar"
              style={{ width: `${String((100 * invitation.useCount) / invitation.maxUses)}%` }}
            />
          </span>
        </span>
      </td>
      <td data-label={t('admin.invitations.columns.created')}>
        {formatDate(invitation.createdAt, language)}
      </td>
      <td data-label={t('admin.invitations.columns.expires')}>
        {invitation.status === 'revoked' ? (
          '—'
        ) : (
          <span className="expiry">
            <Clock aria-hidden size={14} />
            {invitation.status === 'expired'
              ? t('admin.invitations.expiredOn', {
                  date: formatDate(invitation.expiresAt, language),
                })
              : formatRelative(invitation.expiresAt, language)}
          </span>
        )}
      </td>
      <td data-label={t('admin.invitations.columns.status')}>
        <span className={`status status--${invitation.status}`}>
          {t(`admin.invitations.statuses.${invitation.status}`)}
        </span>
      </td>
      <td className="admin-table__actions">
        {active && (
          <IconButton
            icon={Ban}
            label={t('admin.invitations.revoke')}
            className="icon-btn--danger"
            onPress={() => {
              onRevoke(invitation);
            }}
          />
        )}
      </td>
    </tr>
  );
}

function InvitationsSection({ onInvite }: { onInvite: () => void }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'active' | 'all'>('active');
  const [revoking, setRevoking] = useState<Invitation | null>(null);
  const invitations = useInvitations(status);
  const activeCount = useInvitations('active').data?.length;

  return (
    <section id="invitations" className="admin-section" aria-labelledby="admin-invitations-title">
      <div className="admin-header">
        <div>
          <h2 id="admin-invitations-title">{t('admin.invitations.title')}</h2>
          <p className="muted">
            {activeCount === undefined
              ? t('admin.invitations.only')
              : t('admin.invitations.subtitle', { count: activeCount })}
          </p>
        </div>
        <ToggleButtonGroup
          className="chips"
          aria-label={t('admin.invitations.filter')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[status]}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (key === 'active' || key === 'all') setStatus(key);
          }}
        >
          <ToggleButton id="active" className="chip">
            {t('admin.invitations.active')}
          </ToggleButton>
          <ToggleButton id="all" className="chip">
            {t('admin.invitations.all')}
          </ToggleButton>
        </ToggleButtonGroup>
      </div>

      {invitations.isPending ? (
        <TableSkeleton rows={2} />
      ) : invitations.isError ? (
        <ErrorState
          error={invitations.error}
          onRetry={() => {
            void invitations.refetch();
          }}
        />
      ) : invitations.data.length === 0 ? (
        <EmptyState icon={Users} title={t('admin.invitations.emptyTitle')}>
          <p className="muted">{t('admin.invitations.emptyBody')}</p>
          <Button icon={Link2} onPress={onInvite}>
            {t('admin.invitations.new')}
          </Button>
        </EmptyState>
      ) : (
        <table
          className={['admin-table', invitations.isPlaceholderData ? 'is-stale' : ''].join(' ')}
        >
          <thead>
            <tr>
              <th scope="col">{t('admin.invitations.columns.link')}</th>
              <th scope="col">{t('admin.invitations.columns.uses')}</th>
              <th scope="col">{t('admin.invitations.columns.created')}</th>
              <th scope="col">{t('admin.invitations.columns.expires')}</th>
              <th scope="col">{t('admin.invitations.columns.status')}</th>
              <th scope="col">
                <span className="visually-hidden">{t('admin.users.columns.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invitations.data.map((invitation) => (
              <InvitationRow key={invitation.id} invitation={invitation} onRevoke={setRevoking} />
            ))}
          </tbody>
        </table>
      )}
      <RevokeInvitationSheet
        invitation={revoking}
        onClose={() => {
          setRevoking(null);
        }}
      />
    </section>
  );
}

export function AdminUsersPage() {
  const [inviting, setInviting] = useState(false);
  const invite = () => {
    setInviting(true);
  };
  return (
    <div className="admin-page">
      <UsersSection onInvite={invite} />
      <InvitationsSection onInvite={invite} />
      <NewInvitationSheet isOpen={inviting} onOpenChange={setInviting} />
    </div>
  );
}
