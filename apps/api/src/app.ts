// SPDX-License-Identifier: AGPL-3.0-only
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import { type Config, packageVersion } from './config.ts';
import type { Db } from './db/database.ts';
import { HttpError, registerErrorHandling } from './http/errors.ts';
import { registerSharedSchemas } from './http/schemas.ts';
import { registerSessions, SESSION_COOKIE } from './http/session.ts';
import { registerWebapp } from './http/webapp.ts';
import { accountRoutes } from './routes/account.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import type { RouteContext } from './routes/context.ts';
import { healthRoutes } from './routes/health.ts';
import { observationRoutes } from './routes/observations.ts';
import { taxonRoutes } from './routes/taxa.ts';
import { AccountService } from './services/accounts.ts';
import { AdminService } from './services/admin.ts';
import { type Fetch, GeocoderService } from './services/geocoder.ts';
import { ObservationService } from './services/observations.ts';
import { SettingsService } from './services/settings.ts';
import { TaxonService } from './services/taxa.ts';

export interface AppDependencies {
  config: Config;
  db: Db;
  /** Used to call the reverse geocoder; replaced in tests. */
  fetchImpl?: Fetch;
}

export const API_PREFIX = '/api/v1';

export async function buildApp({
  config,
  db,
  fetchImpl,
}: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ['req.headers.cookie', 'res.headers["set-cookie"]'] },
    trustProxy: config.trustProxy,
    ajv: {
      // Report every problem of a form at once; unknown properties are dropped.
      customOptions: { allErrors: true },
    },
  });

  await app.register(cookie);
  await app.register(rateLimit, {
    // Only the routes that check a password are limited (see PASSWORD_RATE_LIMIT).
    global: false,
    errorResponseBuilder: (_request, context) =>
      new HttpError(429, 'rateLimited', `Too many attempts, retry in ${context.after}`),
  });
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Dextérité API',
        description:
          'Accounts, invitations, species search, observations and dex of a Dextérité instance.',
        version: packageVersion(),
        license: { name: 'AGPL-3.0-only', identifier: 'AGPL-3.0-only' },
      },
      components: {
        securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE } },
      },
    },
    // Shared schemas keep the name given by the domain package.
    refResolver: {
      buildLocalReference: (json, _baseUri, _fragment, index) =>
        typeof json.$id === 'string' ? json.$id : `def-${String(index)}`,
    },
  });

  // Basic hardening of every answer, pages and API alike.
  app.addHook('onSend', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'same-origin');
    reply.header('x-frame-options', 'DENY');
  });

  registerErrorHandling(app, { webapp: config.webDir !== null });
  if (config.webDir !== null) await registerWebapp(app, config.webDir);
  registerSharedSchemas(app);
  const settings = new SettingsService(db, config);
  const geocoder = new GeocoderService(settings, fetchImpl);
  const context: RouteContext = {
    config,
    accounts: new AccountService(db, config, settings),
    admin: new AdminService(db, config),
    observations: new ObservationService(db, geocoder),
    taxa: new TaxonService(db),
    settings,
    geocoder,
  };
  registerSessions(app, config, context.accounts);

  await app.register(healthRoutes, { prefix: '/api' });
  await app.register(
    async (api) => {
      await api.register(authRoutes, context);
      await api.register(accountRoutes, context);
      await api.register(taxonRoutes, context);
      await api.register(observationRoutes, context);
      await api.register(adminRoutes, context);
    },
    { prefix: API_PREFIX },
  );
  return app;
}
