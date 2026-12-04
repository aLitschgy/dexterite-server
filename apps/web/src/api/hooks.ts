// SPDX-License-Identifier: AGPL-3.0-only
// Server state through TanStack Query. Query keys carry the language: names depend on it.
import {
  type AdminUserQuery,
  type DexQuery,
  type Instance,
  type InstanceSettingsPatch,
  type Location,
  type Observation,
  type ObservationInput,
  SEARCH_QUERY_MIN_LENGTH,
  type User,
  type UserSettingsPatch,
} from '@dexterite/domain';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useLanguage } from '../i18n/LanguageProvider.tsx';
import { ApiError } from './client.ts';
import { api } from './endpoints.ts';

export const keys = {
  instance: ['instance'] as const,
  credits: ['credits'] as const,
  account: ['account'] as const,
  search: (q: string, lang: string) => ['taxa', 'search', lang, q] as const,
  taxon: (id: number, lang: string) => ['taxa', id, lang] as const,
  dex: (query: DexQuery) => ['dex', query] as const,
  observations: (lang: string, taxonId?: number) =>
    ['observations', lang, taxonId ?? 'all'] as const,
  invitation: (token: string) => ['invitation', token] as const,
  adminUsers: (query: AdminUserQuery) => ['admin', 'users', query] as const,
  invitations: (status: 'active' | 'all') => ['admin', 'invitations', status] as const,
  place: (latitude: number, longitude: number, lang: string) =>
    ['place', latitude, longitude, lang] as const,
  adminOverview: ['admin', 'overview'] as const,
  adminReference: ['admin', 'reference'] as const,
  instanceSettings: ['admin', 'instance'] as const,
};

/** Every query that depends on the user's observations. */
function invalidateObservations(client: QueryClient): Promise<void> {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['dex'] }),
    client.invalidateQueries({ queryKey: ['observations'] }),
  ]).then(() => undefined);
}

export function useInstance() {
  return useQuery({
    queryKey: keys.instance,
    queryFn: ({ signal }) => api.instance(signal),
    staleTime: Infinity,
  });
}

export function useCredits() {
  return useQuery({ queryKey: keys.credits, queryFn: ({ signal }) => api.credits(signal) });
}

/** The logged-in user, or null when there is no session. */
export function useAccount() {
  return useQuery<User | null>({
    queryKey: keys.account,
    queryFn: async ({ signal }) => {
      try {
        return await api.account(signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useLogIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.logIn,
    onSuccess: (user) => {
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'instance' });
      client.setQueryData(keys.account, user);
    },
  });
}

/** Creates the first account, an administrator, on a new instance. */
export function useSetUp() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.setUp,
    onSuccess: (user) => {
      client.setQueryData<Instance>(keys.instance, (instance) =>
        instance ? { ...instance, setupRequired: false } : instance,
      );
      client.setQueryData(keys.account, user);
    },
  });
}

/** What the sign-up page knows about an invitation link; null when it does not work. */
export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: keys.invitation(token),
    queryFn: async ({ signal }) => {
      try {
        return await api.invitation(token, signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

export function useSignUp() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.signUp,
    onSuccess: (user) => {
      client.setQueryData(keys.account, user);
    },
  });
}

export function useLogOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.logOut,
    onSettled: () => {
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'instance' });
      client.setQueryData(keys.account, null);
    },
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: UserSettingsPatch) => api.updateSettings(patch),
    onSuccess: (user) => {
      client.setQueryData(keys.account, user);
    },
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: api.changePassword });
}

export function useDeleteAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => {
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'instance' });
      client.setQueryData(keys.account, null);
    },
  });
}

export function useTaxonSearch(q: string) {
  const lang = useLanguage();
  const query = q.trim();
  return useQuery({
    queryKey: keys.search(query, lang),
    queryFn: ({ signal }) => api.searchTaxa(query, lang, signal),
    enabled: Array.from(query).length >= SEARCH_QUERY_MIN_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useTaxon(id: number) {
  const lang = useLanguage();
  return useQuery({
    queryKey: keys.taxon(id, lang),
    queryFn: ({ signal }) => api.taxon(id, lang, signal),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useDex(filters: Omit<DexQuery, 'lang'> = {}) {
  const lang = useLanguage();
  const query: DexQuery = { ...filters, lang };
  return useQuery({
    queryKey: keys.dex(query),
    queryFn: ({ signal }) => api.dex(query, signal),
    placeholderData: keepPreviousData,
  });
}

const PAGE = 100;

/** All the observations of the user (or of one taxon), most recent first. */
export function useObservations(taxonId?: number) {
  const lang = useLanguage();
  return useQuery({
    queryKey: keys.observations(lang, taxonId),
    queryFn: async ({ signal }) => {
      const items: Observation[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const page = await api.observations(
          { lang, limit: PAGE, offset, ...(taxonId === undefined ? {} : { taxonId }) },
          signal,
        );
        items.push(...page.items);
        if (items.length >= page.total || page.items.length === 0) return items;
      }
    },
  });
}

export function useCreateObservation() {
  const client = useQueryClient();
  const lang = useLanguage();
  return useMutation({
    mutationFn: (input: ObservationInput) => api.createObservation(input, lang),
    onSuccess: () => invalidateObservations(client),
  });
}

export function useDeleteObservation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteObservation(id),
    onSuccess: () => invalidateObservations(client),
  });
}

export function useAdminUsers(query: AdminUserQuery) {
  return useQuery({
    queryKey: keys.adminUsers(query),
    queryFn: ({ signal }) => api.adminUsers(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useInvitations(status: 'active' | 'all') {
  return useQuery({
    queryKey: keys.invitations(status),
    queryFn: ({ signal }) => api.invitations(status, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCreateInvitation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.createInvitation,
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin', 'invitations'] }),
  });
}

export function useRevokeInvitation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.revokeInvitation,
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin', 'invitations'] }),
  });
}

/** The place name of a position from the geocoder of the instance (null without one). */
export function usePlaceName(location: Location | null) {
  const lang = useLanguage();
  // Rounded: about 10 m, so that small moves of the marker reuse the answer.
  const latitude = location ? Number(location.latitude.toFixed(4)) : 0;
  const longitude = location ? Number(location.longitude.toFixed(4)) : 0;
  return useQuery({
    queryKey: keys.place(latitude, longitude, lang),
    queryFn: async ({ signal }) =>
      (await api.placeName({ latitude, longitude }, lang, signal)).name,
    enabled: location !== null,
    staleTime: Infinity,
    retry: false,
  });
}

export function useAdminOverview() {
  return useQuery({
    queryKey: keys.adminOverview,
    queryFn: ({ signal }) => api.adminOverview(signal),
  });
}

export function useAdminReference() {
  return useQuery({
    queryKey: keys.adminReference,
    queryFn: ({ signal }) => api.adminReference(signal),
  });
}

export function useInstanceSettings() {
  return useQuery({
    queryKey: keys.instanceSettings,
    queryFn: ({ signal }) => api.instanceSettings(signal),
  });
}

export function useUpdateInstanceSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: InstanceSettingsPatch) => api.updateInstanceSettings(patch),
    onSuccess: (settings) => {
      client.setQueryData(keys.instanceSettings, settings);
      return Promise.all([
        client.invalidateQueries({ queryKey: keys.instance }),
        client.invalidateQueries({ queryKey: keys.adminOverview }),
      ]);
    },
  });
}
