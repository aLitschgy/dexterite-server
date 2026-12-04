// SPDX-License-Identifier: AGPL-3.0-only
import type { Migration } from 'kysely/migration';
import * as initial from './0001_initial.ts';
import * as referenceRelease from './0002_reference_release.ts';
import * as invitations from './0003_invitations.ts';
import * as instanceSettings from './0004_instance_settings.ts';

/** Every migration, in order. Names are stored in the database: never rename one. */
export const migrations: Record<string, Migration> = {
  '0001_initial': initial,
  '0002_reference_release': referenceRelease,
  '0003_invitations': invitations,
  '0004_instance_settings': instanceSettings,
};
