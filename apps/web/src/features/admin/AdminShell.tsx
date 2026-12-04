// SPDX-License-Identifier: AGPL-3.0-only
// Layout of the administration: a sidebar on desktop, a header with tabs on mobile. Only the
// users page exists yet; the others are shown muted with a "Coming soon" badge.
import { ArrowLeft, Database, LayoutGrid, type LucideIcon, Settings, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from '../../app/Logo.tsx';
import { SoonBadge } from '../../ui/Soon.tsx';

type Section = 'overview' | 'users' | 'reference' | 'instance';

const SECTIONS: { id: Section; icon: LucideIcon; to?: string }[] = [
  { id: 'overview', icon: LayoutGrid },
  { id: 'users', icon: Users, to: '/admin/users' },
  { id: 'reference', icon: Database },
  { id: 'instance', icon: Settings },
];

export function AdminShell() {
  const { t } = useTranslation();
  return (
    <div className="admin">
      <aside className="admin__sidebar">
        <Link to="/" className="admin__brand">
          <Logo />
          <span>{t('app.name')}</span>
          <span className="badge">{t('admin.badge')}</span>
        </Link>
        <nav className="admin__nav" aria-label={t('admin.nav')}>
          {SECTIONS.map(({ id, icon: Icon, to }) =>
            to === undefined ? (
              <span
                key={id}
                className="admin-nav-item admin-nav-item--unavailable"
                aria-disabled="true"
                title={t('common.soonHint')}
              >
                <Icon aria-hidden size={18} />
                <span>{t(`admin.sections.${id}`)}</span>
                <SoonBadge />
              </span>
            ) : (
              <NavLink key={id} to={to} className="admin-nav-item">
                <Icon aria-hidden size={18} />
                <span>{t(`admin.sections.${id}`)}</span>
              </NavLink>
            ),
          )}
        </nav>
        <div className="admin__footer">
          <Link to="/" className="admin-nav-item">
            <ArrowLeft aria-hidden size={18} />
            <span>{t('admin.back')}</span>
          </Link>
          <p className="faint">{window.location.host}</p>
        </div>
      </aside>
      <main className="admin__main">
        <Outlet />
      </main>
    </div>
  );
}
