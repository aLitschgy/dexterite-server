// SPDX-License-Identifier: AGPL-3.0-only
// Checking a value against a schema, with issues the UI can translate.
import { type Static, type TSchema, Type } from 'typebox';
import { Value } from 'typebox/value';

/**
 * A problem with one field. `path` is a JSON pointer ("" for the whole value, "/location/latitude"
 * for a nested field); `code` is a stable identifier, used as a translation key by the webapp.
 */
export interface Issue {
  path: string;
  code: string;
}

export const IssueSchema = Type.Object(
  { path: Type.String(), code: Type.String() },
  { $id: 'Issue', additionalProperties: false },
);

/** Body of every API error. `error` is a stable code; `message` is for developers. */
export const ApiErrorSchema = Type.Object(
  {
    error: Type.String(),
    message: Type.String(),
    issues: Type.Optional(Type.Array(IssueSchema)),
  },
  { $id: 'ApiError', additionalProperties: false },
);
export type ApiError = Static<typeof ApiErrorSchema>;

export type Validated<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

/** Checks `value` against `schema`: schema keywords become codes ("minLength", "format"…). */
export function checkSchema<S extends TSchema>(schema: S, value: unknown): Validated<Static<S>> {
  if (Value.Check(schema, value)) return { ok: true, value };
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const error of Value.Errors(schema, value)) {
    // A union reports one error per member and a closed object one per extra property, plus a
    // summary: keep one issue per path and code.
    const issue = { path: error.instancePath, code: error.keyword };
    const key = `${issue.path} ${issue.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push(issue);
  }
  return { ok: false, issues };
}
