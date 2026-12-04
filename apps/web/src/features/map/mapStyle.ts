// SPDX-License-Identifier: AGPL-3.0-only
// Map styles (OpenFreeMap, OpenStreetMap data, ODbL) and theme colours for MapLibre.

export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

/** Resolves var(--x) chains: MapLibre needs plain colours. */
export function resolvedColor(variable: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${variable})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || '#888';
}

/** Whether this browser can draw a MapLibre map (not in jsdom, nor without WebGL). */
export function canShowMap(): boolean {
  if (typeof window === 'undefined' || !('WebGLRenderingContext' in window)) return false;
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null || canvas.getContext('webgl') !== null;
  } catch {
    return false;
  }
}
