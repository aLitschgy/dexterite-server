// SPDX-License-Identifier: AGPL-3.0-only
// The species the user has seen, filtered by group and period.
import { DISPLAY_GROUPS, type DisplayGroup, type DexEntry } from '@dexterite/domain';
import { BookOpen, Images, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useDex } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber, periodRange } from '../../lib/format.ts';
import { LinkButton } from '../../ui/Button.tsx';
import { GROUP_ICONS } from '../../ui/GroupIcon.tsx';
import {
  DexHeroSkeleton,
  GridSkeleton,
  SkeletonRegion,
  StatTileSkeleton,
} from '../../ui/Skeleton.tsx';
import { SoonBadge } from '../../ui/Soon.tsx';
import { SpeciesCard } from '../../ui/SpeciesCard.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';

export const PERIODS = ['all', 'year', 'month'] as const;
export type Period = (typeof PERIODS)[number];
type GroupFilter = DisplayGroup | 'all';

/** Number of species per group, in the order of DISPLAY_GROUPS, without empty groups. */
export function countByGroup(entries: readonly DexEntry[]): [DisplayGroup, number][] {
  const counts = new Map<DisplayGroup, number>();
  for (const entry of entries) {
    const group = entry.taxon.displayGroup;
    if (group !== null) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return DISPLAY_GROUPS.filter((group) => counts.has(group)).map((group) => [
    group,
    counts.get(group) ?? 0,
  ]);
}

function DexSkeleton() {
  return (
    <SkeletonRegion>
      <DexHeroSkeleton />
      <div className="stat-row">
        <StatTileSkeleton />
        <StatTileSkeleton />
        <StatTileSkeleton />
      </div>
      <GridSkeleton />
    </SkeletonRegion>
  );
}

export function DexPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [period, setPeriod] = useState<Period>('all');
  const [group, setGroup] = useState<GroupFilter>('all');
  const range = useMemo(() => periodRange(period, new Date()), [period]);
  const dex = useDex(range);

  const entries = dex.data?.entries ?? [];
  const groups = countByGroup(entries);
  const activeGroup = groups.some(([g]) => g === group) ? group : 'all';
  const shown =
    activeGroup === 'all' ? entries : entries.filter((e) => e.taxon.displayGroup === activeGroup);

  return (
    <div className="dex">
      <div className="page-header">
        <h1>{t('dex.title')}</h1>
        <ToggleButtonGroup
          className="segmented"
          aria-label={t('dex.period')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[period]}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (typeof key === 'string') setPeriod(key as Period);
          }}
        >
          {PERIODS.map((p) => (
            <ToggleButton key={p} id={p} className="segmented__item">
              {t(`dex.periods.${p}`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>

      <div className="queue-banner" aria-disabled="true">
        <Images aria-hidden size={18} />
        <span>{t('dex.queueBanner')}</span>
        <SoonBadge />
      </div>

      {dex.isPending ? (
        <DexSkeleton />
      ) : dex.isError ? (
        <ErrorState error={dex.error} onRetry={() => void dex.refetch()} />
      ) : (
        <>
          <div className="dex-hero">
            <span className="dex-hero__count">{formatNumber(dex.data.total, language)}</span>
            <span className="dex-hero__label">{t('dex.speciesSeen')}</span>
          </div>

          {dex.data.total === 0 && period === 'all' ? (
            <EmptyState icon={BookOpen} title={t('dex.emptyTitle')}>
              <p>{t('dex.emptyText')}</p>
              <LinkButton to="/search" icon={Search}>
                {t('nav.search')}
              </LinkButton>
            </EmptyState>
          ) : (
            <>
              {groups.length > 0 && (
                <div className="stat-row">
                  {groups.map(([g, count]) => {
                    const Icon = GROUP_ICONS[g];
                    return (
                      <div
                        key={g}
                        className="stat-tile"
                        style={{ ['--group-color' as string]: `var(--color-group-${g})` }}
                      >
                        <span className="stat-tile__value">
                          <Icon aria-hidden size={18} className="stat-tile__icon" />
                          {formatNumber(count, language)}
                        </span>
                        <span className="stat-tile__label">{t(`groups.${g}`)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <ToggleButtonGroup
                className="chips"
                aria-label={t('dex.filter')}
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[activeGroup]}
                onSelectionChange={(keys) => {
                  const [key] = [...keys];
                  if (typeof key === 'string') setGroup(key as GroupFilter);
                }}
              >
                <ToggleButton id="all" className="chip">
                  {t('groups.all')}
                </ToggleButton>
                {groups.map(([g]) => (
                  <ToggleButton key={g} id={g} className="chip">
                    {t(`groups.${g}`)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>

              {shown.length === 0 ? (
                <p className="empty-inline">{t('dex.emptyFiltered')}</p>
              ) : (
                <div className="species-grid dex__grid">
                  {shown.map((entry) => (
                    <SpeciesCard
                      key={entry.taxon.id}
                      taxon={entry.taxon}
                      meta={t('dex.lastSeen', { date: formatDate(entry.lastObservedAt, language) })}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
