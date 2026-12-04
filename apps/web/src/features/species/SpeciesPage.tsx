// SPDX-License-Identifier: AGPL-3.0-only
// A taxon: names with their credits, classification, status and the user's observations.
import { isItalicRank, isObservableRank, type Observation } from '@dexterite/domain';
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Eye,
  Map as MapIcon,
  MapPin,
  Plus,
  SearchX,
  Trash2,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { useDeleteObservation, useObservations, useTaxon } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import {
  dateParts,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPrecision,
} from '../../lib/format.ts';
import { Button, LinkButton } from '../../ui/Button.tsx';
import { GroupTile } from '../../ui/GroupIcon.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { Bone, SkeletonRegion, TextSkeleton } from '../../ui/Skeleton.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { TaxonName } from '../../ui/TaxonName.tsx';
import { toFeatureCollection } from '../map/geojson.ts';
import { canShowMap } from '../map/mapStyle.ts';
import { CheckOffSheet } from '../search/CheckOffSheet.tsx';

const ObservationMap = lazy(() => import('../map/ObservationMap.tsx'));

function SpeciesSkeleton() {
  return (
    <SkeletonRegion className="species-layout">
      <div className="species-layout__left">
        <Bone height={260} radius="var(--radius-xl)" />
        <Bone width="60%" height={36} radius={8} />
        <Bone width="40%" height={16} />
        <div className="species-stats">
          <Bone height={110} radius="var(--radius-lg)" />
          <Bone height={110} radius="var(--radius-lg)" />
        </div>
      </div>
      <div className="species-layout__right">
        <Bone height={340} radius="var(--radius-xl)" />
        <TextSkeleton lines={3} />
      </div>
    </SkeletonRegion>
  );
}

/** Where: the place name, else the coordinates, with the precision. */
function placeText(observation: Observation, language: string, none: string): string {
  if (observation.location === null) return none;
  const place =
    observation.placeName ??
    `${observation.location.latitude.toFixed(4)}, ${observation.location.longitude.toFixed(4)}`;
  return observation.locationPrecision === null
    ? place
    : `${place} · ${formatPrecision(observation.locationPrecision, language)}`;
}

