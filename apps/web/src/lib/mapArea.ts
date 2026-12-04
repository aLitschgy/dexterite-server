// SPDX-License-Identifier: AGPL-3.0-only
// The area last shown on the map, for the "In map area" filter of the dex (this tab only).
import type { BoundingBox } from '@dexterite/domain';

const KEY = 'dexterite.mapArea';

function storage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function saveMapArea(box: BoundingBox): void {
  storage()?.setItem(KEY, JSON.stringify(box));
}

export function readMapArea(): BoundingBox | null {
  try {
    const value = JSON.parse(storage()?.getItem(KEY) ?? 'null') as unknown;
    if (value === null || typeof value !== 'object') return null;
    const { west, south, east, north } = value as Record<string, unknown>;
    if (![west, south, east, north].every((n) => typeof n === 'number' && Number.isFinite(n))) {
      return null;
    }
    return value as BoundingBox;
  } catch {
    return null;
  }
}

/** The `bbox` parameter of the API: "west,south,east,north", clamped to the world. */
export function bboxParam(box: BoundingBox): string {
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
  return [clamp(box.west, 180), clamp(box.south, 90), clamp(box.east, 180), clamp(box.north, 90)]
    .map((n) => n.toFixed(5))
    .join(',');
}
