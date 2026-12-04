// SPDX-License-Identifier: AGPL-3.0-only
import type { TaxonSummary } from '@dexterite/domain';
import { CalendarDays } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { GroupTile } from './GroupIcon.tsx';
import { TaxonName } from './TaxonName.tsx';

/** A species of the dex: group tile, names, last date and number of observations. */
export function SpeciesCard({
  taxon,
  date,
  count,
  countLabel,
}: {
  taxon: TaxonSummary;
  date?: string;
  count?: number;
  countLabel?: string;
}) {
  return (
    <Link to={`/species/${taxon.id}`} className="species-card">
      <GroupTile group={taxon.displayGroup} size="100%" className="species-card__media" />
      <TaxonName taxon={taxon} as="h3" className="species-card__name" />
      {(date !== undefined || count !== undefined) && (
        <span className="species-card__meta">
          {date !== undefined && (
            <span className="species-card__date">
              <CalendarDays aria-hidden size={14} />
              {date}
            </span>
          )}
          {count !== undefined && (
            <span className="count-badge" aria-label={countLabel}>
              ×{count}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}

export function SpeciesRow({
  taxon,
  meta,
  action,
  to,
}: {
  taxon: TaxonSummary;
  meta?: ReactNode;
  action?: ReactNode;
  to?: string;
}) {
  return (
    <div className="species-row">
      <Link to={to ?? `/species/${taxon.id}`} className="species-row__link">
        <GroupTile group={taxon.displayGroup} size={48} iconSize={22} />
        <span className="species-row__text">
          <TaxonName taxon={taxon} />
          {meta !== undefined && <span className="species-row__meta">{meta}</span>}
        </span>
      </Link>
      {action}
    </div>
  );
}
