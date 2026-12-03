// SPDX-License-Identifier: AGPL-3.0-only
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config.ts';
import { healthRoutes } from './routes/health.ts';

export async function buildApp(config: Config): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: config.logLevel } });
  await app.register(healthRoutes, { prefix: '/api' });
  return app;
}
