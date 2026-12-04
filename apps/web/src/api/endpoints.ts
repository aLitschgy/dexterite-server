// SPDX-License-Identifier: AGPL-3.0-only
// One function per API route, typed with the domain package.
import type {
  AccountExport,
  AdminOverview,
  AdminReference,
  AdminUserList,
  AdminUserQuery,
  Credentials,
  Credits,
  Dex,
  DexQuery,
  Instance,
  Invitation,
  InvitationInput,
  InvitationPreview,
  InstanceSettings,
  InstanceSettingsPatch,
  Observation,
  ObservationInput,
  ObservationList,
  ObservationPatch,
  PasswordChange,
  Place,
  SignUp,
  TaxonDetail,
  TaxonSearchResult,
  User,
  UserSettingsPatch,
} from '@dexterite/domain';
import { request } from './client.ts';

type Lang = string;

export const api = {
  instance: (signal?: AbortSignal) => request<Instance>('/instance', { signal }),
  credits: (signal?: AbortSignal) => request<Credits>('/credits', { signal }),

  setUp: (body: Credentials) => request<User>('/setup', { method: 'POST', body }),
  invitation: (token: string, signal?: AbortSignal) =>
    request<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`, { signal }),
  signUp: (body: SignUp) => request<User>('/auth/signup', { method: 'POST', body }),
  logIn: (body: Credentials) => request<User>('/auth/login', { method: 'POST', body }),
  logOut: () => request<null>('/auth/logout', { method: 'POST' }),

  account: (signal?: AbortSignal) => request<User>('/account', { signal }),
  updateSettings: (body: UserSettingsPatch) => request<User>('/account', { method: 'PATCH', body }),
  changePassword: (body: PasswordChange) =>
    request<null>('/account/password', { method: 'POST', body }),
  deleteAccount: (password: string) =>
    request<null>('/account', { method: 'DELETE', body: { password } }),
  exportAccount: (lang: Lang) => request<AccountExport>('/account/export', { query: { lang } }),

  searchTaxa: (q: string, lang: Lang, signal?: AbortSignal) =>
    request<TaxonSearchResult[]>('/taxa/search', { query: { q, lang, limit: 20 }, signal }),
  taxon: (id: number, lang: Lang, signal?: AbortSignal) =>
    request<TaxonDetail>(`/taxa/${id}`, { query: { lang }, signal }),

  dex: (query: DexQuery, signal?: AbortSignal) =>
    request<Dex>('/dex', { query: { ...query }, signal }),
  observations: (
    query: { taxonId?: number; limit?: number; offset?: number; lang: Lang },
    signal?: AbortSignal,
  ) => request<ObservationList>('/observations', { query, signal }),
  createObservation: (body: ObservationInput, lang: Lang) =>
    request<Observation>('/observations', { method: 'POST', body, query: { lang } }),
  updateObservation: (id: string, body: ObservationPatch, lang: Lang) =>
    request<Observation>(`/observations/${id}`, { method: 'PATCH', body, query: { lang } }),
  deleteObservation: (id: string) => request<null>(`/observations/${id}`, { method: 'DELETE' }),

  placeName: (
    location: { latitude: number; longitude: number },
    lang: Lang,
    signal?: AbortSignal,
  ) => request<Place>('/places/reverse', { query: { ...location, lang }, signal }),

  adminOverview: (signal?: AbortSignal) => request<AdminOverview>('/admin/overview', { signal }),
  adminReference: (signal?: AbortSignal) => request<AdminReference>('/admin/reference', { signal }),
  instanceSettings: (signal?: AbortSignal) =>
    request<InstanceSettings>('/admin/instance', { signal }),
  updateInstanceSettings: (body: InstanceSettingsPatch) =>
    request<InstanceSettings>('/admin/instance', { method: 'PATCH', body }),
  adminUsers: (query: AdminUserQuery, signal?: AbortSignal) =>
    request<AdminUserList>('/admin/users', { query: { ...query }, signal }),
  invitations: (status: 'active' | 'all', signal?: AbortSignal) =>
    request<Invitation[]>('/admin/invitations', { query: { status }, signal }),
  createInvitation: (body: InvitationInput) =>
    request<Invitation>('/admin/invitations', { method: 'POST', body }),
  revokeInvitation: (id: string) =>
    request<Invitation>(`/admin/invitations/${id}/revoke`, { method: 'POST' }),
};
