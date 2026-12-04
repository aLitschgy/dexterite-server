// SPDX-License-Identifier: AGPL-3.0-only
// The administration home: figures of the instance, invitations, reference data, versions and
// the newest accounts. On mobile it is also the menu of the administration.
import type { AdminOverview } from '@dexterite/domain';
import {
  Binoculars,
  ChevronRight,
  Database,
  Info,
  Leaf,
  Link2,
  type LucideIcon,
  MapPin,
  Server,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAdminOverview, useInstance, useInstanceSettings } from '../../api/hooks.ts';
import { Avatar } from '../../app/ProfileMenu.tsx';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber, formatRelative } from '../../lib/format.ts';
import { LinkButton } from '../../ui/Button.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { ErrorState } from '../../ui/States.tsx';
import { serverHost } from '../../lib/server.ts';
import { AdminHeader } from './AdminShell.tsx';

function StatTile({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="stat-tile admin-stat">
      <span className="section-label">
        <Icon aria-hidden size={14} />
        {label}
      </span>
      <span className="admin-stat__value">{value}</span>
      <span className="stat-tile__caption">{caption}</span>
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <span className="figure">
      <span className="figure__value">{value}</span>
      <span className="figure__label">{label}</span>
    </span>
  );
}

function Card({
  label,
  children,
  action,
}: {
  label: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="admin-card">
      <div className="admin-card__head">
        <h2 className="section-label">{label}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A row of the mobile menu: icon, label, value and chevron. */
function HubRow({
  icon: Icon,
  label,
  value,
  to,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  to?: string;
}) {
  const content = (
    <>
      <span className="settings-row__label">
        <Icon aria-hidden size={18} />
        {label}
      </span>
      <span className="admin-hub__value">
        {value}
        {to !== undefined && <ChevronRight aria-hidden size={18} />}
      </span>
    </>
  );
  return to === undefined ? (
    <div className="settings-row">{content}</div>
  ) : (
    <Link to={to} className="settings-row settings-row--action">
      {content}
    </Link>
  );
}

function OverviewContent({ data }: { data: AdminOverview }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const settings = useInstanceSettings();
  const n = (value: number) => formatNumber(value, language);
  const { release } = data.reference;
  const appVersion = t('settings.appVersion', { version: data.version.app });
  const geocoder = settings.data?.geocoderUrl;

  return (
    <>
      <div className="admin-stats">
        <StatTile
          icon={Users}
          label={t('admin.overview.users')}
          value={n(data.users.total)}
          caption={t('admin.overview.newThisMonth', { formatted: n(data.users.newThisMonth) })}
        />
        <StatTile
          icon={UserCheck}
          label={t('admin.overview.activeUsers')}
          value={n(data.activeUsers)}
          caption={t('admin.overview.last30Days')}
        />
        <StatTile
          icon={Binoculars}
          label={t('admin.overview.observations')}
          value={n(data.observations.total)}
          caption={t('admin.overview.thisMonth', { formatted: n(data.observations.thisMonth) })}
        />
        <StatTile
          icon={Leaf}
          label={t('admin.overview.species')}
          value={n(data.reference.species)}
          caption={t('admin.overview.inReference')}
        />
      </div>

      <div className="admin-cards admin-desktop">
        <Card label={t('admin.overview.invitations')}>
          <p className="admin-card__big">
            <span className="admin-card__number">{n(data.invitations.active)}</span>
            <span className="admin-card__unit">
              {t('admin.overview.activeLinks', { count: data.invitations.active })}
            </span>
          </p>
          <p className="muted admin-card__text">
            {t('admin.overview.joined', {
              count: data.invitations.joinedLast30Days,
              formatted: n(data.invitations.joinedLast30Days),
            })}
          </p>
          <div>
            <LinkButton to="/admin/users#invitations" variant="outline" size="sm">
              {t('admin.overview.manageInvitations')}
            </LinkButton>
          </div>
        </Card>
        <Card label={t('admin.sections.reference')}>
          <p className="admin-card__big">
            <span className="admin-card__number admin-card__number--md">
              {release?.version ?? '–'}
            </span>
            {release && (
              <span className="admin-card__unit">
                {t('admin.reference.imported', { date: formatDate(release.importedAt, language) })}
              </span>
            )}
          </p>
          <div className="figures">
            <Figure value={n(data.reference.species)} label={t('admin.reference.species')} />
            <Figure
              value={n(data.reference.commonNames)}
              label={t('admin.reference.commonNames')}
            />
            <Figure value={n(data.reference.datasets)} label={t('admin.reference.datasets')} />
          </div>
        </Card>
        <Card label={t('admin.overview.version')}>
          <p className="admin-card__big">
            <span className="admin-card__number admin-card__number--md">{data.version.app}</span>
            <span className="admin-card__unit">{t('app.name')}</span>
          </p>
          <div className="figures">
            <Figure value={data.version.api} label={t('admin.overview.publicApi')} />
            <Figure
              value={data.version.database.split('_')[0] ?? data.version.database}
              label={t('admin.overview.database')}
            />
            <Figure
              value={String(data.version.referenceFormat)}
              label={t('admin.overview.referenceFormat')}
            />
          </div>
        </Card>
      </div>

      <section className="admin-card admin-desktop" aria-labelledby="recent-accounts">
        <div className="admin-card__head">
          <h2 id="recent-accounts" className="section-label">
            {t('admin.overview.recent')}
          </h2>
          <Link to="/admin/users" className="admin-card__link">
            {t('admin.overview.seeAll')}
          </Link>
        </div>
        <ul className="recent-users">
          {data.recentUsers.map((user) => (
            <li key={user.id} className="recent-user">
              <Avatar email={user.email} />
              <span className="recent-user__who">
                <span className="recent-user__email">{user.email}</span>
                <span className="recent-user__joined">
                  {t('admin.users.joined', { date: formatDate(user.createdAt, language) })}
                </span>
              </span>
              <span className="role-badge">{t(`admin.users.roles.${user.role}`)}</span>
              <span className="recent-user__species">{n(user.speciesCount)}</span>
              <span className="recent-user__seen">
                {user.lastSeenAt === null ? '–' : formatRelative(user.lastSeenAt, language)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="admin-hub admin-mobile">
        <section className="settings-group">
          <h2 className="settings-group__title">{t('admin.sections.instance')}</h2>
          <div className="settings-group__body">
            <HubRow
              icon={Info}
              label={t('admin.instance.name')}
              value={settings.data?.name ?? t('admin.instance.unnamed')}
              to="/admin/instance"
            />
            <HubRow
              icon={MapPin}
              label={t('admin.instance.placeNames')}
              value={geocoder ? new URL(geocoder).host : t('admin.instance.off')}
              to="/admin/instance"
            />
          </div>
        </section>
        <section className="settings-group">
          <h2 className="settings-group__title">{t('admin.overview.manage')}</h2>
          <div className="settings-group__body">
            <HubRow
              icon={Users}
              label={t('admin.sections.users')}
              value={n(data.users.total)}
              to="/admin/users"
            />
            <HubRow
              icon={Link2}
              label={t('admin.invitations.title')}
              value={t('admin.overview.activeCount', { formatted: n(data.invitations.active) })}
              to="/admin/users#invitations"
            />
            <HubRow
              icon={Database}
              label={t('admin.sections.reference')}
              value={release?.version ?? '–'}
              to="/admin/reference"
            />
          </div>
        </section>
        <section className="settings-group">
          <h2 className="settings-group__title">{t('settings.about')}</h2>
          <div className="settings-group__body">
            <HubRow icon={Server} label={t('admin.overview.version')} value={appVersion} />
          </div>
        </section>
      </div>
    </>
  );
}

export function AdminOverviewPage() {
  const { t } = useTranslation();
  const overview = useAdminOverview();
  const instance = useInstance();
  const name = instance.data?.name;
  return (
    <div className="admin-page admin-overview">
      <AdminHeader
        title={t('admin.sections.overview')}
        subtitle={name ? `${name} · ${serverHost()}` : serverHost()}
      />
      {overview.isPending ? (
        <SkeletonRegion className="admin-stats">
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} height={130} radius="var(--radius-lg)" />
          ))}
        </SkeletonRegion>
      ) : overview.isError ? (
        <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <OverviewContent data={overview.data} />
      )}
    </div>
  );
}
