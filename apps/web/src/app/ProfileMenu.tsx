// SPDX-License-Identifier: AGPL-3.0-only
// What the avatar opens: settings, administration (for admins), export, credits, log out.
import type { User } from '@dexterite/domain';
import { Download, Info, LogOut, Settings, Shield } from 'lucide-react';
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
import { useDex, useLogOut } from '../api/hooks.ts';
import { serverHost } from '../lib/server.ts';
import { useLanguage } from '../i18n/LanguageProvider.tsx';
import { useExportAccount } from '../lib/exportAccount.ts';
import { formatNumber } from '../lib/format.ts';

export function initials(email: string): string {
  const local = email.split('@', 1)[0] ?? '';
  const parts = local.split(/[._-]+/).filter(Boolean);
  const letters =
    parts.length >= 2 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : local.slice(0, 2);
  return letters.toUpperCase() || '?';
}

export function Avatar({ email, size = 36 }: { email: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden>
      {initials(email)}
    </span>
  );
}

export function ProfileMenu({ user }: { user: User }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const navigate = useNavigate();
  const logOut = useLogOut();
  const dex = useDex();
  const { exportData } = useExportAccount();
  const species = dex.data?.total;

  return (
    <MenuTrigger>
      <Button className="avatar avatar--button" aria-label={t('nav.profile')}>
        {initials(user.email)}
      </Button>
      <Popover className="menu-popover" placement="bottom end" offset={8}>
        <Menu
          className="menu"
          aria-label={t('nav.profile')}
          onAction={(key) => {
            if (key === 'settings') void navigate('/settings');
            else if (key === 'credits') void navigate('/credits');
            else if (key === 'admin') void navigate('/admin');
            else if (key === 'export') void exportData();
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
            <Header className="menu__who">
              <Avatar email={user.email} />
              <span className="menu__who-text">
                <span className="menu__who-email">{user.email}</span>
                <span className="menu__who-meta">
                  {species === undefined
                    ? serverHost()
                    : t('profile.summary', {
                        count: species,
                        formatted: formatNumber(species, language),
                        host: serverHost(),
                      })}
                </span>
              </span>
            </Header>
            <MenuItem id="settings" className="menu__item" textValue={t('profile.settings')}>
              <Settings aria-hidden size={18} />
              {t('profile.settings')}
            </MenuItem>
            {user.role === 'admin' && (
              <MenuItem id="admin" className="menu__item" textValue={t('profile.admin')}>
                <Shield aria-hidden size={18} />
                {t('profile.admin')}
                <span className="role-badge">{t('admin.badge')}</span>
              </MenuItem>
            )}
            <MenuItem id="export" className="menu__item" textValue={t('profile.export')}>
              <Download aria-hidden size={18} />
              {t('profile.export')}
            </MenuItem>
            <MenuItem id="credits" className="menu__item" textValue={t('profile.credits')}>
              <Info aria-hidden size={18} />
              {t('profile.credits')}
            </MenuItem>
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
