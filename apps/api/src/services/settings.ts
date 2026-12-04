// SPDX-License-Identifier: AGPL-3.0-only
// Instance settings: edited from the administration, unless an environment variable fixes them.
import {
  DEFAULT_LANGUAGE,
  type InstanceSettings,
  type InstanceSettingsPatch,
  instanceSettingsIssues,
} from '@dexterite/domain';
import type { Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import * as data from '../data/settings.ts';
import { invalid } from '../http/errors.ts';

/** Session length when neither the environment nor the administration sets one. */
export const DEFAULT_SESSION_DAYS = 30;

/** Settings are read on most requests: they are kept this long before being read again. */
const CACHE_MS = 10_000;

const blankToNull = (value: string | null | undefined) =>
  value == null || value.trim() === '' ? null : value.trim();

export class SettingsService {
  private readonly db: Db;
  private readonly config: Config;
  private cache: { at: number; value: Promise<InstanceSettings> } | undefined;

  constructor(db: Db, config: Config) {
    this.db = db;
    this.config = config;
  }

  private async load(): Promise<InstanceSettings> {
    const row = await data.readSettings(this.db);
    const language =
      row.defaultLanguage !== null && this.config.languages.includes(row.defaultLanguage)
        ? row.defaultLanguage
        : DEFAULT_LANGUAGE;
    return {
      name: row.name,
      contactEmail: row.contactEmail,
      sessionDays: this.config.sessionDays ?? row.sessionDays ?? DEFAULT_SESSION_DAYS,
      defaultLanguage: language,
      geocoderUrl: this.config.geocoderUrl ?? row.geocoderUrl,
      locked: {
        sessionDays: this.config.sessionDays !== null,
        geocoderUrl: this.config.geocoderUrl !== null,
      },
    };
  }

  get(): Promise<InstanceSettings> {
    const now = Date.now();
    if (this.cache === undefined || now - this.cache.at > CACHE_MS) {
      const value = this.load();
      value.catch(() => {
        this.cache = undefined;
      });
      this.cache = { at: now, value };
    }
    return this.cache.value;
  }

  async update(patch: InstanceSettingsPatch): Promise<InstanceSettings> {
    const issues = instanceSettingsIssues(patch, this.config.languages);
    const current = await this.get();
    if (patch.sessionDays !== undefined && current.locked.sessionDays) {
      issues.push({ path: '/sessionDays', code: 'locked' });
    }
    if (patch.geocoderUrl !== undefined && current.locked.geocoderUrl) {
      issues.push({ path: '/geocoderUrl', code: 'locked' });
    }
    if (issues.length > 0) throw invalid(issues);
    const values: Partial<data.SettingsRow> = {};
    if (patch.name !== undefined) values.name = blankToNull(patch.name);
    if (patch.contactEmail !== undefined) values.contactEmail = blankToNull(patch.contactEmail);
    if (patch.sessionDays !== undefined) values.sessionDays = patch.sessionDays;
    if (patch.defaultLanguage !== undefined) values.defaultLanguage = patch.defaultLanguage;
    if (patch.geocoderUrl !== undefined) {
      values.geocoderUrl = blankToNull(patch.geocoderUrl)?.replace(/\/$/, '') ?? null;
    }
    await data.updateSettings(this.db, values);
    this.cache = undefined;
    return this.get();
  }
}
