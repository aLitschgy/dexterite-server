// SPDX-License-Identifier: AGPL-3.0-only
// An in-memory Dextérité API for the end-to-end tests, answered from page.route().
import type {
  Dex,
  Instance,
  Observation,
  ObservationInput,
  TaxonDetail,
  TaxonSummary,
  User,
} from '@dexterite/domain';
import type { Page, Route } from '@playwright/test';

export const TAXA: TaxonSummary[] = [
  {
    id: 11,
    gbifKey: 2477968,
    rank: 'species',
    scientificName: 'Dendrocopos major',
    authorship: '(Linnaeus, 1758)',
    commonName: 'Great Spotted Woodpecker',
    displayGroup: 'birds',
    iucnStatus: 'LC',
  },
  {
    id: 12,
    gbifKey: 2477969,
    rank: 'species',
    scientificName: 'Dryobates minor',
    authorship: null,
    commonName: null,
    displayGroup: 'birds',
    iucnStatus: null,
  },
  {
    id: 13,
    gbifKey: 5219243,
    rank: 'species',
    scientificName: 'Vulpes vulpes',
    authorship: null,
    commonName: 'Red Fox',
    displayGroup: 'mammals',
    iucnStatus: 'LC',
  },
];

export interface FakeApiOptions {
  /** Start with a session. */
  signedIn?: boolean;
  /** Delay of every answer, in ms (to see the skeletons). */
  delay?: number;
}

export class FakeApi {
  user: User | null = null;
  observations: Observation[] = [];
  password = '';
  instance: Instance = { languages: ['en', 'fr'], signup: 'open' };
  delay: number;

  constructor(options: FakeApiOptions = {}) {
    this.delay = options.delay ?? 0;
    if (options.signedIn) {
      this.user = {
        id: '01a23dbf-55ff-70a2-a53d-0564502db2ef',
        email: 'ada.lovelace@example.org',
        locale: null,
        defaultPhotoLicense: 'all-rights-reserved',
        createdAt: '2026-11-01T10:00:00Z',
      };
    }
  }

  addObservation(taxonId: number, location: Observation['location'] = null): Observation {
    const taxon = TAXA.find((t) => t.id === taxonId);
    if (!taxon) throw new Error(`Unknown taxon ${taxonId}`);
    const now = new Date().toISOString();
    const observation: Observation = {
      id: crypto.randomUUID(),
      taxon,
      observedAt: now,
      location,
      locationPrecision: null,
      method: 'manual',
      notes: null,
      createdAt: now,
      updatedAt: now,
    };
    this.observations.unshift(observation);
    return observation;
  }

  dex(): Dex {
    const byTaxon = new Map<number, Dex['entries'][number]>();
    for (const o of this.observations) {
      const current = byTaxon.get(o.taxon.id);
      if (current) current.observationCount += 1;
      else
        byTaxon.set(o.taxon.id, {
          taxon: o.taxon,
          firstObservedAt: o.observedAt,
          lastObservedAt: o.observedAt,
          observationCount: 1,
        });
    }
    return { entries: [...byTaxon.values()], total: byTaxon.size };
  }

  async install(page: Page): Promise<void> {
    // Map tiles stay offline: the map page must work without them.
    await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
    await page.route('**/api/v1/**', (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    if (this.delay > 0) await new Promise((resolve) => setTimeout(resolve, this.delay));
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const json = (status: number, body?: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const unauthenticated = () => json(401, { error: 'unauthenticated', message: 'No session' });

    if (method === 'GET' && path === '/instance') return json(200, this.instance);
    if (method === 'POST' && path === '/auth/signup') {
      const body = request.postDataJSON() as { email: string; password: string };
      this.user = {
        id: crypto.randomUUID(),
        email: body.email,
        locale: null,
        defaultPhotoLicense: 'all-rights-reserved',
        createdAt: new Date().toISOString(),
      };
      this.password = body.password;
      return json(201, this.user);
    }
    if (method === 'POST' && path === '/auth/logout') {
      this.user = null;
      return json(204);
    }
    if (!this.user) return unauthenticated();

    if (method === 'GET' && path === '/account') return json(200, this.user);
    if (method === 'PATCH' && path === '/account') {
      this.user = { ...this.user, ...(request.postDataJSON() as Partial<User>) };
      return json(200, this.user);
    }
    if (method === 'GET' && path === '/dex') return json(200, this.dex());
    if (method === 'GET' && path === '/taxa/search') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const results = TAXA.filter((t) =>
        [t.commonName, t.scientificName].some((name) => name?.toLowerCase().includes(q)),
      ).map((taxon) => ({ taxon, matchedName: taxon.commonName ?? taxon.scientificName }));
      return json(200, results);
    }
    const taxonMatch = /^\/taxa\/(\d+)$/.exec(path);
    if (method === 'GET' && taxonMatch) {
      const taxon = TAXA.find((t) => t.id === Number(taxonMatch[1]));
      if (!taxon) return json(404, { error: 'notFound', message: 'Taxon not found' });
      const detail: TaxonDetail = {
        taxon,
        wikidataQid: null,
        photoObservations: 500,
        active: true,
        ancestors: [
          { id: 1, rank: 'kingdom', scientificName: 'Animalia', commonName: null },
          {
            id: 2,
            rank: 'genus',
            scientificName: taxon.scientificName.split(' ')[0] ?? '',
            commonName: null,
          },
        ],
        names: taxon.commonName
          ? [
              {
                name: taxon.commonName,
                isPreferred: true,
                source: 'wikidata',
                author: null,
                license: 'CC0-1.0',
              },
            ]
          : [],
      };
      return json(200, detail);
    }
    if (method === 'GET' && path === '/observations') {
      const taxonId = url.searchParams.get('taxonId');
      const items = this.observations.filter(
        (o) => taxonId === null || o.taxon.id === Number(taxonId),
      );
      return json(200, { items, total: items.length });
    }
    if (method === 'POST' && path === '/observations') {
      const body = request.postDataJSON() as ObservationInput;
      const observation = this.addObservation(body.taxonId, body.location ?? null);
      Object.assign(observation, { observedAt: body.observedAt, notes: body.notes ?? null });
      return json(201, observation);
    }
    const observationMatch = /^\/observations\/([\w-]+)$/.exec(path);
    if (method === 'DELETE' && observationMatch) {
      this.observations = this.observations.filter((o) => o.id !== observationMatch[1]);
      return json(204);
    }
    if (method === 'GET' && path === '/credits') {
      return json(200, {
        release: { version: '2026-12-03', importedAt: '2026-12-03T10:00:00Z' },
        datasets: [
          {
            source: 'gbif',
            title: 'GBIF Backbone Taxonomy',
            role: 'taxonomy',
            license: 'CC-BY-4.0',
            doi: '10.15468/39omei',
            url: null,
          },
        ],
      });
    }
    return json(404, { error: 'notFound', message: `No fake route for ${method} ${path}` });
  }
}
