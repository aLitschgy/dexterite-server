// SPDX-License-Identifier: AGPL-3.0-only
import {
  CredentialsSchema,
  InvitationPreviewSchema,
  SignUpSchema,
  UserSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { clearSessionCookie, requestLanguage, setSessionCookie } from '../http/session.ts';
import { errorResponses, PASSWORD_RATE_LIMIT, type RouteContext } from './context.ts';

export const authRoutes: FastifyPluginCallbackTypebox<RouteContext> = (
  app,
  { config, accounts, admin },
  done,
) => {
  app.post(
    '/setup',
    {
      config: PASSWORD_RATE_LIMIT,
      schema: {
        tags: ['auth'],
        summary: 'Create the first account, an administrator, and log in',
        description:
          'Only while the instance has no account (`setupRequired` of `GET /instance`); 409 after.',
        body: CredentialsSchema,
        response: { 201: UserSchema, ...errorResponses(400, 409, 429) },
      },
    },
    async (request, reply) => {
      const { user, session } = await accounts.setUp(
        request.body,
        requestLanguage(request, config),
      );
      setSessionCookie(reply, config, session);
      return reply.status(201).send(user);
    },
  );

  app.get(
    '/invitations/:token',
    {
      schema: {
        tags: ['auth'],
        summary: 'Check an invitation link before signing up with it',
        params: Type.Object({ token: Type.String({ maxLength: 128 }) }),
        response: { 200: InvitationPreviewSchema, ...errorResponses(404) },
      },
    },
    (request) => admin.previewInvitation(request.params.token),
  );

  app.post(
    '/auth/signup',
    {
      config: PASSWORD_RATE_LIMIT,
      schema: {
        tags: ['auth'],
        summary: 'Create an account with an invitation link, and log in',
        body: SignUpSchema,
        response: { 201: UserSchema, ...errorResponses(400, 403, 409, 429) },
      },
    },
    async (request, reply) => {
      const { user, session } = await accounts.signUp(
        request.body,
        requestLanguage(request, config),
      );
      setSessionCookie(reply, config, session);
      return reply.status(201).send(user);
    },
  );

  app.post(
    '/auth/login',
    {
      config: PASSWORD_RATE_LIMIT,
      schema: {
        tags: ['auth'],
        summary: 'Log in; sets the session cookie',
        body: CredentialsSchema,
        response: { 200: UserSchema, ...errorResponses(400, 401, 429) },
      },
    },
    async (request, reply) => {
      const { user, session } = await accounts.logIn(request.body);
      setSessionCookie(reply, config, session);
      return user;
    },
  );

  app.post(
    '/auth/logout',
    {
      schema: {
        tags: ['auth'],
        summary: 'Log out; closes the session',
        response: { 204: Type.Null() },
      },
    },
    async (request, reply) => {
      if (request.sessionToken) await accounts.logOut(request.sessionToken);
      clearSessionCookie(reply, config);
      return reply.status(204).send(null);
    },
  );
  done();
};
