// SPDX-License-Identifier: AGPL-3.0-only
// The located observations of the user on a map, with the species of the visible area.
import { type BoundingBox, DISPLAY_GROUPS, type DisplayGroup } from '@dexterite/domain';
import { ChevronRight, MapPinOff, Search } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Input,
  Label,
  SearchField,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { Link, useSearchParams } from 'react-router';
import { useObservations } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDate, formatNumber, periodRange } from '../../lib/format.ts';
import { saveMapArea } from '../../lib/mapArea.ts';
import { GroupTile, groupColor } from '../../ui/GroupIcon.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { TaxonName } from '../../ui/TaxonName.tsx';
import { PERIODS, type Period } from '../dex/DexPage.tsx';
import { type AreaSpecies, speciesInArea, toFeatureCollection } from './geojson.ts';
import { ObservationMap } from './ObservationMap.tsx';

type GroupFilter = DisplayGroup | 'all';

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function SpeciesItem({
  item,
  selected,
  onPress,
  link = false,
}: {
  item: AreaSpecies;
  selected: boolean;
  onPress?: () => void;
  link?: boolean;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const content = (
    <>
      <GroupTile group={item.taxon.displayGroup} size={48} iconSize={26} />
      <span className="map-item__text">
        <TaxonName taxon={item.taxon} />
        <span className="map-item__meta">
          {t('map.itemMeta', {
            count: item.count,
            date: formatDate(item.lastObservedAt, language),
          })}
        </span>
      </span>
      <ChevronRight aria-hidden size={18} className="map-item__chevron" />
    </>
  );
  const className = ['map-item', selected ? 'map-item--selected' : ''].join(' ');
  return link ? (
    <Link to={`/species/${String(item.taxon.id)}`} className={className}>
      {content}
    </Link>
  ) : (
    <AriaButton className={className} aria-pressed={selected} {...(onPress ? { onPress } : {})}>
      {content}
    </AriaButton>
  );
}

export default function MapPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [params] = useSearchParams();
  const observations = useObservations();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<GroupFilter>('all');
  const [period, setPeriod] = useState<Period>('all');
  const [box, setBox] = useState<BoundingBox | null>(null);
  const [selected, setSelected] = useState<number | null>(() => {
    const taxon = Number(params.get('taxon'));
    return Number.isInteger(taxon) && taxon > 0 ? taxon : null;
  });

  const all = useMemo(() => observations.data ?? [], [observations.data]);
  const located = useMemo(() => all.filter((o) => o.location !== null), [all]);
  const groups = useMemo(
    () => DISPLAY_GROUPS.filter((g) => located.some((o) => o.taxon.displayGroup === g)),
    [located],
  );
  const filtered = useMemo(() => {
    const range = periodRange(period, new Date());
    const query = normalize(text.trim());
    return located.filter((o) => {
      if (group !== 'all' && o.taxon.displayGroup !== group) return false;
      const day = o.observedAt.slice(0, 10);
      if (range.from !== undefined && day < range.from) return false;
      if (range.to !== undefined && day > range.to) return false;
      if (query === '') return true;
      return [o.taxon.commonName, o.taxon.scientificName].some(
        (name) => name !== null && normalize(name).includes(query),
      );
    });
  }, [located, group, period, text]);
  const data = useMemo(() => toFeatureCollection(filtered), [filtered]);
  const inArea = useMemo(() => speciesInArea(filtered, box), [filtered, box]);
  const totalSpecies = useMemo(() => new Set(all.map((o) => o.taxon.id)).size, [all]);
  const selectedItem =
    inArea.find((s) => s.taxon.id === selected) ??
    speciesInArea(
      filtered.filter((o) => o.taxon.id === selected),
      null,
    )[0] ??
    null;

  const onMove = useCallback((next: BoundingBox) => {
    setBox(next);
    saveMapArea(next);
  }, []);
  const onSelect = useCallback(
    (observationId: string | null) => {
      const observation = located.find((o) => o.id === observationId);
      setSelected(observation ? observation.taxon.id : null);
    },
    [located],
  );

  const search = (
    <SearchField
      className="search-field search-field--sm map-page__search"
      value={text}
      onChange={setText}
    >
      <Label className="visually-hidden">{t('map.search')}</Label>
      <Search aria-hidden size={18} className="search-field__icon" />
      <Input className="search-field__input" placeholder={t('map.search')} />
    </SearchField>
  );
  const groupFilter = (
    <ToggleButtonGroup
      className="chips map-page__groups"
      aria-label={t('dex.filter')}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[group]}
      onSelectionChange={(keys) => {
        const [key] = [...keys];
        if (typeof key === 'string') setGroup(key as GroupFilter);
      }}
    >
      <ToggleButton id="all" className="chip">
        {t('groups.all')}
      </ToggleButton>
      {groups.map((g) => (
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
  );

  return (
    <div className="map-page">
      <aside className="map-panel">
        <div className="map-panel__head">
          <h1>{t('map.title')}</h1>
          {observations.isSuccess && (
            <p className="muted map-panel__summary">
              {t('map.summary', {
                count: inArea.length,
                formatted: formatNumber(inArea.length, language),
                total: formatNumber(totalSpecies, language),
              })}
            </p>
          )}
        </div>
        {search}
        {groupFilter}
        <ToggleButtonGroup
          className="chips map-page__periods"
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
        <span className="section-label">{t('map.inThisArea')}</span>
        {observations.isSuccess &&
          (inArea.length === 0 ? (
            <p className="faint">{t('map.noneInArea')}</p>
          ) : (
            <ul className="map-panel__list">
              {inArea.map((item) => (
                <li key={item.taxon.id}>
                  <SpeciesItem
                    item={item}
                    selected={item.taxon.id === selected}
                    onPress={() => {
                      setSelected(item.taxon.id === selected ? null : item.taxon.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          ))}
      </aside>

      <div className="map-frame">
        {observations.isPending ? (
          <SkeletonRegion className="map-frame__state">
            <Bone height="100%" radius={0} />
          </SkeletonRegion>
        ) : observations.isError ? (
          <div className="map-frame__state">
            <ErrorState error={observations.error} onRetry={() => void observations.refetch()} />
          </div>
        ) : located.length === 0 ? (
          <div className="map-frame__state">
            <EmptyState icon={MapPinOff} title={t('map.empty')} />
          </div>
        ) : (
          <>
            <ObservationMap
              data={data}
              onSelect={onSelect}
              onMove={onMove}
              selectedTaxonId={selected}
              label={t('map.title')}
            />
            <div className="map-overlay">
              {search}
              {groupFilter}
            </div>
            <p className="visually-hidden" aria-live="polite">
              {t('map.located', { count: data.features.length })}
            </p>
            {selectedItem && (
              <div
                className="map-popup"
                role="dialog"
                aria-label={selectedItem.taxon.scientificName}
              >
                <SpeciesItem item={selectedItem} selected={false} link />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
