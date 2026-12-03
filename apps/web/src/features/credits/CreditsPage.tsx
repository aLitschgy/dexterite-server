// SPDX-License-Identifier: AGPL-3.0-only
// The datasets the reference data comes from, with their licenses.
import { useTranslation } from 'react-i18next';
import { useCredits } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate } from '../../lib/format.ts';
import { SkeletonRegion, TextSkeleton } from '../../ui/Skeleton.tsx';
import { ErrorState } from '../../ui/States.tsx';

export function CreditsPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const credits = useCredits();
  return (
    <div className="credits">
      <div className="page-header">
        <h1>{t('credits.title')}</h1>
      </div>
      <p className="muted">{t('credits.intro')}</p>
      {credits.isPending ? (
        <SkeletonRegion className="section">
          <div className="panel">
            <TextSkeleton lines={5} />
          </div>
        </SkeletonRegion>
      ) : credits.isError ? (
        <ErrorState error={credits.error} onRetry={() => void credits.refetch()} />
      ) : (
        <>
          <p className="faint section">
            {credits.data.release
              ? t('credits.release', {
                  version: credits.data.release.version,
                  date: formatDate(credits.data.release.importedAt, language),
                })
              : t('credits.noRelease')}
          </p>
          <ul className="panel credits__list">
            {credits.data.datasets.map((dataset) => (
              <li key={dataset.source}>
                <span className="credits__title">
                  {dataset.url ? (
                    <a href={dataset.url} target="_blank" rel="noreferrer">
                      {dataset.title}
                    </a>
                  ) : (
                    dataset.title
                  )}
                </span>
                <span className="faint">
                  {t(`credits.role.${dataset.role}`)} ·{' '}
                  {dataset.license ?? t('credits.notRedistributed')}
                  {dataset.doi !== null && (
                    <>
                      {' · '}
                      <a href={`https://doi.org/${dataset.doi}`} target="_blank" rel="noreferrer">
                        doi:{dataset.doi}
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="faint section">{t('credits.app')}</p>
        </>
      )}
    </div>
  );
}
