// SPDX-License-Identifier: AGPL-3.0-only
// A taxon: names with their credits, classification, status and the user's observations.
import { isItalicRank, isObservableRank, type Observation } from '@dexterite/domain';
import { ArrowLeft, Check, Image, MapPin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useDeleteObservation, useObservations, useTaxon } from '../../api/hooks.ts';
import { useLanguage } from '../../i18n/LanguageProvider.tsx';
import { formatDateTime, formatNumber } from '../../lib/format.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { GroupTile } from '../../ui/GroupIcon.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { Bone, SkeletonRegion, TextSkeleton } from '../../ui/Skeleton.tsx';
import { SoonBadge } from '../../ui/Soon.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { TaxonName } from '../../ui/TaxonName.tsx';
import { CheckOffSheet } from '../search/CheckOffSheet.tsx';
import { ApiError } from '../../api/client.ts';
import { SearchX } from 'lucide-react';

function SpeciesSkeleton() {
  return (
    <SkeletonRegion>
      <div className="species-hero">
        <Bone width={120} height={120} radius="var(--radius-lg)" />
        <div className="species-hero__text">
          <Bone width={240} height={28} radius={8} />
          <Bone width={160} height={14} />
        </div>
      </div>
      <div className="species-layout">
        <div className="panel">
          <TextSkeleton lines={4} />
        </div>
        <div className="panel">
          <TextSkeleton lines={3} />
        </div>
      </div>
    </SkeletonRegion>
  );
}

function ObservationItem({ observation }: { observation: Observation }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const remove = useDeleteObservation();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="observation">
      <div className="observation__text">
        <span className="observation__date">
          {formatDateTime(observation.observedAt, language)}
        </span>
        <span className="faint">
          {observation.location ? (
            <>
              <MapPin aria-hidden size={12} /> {observation.location.latitude.toFixed(4)},{' '}
              {observation.location.longitude.toFixed(4)}
            </>
          ) : (
            t('species.noLocation')
          )}
          {' · '}
          {t(observation.method === 'photo' ? 'species.photo' : 'species.manual')}
        </span>
        {observation.notes !== null && <p className="observation__notes">{observation.notes}</p>}
      </div>
      <IconButton
        icon={Trash2}
        label={t('species.delete')}
        onPress={() => {
          setConfirming(true);
        }}
      />
      <Sheet isOpen={confirming} onOpenChange={setConfirming} title={t('species.deleteConfirm')}>
        {(close) => (
          <div className="form-actions">
            <Button variant="ghost" onPress={close}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              isPending={remove.isPending}
              onPress={() => {
                remove.mutate(observation.id, { onSuccess: close });
              }}
            >
              {t('species.delete')}
            </Button>
          </div>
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

  const back = (
    <Link
      to=".."
      relative="path"
      className="page-header__back"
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
  return (
    <div className="species">
      {back}
      <div className="species-hero">
        <GroupTile group={taxon.displayGroup} size={120} className="species-hero__tile" />
        <div className="species-hero__text">
          <TaxonName taxon={taxon} as="h1" />
          <div className="species-hero__badges">
            {taxon.displayGroup !== null && (
              <span className="badge">{t(`groups.${taxon.displayGroup}`)}</span>
            )}
            <span className="badge">{t(`ranks.${taxon.rank}`)}</span>
            {taxon.iucnStatus !== null && (
              <span className={`badge iucn iucn--${taxon.iucnStatus}`} title={t('species.status')}>
                {taxon.iucnStatus} · {t(`iucn.${taxon.iucnStatus}`)}
              </span>
            )}
          </div>
          {taxon.authorship !== null && <span className="faint">{taxon.authorship}</span>}
          {isObservableRank(taxon.rank) && active && (
            <div>
              <Button
                icon={Check}
                onPress={() => {
                  setChecking(true);
                }}
              >
                {t('species.checkOff')}
              </Button>
            </div>
          )}
        </div>
      </div>
      {!active && <p className="form-error">{t('species.inactive')}</p>}

      <div className="species-layout">
        <div className="species-layout__main">
          <section className="panel">
            <h2 className="panel__title">{t('species.observations')}</h2>
            {observations.isPending ? (
              <SkeletonRegion>
                <TextSkeleton lines={2} />
              </SkeletonRegion>
            ) : observations.isError ? (
              <ErrorState error={observations.error} onRetry={() => void observations.refetch()} />
            ) : observations.data.length === 0 ? (
              <p className="muted">{t('species.noObservations')}</p>
            ) : (
              <ul className="observations">
                {observations.data.map((observation) => (
                  <ObservationItem key={observation.id} observation={observation} />
                ))}
              </ul>
            )}
          </section>

          <section className="panel panel--unavailable" aria-disabled="true">
            <h2 className="panel__title panel__title--row">
              <Image aria-hidden size={18} />
              {t('species.photos')}
              <SoonBadge />
            </h2>
            <div className="photo-placeholders" aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <p className="faint">{t('species.photosSoon')}</p>
          </section>
        </div>

        <aside className="species-layout__side">
          <section className="panel">
            <h2 className="panel__title">{t('species.names')}</h2>
            {names.length === 0 ? (
              <p className="muted">{t('species.noNames')}</p>
            ) : (
              <ul className="names">
                {names.map((name) => (
                  <li key={`${name.source}-${name.name}`}>
                    <span className={name.isPreferred ? 'names__preferred' : undefined}>
                      {name.name}
                    </span>
                    <span className="faint">
                      {t('species.nameCredit', { source: name.source, license: name.license })}
                      {name.author !== null && ` · ${name.author}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel">
            <h2 className="panel__title">{t('species.classification')}</h2>
            <ol className="classification">
              {ancestors.map((ancestor) => (
                <li key={ancestor.id}>
                  <span className="faint">{t(`ranks.${ancestor.rank}`)}</span>
                  <span>
                    {isItalicRank(ancestor.rank) ? (
                      <i>{ancestor.scientificName}</i>
                    ) : (
                      ancestor.scientificName
                    )}
                    {ancestor.commonName !== null && (
                      <span className="muted"> · {ancestor.commonName}</span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            {photoObservations > 0 && (
              <p className="faint">
                {t('species.photoObservations', {
                  count: photoObservations,
                  formatted: formatNumber(photoObservations, language),
                })}
              </p>
            )}
          </section>
        </aside>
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
