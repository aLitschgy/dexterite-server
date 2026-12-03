// SPDX-License-Identifier: AGPL-3.0-only
import type { TaxonSummary } from '@dexterite/domain';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { GroupTile } from './GroupIcon.tsx';
import { TaxonName } from './TaxonName.tsx';

export function SpeciesCard({ taxon, meta }: { taxon: TaxonSummary; meta?: ReactNode }) {
  return (
    <Link to={`/species/${taxon.id}`} className="species-card">
      <GroupTile group={taxon.displayGroup} size="100%" className="species-card__media" />
      <TaxonName taxon={taxon} as="h3" className="species-card__name" />
      {meta !== undefined && <span className="species-card__meta">{meta}</span>}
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
        <GroupTile group={taxon.displayGroup} />
        <span className="species-row__text">
          <TaxonName taxon={taxon} />
          {meta !== undefined && <span className="species-row__meta">{meta}</span>}
        </span>
      </Link>
      {action}
    </div>
  );
}
