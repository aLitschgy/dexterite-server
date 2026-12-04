// SPDX-License-Identifier: AGPL-3.0-only
// The species the user has seen, filtered by group, period and the area of the map.
import { DISPLAY_GROUPS, type DisplayGroup, type DexEntry } from '@dexterite/domain';
import { BookOpen, BookMarked, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useDex } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber, periodRange } from '../../lib/format.ts';
import { bboxParam, readMapArea } from '../../lib/mapArea.ts';
import { LinkButton } from '../../ui/Button.tsx';
import { groupColor } from '../../ui/GroupIcon.tsx';
import { DexHeroSkeleton, GridSkeleton, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { SpeciesCard } from '../../ui/SpeciesCard.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';

export const PERIODS = ['all', 'year', 'month'] as const;
export type Period = (typeof PERIODS)[number];
type GroupFilter = DisplayGroup | 'all';

/** Number of species per group, the largest first, without empty groups. */
export function countByGroup(entries: readonly DexEntry[]): [DisplayGroup, number][] {
  const counts = new Map<DisplayGroup, number>();
  for (const entry of entries) {
    const group = entry.taxon.displayGroup;
    if (group !== null) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return DISPLAY_GROUPS.filter((group) => counts.has(group))
    .map((group): [DisplayGroup, number] => [group, counts.get(group) ?? 0])
    .sort((a, b) => b[1] - a[1]);
}

/** Figures of the summary card. */
export function dexSummary(entries: readonly DexEntry[], now: Date) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  let since: string | null = null;
  let thisMonth = 0;
  let observations = 0;
  for (const entry of entries) {
    if (since === null || entry.firstObservedAt < since) since = entry.firstObservedAt;
    if (new Date(entry.firstObservedAt).getTime() >= monthStart) thisMonth += 1;
    observations += entry.observationCount;
  }
  return { since, thisMonth, observations };
}

function DexSummary({ entries, total }: { entries: readonly DexEntry[]; total: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const groups = countByGroup(entries);
  const summary = dexSummary(entries, new Date());
  const max = groups[0]?.[1] ?? 1;
  const caption = [
    t('dex.groupCount', { count: groups.length }),
    summary.since === null ? null : t('dex.since', { date: formatDate(summary.since, language) }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="dex-hero" aria-label={t('dex.title')}>
      <div className="dex-hero__summary">
        <span className="section-label dex-hero__label">
          <BookMarked aria-hidden size={14} />
          {t('dex.title')}
        </span>
        <p className="dex-hero__total">
          <span className="dex-hero__count">{formatNumber(total, language)}</span>
          <span className="dex-hero__unit">
            {t('dex.speciesUnit', { count: total })}
            {summary.thisMonth > 0 && (
              <span className="dex-hero__up dex-hero__up--inline">
                {t('dex.thisMonth', { count: summary.thisMonth })}
              </span>
            )}
          </span>
        </p>
        <p className="dex-hero__caption">{caption}</p>
        <div className="dex-hero__chips">
          {summary.thisMonth > 0 && (
            <span className="stat-chip stat-chip--up">
              {t('dex.thisMonth', { count: summary.thisMonth })}
            </span>
          )}
          <span className="stat-chip">
            {t('dex.observations', {
              count: summary.observations,
              formatted: formatNumber(summary.observations, language),
            })}
          </span>
        </div>
      </div>

      {groups.length > 0 && (
        <>
          <ul className="group-progress" aria-label={t('dex.byGroup')}>
            {groups.map(([group, count]) => (
              <li
                key={group}
                className="group-progress__row"
                style={{ ['--group-color' as string]: groupColor(group) }}
              >
                <span className="chip__dot" aria-hidden />
                <span className="group-progress__label">{t(`groups.${group}`)}</span>
                <span className="group-progress__track" aria-hidden>
                  <span
                    className="group-progress__fill"
                    style={{ width: `${String((count / max) * 100)}%` }}
                  />
                </span>
                <span className="group-progress__count">{formatNumber(count, language)}</span>
              </li>
            ))}
          </ul>
          <div className="group-bar" aria-hidden>
            {groups.map(([group, count]) => (
              <span
                key={group}
                className="group-bar__part"
                style={{ flexGrow: count, background: groupColor(group) }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function DexPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [period, setPeriod] = useState<Period>('all');
  const [group, setGroup] = useState<GroupFilter>('all');
  const [inArea, setInArea] = useState(false);
  const [area] = useState(readMapArea);
  const range = useMemo(() => periodRange(period, new Date()), [period]);
  const dex = useDex({ ...range, ...(inArea && area ? { bbox: bboxParam(area) } : {}) });

  const entries = dex.data?.entries ?? [];
  const groups = countByGroup(entries);
  const activeGroup = groups.some(([g]) => g === group) ? group : 'all';
  const shown =
    activeGroup === 'all' ? entries : entries.filter((e) => e.taxon.displayGroup === activeGroup);
  const filtered = period !== 'all' || inArea;

  return (
    <div className="dex">
      <h1 className="dex__title">{t('dex.title')}</h1>
      {dex.isPending ? (
        <SkeletonRegion className="dex__loading">
          <DexHeroSkeleton />
          <GridSkeleton />
        </SkeletonRegion>
      ) : dex.isError ? (
        <ErrorState error={dex.error} onRetry={() => void dex.refetch()} />
      ) : dex.data.total === 0 && !filtered ? (
        <EmptyState icon={BookOpen} title={t('dex.emptyTitle')}>
          <p>{t('dex.emptyText')}</p>
          <LinkButton to="/search" icon={Search}>
            {t('nav.search')}
          </LinkButton>
        </EmptyState>
      ) : (
        <>
          <DexSummary entries={entries} total={dex.data.total} />

          <div className="dex__filters">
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
                <ToggleButton
                  key={g}
                  id={g}
                  className="chip"
                  style={{ ['--group-color' as string]: groupColor(g) }}
                >
                  <span className="chip__dot" aria-hidden />
                  {t(`groups.${g}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>

            <div className="dex__period">
              <ToggleButtonGroup
                className="chips"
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
                  <ToggleButton key={p} id={p} className="chip">
                    {t(`dex.periods.${p}`)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <ToggleButton
                className="chip"
                isSelected={inArea}
                onChange={setInArea}
                isDisabled={area === null}
                {...(area === null ? { 'aria-description': t('dex.inMapAreaHint') } : {})}
              >
                {t('dex.inMapArea')}
              </ToggleButton>
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="empty-inline">{t('dex.emptyFiltered')}</p>
          ) : (
            <div className="species-grid">
              {shown.map((entry) => (
                <SpeciesCard
                  key={entry.taxon.id}
                  taxon={entry.taxon}
                  date={formatDate(entry.lastObservedAt, language)}
                  count={entry.observationCount}
                  countLabel={t('dex.seenTimes', { count: entry.observationCount })}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
