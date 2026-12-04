// SPDX-License-Identifier: AGPL-3.0-only
// Loading placeholders (Penpot "Loading skeletons"). Shown after a short delay so fast answers
// do not flash; the pulse stops when the user prefers reduced motion (see ui.css).
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const SKELETON_DELAY_MS = 150;

/** False during the first `delay` ms, then true. */
export function useDelayed(delay = SKELETON_DELAY_MS): boolean {
  const [shown, setShown] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const timer = setTimeout(() => {
      setShown(true);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [delay]);
  return shown;
}

export function Bone({
  width,
  height = 12,
  radius = 6,
  style,
  className,
}: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <span
      className={['bone', className ?? ''].join(' ')}
      style={{ width: width ?? '100%', height, borderRadius: radius, ...style }}
    />
  );
}

/** A busy region: announced once to screen readers, hidden content for the eyes. */
export function SkeletonRegion({
  children,
  className,
  delay,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const { t } = useTranslation();
  const shown = useDelayed(delay);
  return (
    <div
      className={['skeleton', className ?? ''].join(' ')}
      role="status"
      aria-busy="true"
      aria-label={t('common.loading')}
      data-testid="skeleton"
    >
      {shown && <div aria-hidden>{children}</div>}
    </div>
  );
}

export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="text-skeleton">
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} width={i === lines - 1 ? '60%' : '100%'} />
      ))}
    </div>
  );
}

export function SpeciesCardSkeleton() {
  return (
    <div className="species-card species-card--skeleton">
      <Bone height="auto" radius="var(--radius-lg)" className="species-card__media" />
      <Bone width="75%" height={14} />
      <Bone width="50%" height={10} />
    </div>
  );
}

export function SpeciesRowSkeleton() {
  return (
    <div className="species-row species-row--skeleton">
      <Bone width={48} height={48} radius="var(--radius-md)" />
      <div className="species-row__text">
        <Bone width="60%" height={14} />
        <Bone width="40%" height={10} />
      </div>
    </div>
  );
}

export function StatTileSkeleton() {
  return (
    <div className="stat-tile">
      <Bone width={48} height={22} />
      <Bone width="70%" height={10} />
    </div>
  );
}

export function DexHeroSkeleton() {
  return (
    <div className="dex-hero dex-hero--skeleton">
      <Bone width={120} height={48} radius={10} />
      <Bone width={160} height={12} />
    </div>
  );
}

export function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="species-grid">
      {Array.from({ length: count }, (_, i) => (
        <SpeciesCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="species-list">
      {Array.from({ length: count }, (_, i) => (
        <SpeciesRowSkeleton key={i} />
      ))}
    </div>
  );
}
