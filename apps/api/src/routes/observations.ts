// SPDX-License-Identifier: AGPL-3.0-only
import {
  DexQuerySchema,
  DexSchema,
  LanguageQuerySchema,
  ObservationInputSchema,
  ObservationListQuerySchema,
  ObservationListSchema,
  ObservationPatchSchema,
  ObservationSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { requestLanguage, requireUser } from '../http/session.ts';
import { errorResponses, type RouteContext, SESSION } from './context.ts';

const IdParams = Type.Object({ id: Type.String({ format: 'uuid' }) });
const LangQuery = Type.Object(
  { lang: Type.Optional(LanguageQuerySchema) },
  { additionalProperties: false },
);

export const observationRoutes: FastifyPluginCallbackTypebox<RouteContext> = (
  app,
  { config, observations },
  done,
) => {
  app.post(
    '/observations',
    {
      schema: {
        tags: ['observations'],
        summary: 'Check off a species by hand',
        security: SESSION,
        querystring: LangQuery,
        body: ObservationInputSchema,
        response: { 201: ObservationSchema, ...errorResponses(400, 401) },
      },
    },
    async (request, reply) => {
      const { user } = requireUser(request);
      const lang = requestLanguage(request, config, request.query.lang);
      return reply.status(201).send(await observations.create(user.id, request.body, lang));
    },
  );

  app.get(
    '/observations',
    {
      schema: {
        tags: ['observations'],
        summary: 'Observations of the user, most recent first',
        security: SESSION,
        querystring: ObservationListQuerySchema,
        response: { 200: ObservationListSchema, ...errorResponses(400, 401) },
      },
    },
    (request) => {
      const { user } = requireUser(request);
      const lang = requestLanguage(request, config, request.query.lang);
      return observations.list(user.id, request.query, lang);
    },
  );

  app.get(
    '/observations/:id',
    {
      schema: {
        tags: ['observations'],
        summary: 'An observation of the user',
        security: SESSION,
        params: IdParams,
        querystring: LangQuery,
        response: { 200: ObservationSchema, ...errorResponses(400, 401, 404) },
      },
    },
    (request) => {
      const { user } = requireUser(request);
      const lang = requestLanguage(request, config, request.query.lang);
      return observations.find(user.id, request.params.id, lang);
    },
  );

  app.patch(
    '/observations/:id',
    {
      schema: {
        tags: ['observations'],
        summary: 'Change an observation; null clears a field',
        security: SESSION,
        params: IdParams,
        querystring: LangQuery,
        body: ObservationPatchSchema,
        response: { 200: ObservationSchema, ...errorResponses(400, 401, 404) },
      },
    },
    (request) => {
      const { user } = requireUser(request);
      const lang = requestLanguage(request, config, request.query.lang);
      return observations.update(user.id, request.params.id, request.body, lang);
    },
  );

  app.delete(
    '/observations/:id',
    {
      schema: {
        tags: ['observations'],
        summary: 'Delete an observation',
        security: SESSION,
        params: IdParams,
        response: { 204: Type.Null(), ...errorResponses(400, 401, 404) },
      },
    },
    async (request, reply) => {
      await observations.delete(requireUser(request).user.id, request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/dex',
    {
      schema: {
        tags: ['observations'],
        summary: 'Species seen by the user, filtered by group, period and area',
        security: SESSION,
        querystring: DexQuerySchema,
        response: { 200: DexSchema, ...errorResponses(400, 401) },
      },
    },
    (request) => {
      const { user } = requireUser(request);
      const lang = requestLanguage(request, config, request.query.lang);
      return observations.dex(user.id, request.query, lang);
    },
  );
  done();
};
