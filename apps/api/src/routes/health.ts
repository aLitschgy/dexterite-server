// SPDX-License-Identifier: AGPL-3.0-only
import type { FastifyPluginCallback } from 'fastify';

export const healthRoutes: FastifyPluginCallback = (app, _options, done) => {
  app.get('/health', () => ({ status: 'ok' }));
  done();
};
