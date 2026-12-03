// SPDX-License-Identifier: AGPL-3.0-only
import { type LanguageCode, parseLanguages } from '@dexterite/domain';

export interface Config {
  host: string;
  port: number;
  logLevel: string;
  languages: readonly LanguageCode[];
}

/** Reads the configuration from environment variables; throws on invalid values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: "${env.PORT}"`);
  }
  return {
    host: env.HOST ?? '0.0.0.0',
    port,
    logLevel: env.LOG_LEVEL ?? 'info',
    languages: parseLanguages(env.DEXTERITE_LANGUAGES),
  };
}
