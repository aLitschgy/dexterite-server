// SPDX-License-Identifier: AGPL-3.0-only
import {
  AccountDeletionSchema,
  AccountExportSchema,
  LanguageQuerySchema,
  PasswordChangeSchema,
  UserSchema,
  UserSettingsPatchSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { toUser } from '../services/accounts.ts';
import { clearSessionCookie, requestLanguage, requireUser } from '../http/session.ts';
import { errorResponses, PASSWORD_RATE_LIMIT, type RouteContext, SESSION } from './context.ts';

export const accountRoutes: FastifyPluginCallbackTypebox<RouteContext> = (
  app,
  { config, accounts },
  done,
) => {
  app.get(
    '/account',
    {
      schema: {
        tags: ['account'],
        summary: 'The logged-in user',
        security: SESSION,
        response: { 200: UserSchema, ...errorResponses(401) },
      },
    },
    (request) => toUser(requireUser(request).user),
  );

  app.patch(
    '/account',
    {
      schema: {
        tags: ['account'],
        summary: 'Change the settings of the account',
        security: SESSION,
        body: UserSettingsPatchSchema,
        response: { 200: UserSchema, ...errorResponses(400, 401) },
      },
    },
    (request) => accounts.updateSettings(requireUser(request).user, request.body),
  );

  app.post(
    '/account/password',
    {
      config: PASSWORD_RATE_LIMIT,
      schema: {
        tags: ['account'],
        summary: 'Change the password; closes the other sessions',
        security: SESSION,
        body: PasswordChangeSchema,
        response: { 204: Type.Null(), ...errorResponses(400, 401, 429) },
      },
    },
    async (request, reply) => {
      const { user, sessionToken } = requireUser(request);
      await accounts.changePassword(user, sessionToken, request.body);
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/account/export',
    {
      schema: {
        tags: ['account'],
        summary: 'Download everything stored about the account (JSON)',
        security: SESSION,
        querystring: Type.Object(
          { lang: Type.Optional(LanguageQuerySchema) },
          { additionalProperties: false },
        ),
        response: { 200: AccountExportSchema, ...errorResponses(401) },
      },
    },
    async (request, reply) => {
      const { user } = requireUser(request);
      const data = await accounts.export(
        user,
        requestLanguage(request, config, request.query.lang),
      );
      const day = data.exportedAt.slice(0, 10);
      void reply.header('content-disposition', `attachment; filename="dexterite-${day}.json"`);
      return data;
    },
  );

  app.delete(
    '/account',
    {
      config: PASSWORD_RATE_LIMIT,
      schema: {
        tags: ['account'],
        summary: 'Delete the account and all its observations',
        security: SESSION,
        description: 'Refused with 409 `lastAdmin` for the only administrator.',
        body: AccountDeletionSchema,
        response: { 204: Type.Null(), ...errorResponses(400, 401, 409, 429) },
      },
    },
    async (request, reply) => {
      await accounts.deleteAccount(requireUser(request).user, request.body.password);
      clearSessionCookie(reply, config);
      return reply.status(204).send(null);
    },
  );
  done();
};
