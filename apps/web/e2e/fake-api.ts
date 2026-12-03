// SPDX-License-Identifier: AGPL-3.0-only
// An in-memory Dextérité API for the end-to-end tests, answered from page.route().
// Types only: the e2e tests run without building the domain package.
import type {
  AdminUser,
  Dex,
  Instance,
  Invitation,
  InvitationInput,
  Observation,
  ObservationInput,
  Role,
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
  /** Role of the signed-in user. */
  role?: Role;
  /** A new instance, without any account. */
  setupRequired?: boolean;
  /** Delay of every answer, in ms (to see the skeletons). */
  delay?: number;
}

export class FakeApi {
  user: User | null = null;
  observations: Observation[] = [];
  password = '';
  instance: Instance;
  invitations: Invitation[] = [];
  /** Accounts listed by the administration (the signed-in user aside). */
  others: AdminUser[] = [];
  delay: number;

  constructor(options: FakeApiOptions = {}) {
    this.delay = options.delay ?? 0;
    this.instance = { languages: ['en', 'fr'], setupRequired: options.setupRequired ?? false };
    if (options.signedIn) {
      this.user = {
        id: '01a23dbf-55ff-70a2-a53d-0564502db2ef',
        email: 'ada.lovelace@example.org',
        locale: null,
        defaultPhotoLicense: 'all-rights-reserved',
        role: options.role ?? 'user',
        createdAt: '2026-11-01T10:00:00Z',
      };
    }
  }

  /** An invitation link, active unless changed; returns its token. */
  addInvitation(values: Partial<Invitation> = {}): Invitation {
    const now = Date.now();
    const invitation: Invitation = {
      id: crypto.randomUUID(),
      token: `tok${String(this.invitations.length)}abcdefghijklmnopqrstu`,
      note: null,
      maxUses: 10,
      useCount: 0,
      expiresAt: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
      revokedAt: null,
      createdAt: new Date(now).toISOString(),
      createdBy: 'ada.lovelace@example.org',
      status: 'active',
      ...values,
    };
    this.invitations.unshift(invitation);
    return this.refresh(invitation);
  }

  private refresh(invitation: Invitation): Invitation {
    invitation.status =
      invitation.revokedAt !== null
        ? 'revoked'
        : invitation.useCount >= invitation.maxUses
          ? 'usedUp'
          : Date.parse(invitation.expiresAt) <= Date.now()
            ? 'expired'
            : 'active';
    return invitation;
  }

  private newUser(email: string, role: Role): User {
    return {
      id: crypto.randomUUID(),
      email,
      locale: null,
      defaultPhotoLicense: 'all-rights-reserved',
      role,
      createdAt: new Date().toISOString(),
    };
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
    if (method === 'POST' && path === '/setup') {
      if (!this.instance.setupRequired) {
        return json(409, { error: 'alreadySetUp', message: 'Already set up' });
      }
      const body = request.postDataJSON() as { email: string; password: string };
      this.user = this.newUser(body.email, 'admin');
      this.password = body.password;
      this.instance = { ...this.instance, setupRequired: false };
      return json(201, this.user);
    }
    const usable = (token: string | undefined) =>
      this.invitations.find((i) => i.token === token && this.refresh(i).status === 'active');
    const previewMatch = /^\/invitations\/([\w-]+)$/.exec(path);
    if (method === 'GET' && previewMatch) {
      const invitation = usable(previewMatch[1]);
      return invitation
        ? json(200, { expiresAt: invitation.expiresAt })
        : json(404, { error: 'invitationInvalid', message: 'No longer works' });
    }
    if (method === 'POST' && path === '/auth/signup') {
      const body = request.postDataJSON() as {
        email: string;
        password: string;
        invitation: string;
      };
      const invitation = usable(body.invitation);
      if (!invitation) {
        return json(403, { error: 'invitationInvalid', message: 'No longer works' });
      }
      invitation.useCount += 1;
      this.user = this.newUser(body.email, 'user');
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
    if (path.startsWith('/admin/')) {
      if (this.user.role !== 'admin') return json(403, { error: 'forbidden', message: 'No' });
      if (method === 'GET' && path === '/admin/users') {
        const me: AdminUser = {
          id: this.user.id,
          email: this.user.email,
          role: this.user.role,
          createdAt: this.user.createdAt,
          speciesCount: this.dex().total,
          lastSeenAt: new Date().toISOString(),
        };
        const role = url.searchParams.get('role');
        const q = (url.searchParams.get('q') ?? '').toLowerCase();
        const items = [...this.others, me].filter(
          (u) => (role === null || u.role === role) && u.email.toLowerCase().includes(q),
        );
        return json(200, { items, total: items.length });
      }
      if (method === 'GET' && path === '/admin/invitations') {
        const all = this.invitations.map((i) => this.refresh(i));
        const active = url.searchParams.get('status') === 'active';
        return json(200, active ? all.filter((i) => i.status === 'active') : all);
      }
      if (method === 'POST' && path === '/admin/invitations') {
        const body = request.postDataJSON() as InvitationInput;
        const invitation = this.addInvitation({
          maxUses: body.maxUses,
          expiresAt: body.expiresAt,
          note: body.note ?? null,
          createdBy: this.user.email,
        });
        return json(201, invitation);
      }
      const revokeMatch = /^\/admin\/invitations\/([\w-]+)\/revoke$/.exec(path);
      const invitation = this.invitations.find((i) => i.id === revokeMatch?.[1]);
      if (method === 'POST' && invitation) {
        invitation.revokedAt ??= new Date().toISOString();
        return json(200, this.refresh(invitation));
      }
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
