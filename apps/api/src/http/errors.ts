// SPDX-License-Identifier: AGPL-3.0-only
// One error format for the whole API: `ApiError` of the domain package.
import type { ApiError, Issue } from '@dexterite/domain';
import type { FastifyError, FastifyInstance } from 'fastify';
import { isWebappRoute } from './webapp.ts';

/** An error the client can act on, with a stable code. Services throw it. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly issues: Issue[] | undefined;

  constructor(statusCode: number, code: string, message: string, issues?: Issue[]) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.issues = issues;
  }
}

export const notFound = (what: string) => new HttpError(404, 'notFound', `${what} not found`);

export const invalid = (issues: Issue[]) =>
  new HttpError(400, 'validation', 'The request is not valid', issues);

/** Issues from the schema validation of Fastify: one per path and keyword. */
function validationIssues(error: FastifyError): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const item of error.validation ?? []) {
    // A missing property is reported on its parent: point at the property itself.
    const missing = (item.params as { missingProperty?: string }).missingProperty;
    const path = missing === undefined ? item.instancePath : `${item.instancePath}/${missing}`;
    const key = `${path} ${item.keyword}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ path, code: item.keyword });
  }
  return issues;
}

/** `webapp`: the built webapp is served, so its pages fall back to index.html. */
export function registerErrorHandling(app: FastifyInstance, { webapp = false } = {}): void {
  app.setErrorHandler<FastifyError | HttpError>((error, request, reply) => {
    let body: ApiError;
    let status: number;
    if (error instanceof HttpError) {
      status = error.statusCode;
      body = { error: error.code, message: error.message };
      if (error.issues) body.issues = error.issues;
    } else if (error.validation) {
      status = 400;
      body = {
        error: 'validation',
        message: error.message,
        issues: validationIssues(error),
      };
    } else if (error.statusCode !== undefined && error.statusCode < 500) {
      // Errors of Fastify and its plugins: unsupported media type, body too large, rate limit…
      status = error.statusCode;
      body = { error: error.code, message: error.message };
    } else {
      request.log.error({ err: error }, 'Request failed');
      status = 500;
      body = { error: 'internal', message: 'Internal server error' };
    }
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((request, reply) => {
    if (webapp && isWebappRoute(request)) {
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    }
    return reply
      .status(404)
      .send({ error: 'notFound', message: `Route ${request.method} ${request.url} not found` });
  });
}
