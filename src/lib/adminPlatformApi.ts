import { authFetch } from './firebase';
import type {
  AccountStatus,
  AdminAnalyticsRange,
  AdminFullOverviewResponse,
  AdminNotificationBroadcastItem,
  AdminNotificationTemplateItem,
  AdminPetSpeciesCatalogItem,
  AdminPlatformAnalyticsResponse,
  AdminPlatformAuditLogItem,
  AdminPlatformSettingsResponse,
  AdminPlatformSpeciesItem,
  AdminSpeciesCatalogResponse,
  AdminUserDetailResponse,
  PetSpeciesCareHints,
  PublicPlatformConfig,
  UserProfile,
  UserRole,
} from '../types/petoo';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchPublicPlatformConfig(): Promise<PublicPlatformConfig> {
  const res = await fetch('/api/platform/public-config');
  return parseJson<PublicPlatformConfig>(res);
}

export async function claimAdminBootstrap(): Promise<{
  promoted: boolean;
  reason: string;
  user: UserProfile;
}> {
  const res = await authFetch('/api/auth/bootstrap-admin', { method: 'POST' });
  return parseJson<{ promoted: boolean; reason: string; user: UserProfile }>(res);
}

export async function fetchAdminPlatformOverview(): Promise<AdminFullOverviewResponse> {
  const res = await authFetch('/api/admin/platform/overview');
  return parseJson<AdminFullOverviewResponse>(res);
}

export async function fetchAdminPlatformAnalytics(
  range: AdminAnalyticsRange,
): Promise<AdminPlatformAnalyticsResponse> {
  const res = await authFetch(`/api/admin/platform/analytics?range=${encodeURIComponent(range)}`);
  return parseJson<AdminPlatformAnalyticsResponse>(res);
}

export async function searchAdminPlatformUsers(filters?: {
  search?: string;
  role?: string;
  status?: string;
}): Promise<{ users: UserProfile[] }> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.role && filters.role !== 'all') params.set('role', filters.role);
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
  const qs = params.toString();
  const res = await authFetch(`/api/admin/platform/users${qs ? `?${qs}` : ''}`);
  return parseJson<{ users: UserProfile[] }>(res);
}

export async function fetchAdminUserDetail(userId: string): Promise<AdminUserDetailResponse> {
  const res = await authFetch(`/api/admin/platform/users/${userId}`);
  return parseJson<AdminUserDetailResponse>(res);
}

