// SPDX-License-Identifier: AGPL-3.0-only
// The schemas of the domain package that carry an `$id` are registered once with Fastify, and
// every copy of them in a route schema becomes a reference: TypeBox composes schemas by value,
// so the same `$id` would otherwise appear several times in one route. It also gives the
// OpenAPI document one named component per shared schema.
import * as domain from '@dexterite/domain';
import type { FastifyInstance, FastifySchema } from 'fastify';

type Json = unknown;

function isObject(value: Json): value is Record<string, Json> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copies `node`, replacing the schemas with an `$id` below it by references. */
function referenced(node: Json, found: Map<string, Record<string, Json>>, root = false): Json {
  if (Array.isArray(node)) return node.map((item) => referenced(item, found));
  if (!isObject(node)) return node;
  const id = node.$id;
  if (typeof id === 'string' && !root) {
    if (!found.has(id)) found.set(id, referenced(node, found, true) as Record<string, Json>);
    return { $ref: `${id}#` };
  }
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, referenced(value, found)]),
  );
}

export function registerSharedSchemas(app: FastifyInstance): void {
  const shared = new Map<string, Record<string, Json>>();
  for (const value of Object.values(domain)) {
    if (isObject(value) && typeof value.$id === 'string') referenced(value, shared);
  }
  for (const schema of shared.values()) app.addSchema(schema);

  app.addHook('onRoute', (route) => {
    const schema = route.schema as (FastifySchema & Record<string, Json>) | undefined;
    if (!schema) return;
    for (const part of ['body', 'querystring', 'params', 'headers'] as const) {
      if (schema[part] !== undefined) schema[part] = referenced(schema[part], shared);
    }
    if (isObject(schema.response)) {
      schema.response = Object.fromEntries(
        Object.entries(schema.response).map(([status, value]) => [
          status,
          referenced(value, shared),
        ]),
      );
    }
  });
}
