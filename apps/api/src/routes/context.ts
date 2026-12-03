// SPDX-License-Identifier: AGPL-3.0-only
import { ApiErrorSchema } from '@dexterite/domain';
import type { Config } from '../config.ts';
import type { AccountService } from '../services/accounts.ts';
import type { AdminService } from '../services/admin.ts';
import type { ObservationService } from '../services/observations.ts';
import type { TaxonService } from '../services/taxa.ts';

/** What the route plugins receive as options. */
export interface RouteContext {
  config: Config;
  accounts: AccountService;
  admin: AdminService;
  observations: ObservationService;
  taxa: TaxonService;
}

/** Error responses of a route, for the OpenAPI document. */
export function errorResponses<const S extends number>(...statuses: S[]) {
  return Object.fromEntries(statuses.map((status) => [status, ApiErrorSchema])) as Record<
    S,
    typeof ApiErrorSchema
  >;
}

/** Security requirement of the routes that need a session. */
export const SESSION = [{ session: [] }];

/** Stricter limit for the routes that check a password. */
export const PASSWORD_RATE_LIMIT = { rateLimit: { max: 10, timeWindow: '1 minute' } };
