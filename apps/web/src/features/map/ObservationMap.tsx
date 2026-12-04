// SPDX-License-Identifier: AGPL-3.0-only
// MapLibre map of the observations, on OpenFreeMap tiles (OpenStreetMap data, ODbL).
import { DISPLAY_GROUPS } from '@dexterite/domain';
import { type GeoJSONSource, Map as MapLibreMap, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { useTheme } from '../../theme/ThemeProvider.tsx';
import { bounds, type PointCollection } from './geojson.ts';

const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

const SOURCE = 'observations';

function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Resolves var(--x) chains: MapLibre needs plain colours. */
function resolvedColor(variable: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${variable})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || cssColor(variable, '#888');
}

function addLayers(map: MapLibreMap, data: PointCollection) {
  map.addSource(SOURCE, {
    type: 'geojson',
    data,
    cluster: true,
    clusterRadius: 44,
    clusterMaxZoom: 13,
  });
  const groupColor: unknown[] = ['match', ['get', 'group']];
  for (const group of DISPLAY_GROUPS)
    groupColor.push(group, resolvedColor(`--color-group-${group}`));
  groupColor.push(resolvedColor('--color-text-faint'));
  const surface = resolvedColor('--color-surface');

  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: SOURCE,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': resolvedColor('--color-inverse'),
      'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
      'circle-stroke-width': 3,
      'circle-stroke-color': surface,
    },
  });
  map.addLayer({
    id: 'cluster-count',
    type: 'symbol',
    source: SOURCE,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-size': 13,
      'text-font': ['Noto Sans Bold'],
    },
    paint: { 'text-color': resolvedColor('--color-on-inverse') },
  });
  map.addLayer({
    id: 'points',
    type: 'circle',
    source: SOURCE,
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': groupColor as never,
      'circle-radius': 9,
      'circle-stroke-width': 3,
      'circle-stroke-color': surface,
    },
  });
}

export function ObservationMap({
  data,
  onSelect,
  label,
}: {
  data: PointCollection;
  onSelect: (observationId: string | null) => void;
  label: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const dataRef = useRef(data);
  const onSelectRef = useRef(onSelect);
  const { theme } = useTheme();

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // One map per theme: the style and the marker colours depend on it.
  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style: STYLES[theme],
      center: [2.35, 46.6],
      zoom: 4,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      addLayers(map, dataRef.current);
      const box = bounds(dataRef.current);
      if (box) map.fitBounds(box, { padding: 64, maxZoom: 12, duration: 0 });
    });
    map.on('click', 'clusters', (event) => {
      const clusterId = event.features?.[0]?.properties.cluster_id as number | undefined;
      const source = map.getSource<GeoJSONSource>(SOURCE);
      if (clusterId === undefined || !source) return;
      const center = event.lngLat;
      void source.getClusterExpansionZoom(clusterId).then((zoom) => {
        map.easeTo({ center, zoom });
      });
    });
    map.on('click', 'points', (event) => {
      const id = event.features?.[0]?.properties.observationId as string | undefined;
      onSelectRef.current(id ?? null);
    });
    map.on('click', (event) => {
      const hits = map.queryRenderedFeatures(event.point, { layers: ['points', 'clusters'] });
      if (hits.length === 0) onSelectRef.current(null);
    });
    for (const layer of ['points', 'clusters']) {
      map.on('mouseenter', layer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layer, () => {
        map.getCanvas().style.cursor = '';
      });
    }
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    dataRef.current = data;
    void mapRef.current?.getSource<GeoJSONSource>(SOURCE)?.setData(data);
  }, [data]);

  return <div ref={container} className="map-canvas" role="region" aria-label={label} />;
}
