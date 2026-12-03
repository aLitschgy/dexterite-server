// SPDX-License-Identifier: AGPL-3.0-only
import type { Migration } from 'kysely/migration';
import * as initial from './0001_initial.ts';

/** Every migration, in order. Names are stored in the database: never rename one. */
export const migrations: Record<string, Migration> = {
  '0001_initial': initial,
};
