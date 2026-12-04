// SPDX-License-Identifier: AGPL-3.0-only
// An API instance on its own test database, loaded with the woodpeckers bundle. Sign-up
// needs an invitation: test clients share one with plenty of uses.
import { randomBytes } from 'node:crypto';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import type { Db } from '../src/db/database.ts';
import { openBundle } from '../src/reference/bundle.ts';
import { importBundle } from '../src/reference/import.ts';
import type { Fetch } from '../src/services/geocoder.ts';
import { type BundleContent, woodpeckers, writeBundle } from './bundle.ts';
import { createTestDatabase } from './database.ts';

export const MAJOR = 24779681;
export const MINOR = 24779682;
export const PASSWORD = 'correct horse battery';

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  config: Config;
  /** The taxon id of a GBIF key. */
  taxonId(gbifKey: number): Promise<number>;
  /** Inserts an invitation link (by default 1000 uses for a week); returns its token. */
  invitation(values?: {
    maxUses?: number;
    useCount?: number;
    expiresAt?: Date;
    revokedAt?: Date | null;
  }): Promise<string>;
  /** A client whose `signUp` uses a shared invitation link. */
  client(): TestClient;
  /** A client signed up and promoted to administrator. */
  admin(email: string): Promise<TestClient>;
  close(): Promise<void>;
}

export async function createTestApp(
  options: {
    config?: Partial<Config>;
    bundle?: Pick<BundleContent, 'taxa' | 'names' | 'datasets'>;
    /** Answers the calls to the reverse geocoder. */
    fetchImpl?: Fetch;
  } = {},
): Promise<TestApp> {
  const database = await createTestDatabase();
  const pgClient = new pg.Client({ connectionString: database.url });
  await pgClient.connect();
  try {
    await importBundle(
      pgClient,
      await openBundle(await writeBundle(options.bundle ?? woodpeckers())),
    );
  } finally {
    await pgClient.end();
  }
  const config: Config = {
    ...loadConfig({ DATABASE_URL: database.url }),
    logLevel: 'silent',
    secureCookies: false,
    ...options.config,
  };
  const app = await buildApp({
    config,
    db: database.db,
    ...(options.fetchImpl !== undefined && { fetchImpl: options.fetchImpl }),
  });
  const db = database.db;
  const invitation: TestApp['invitation'] = async (values = {}) => {
    const token = randomBytes(18).toString('base64url');
    await db
      .insertInto('invitation')
      .values({
        token,
        max_uses: values.maxUses ?? 1000,
        use_count: values.useCount ?? 0,
        expires_at: values.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        revoked_at: values.revokedAt ?? null,
      })
      .execute();
    return token;
  };
  let shared: Promise<string> | undefined;
  const client = () => new TestClient(app, () => (shared ??= invitation()));
  return {
    app,
    db: database.db,
    config,
    async taxonId(gbifKey) {
      const row = await database.db
        .selectFrom('taxon')
        .select('id')
        .where('gbif_key', '=', gbifKey)
        .executeTakeFirstOrThrow();
      return row.id;
    },
    invitation,
    client,
    async admin(email) {
      const admin = client();
      const { id } = await admin.signUp(email);
      await db.updateTable('app_user').set({ role: 'admin' }).where('id', '=', id).execute();
      return admin;
    },
    async close() {
      await app.close();
      await database.drop();
    },
  };
}

let nextAddress = 1;

/** Sends requests like a browser: keeps the session cookie. */
export class TestClient {
  private readonly app: FastifyInstance;
  private readonly invitation: () => Promise<string>;
  /** Each client has its own address, so that rate limits apply to one client only. */
  private readonly remoteAddress = `10.0.${String(nextAddress >> 8)}.${String(nextAddress++ & 255)}`;
  cookie: string | null = null;

  constructor(app: FastifyInstance, invitation: () => Promise<string>) {
    this.app = app;
    this.invitation = invitation;
  }

  async request(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: unknown,
    headers: Record<string, string> = {},
  ): Promise<LightMyRequestResponse> {
    const options: InjectOptions = {
      method,
      url,
      headers: this.cookie ? { cookie: this.cookie, ...headers } : headers,
      remoteAddress: this.remoteAddress,
    };
    if (payload !== undefined) options.payload = payload as NonNullable<InjectOptions['payload']>;
    const response = await this.app.inject(options);
    const cookies: { name: string; value: string; expires?: Date }[] = response.cookies;
    const setCookie = cookies.find((cookie) => cookie.name === 'dexterite_session');
    if (setCookie) {
      const expired =
        setCookie.value === '' || (setCookie.expires && setCookie.expires <= new Date());
      this.cookie = expired ? null : `${setCookie.name}=${setCookie.value}`;
    }
    return response;
  }

  get = (url: string, headers?: Record<string, string>) =>
    this.request('GET', url, undefined, headers);
  post = (url: string, payload?: unknown, headers?: Record<string, string>) =>
    this.request('POST', url, payload, headers);
  patch = (url: string, payload: unknown) => this.request('PATCH', url, payload);
  delete = (url: string, payload?: unknown) => this.request('DELETE', url, payload);

  /** Creates an account with the shared invitation link and keeps its session. */
  async signUp(email: string, password = PASSWORD): Promise<{ id: string }> {
    const invitation = await this.invitation();
    const response = await this.post('/api/v1/auth/signup', { email, password, invitation });
    if (response.statusCode !== 201) throw new Error(`Sign-up failed: ${response.body}`);
    return response.json<{ id: string }>();
  }
}
