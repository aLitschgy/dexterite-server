// SPDX-License-Identifier: AGPL-3.0-only
import type { Observation } from '@dexterite/domain';
import { describe, expect, it } from 'vitest';
import { fox, greatSpotted } from '../../test/fixtures.ts';
import { bounds, toFeatureCollection } from './geojson.ts';

function observation(
  id: string,
  location: Observation['location'],
  taxon = greatSpotted,
): Observation {
  return {
    id,
    taxon,
    observedAt: '2026-12-01T09:00:00Z',
    location,
    locationPrecision: null,
    method: 'manual',
    notes: null,
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T09:00:00Z',
  };
}

describe('toFeatureCollection', () => {
  it('keeps located observations, as [longitude, latitude]', () => {
    const collection = toFeatureCollection([
      observation('a', { latitude: 48.85, longitude: 2.35 }),
      observation('b', null),
      observation('c', { latitude: 45.76, longitude: 4.83 }, fox),
    ]);
    expect(collection.features.map((f) => f.geometry.coordinates)).toEqual([
      [2.35, 48.85],
      [4.83, 45.76],
    ]);
    expect(collection.features[1]?.properties).toEqual({
      observationId: 'c',
      taxonId: fox.id,
      group: 'mammals',
    });
  });

  it('gives the bounds of the points', () => {
    const collection = toFeatureCollection([
      observation('a', { latitude: 48.85, longitude: 2.35 }),
      observation('c', { latitude: 45.76, longitude: 4.83 }),
    ]);
    expect(bounds(collection)).toEqual([2.35, 45.76, 4.83, 48.85]);
    expect(bounds(toFeatureCollection([]))).toBeNull();
  });
});
