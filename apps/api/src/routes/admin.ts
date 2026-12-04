// SPDX-License-Identifier: AGPL-3.0-only
import {
  AdminUserListSchema,
  AdminUserQuerySchema,
  InvitationInputSchema,
  InvitationListQuerySchema,
  InvitationSchema,
} from '@dexterite/domain';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { Type } from 'typebox';
import { requireUser } from '../http/session.ts';
import { requireAdmin } from '../services/admin.ts';
import { errorResponses, type RouteContext, SESSION } from './context.ts';

const IdParams = Type.Object({ id: Type.String({ format: 'uuid' }) });

const adminOf = (request: FastifyRequest) => requireAdmin(requireUser(request).user);

/** Administrators only: accounts and invitation links. */
export const adminRoutes: FastifyPluginCallbackTypebox<RouteContext> = (app, { admin }, done) => {
  app.get(
    '/admin/users',
    {
      schema: {
        tags: ['admin'],
        summary: 'Accounts of the instance, newest first',
        security: SESSION,
        querystring: AdminUserQuerySchema,
        response: { 200: AdminUserListSchema, ...errorResponses(400, 401, 403) },
      },
    },
    (request) => {
      adminOf(request);
      return admin.listUsers(request.query);
    },
  );

  app.get(
    '/admin/invitations',
    {
      schema: {
        tags: ['admin'],
        summary: 'Invitation links, newest first; `status=active` keeps those that still work',
        security: SESSION,
        querystring: InvitationListQuerySchema,
        response: { 200: Type.Array(InvitationSchema), ...errorResponses(400, 401, 403) },
      },
    },
    (request) => {
      adminOf(request);
      return admin.listInvitations({ activeOnly: request.query.status === 'active' });
    },
  );

  app.post(
    '/admin/invitations',
    {
      schema: {
        tags: ['admin'],
        summary: 'Create an invitation link',
        description: 'The expiry must be in the future, within 365 days.',
        security: SESSION,
        body: InvitationInputSchema,
        response: { 201: InvitationSchema, ...errorResponses(400, 401, 403) },
      },
    },
    async (request, reply) => {
      const invitation = await admin.createInvitation(adminOf(request), request.body);
      return reply.status(201).send(invitation);
    },
  );

  app.post(
    '/admin/invitations/:id/revoke',
    {
      schema: {
        tags: ['admin'],
        summary: 'Revoke an invitation link: nobody can sign up with it any more',
        security: SESSION,
        params: IdParams,
        response: { 200: InvitationSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    (request) => {
      adminOf(request);
      return admin.revokeInvitation(request.params.id);
    },
  );
  done();
};
