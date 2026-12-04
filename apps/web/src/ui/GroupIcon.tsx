// SPDX-License-Identifier: AGPL-3.0-only
import type { DisplayGroup } from '@dexterite/domain';
import {
  Bird,
  Bug,
  Droplets,
  Fish,
  type LucideIcon,
  PawPrint,
  Snail,
  Turtle,
  Worm,
} from 'lucide-react';

export const GROUP_ICONS: Record<DisplayGroup, LucideIcon> = {
  amphibians: Droplets,
  arachnids: Bug,
  birds: Bird,
  fishes: Fish,
  insects: Bug,
  mammals: PawPrint,
  molluscs: Snail,
  other_invertebrates: Worm,
  reptiles: Turtle,
};

export function groupColor(group: DisplayGroup | null): string {
  return group === null ? 'var(--color-text-faint)' : `var(--color-group-${group})`;
}

/** A square tile with the group icon, standing in for a photo. */
export function GroupTile({
  group,
  size = 48,
  iconSize = typeof size === 'number' ? Math.round(size * 0.46) : 36,
  className,
}: {
  group: DisplayGroup | null;
  size?: number | string;
  iconSize?: number;
  className?: string;
}) {
  const Icon = group === null ? PawPrint : GROUP_ICONS[group];
  return (
    <span
      className={['group-tile', className ?? ''].join(' ')}
      style={{
        ['--group-color' as string]: groupColor(group),
        ...(typeof size === 'number' ? { width: size, height: size } : {}),
      }}
      aria-hidden
    >
      <Icon size={iconSize} />
    </span>
  );
}
