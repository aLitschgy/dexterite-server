// SPDX-License-Identifier: AGPL-3.0-only
// The reference data in use (taxonomy and common names), its datasets and its imports. Updating
// from here needs the bundles published with the releases: until then the button is shown as
// "Coming soon", with a tooltip that says what it will do.
import type { ReferenceRelease } from '@dexterite/domain';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Tooltip, TooltipTrigger } from 'react-aria-components';
import { useAdminReference, useCredits } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber } from '../../lib/format.ts';
import { Button } from '../../ui/Button.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { ErrorState } from '../../ui/States.tsx';
import { AdminHeader } from './AdminShell.tsx';

/** "+214 taxa · 37 updated · 2 kept inactive", or "First import". */
export function changesText(
  release: ReferenceRelease,
  first: boolean,
  t: TFunction,
  language: string,
): string {
  const { changes } = release;
  if (changes === null) return first ? t('admin.reference.firstImport') : '–';
  if (first && changes.updated === 0 && changes.deactivated === 0 && changes.deleted === 0) {
    return t('admin.reference.firstImport');
  }
  const n = (value: number) => formatNumber(value, language);
  return [
    t('admin.reference.inserted', { formatted: n(changes.inserted) }),
    t('admin.reference.updated', { formatted: n(changes.updated) }),
    changes.deactivated > 0
      ? t('admin.reference.keptInactive', { formatted: n(changes.deactivated) })
      : t('admin.reference.removed', { formatted: n(changes.deleted) }),
  ].join(' · ');
}

/**
 * Update card. `updating` is the version being imported, shown with a spinner until the import
 * is done; `available` is false while updating from the administration is not possible yet.
 */
export function ReferenceUpdate({
  available,
  updating,
  onUpdate,
}: {
  available: boolean;
  updating: string | null;
  onUpdate?: () => void;
}) {
  const { t } = useTranslation();
  const [tooltip, setTooltip] = useState(false);
  return (
    <section className="admin-card">
      <h2 className="section-label">{t('admin.reference.update')}</h2>
      <h3 className="admin-card__title">{t('admin.reference.updateTitle')}</h3>
      <p className="muted admin-card__text">{t('admin.reference.updateText')}</p>
      {updating !== null ? (
        <div className="update-progress" role="status">
          <RefreshCw aria-hidden size={20} className="spinner" />
          <span>
            <strong>{t('admin.reference.updating', { version: updating })}</strong>
            <span className="faint">{t('admin.reference.updatingHint')}</span>
          </span>
        </div>
      ) : available ? (
        <div>
          <Button variant="outline" icon={RefreshCw} {...(onUpdate ? { onPress: onUpdate } : {})}>
            {t('admin.reference.check')}
          </Button>
        </div>
      ) : (
        <div className="update-soon">
          <TooltipTrigger delay={200} isOpen={tooltip} onOpenChange={setTooltip}>
            {/* Not disabled: it must take the hover, the focus and a tap to show the tooltip. */}
            <AriaButton
              className="btn btn--outline btn--md update-soon__button"
              aria-describedby="update-soon-hint"
              onPress={() => {
                setTooltip((open) => !open);
              }}
            >
              {t('admin.reference.check')}
            </AriaButton>
            <Tooltip className="tooltip" placement="bottom start" offset={8}>
              {t('admin.reference.soonTooltip')}
            </Tooltip>
          </TooltipTrigger>
          <span className="soon-badge">
            <Lock aria-hidden size={11} />
            {t('common.soon')}
          </span>
          <span id="update-soon-hint" className="visually-hidden">
            {t('admin.reference.soonTooltip')}
          </span>
        </div>
      )}
    </section>
  );
}

