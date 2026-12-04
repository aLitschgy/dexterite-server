// SPDX-License-Identifier: AGPL-3.0-only
// Layout of the signed-in app: top bar on desktop, header and bottom bar on mobile.
import type { User } from '@dexterite/domain';
import { BookOpen, type LucideIcon, Map, Plus, Search, Settings } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'react-aria-components';
import { Link, NavLink, Outlet } from 'react-router';
import { ThemeToggle } from '../theme/ThemeToggle.tsx';
import { AddSheet } from './AddSheet.tsx';
import { Logo } from './Logo.tsx';
import { ProfileMenu } from './ProfileMenu.tsx';

type NavLabel = 'nav.dex' | 'nav.dexShort' | 'nav.search' | 'nav.map' | 'nav.settings';
interface NavEntry {
  to: string;
  icon: LucideIcon;
  label: NavLabel;
}

const TOP_NAV: NavEntry[] = [
  { to: '/', icon: BookOpen, label: 'nav.dex' },
  { to: '/search', icon: Search, label: 'nav.search' },
  { to: '/map', icon: Map, label: 'nav.map' },
];
const BOTTOM_LEFT: NavEntry[] = [
  { to: '/', icon: BookOpen, label: 'nav.dexShort' },
  { to: '/map', icon: Map, label: 'nav.map' },
];
const BOTTOM_RIGHT: NavEntry[] = [
  { to: '/search', icon: Search, label: 'nav.search' },
  { to: '/settings', icon: Settings, label: 'nav.settings' },
];

function Tab({ to, icon: Icon, label }: NavEntry) {
  const { t } = useTranslation();
  return (
    <NavLink to={to} end={to === '/'} className="tab">
      <span className="tab__pill">
        <Icon aria-hidden size={20} />
      </span>
      <span className="tab__label">{t(label)}</span>
    </NavLink>
  );
}

export function Shell({ user }: { user: User }) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const add = () => {
    setAdding(true);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="topbar__brand" aria-label={t('app.name')}>
          <Logo />
        </Link>
        <nav className="topbar__nav" aria-label={t('nav.main')}>
          {TOP_NAV.map(({ to, label }) => (
            <NavLink key={to} to={to} end={to === '/'} className="topnav-item">
              {t(label)}
            </NavLink>
          ))}
        </nav>
        <div className="topbar__actions">
          <Button className="btn btn--primary btn--sm topbar__add" onPress={add}>
            <Plus aria-hidden size={16} />
            {t('nav.add')}
          </Button>
          <span className="topbar__theme">
            <ThemeToggle />
          </span>
          <ProfileMenu user={user} />
        </div>
      </header>

      <main className="shell__main">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label={t('nav.main')}>
        {BOTTOM_LEFT.map((entry) => (
          <Tab key={entry.to} {...entry} />
        ))}
        <Button className="tab tab--add" aria-label={t('nav.add')} onPress={add}>
          <span className="tab__fab">
            <Plus aria-hidden size={26} />
          </span>
        </Button>
        {BOTTOM_RIGHT.map((entry) => (
          <Tab key={entry.to} {...entry} />
        ))}
      </nav>

      <AddSheet isOpen={adding} onOpenChange={setAdding} />
    </div>
  );
}
