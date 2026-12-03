// SPDX-License-Identifier: AGPL-3.0-only
// Starts PostgreSQL (the project's db image) once for the database tests and migrates a
// template database; each test file then copies it (see `database.ts`).
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { GenericContainer } from 'testcontainers';
import type { TestProject } from 'vitest/node';
import { migrateToLatest } from '../src/db/migrate.ts';

export const TEMPLATE_DATABASE = 'dexterite_template';
const IMAGE = 'dexterite-db:test';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Connection URL of the `postgres` maintenance database of the test server. */
    adminDatabaseUrl: string;
  }
}

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

let container: StartedPostgreSqlContainer | undefined;

export async function setup(project: TestProject): Promise<void> {
  const context = fileURLToPath(new URL('../../../docker/db', import.meta.url));
  await GenericContainer.fromDockerfile(context).build(IMAGE, { deleteOnExit: false });
  container = await new PostgreSqlContainer(IMAGE).start();

  const adminUrl = withDatabase(container.getConnectionUri(), 'postgres');
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${TEMPLATE_DATABASE}`);
  await admin.end();

  const db = new Kysely<unknown>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ connectionString: withDatabase(adminUrl, TEMPLATE_DATABASE), max: 1 }),
    }),
  });
  try {
    await migrateToLatest(db);
  } finally {
    await db.destroy();
  }
  project.provide('adminDatabaseUrl', adminUrl);
}

export async function teardown(): Promise<void> {
  await container?.stop();
}
