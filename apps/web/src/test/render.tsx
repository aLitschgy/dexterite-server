// SPDX-License-Identifier: AGPL-3.0-only
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { createQueryClient, Providers } from '../app/App.tsx';

/** Renders `ui` at `path` with the app providers; `routes` adds pages to navigate to. */
export function renderPage(
  ui: ReactNode,
  {
    path = '/',
    pattern = '*',
    routes = {},
  }: { path?: string; pattern?: string; routes?: Record<string, ReactNode> } = {},
): RenderResult {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
  return render(
    <Providers client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={pattern} element={ui} />
          {Object.entries(routes).map(([routePath, element]) => (
            <Route key={routePath} path={routePath} element={element} />
          ))}
        </Routes>
      </MemoryRouter>
    </Providers>,
  );
}
