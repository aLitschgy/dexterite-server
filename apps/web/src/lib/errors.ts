// SPDX-License-Identifier: AGPL-3.0-only
// Turns API errors into translated messages for forms.
import type { TFunction } from 'i18next';
import { ApiError } from '../api/client.ts';

/**
 * A message for an error code, looked up under `scope` ("auth.errors.invalidCredentials"),
 * then as a common message.
 */
export function errorMessage(
  t: TFunction,
  error: unknown,
  scope: string,
  values: Record<string, unknown> = {},
): string {
  if (error instanceof ApiError) {
    if (error.code === 'network') return t('common.networkError');
    const key = `${scope}.${error.code}`;
    const message = t(key, { ...values, defaultValue: '' });
    if (message !== '') return message;
  }
  return t('common.error');
}

/** Messages for the issues of one field ("/password"), translated under `scope`. */
export function fieldErrors(
  t: TFunction,
  error: unknown,
  path: string,
  scope: string,
  values: Record<string, unknown> = {},
): string[] {
  if (!(error instanceof ApiError)) return [];
  return error
    .issueCodes(path)
    .map((code) => t(`${scope}.${code}`, { ...values, defaultValue: '' }))
    .filter((message) => message !== '');
}
