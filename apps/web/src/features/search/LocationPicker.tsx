// SPDX-License-Identifier: AGPL-3.0-only
// A small map to choose where an animal was seen: a click moves the marker.
import type { Location } from '@dexterite/domain';
import { Map as MapLibreMap, Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { readMapArea } from '../../lib/mapArea.ts';
import { useTheme } from '../../theme/ThemeProvider.tsx';
import { MAP_STYLES } from '../map/mapStyle.ts';

export default function LocationPicker({
  value,
  onChange,
  label,
}: {
  value: Location | null;
  onChange: (location: Location) => void;
  label: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const { theme } = useTheme();

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!container.current) return;
    const area = readMapArea();
    const start = valueRef.current;
    const map = new MapLibreMap({
      container: container.current,
      style: MAP_STYLES[theme],
      ...(start
        ? { center: [start.longitude, start.latitude], zoom: 14 }
        : area
          ? {
              bounds: [
                [area.west, area.south],
                [area.east, area.north],
              ],
            }
          : { center: [2.35, 46.6], zoom: 4 }),
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.getCanvas().style.cursor = 'crosshair';
    map.on('click', (event) => {
      onChangeRef.current({
        latitude: Number(event.lngLat.lat.toFixed(6)),
        longitude: Number(event.lngLat.lng.toFixed(6)),
      });
    });
    return () => {
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    valueRef.current = value;
    const map = mapRef.current;
    if (!map) return;
    if (value === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const lngLat: [number, number] = [value.longitude, value.latitude];
    if (markerRef.current) markerRef.current.setLngLat(lngLat);
    else {
      const element = document.createElement('span');
      element.className = 'map-pin';
      markerRef.current = new Marker({ element }).setLngLat(lngLat).addTo(map);
    }
    if (!map.getBounds().contains(lngLat) || map.getZoom() < 10) {
      map.easeTo({ center: lngLat, zoom: Math.max(map.getZoom(), 14) });
    }
  }, [value, theme]);

  return <div ref={container} className="map-canvas" role="region" aria-label={label} />;
}
