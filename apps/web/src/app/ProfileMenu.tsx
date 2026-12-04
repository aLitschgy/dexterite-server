// SPDX-License-Identifier: AGPL-3.0-only
// What the avatar opens: settings, credits, administration (for admins), log out.
import type { User } from '@dexterite/domain';
import { Info, LogOut, Settings, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Header,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
} from 'react-aria-components';
import { useNavigate } from 'react-router';
import { useLogOut } from '../api/hooks.ts';

export function initials(email: string): string {
  const local = email.split('@', 1)[0] ?? '';
  const parts = local.split(/[._-]+/).filter(Boolean);
  const letters =
    parts.length >= 2 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : local.slice(0, 2);
  return letters.toUpperCase() || '?';
}

export function ProfileMenu({ user }: { user: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const logOut = useLogOut();

  return (
    <MenuTrigger>
      <Button className="avatar" aria-label={t('nav.profile')}>
        {initials(user.email)}
      </Button>
      <Popover className="menu-popover" placement="bottom end" offset={8}>
        <Menu
          className="menu"
          aria-label={t('nav.profile')}
          onAction={(key) => {
            if (key === 'settings') void navigate('/settings');
            else if (key === 'credits') void navigate('/credits');
            else if (key === 'admin') void navigate('/admin/users');
            else if (key === 'logout') {
              logOut.mutate(undefined, {
                onSettled: () => {
                  void navigate('/login', { replace: true });
                },
              });
            }
          }}
        >
          <MenuSection>
            <Header className="menu__header">
              <div className="menu__header-label">{t('profile.signedInAs')}</div>
              <div className="menu__header-email">{user.email}</div>
            </Header>
            <MenuItem id="settings" className="menu__item" textValue={t('profile.settings')}>
              <Settings aria-hidden size={18} />
              {t('profile.settings')}
            </MenuItem>
            <MenuItem id="credits" className="menu__item" textValue={t('profile.credits')}>
              <Info aria-hidden size={18} />
              {t('profile.credits')}
            </MenuItem>
            {user.role === 'admin' && (
              <MenuItem id="admin" className="menu__item" textValue={t('profile.admin')}>
                <Shield aria-hidden size={18} />
                {t('profile.admin')}
              </MenuItem>
            )}
          </MenuSection>
          <Separator className="menu__separator" />
          <MenuItem
            id="logout"
            className="menu__item menu__item--danger"
            textValue={t('profile.logOut')}
          >
            <LogOut aria-hidden size={18} />
            {t('profile.logOut')}
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
