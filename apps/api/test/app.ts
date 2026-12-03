// SPDX-License-Identifier: AGPL-3.0-only
// An API instance on its own test database, loaded with the woodpeckers bundle.
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import type { Db } from '../src/db/database.ts';
import { openBundle } from '../src/reference/bundle.ts';
import { importBundle } from '../src/reference/import.ts';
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
  client(): TestClient;
  close(): Promise<void>;
}

export async function createTestApp(
  options: {
    config?: Partial<Config>;
    bundle?: Pick<BundleContent, 'taxa' | 'names' | 'datasets'>;
  } = {},
): Promise<TestApp> {
  const database = await createTestDatabase();
  const client = new pg.Client({ connectionString: database.url });
  await client.connect();
  try {
    await importBundle(
      client,
      await openBundle(await writeBundle(options.bundle ?? woodpeckers())),
    );
  } finally {
    await client.end();
  }
  const config: Config = {
    ...loadConfig({ DATABASE_URL: database.url }),
    logLevel: 'silent',
    secureCookies: false,
    ...options.config,
  };
  const app = await buildApp({ config, db: database.db });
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
    client: () => new TestClient(app),
    async close() {
      await app.close();
      await database.drop();
    },
  };
}

/** Sends requests like a browser: keeps the session cookie. */
export class TestClient {
  private readonly app: FastifyInstance;
  cookie: string | null = null;

  constructor(app: FastifyInstance) {
    this.app = app;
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

  /** Creates an account and keeps its session. */
  async signUp(email: string, password = PASSWORD): Promise<{ id: string }> {
    const response = await this.post('/api/v1/auth/signup', { email, password });
    if (response.statusCode !== 201) throw new Error(`Sign-up failed: ${response.body}`);
    return response.json<{ id: string }>();
  }
}
