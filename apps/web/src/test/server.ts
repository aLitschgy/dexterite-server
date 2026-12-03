// SPDX-License-Identifier: AGPL-3.0-only
// A fake API for component tests: routes answered from a table, requests recorded.
import { vi } from 'vitest';

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}

type Handler = (
  call: Call,
) => { status?: number; body?: unknown } | Promise<{ status?: number; body?: unknown }>;

export interface FakeApi {
  calls: Call[];
  /** Answers "METHOD /path" (path under /api/v1, without the query). */
  on(route: string, handler: Handler | { status?: number; body?: unknown }): FakeApi;
}

export function fakeApi(): FakeApi {
  const routes = new Map<string, Handler>();
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const method = init.method ?? 'GET';
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const call: Call = {
      method,
      path,
      query: url.searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const handler = routes.get(`${method} ${path}`);
    const answer = handler
      ? await handler(call)
      : { status: 404, body: { error: 'notFound', message: 'No route' } };
    const status = answer.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(answer.body ?? null), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  const api: FakeApi = {
    calls,
    on(route, handler) {
      routes.set(route, typeof handler === 'function' ? handler : () => handler);
      return api;
    },
  };
  return api;
}
