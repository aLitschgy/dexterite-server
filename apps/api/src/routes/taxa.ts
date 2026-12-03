// SPDX-License-Identifier: AGPL-3.0-only
import {
  CreditsSchema,
  InstanceSchema,
  LanguageQuerySchema,
  TaxonDetailSchema,
  TaxonSearchQuerySchema,
  TaxonSearchResultSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { requestLanguage } from '../http/session.ts';
import { errorResponses, type RouteContext } from './context.ts';

/** Public routes: the reference data and the instance. */
export const taxonRoutes: FastifyPluginCallbackTypebox<RouteContext> = (
  app,
  { config, accounts, taxa },
  done,
) => {
  app.get(
    '/taxa/search',
    {
      schema: {
        tags: ['taxa'],
        summary: 'Search species by common name (in the language) or scientific name',
        querystring: TaxonSearchQuerySchema,
        response: { 200: Type.Array(TaxonSearchResultSchema), ...errorResponses(400) },
      },
    },
    (request) =>
      taxa.search(
        request.query.q,
        requestLanguage(request, config, request.query.lang),
        request.query.limit,
      ),
  );

  app.get(
    '/taxa/:id',
    {
      schema: {
        tags: ['taxa'],
        summary: 'A taxon with its classification and its names',
        params: Type.Object({ id: Type.Integer({ minimum: 1 }) }),
        querystring: Type.Object(
          { lang: Type.Optional(LanguageQuerySchema) },
          { additionalProperties: false },
        ),
        response: { 200: TaxonDetailSchema, ...errorResponses(400, 404) },
      },
    },
    (request) =>
      taxa.detail(request.params.id, requestLanguage(request, config, request.query.lang)),
  );

  app.get(
    '/credits',
    {
      schema: {
        tags: ['instance'],
        summary: 'Datasets of the reference data, with their licenses',
        response: { 200: CreditsSchema },
      },
    },
    () => taxa.credits(),
  );

  app.get(
    '/instance',
    {
      schema: {
        tags: ['instance'],
        summary: 'Languages of this instance, and whether it still needs its first account',
        response: { 200: InstanceSchema },
      },
    },
    async () => ({
      languages: [...config.languages],
      setupRequired: await accounts.setupRequired(),
    }),
  );
  done();
};
