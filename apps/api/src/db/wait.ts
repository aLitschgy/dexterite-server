// SPDX-License-Identifier: AGPL-3.0-only
// Waits for PostgreSQL at startup. In a fresh container, the database starts a temporary
// server for its first initialisation and restarts: connections are refused for a while.
import { sql } from 'kysely';
import type { Db } from './database.ts';

/** Errors of a database that is not reachable yet, rather than misconfigured. */
const TRANSIENT = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  '57P03', // cannot_connect_now: the database system is starting up
]);

export function isTransientConnectionError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && TRANSIENT.has(code);
}

export interface WaitOptions {
  /** Gives up after this delay, in milliseconds. */
  timeoutMs?: number;
  intervalMs?: number;
  onRetry?: (error: unknown) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Calls `ping` until it succeeds; other errors than a connection not ready yet are thrown. */
export async function waitFor(
  ping: () => Promise<unknown>,
  {
    timeoutMs = 60_000,
    intervalMs = 1_000,
    onRetry,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  }: WaitOptions = {},
): Promise<void> {
  const deadline = now() + timeoutMs;
  for (;;) {
    try {
      await ping();
      return;
    } catch (error) {
      if (!isTransientConnectionError(error) || now() + intervalMs > deadline) throw error;
      onRetry?.(error);
      await sleep(intervalMs);
    }
  }
}

export function waitForDatabase(db: Db, options: WaitOptions = {}): Promise<void> {
  return waitFor(() => sql`SELECT 1`.execute(db), options);
}
