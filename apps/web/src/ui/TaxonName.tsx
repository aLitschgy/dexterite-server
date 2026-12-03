// SPDX-License-Identifier: AGPL-3.0-only
// A taxon name in the UI language: the common name, or the scientific name when there is none
// in that language (never a name in another language).
import { type TaxonSummary, taxonLabel } from '@dexterite/domain';

export function TaxonName({
  taxon,
  as: Tag = 'span',
  showScientific = true,
  className,
}: {
  taxon: Pick<TaxonSummary, 'scientificName' | 'rank' | 'commonName'>;
  as?: 'span' | 'h1' | 'h2' | 'h3';
  showScientific?: boolean;
  className?: string;
}) {
  const label = taxonLabel(taxon);
  return (
    <span className={['taxon-name', className ?? ''].join(' ')}>
      <Tag className="taxon-name__title">
        {label.titleItalic ? <i>{label.title}</i> : label.title}
      </Tag>
      {showScientific && label.subtitle !== null && (
        <span className="taxon-name__subtitle">
          {label.subtitleItalic ? <i>{label.subtitle}</i> : label.subtitle}
        </span>
      )}
    </span>
  );
}

/** Plain text of the name, for titles and announcements. */
export function taxonTitle(taxon: Pick<TaxonSummary, 'scientificName' | 'rank' | 'commonName'>) {
  return taxonLabel(taxon).title;
}
