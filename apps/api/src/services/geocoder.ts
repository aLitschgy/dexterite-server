// SPDX-License-Identifier: AGPL-3.0-only
// Place names of positions, from an optional Photon-compatible reverse geocoder
// (https://github.com/komoot/photon). Best effort: any failure gives no name.
import type { Location } from '@dexterite/domain';
import type { SettingsService } from './settings.ts';

const TIMEOUT_MS = 3000;
const MAX_LENGTH = 200;

interface PhotonProperties {
  name?: string;
  street?: string;
  housenumber?: string;
  locality?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
}

/** "Name, City" from the properties of a Photon feature; null when there is nothing useful. */
export function placeLabel(properties: PhotonProperties): string | null {
  const street =
    properties.street !== undefined
      ? [properties.housenumber, properties.street].filter(Boolean).join(' ')
      : undefined;
  const primary = properties.name ?? street ?? properties.locality ?? properties.district;
  const area = properties.city ?? properties.county ?? properties.state ?? properties.country;
  const parts = [primary, area].filter(
    (part, index, all): part is string =>
      typeof part === 'string' && part.trim() !== '' && all.indexOf(part) === index,
  );
  if (parts.length === 0) return null;
  return parts.join(', ').slice(0, MAX_LENGTH);
}

export type Fetch = typeof fetch;

export class GeocoderService {
  private readonly settings: SettingsService;
  private readonly fetchImpl: Fetch;

  constructor(settings: SettingsService, fetchImpl: Fetch = fetch) {
    this.settings = settings;
    this.fetchImpl = fetchImpl;
  }

  /** The place name of a position in a language, or null. Never throws. */
  async placeName(location: Location, lang: string): Promise<string | null> {
    const { geocoderUrl } = await this.settings.get();
    if (geocoderUrl === null) return null;
    try {
      // Photon only knows some languages: without one, names are in the local language.
      const response =
        (await this.request(geocoderUrl, location, lang)) ??
        (await this.request(geocoderUrl, location, null));
      if (response === null) return null;
      const body = (await response.json()) as {
        features?: { properties?: PhotonProperties }[];
      };
      const properties = body.features?.[0]?.properties;
      return properties === undefined ? null : placeLabel(properties);
    } catch {
      return null;
    }
  }

  private async request(
    base: string,
    location: Location,
    lang: string | null,
  ): Promise<Response | null> {
    const url = new URL(`${base}/reverse`);
    url.searchParams.set('lat', String(location.latitude));
    url.searchParams.set('lon', String(location.longitude));
    if (lang !== null) url.searchParams.set('lang', lang);
    url.searchParams.set('limit', '1');
    const response = await this.fetchImpl(url, {
      headers: { accept: 'application/json', 'user-agent': 'Dexterite' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? response : null;
  }
}
