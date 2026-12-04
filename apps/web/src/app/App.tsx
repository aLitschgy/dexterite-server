// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { ApiError } from '../api/client.ts';
import { useAccount } from '../api/hooks.ts';
import { AuthPage } from '../features/auth/AuthPage.tsx';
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

/** Login and signup: back to the app when a session exists. */
function SignedOut({ children }: { children: ReactNode }) {
  const account = useAccount();
  if (account.isPending) return <AppLoading />;
  if (account.data) return <Navigate to="/" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <SignedOut>
            <AuthPage mode="login" />
          </SignedOut>
        }
      />
      <Route
        path="/signup"
        element={
          <SignedOut>
            <AuthPage mode="signup" />
          </SignedOut>
        }
      />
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
