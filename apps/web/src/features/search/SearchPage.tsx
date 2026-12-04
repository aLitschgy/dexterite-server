// SPDX-License-Identifier: AGPL-3.0-only
// Species search; each result can be checked off.
import { SEARCH_QUERY_MIN_LENGTH, type TaxonSummary, isObservableRank } from '@dexterite/domain';
import { Check, Search, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, Label, SearchField } from 'react-aria-components';
import { useSearchParams } from 'react-router';
import { useDex, useTaxonSearch } from '../../api/hooks.ts';
import { Button } from '../../ui/Button.tsx';
import { ListSkeleton, SkeletonRegion } from '../../ui/Skeleton.tsx';
import { SpeciesRow } from '../../ui/SpeciesCard.tsx';
import { EmptyState, ErrorState } from '../../ui/States.tsx';
import { CheckOffSheet } from './CheckOffSheet.tsx';
import { useDebounced } from './useDebounced.ts';

export function SearchPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const query = useDebounced(text.trim(), 250);
  const search = useTaxonSearch(query);
  const dex = useDex();
  const [checking, setChecking] = useState<TaxonSummary | null>(null);

  const seen = new Set(dex.data?.entries.map((entry) => entry.taxon.id) ?? []);
  const tooShort = Array.from(query).length < SEARCH_QUERY_MIN_LENGTH;

  return (
    <div className="search">
      <div className="page-header">
        <h1>{t('search.title')}</h1>
      </div>
      <SearchField
        className="search-field"
        value={text}
        onChange={(value) => {
          setText(value);
          setParams(value.trim() ? { q: value.trim() } : {}, { replace: true });
        }}
        autoFocus
      >
        <Label className="visually-hidden">{t('search.label')}</Label>
        <Search aria-hidden size={20} className="search-field__icon" />
        <Input className="search-field__input" placeholder={t('search.placeholder')} />
      </SearchField>

      <section className="search__results" aria-label={t('search.results')}>
        {tooShort ? (
          <p className="empty-inline">
            {t('search.minLength', { count: SEARCH_QUERY_MIN_LENGTH })}
          </p>
        ) : search.isPending ? (
          <SkeletonRegion>
            <ListSkeleton />
          </SkeletonRegion>
        ) : search.isError ? (
          <ErrorState error={search.error} onRetry={() => void search.refetch()} />
        ) : search.data.length === 0 ? (
          <EmptyState icon={SearchX} title={t('search.noResults', { query })} />
        ) : (
          <div className={['species-list', search.isPlaceholderData ? 'is-stale' : ''].join(' ')}>
            {search.data.map(({ taxon, matchedName }) => {
              const shownNames = [taxon.commonName, taxon.scientificName];
              return (
                <SpeciesRow
                  key={taxon.id}
                  taxon={taxon}
                  meta={
                    shownNames.includes(matchedName)
                      ? undefined
                      : t('search.matched', { name: matchedName })
                  }
                  action={
                    seen.has(taxon.id) ? (
                      <span className="badge badge--success">
                        <Check aria-hidden size={14} />
                        {t('search.seen')}
                      </span>
                    ) : isObservableRank(taxon.rank) ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Check}
                        onPress={() => {
                          setChecking(taxon);
                        }}
                      >
                        {t('search.checkOff')}
                      </Button>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      <CheckOffSheet
        taxon={checking}
        onClose={() => {
          setChecking(null);
        }}
      />
    </div>
  );
}