export function AdminReferencePage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const reference = useAdminReference();
  const credits = useCredits();
  const n = (value: number) => formatNumber(value, language);

  return (
    <div className="admin-page admin-reference">
      <AdminHeader title={t('admin.sections.reference')} subtitle={t('admin.reference.subtitle')} />
      {reference.isPending ? (
        <SkeletonRegion className="admin-cards admin-cards--two">
          <Bone height={190} radius="var(--radius-xl)" />
          <Bone height={190} radius="var(--radius-xl)" />
        </SkeletonRegion>
      ) : reference.isError ? (
        <ErrorState error={reference.error} onRetry={() => void reference.refetch()} />
      ) : (
        <>
          <div className="admin-cards admin-cards--two">
            <section className="admin-card">
              <h2 className="section-label">{t('admin.reference.current')}</h2>
              {reference.data.current ? (
                <>
                  <p className="admin-card__big">
                    <span className="admin-card__number admin-card__number--md">
                      {reference.data.current.version}
                    </span>
                    <span className="role-badge">
                      {t('admin.reference.format', {
                        version: reference.data.current.formatVersion,
                      })}
                    </span>
                  </p>
                  <div className="figures">
                    <span className="figure">
                      <span className="figure__value">{n(reference.data.counts.species)}</span>
                      <span className="figure__label">{t('admin.reference.species')}</span>
                    </span>
                    <span className="figure">
                      <span className="figure__value">{n(reference.data.counts.taxa)}</span>
                      <span className="figure__label">{t('admin.reference.taxa')}</span>
                    </span>
                    <span className="figure">
                      <span className="figure__value">{n(reference.data.counts.commonNames)}</span>
                      <span className="figure__label">{t('admin.reference.commonNames')}</span>
                    </span>
                    <span className="figure">
                      <span className="figure__value">{n(reference.data.counts.languages)}</span>
                      <span className="figure__label">{t('admin.reference.languages')}</span>
                    </span>
                  </div>
                  <p className="faint">
                    {t('admin.reference.imported', {
                      date: formatDate(reference.data.current.importedAt, language),
                    })}
                    {reference.data.counts.inactiveObserved > 0 &&
                      ` · ${t('admin.reference.inactive', {
                        count: reference.data.counts.inactiveObserved,
                        formatted: n(reference.data.counts.inactiveObserved),
                      })}`}
                  </p>
                </>
              ) : (
                <p className="muted">{t('admin.reference.none')}</p>
              )}
            </section>
            <ReferenceUpdate available={reference.data.updateAvailable} updating={null} />
          </div>

          <section className="admin-card" aria-labelledby="reference-datasets">
            <h2 id="reference-datasets" className="section-label">
              {t('admin.reference.datasetsTitle')}
            </h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('admin.reference.columns.source')}</th>
                  <th>{t('admin.reference.columns.role')}</th>
                  <th>{t('admin.reference.columns.license')}</th>
                  <th>{t('admin.reference.columns.reference')}</th>
                </tr>
              </thead>
              <tbody>
                {(credits.data?.datasets ?? []).map((dataset) => (
                  <tr key={dataset.source}>
                    <td className="data-table__primary">{dataset.title}</td>
                    <td data-label={t('admin.reference.columns.role')}>
                      {t(`credits.role.${dataset.role}`)}
                    </td>
                    <td data-label={t('admin.reference.columns.license')}>
                      {dataset.license ?? t('credits.notRedistributed')}
                    </td>
                    <td data-label={t('admin.reference.columns.reference')}>
                      {dataset.doi !== null ? (
                        <a href={`https://doi.org/${dataset.doi}`} target="_blank" rel="noreferrer">
                          doi:{dataset.doi}
                        </a>
                      ) : dataset.url !== null ? (
                        <a href={dataset.url} target="_blank" rel="noreferrer">
                          {dataset.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                        </a>
                      ) : (
                        '–'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="admin-card" aria-labelledby="reference-history">
            <h2 id="reference-history" className="section-label">
              {t('admin.reference.history')}
            </h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('admin.reference.columns.version')}</th>
                  <th>{t('admin.reference.columns.imported')}</th>
                  <th>{t('admin.reference.columns.changes')}</th>
                </tr>
              </thead>
              <tbody>
                {reference.data.history.map((release, index, all) => (
                  <tr key={`${release.version}-${release.importedAt}`}>
                    <td className="data-table__primary">{release.version}</td>
                    <td data-label={t('admin.reference.columns.imported')}>
                      {formatDate(release.importedAt, language)}
                    </td>
                    <td data-label={t('admin.reference.columns.changes')}>
                      {changesText(release, index === all.length - 1, t, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