function ObservationRow({ observation }: { observation: Observation }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const remove = useDeleteObservation();
  const [open, setOpen] = useState(false);
  const parts = dateParts(observation.observedAt, language);
  const place = placeText(observation, language, t('species.noLocation'));
  return (
    <li>
      <AriaButton
        className="observation-row"
        onPress={() => {
          setOpen(true);
        }}
      >
        <span className="date-box" aria-hidden>
          <span className="date-box__day">{parts.day}</span>
          <span className="date-box__month">{parts.month}</span>
        </span>
        <span className="observation-row__text">
          <span className="observation-row__place">
            <MapPin aria-hidden size={14} />
            <span>{place}</span>
          </span>
          {observation.notes !== null && (
            <span className="observation-row__notes">{observation.notes}</span>
          )}
          <span className="observation-row__time">
            <span className="visually-hidden">
              {formatDateTime(observation.observedAt, language)}
            </span>
            <span aria-hidden>{parts.yearTime}</span>
          </span>
        </span>
        <ChevronRight aria-hidden size={18} className="observation-row__chevron" />
      </AriaButton>
      <Sheet
        isOpen={open}
        onOpenChange={setOpen}
        title={formatDateTime(observation.observedAt, language)}
      >
        {(close) => (
          <>
            <dl className="observation-details">
              <dt>{t('checkOff.location')}</dt>
              <dd>{place}</dd>
              <dt>{t('species.method')}</dt>
              <dd>{t(observation.method === 'photo' ? 'species.photo' : 'species.manual')}</dd>
              {observation.notes !== null && (
                <>
                  <dt>{t('checkOff.notes')}</dt>
                  <dd>{observation.notes}</dd>
                </>
              )}
            </dl>
            <div className="form-actions">
              <Button variant="ghost" onPress={close}>
                {t('common.close')}
              </Button>
              <Button
                variant="danger"
                icon={Trash2}
                isPending={remove.isPending}
                onPress={() => {
                  remove.mutate(observation.id, { onSuccess: close });
                }}
              >
                {t('species.delete')}
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </li>
  );
}

export function SpeciesPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const id = Number(useParams().id);
  const detail = useTaxon(id);
  const observations = useObservations(id);
  const [checking, setChecking] = useState(false);
  const [showMap] = useState(canShowMap);
  const points = useMemo(() => toFeatureCollection(observations.data ?? []), [observations.data]);

  const back = (
    <Link
      to=".."
      relative="path"
      className="page-header__back species__back"
      onClick={(event) => {
        if (history.length > 1) {
          event.preventDefault();
          history.back();
        }
      }}
    >
      <ArrowLeft aria-hidden size={16} />
      {t('common.back')}
    </Link>
  );

  if (detail.isPending) {
    return (
      <div className="species">
        {back}
        <SpeciesSkeleton />
      </div>
    );
  }
  if (detail.isError) {
    return (
      <div className="species">
        {back}
        {detail.error instanceof ApiError && detail.error.status === 404 ? (
          <EmptyState icon={SearchX} title={t('common.notFound')} />
        ) : (
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        )}
      </div>
    );
  }

  const { taxon, ancestors, names, active, photoObservations } = detail.data;
  const list = observations.data ?? [];
  const first = list.reduce<Observation | null>(
    (oldest, o) => (oldest === null || o.observedAt < oldest.observedAt ? o : oldest),
    null,
  );
  const last = list[0] ?? null;
  const canCheckOff = isObservableRank(taxon.rank) && active;

  return (
    <div className="species">
      {back}
      <div className="species-layout">
        <div className="species-layout__left">
          <GroupTile
            group={taxon.displayGroup}
            size="100%"
            iconSize={96}
            className="species-hero"
          />
          {ancestors.length > 0 && (
            <nav className="breadcrumb" aria-label={t('species.classification')}>
              <ol>
                {ancestors.map((ancestor) => (
                  <li key={ancestor.id} title={t(`ranks.${ancestor.rank}`)}>
                    {isItalicRank(ancestor.rank) ? (
                      <i>{ancestor.scientificName}</i>
                    ) : (
                      ancestor.scientificName
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="species-title">
            <TaxonName taxon={taxon} as="h1" showScientific={false} />
            {taxon.commonName !== null || taxon.authorship !== null ? (
              <p className="species-title__scientific">
                {taxon.commonName !== null &&
                  (isItalicRank(taxon.rank) ? <i>{taxon.scientificName}</i> : taxon.scientificName)}
                {taxon.authorship !== null && (
                  <span className="species-title__authorship">{taxon.authorship}</span>
                )}
              </p>
            ) : null}
            <div className="species-badges">
              {taxon.displayGroup !== null && (
                <span className="role-badge">{t(`groups.${taxon.displayGroup}`)}</span>
              )}
              {taxon.rank !== 'species' && (
                <span className="role-badge">{t(`ranks.${taxon.rank}`)}</span>
              )}
              {taxon.iucnStatus !== null && (
                <span
                  className={`role-badge iucn iucn--${taxon.iucnStatus}`}
                  title={`${t('species.status')}: ${t(`iucn.${taxon.iucnStatus}`)}`}
                >
                  {t('species.iucn', { status: taxon.iucnStatus })}
                </span>
              )}
            </div>
          </div>
          {!active && <p className="form-error">{t('species.inactive')}</p>}

          <div className="species-stats">
            <div className="stat-tile">
              <span className="section-label">
                <CalendarDays aria-hidden size={14} />
                {t('species.firstSeen')}
              </span>
              {first ? (
                <>
                  <span className="stat-tile__value stat-tile__value--lg">
                    {new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(
                      new Date(first.observedAt),
                    )}
                  </span>
                  <span className="stat-tile__caption">
                    {new Date(first.observedAt).getFullYear()}
                  </span>
                </>
              ) : (
                <>
                  <span className="stat-tile__value stat-tile__value--lg">–</span>
                  <span className="stat-tile__caption">{t('species.notSeen')}</span>
                </>
              )}
            </div>
            <div className="stat-tile">
              <span className="section-label">
                <Eye aria-hidden size={14} />
                {t('species.observationsCount')}
              </span>
              <span className="stat-tile__value stat-tile__value--lg">
                {formatNumber(list.length, language)}
              </span>
              <span className="stat-tile__caption">
                {last
                  ? t('species.lastOn', { date: formatDate(last.observedAt, language) })
                  : photoObservations > 0
                    ? t('species.photoObservations', {
                        count: photoObservations,
                        formatted: formatNumber(photoObservations, language),
                      })
                    : t('species.notSeen')}
              </span>
            </div>
          </div>

          {(canCheckOff || points.features.length > 0) && (
            <div className="species-actions">
              {canCheckOff && (
                <Button
                  icon={Plus}
                  onPress={() => {
                    setChecking(true);
                  }}
                >
                  {list.length > 0 ? t('species.checkOffAgain') : t('species.checkOff')}
                </Button>
              )}
              {points.features.length > 0 && (
                <LinkButton to={`/map?taxon=${String(taxon.id)}`} variant="outline" icon={MapIcon}>
                  {t('species.viewOnMap')}
                </LinkButton>
              )}
            </div>
          )}
        </div>

        <div className="species-layout__right">
          <section className="species-section" aria-labelledby="my-observations">
            <h2 id="my-observations" className="section__title">
              {t('species.observations')}
            </h2>
            {showMap && points.features.length > 0 && (
              <div className="map-card map-card--species">
                <Suspense fallback={null}>
                  <ObservationMap
                    data={points}
                    onSelect={() => undefined}
                    label={t('species.mapLabel')}
                    compact
                  />
                </Suspense>
              </div>
            )}
            {observations.isPending ? (
              <SkeletonRegion>
                <TextSkeleton lines={2} />
              </SkeletonRegion>
            ) : observations.isError ? (
              <ErrorState error={observations.error} onRetry={() => void observations.refetch()} />
            ) : list.length === 0 ? (
              <p className="muted">{t('species.noObservations')}</p>
            ) : (
              <ul className="observation-rows">
                {list.map((observation) => (
                  <ObservationRow key={observation.id} observation={observation} />
                ))}
              </ul>
            )}
          </section>

          <section className="species-section" aria-labelledby="species-names">
            <h2 id="species-names" className="section__title">
              {t('species.names')}
            </h2>
            {names.length === 0 ? (
              <p className="muted">{t('species.noNames')}</p>
            ) : (
              <ul className="names-card">
                {names.map((name) => (
                  <li key={`${name.source}-${name.name}`} className="credited-name">
                    <span className="credited-name__name">
                      {name.name}
                      {name.isPreferred && (
                        <span className="role-badge">{t('species.preferred')}</span>
                      )}
                    </span>
                    <span className="credited-name__credit">
                      {t('species.nameCredit', { source: name.source, license: name.license })}
                      {name.author !== null && ` · ${name.author}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <CheckOffSheet
        taxon={checking ? taxon : null}
        onClose={() => {
          setChecking(false);
        }}
      />
    </div>
  );
}
