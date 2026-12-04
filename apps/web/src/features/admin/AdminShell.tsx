// SPDX-License-Identifier: AGPL-3.0-only
// Layout of the administration: a sidebar on desktop; on mobile, a header that leads back to
// the administration home (the overview) or to the dex.
import { ArrowLeft, Database, LayoutGrid, type LucideIcon, Settings, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useInstance } from '../../api/hooks.ts';
import { Logo } from '../../app/Logo.tsx';
import { serverHost } from '../../lib/server.ts';

type Section = 'overview' | 'users' | 'reference' | 'instance';

const SECTIONS: { id: Section; icon: LucideIcon; to: string }[] = [
  { id: 'overview', icon: LayoutGrid, to: '/admin' },
  { id: 'users', icon: Users, to: '/admin/users' },
  { id: 'reference', icon: Database, to: '/admin/reference' },
  { id: 'instance', icon: Settings, to: '/admin/instance' },
];

export function AdminShell() {
  const { t } = useTranslation();
  const instance = useInstance();
  const { pathname } = useLocation();
  const home = pathname === '/admin' || pathname === '/admin/';
  const version = instance.data?.version;
  return (
    <div className="admin">
      <aside className="admin__sidebar">
        <Link to="/" className="admin__brand" aria-label={t('app.name')}>
          <Logo />
          <span className="role-badge">{t('admin.badge')}</span>
        </Link>
        <nav className="admin__nav" aria-label={t('admin.nav')}>
          {SECTIONS.map(({ id, icon: Icon, to }) => (
            <NavLink key={id} to={to} end={to === '/admin'} className="admin-nav-item">
              <Icon aria-hidden size={18} />
              <span>{t(`admin.sections.${id}`)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin__footer">
          <Link to="/" className="admin-nav-item">
            <ArrowLeft aria-hidden size={18} />
            <span>{t('admin.back')}</span>
          </Link>
          <p className="admin__server">
            <span className="admin__host">{serverHost()}</span>
            {version !== undefined && (
              <span className="admin__version">{t('settings.appVersion', { version })}</span>
            )}
          </p>
        </div>
      </aside>
      <header className="admin__mobile-header">
        <Link
          to={home ? '/' : '/admin'}
          className="admin__mobile-back"
          aria-label={home ? t('admin.back') : t('admin.nav')}
        >
          <ArrowLeft aria-hidden size={18} />
        </Link>
        <span className="admin__mobile-title">
          <span className="admin__mobile-name">{t('admin.nav')}</span>
          <span className="admin__mobile-host">{serverHost()}</span>
        </span>
      </header>
      <main className="admin__main">
        <Outlet />
      </main>
    </div>
  );
}

/** Title and subtitle of an administration page. */
export function AdminHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="admin-header admin-header--page">
      <div>
        <h1>{title}</h1>
        {subtitle !== undefined && <p className="muted admin-header__subtitle">{subtitle}</p>}
      </div>
    </div>
  );
}
