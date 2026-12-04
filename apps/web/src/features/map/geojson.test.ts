// SPDX-License-Identifier: AGPL-3.0-only
import type { Observation } from '@dexterite/domain';
import { describe, expect, it } from 'vitest';
import { fox, greatSpotted } from '../../test/fixtures.ts';
import { bounds, speciesInArea, toFeatureCollection } from './geojson.ts';

function observation(
  id: string,
  location: Observation['location'],
  taxon = greatSpotted,
  observedAt = '2026-12-01T09:00:00Z',
): Observation {
  return {
    id,
    taxon,
    observedAt,
    location,
    locationPrecision: null,
    method: 'manual',
    notes: null,
    placeName: null,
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

describe('speciesInArea', () => {
  it('counts the located observations of each species inside the box, latest first', () => {
    const list = [
      observation('a', { latitude: 48.85, longitude: 2.35 }, greatSpotted, '2026-11-01T09:00:00Z'),
      observation('b', { latitude: 48.86, longitude: 2.36 }, greatSpotted, '2026-12-02T09:00:00Z'),
      observation('c', { latitude: 48.8, longitude: 2.3 }, fox, '2026-12-01T09:00:00Z'),
      observation('d', { latitude: 43.6, longitude: 1.44 }, fox),
      observation('e', null, fox),
    ];
    const paris = { west: 2.2, south: 48.7, east: 2.5, north: 48.95 };
    expect(speciesInArea(list, paris).map((s) => [s.taxon.id, s.count, s.lastObservedAt])).toEqual([
      [greatSpotted.id, 2, '2026-12-02T09:00:00Z'],
      [fox.id, 1, '2026-12-01T09:00:00Z'],
    ]);
    expect(speciesInArea(list, null).find((s) => s.taxon.id === fox.id)?.count).toBe(2);
  });
});
