// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { ApiError } from '../api/client.ts';
import { useAccount, useInstance } from '../api/hooks.ts';
import { AdminShell } from '../features/admin/AdminShell.tsx';
import { AdminUsersPage } from '../features/admin/AdminUsersPage.tsx';
import { InvitePage, LoginPage, SetupPage } from '../features/auth/AuthPage.tsx';
import { CreditsPage } from '../features/credits/CreditsPage.tsx';
import { DexPage } from '../features/dex/DexPage.tsx';
import { SearchPage } from '../features/search/SearchPage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { SpeciesPage } from '../features/species/SpeciesPage.tsx';
import { LanguageProvider } from '../i18n/LanguageProvider.tsx';
import { ThemeProvider } from '../theme/ThemeProvider.tsx';
import { Bone, SkeletonRegion } from '../ui/Skeleton.tsx';
import { ErrorState } from '../ui/States.tsx';
import { ToastProvider } from '../ui/Toast.tsx';
import { Shell } from './Shell.tsx';

// MapLibre is large: loaded with the map page only.
const MapPage = lazy(() => import('../features/map/MapPage.tsx'));

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        refetchOnWindowFocus: false,
        // Client errors (401, 404…) will not get better by retrying.
        retry: (count, error) =>
          count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  });
}

export function Providers({ children, client }: { children: ReactNode; client?: QueryClient }) {
  const [queryClient] = useState(() => client ?? createQueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>{children}</ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function AppLoading() {
  return (
    <SkeletonRegion className="app-loading">
      <Bone width={160} height={28} radius={8} />
    </SkeletonRegion>
  );
}

/** Signed-in area: redirects to the login page without a session. */
function SignedIn() {
  const account = useAccount();
  const location = useLocation();
  if (account.isPending) return <AppLoading />;
  if (account.isError) {
    return (
      <ErrorState
        error={account.error}
        onRetry={() => {
          void account.refetch();
        }}
      />
    );
  }
  if (account.data === null) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Shell user={account.data} />;
}

/** Login and sign-up: back to the app when a session exists. */
function SignedOut({ children }: { children: ReactNode }) {
  const account = useAccount();
  if (account.isPending) return <AppLoading />;
  if (account.data) return <Navigate to="/" replace />;
  return children;
}

/** Administration: the dex for anyone else. */
function AdminOnly() {
  const account = useAccount();
  if (account.isPending) return <AppLoading />;
  if (account.data === null) return <Navigate to="/login" replace />;
  if (account.data?.role !== 'admin') return <Navigate to="/" replace />;
  return <AdminShell />;
}

/**
 * A new instance has no account yet: every page leads to the setup page until the first one,
 * an administrator, exists.
 */
function SetupGate({ children }: { children: ReactNode }) {
  const instance = useInstance();
  const account = useAccount();
  const location = useLocation();
  if (instance.isPending) return <AppLoading />;
  const required = instance.data?.setupRequired === true;
  if (required && location.pathname !== '/setup') return <Navigate to="/setup" replace />;
  if (!required && location.pathname === '/setup') {
    // Right after the setup, the new administrator goes on to invite people.
    const next = account.data?.role === 'admin' ? '/admin/users' : '/login';
    return <Navigate to={next} replace />;
  }
  return children;
}

export function AppRoutes() {
  return (
    <SetupGate>
      <Routes>
        <Route path="/setup" element={<SetupPage />} />
        <Route
          path="/login"
          element={
            <SignedOut>
              <LoginPage />
            </SignedOut>
          }
        />
        <Route
          path="/invite/:token"
          element={
            <SignedOut>
              <InvitePage />
            </SignedOut>
          }
        />
        <Route path="/admin" element={<AdminOnly />}>
          <Route index element={<Navigate to="users" replace />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="*" element={<Navigate to="users" replace />} />
        </Route>
        <Route element={<SignedIn />}>
          <Route index element={<DexPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="species/:id" element={<SpeciesPage />} />
          <Route
            path="map"
            element={
              <Suspense fallback={<AppLoading />}>
                <MapPage />
              </Suspense>
            }
          />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="credits" element={<CreditsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </SetupGate>
  );
}

export function App() {
  return (
    <Providers>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </Providers>
  );
}
