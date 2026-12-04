// SPDX-License-Identifier: AGPL-3.0-only
import {
  CreditsSchema,
  InstanceSchema,
  LanguageQuerySchema,
  PlaceQuerySchema,
  PlaceSchema,
  TaxonDetailSchema,
  TaxonSearchQuerySchema,
  TaxonSearchResultSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { requestLanguage, requireUser } from '../http/session.ts';
import { errorResponses, type RouteContext, SESSION } from './context.ts';

/** Public routes: the reference data and the instance. */
export const taxonRoutes: FastifyPluginCallbackTypebox<RouteContext> = (
  app,
  { config, accounts, taxa, settings, geocoder },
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
    async () => {
      const current = await settings.get();
      return {
        languages: [...config.languages],
        setupRequired: await accounts.setupRequired(),
        name: current.name,
        contactEmail: current.contactEmail,
        defaultLanguage: current.defaultLanguage,
        version: config.version,
      };
    },
  );

  app.get(
    '/places/reverse',
    {
      schema: {
        tags: ['observations'],
        summary: 'Place name of a position, from the reverse geocoder of the instance',
        description:
          'The name is null when the instance has no geocoder, or when it found nothing. ' +
          'Observations get the same name when they are saved.',
        security: SESSION,
        querystring: PlaceQuerySchema,
        response: { 200: PlaceSchema, ...errorResponses(400, 401) },
      },
    },
    async (request) => {
      requireUser(request);
      const { latitude, longitude, lang } = request.query;
      const language = requestLanguage(request, config, lang);
      return { name: await geocoder.placeName({ latitude, longitude }, language) };
    },
  );
  done();
};
