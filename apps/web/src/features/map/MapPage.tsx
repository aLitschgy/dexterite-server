// SPDX-License-Identifier: AGPL-3.0-only
// Every located observation of the user on a map.
import { MapPinOff, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useObservations } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDateTime } from '../../lib/format.ts';
import { IconButton } from '../../ui/Button.tsx';
import { GroupTile } from '../../ui/GroupIcon.tsx';
import { Bone, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { TaxonName } from '../../ui/TaxonName.tsx';
import { toFeatureCollection } from './geojson.ts';
import { ObservationMap } from './ObservationMap.tsx';

export default function MapPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const observations = useObservations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const data = useMemo(() => toFeatureCollection(observations.data ?? []), [observations.data]);
  const selected = observations.data?.find((o) => o.id === selectedId) ?? null;

  return (
    <div className="map-page">
      <div className="page-header">
        <h1>{t('map.title')}</h1>
        {observations.isSuccess && data.features.length > 0 && (
          <span className="badge">{t('map.located', { count: data.features.length })}</span>
        )}
      </div>
      {observations.isPending ? (
        <SkeletonRegion className="map-frame">
          <Bone height="100%" radius="var(--radius-xl)" style={{ minHeight: 360 }} />
        </SkeletonRegion>
      ) : observations.isError ? (
        <ErrorState error={observations.error} onRetry={() => void observations.refetch()} />
      ) : data.features.length === 0 ? (
        <EmptyState icon={MapPinOff} title={t('map.empty')} />
      ) : (
        <div className="map-frame">
          <ObservationMap data={data} onSelect={setSelectedId} label={t('map.title')} />
          {selected && (
            <div className="map-popup" role="dialog" aria-label={selected.taxon.scientificName}>
              <GroupTile group={selected.taxon.displayGroup} size={44} />
              <div className="map-popup__text">
                <TaxonName taxon={selected.taxon} />
                <span className="faint">{formatDateTime(selected.observedAt, language)}</span>
                <Link to={`/species/${selected.taxon.id}`} className="map-popup__link">
                  {t('map.openSpecies')}
                </Link>
              </div>
              <IconButton
                icon={X}
                label={t('common.close')}
                onPress={() => {
                  setSelectedId(null);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
