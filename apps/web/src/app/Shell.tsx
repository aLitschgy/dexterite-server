// SPDX-License-Identifier: AGPL-3.0-only
// Layout of the signed-in app: top bar on desktop, header and bottom tab bar on mobile.
import type { User } from '@dexterite/domain';
import { BookOpen, type LucideIcon, Map, Plus, Search, Settings } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'react-aria-components';
import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from './Logo.tsx';
import { AddSheet } from './AddSheet.tsx';
import { ProfileMenu } from './ProfileMenu.tsx';

const NAV: { to: string; icon: LucideIcon; label: 'nav.dex' | 'nav.search' | 'nav.map' }[] = [
  { to: '/', icon: BookOpen, label: 'nav.dex' },
  { to: '/search', icon: Search, label: 'nav.search' },
  { to: '/map', icon: Map, label: 'nav.map' },
];

export function Shell({ user }: { user: User }) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="topbar__brand">
          <Logo />
          <span>{t('app.name')}</span>
        </Link>
        <nav className="topbar__nav" aria-label={t('nav.main')}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'} className="topnav-item">
              <Icon aria-hidden size={18} />
              {t(label)}
            </NavLink>
          ))}
        </nav>
        <div className="topbar__actions">
          <Button
            className="btn btn--primary btn--sm topbar__add"
            onPress={() => {
              setAdding(true);
            }}
          >
            <Plus aria-hidden size={16} />
            {t('nav.add')}
          </Button>
          <ProfileMenu user={user} />
        </div>
      </header>

      <main className="shell__main">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label={t('nav.main')}>
        {NAV.slice(0, 2).map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === '/'} className="tab">
            <Icon aria-hidden size={22} />
            <span>{t(label)}</span>
          </NavLink>
        ))}
        <Button
          className="tab tab--add"
          aria-label={t('nav.add')}
          onPress={() => {
            setAdding(true);
          }}
        >
          <span className="tab__fab">
            <Plus aria-hidden size={24} />
          </span>
        </Button>
        {NAV.slice(2).map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} className="tab">
            <Icon aria-hidden size={22} />
            <span>{t(label)}</span>
          </NavLink>
        ))}
        <NavLink to="/settings" className="tab">
          <Settings aria-hidden size={22} />
          <span>{t('nav.settings')}</span>
        </NavLink>
      </nav>

      <AddSheet isOpen={adding} onOpenChange={setAdding} />
    </div>
  );
}
