// SPDX-License-Identifier: AGPL-3.0-only
// Observations with a location, as GeoJSON for the map.
import type { DisplayGroup, Observation } from '@dexterite/domain';

export interface ObservationProperties {
  observationId: string;
  taxonId: number;
  group: DisplayGroup | 'none';
}

export interface PointFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: ObservationProperties;
}

export interface PointCollection {
  type: 'FeatureCollection';
  features: PointFeature[];
}

export function toFeatureCollection(observations: readonly Observation[]): PointCollection {
  const features: PointFeature[] = [];
  for (const observation of observations) {
    if (observation.location === null) continue;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [observation.location.longitude, observation.location.latitude],
      },
      properties: {
        observationId: observation.id,
        taxonId: observation.taxon.id,
        group: observation.taxon.displayGroup ?? 'none',
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** [west, south, east, north] of the points, or null without points. */
export function bounds(collection: PointCollection): [number, number, number, number] | null {
  if (collection.features.length === 0) return null;
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  for (const { geometry } of collection.features) {
    const [lon, lat] = geometry.coordinates;
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

export interface AreaSpecies {
  taxon: Observation['taxon'];
  count: number;
  lastObservedAt: string;
}

/** Species with located observations inside a box, the most recently seen first. */
export function speciesInArea(
  observations: readonly Observation[],
  box: { west: number; south: number; east: number; north: number } | null,
): AreaSpecies[] {
  const byTaxon = new Map<number, AreaSpecies>();
  for (const observation of observations) {
    const { location } = observation;
    if (location === null) continue;
    if (
      box !== null &&
      (location.longitude < box.west ||
        location.longitude > box.east ||
        location.latitude < box.south ||
        location.latitude > box.north)
    ) {
      continue;
    }
    const entry = byTaxon.get(observation.taxon.id);
    if (entry) {
      entry.count += 1;
      if (observation.observedAt > entry.lastObservedAt) {
        entry.lastObservedAt = observation.observedAt;
      }
    } else {
      byTaxon.set(observation.taxon.id, {
        taxon: observation.taxon,
        count: 1,
        lastObservedAt: observation.observedAt,
      });
    }
  }
  return [...byTaxon.values()].sort((a, b) => b.lastObservedAt.localeCompare(a.lastObservedAt));
}
