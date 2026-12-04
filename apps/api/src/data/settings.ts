// SPDX-License-Identifier: AGPL-3.0-only
// Data access: the instance settings (a single row).
import type { Db } from '../db/database.ts';
import type { Updateable } from 'kysely';
import type { InstanceSettingTable } from '../db/schema.ts';

export interface SettingsRow {
  name: string | null;
  contactEmail: string | null;
  sessionDays: number | null;
  defaultLanguage: string | null;
  geocoderUrl: string | null;
}

export async function readSettings(db: Db): Promise<SettingsRow> {
  const row = await db
    .selectFrom('instance_setting')
    .select(['name', 'contact_email', 'session_days', 'default_language', 'geocoder_url'])
    .executeTakeFirst();
  return {
    name: row?.name ?? null,
    contactEmail: row?.contact_email ?? null,
    sessionDays: row?.session_days ?? null,
    defaultLanguage: row?.default_language ?? null,
    geocoderUrl: row?.geocoder_url ?? null,
  };
}

export async function updateSettings(db: Db, values: Partial<SettingsRow>): Promise<void> {
  const set: Updateable<InstanceSettingTable> = { updated_at: new Date() };
  if (values.name !== undefined) set.name = values.name;
  if (values.contactEmail !== undefined) set.contact_email = values.contactEmail;
  if (values.sessionDays !== undefined) set.session_days = values.sessionDays;
  if (values.defaultLanguage !== undefined) set.default_language = values.defaultLanguage;
  if (values.geocoderUrl !== undefined) set.geocoder_url = values.geocoderUrl;
  await db
    .insertInto('instance_setting')
    .defaultValues()
    .onConflict((oc) => oc.doNothing())
    .execute();
  await db.updateTable('instance_setting').set(set).execute();
}
