// SPDX-License-Identifier: AGPL-3.0-only
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config.ts';
import type { Db } from './db/database.ts';
import { healthRoutes } from './routes/health.ts';

export interface AppDependencies {
  config: Config;
  db: Db;
}

export async function buildApp({ config }: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: config.logLevel } });
  await app.register(healthRoutes, { prefix: '/api' });
  return app;
}