export async function updateAdminUserGovernance(
  userId: string,
  updates: { role?: UserRole; accountStatus?: AccountStatus; reason?: string | null },
): Promise<{ user: UserProfile }> {
  const res = await authFetch(`/api/admin/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return parseJson<{ user: UserProfile }>(res);
}

export async function fetchAdminSpeciesCatalog(): Promise<AdminSpeciesCatalogResponse> {
  const res = await authFetch('/api/admin/platform/species');
  return parseJson<AdminSpeciesCatalogResponse>(res);
}

export async function updateAdminPlatformSpecies(
  speciesId: number,
  updates: {
    name?: string;
    category?: string;
    careDomain?: string;
    description?: string;
    isActive?: boolean;
  },
): Promise<{ species: AdminPlatformSpeciesItem }> {
  const res = await authFetch(`/api/admin/platform/species/${speciesId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return parseJson<{ species: AdminPlatformSpeciesItem }>(res);
}

export async function uploadAdminSpeciesImage(
  speciesId: number,
  file: File,
): Promise<{ species: AdminPlatformSpeciesItem }> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await authFetch(`/api/admin/platform/species/${speciesId}/image`, {
    method: 'POST',
    body: fd,
  });
  return parseJson<{ species: AdminPlatformSpeciesItem }>(res);
}

export async function saveAdminPetSpeciesCatalogEntry(payload: {
  id?: string;
  category: string;
  speciesName: string;
  defaultBreeds: string[];
  careHints?: PetSpeciesCareHints;
  isActive?: boolean;
}): Promise<{ petSpecies: AdminPetSpeciesCatalogItem }> {
  const endpoint = payload.id
    ? `/api/admin/platform/pet-species/${payload.id}`
    : '/api/admin/platform/pet-species';
  const method = payload.id ? 'PATCH' : 'POST';
  const res = await authFetch(endpoint, {
    method,
    body: JSON.stringify({
      category: payload.category,
      speciesName: payload.speciesName,
      defaultBreeds: payload.defaultBreeds,
      careHints: payload.careHints,
      isActive: payload.isActive,
    }),
  });
  return parseJson<{ petSpecies: AdminPetSpeciesCatalogItem }>(res);
}

export async function fetchAdminNotificationTemplates(): Promise<{
  templates: AdminNotificationTemplateItem[];
}> {
  const res = await authFetch('/api/admin/platform/notifications/templates');
  return parseJson<{ templates: AdminNotificationTemplateItem[] }>(res);
}

export async function saveAdminNotificationTemplate(payload: {
  id?: string;
  slug?: string;
  name: string;
  titleTemplate: string;
  messageTemplate: string;
  category: string;
  defaultTargetScope: 'all' | 'role' | 'users';
  defaultTargetRole?: UserRole | null;
  isActive?: boolean;
}): Promise<{ template: AdminNotificationTemplateItem }> {
  const endpoint = payload.id
    ? `/api/admin/platform/notifications/templates/${payload.id}`
    : '/api/admin/platform/notifications/templates';
  const method = payload.id ? 'PATCH' : 'POST';
  const res = await authFetch(endpoint, {
    method,
    body: JSON.stringify(payload),
  });
  return parseJson<{ template: AdminNotificationTemplateItem }>(res);
}

export async function fetchAdminNotificationBroadcasts(): Promise<{
  broadcasts: AdminNotificationBroadcastItem[];
}> {
  const res = await authFetch('/api/admin/platform/notifications/broadcasts');
  return parseJson<{ broadcasts: AdminNotificationBroadcastItem[] }>(res);
}

export async function sendAdminNotificationBroadcast(payload: {
  templateId?: string | null;
  title: string;
  message: string;
  category: string;
  actionUrl?: string | null;
  targetScope: 'all' | 'role' | 'users';
  targetRole?: UserRole | null;
  targetUserIds?: string[];
}): Promise<{ broadcast: AdminNotificationBroadcastItem }> {
  const res = await authFetch('/api/admin/platform/notifications/broadcast', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ broadcast: AdminNotificationBroadcastItem }>(res);
}

export async function fetchAdminPlatformAuditLogs(filters?: {
  action?: string;
  entity?: string;
  search?: string;
  limit?: number;
}): Promise<{ logs: AdminPlatformAuditLogItem[] }> {
  const params = new URLSearchParams();
  if (filters?.action && filters.action !== 'all') params.set('action', filters.action);
  if (filters?.entity && filters.entity !== 'all') params.set('entity', filters.entity);
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.limit) params.set('limit', String(filters.limit));
  const qs = params.toString();
  const res = await authFetch(`/api/admin/platform/audit-logs${qs ? `?${qs}` : ''}`);
  return parseJson<{ logs: AdminPlatformAuditLogItem[] }>(res);
}

export async function fetchAdminPlatformSettings(): Promise<AdminPlatformSettingsResponse> {
  const res = await authFetch('/api/admin/platform/settings');
  return parseJson<AdminPlatformSettingsResponse>(res);
}

export async function updateAdminPlatformSetting(
  settingKey: 'app_branding' | 'maintenance_mode' | 'notification_config' | 'platform_config',
  settingValue: Record<string, unknown>,
): Promise<AdminPlatformSettingsResponse> {
  const res = await authFetch(`/api/admin/platform/settings/${settingKey}`, {
    method: 'PATCH',
    body: JSON.stringify(settingValue),
  });
  return parseJson<AdminPlatformSettingsResponse>(res);
}

export async function uploadAdminBrandingLogo(
  file: File,
): Promise<AdminPlatformSettingsResponse> {
  const fd = new FormData();
  fd.append('logo', file);
  const res = await authFetch('/api/admin/platform/branding/logo', {
    method: 'POST',
    body: fd,
  });
  return parseJson<AdminPlatformSettingsResponse>(res);
}
