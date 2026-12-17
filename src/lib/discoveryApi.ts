import type {
  DiscoveryCategoryKey,
  DiscoveryExternalPlaceDetail,
  DiscoveryLocationResult,
  DiscoveryNearbyResponse,
  VetAvailabilitySlot,
  VetPortalProfile,
  VetReviewItem,
} from '../types/petoo';

async function parseDiscoveryJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    quotaExceeded?: boolean;
  };
  if (res.status === 429 || data.code === 'GMP_QUOTA_EXCEEDED' || data.quotaExceeded) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }
  if (!res.ok) {
    throw new Error(data.error || `Discovery request failed (${res.status})`);
  }
  return data;
}

export async function fetchDiscoveryConfig(): Promise<{ mapsEnabled: boolean }> {
  const res = await fetch('/api/discovery/config');
  return parseDiscoveryJson(res);
}

export async function geocodeDiscoveryLocation(
  q: string,
): Promise<{ locations: DiscoveryLocationResult[] }> {
  const qs = new URLSearchParams({ q: q.trim() });
  const res = await fetch(`/api/discovery/geocode?${qs.toString()}`);
  return parseDiscoveryJson(res);
}

export async function reverseGeocodeDiscoveryLocation(
  lat: number,
  lng: number,
): Promise<{ location: DiscoveryLocationResult | null }> {
  const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  const res = await fetch(`/api/discovery/reverse-geocode?${qs.toString()}`);
  return parseDiscoveryJson(res);
}

export async function fetchNearbyDiscovery(params: {
  lat?: number | null;
  lng?: number | null;
  locationLabel?: string | null;
  approximate?: boolean;
  radiusKm?: number;
  q?: string;
  category?: DiscoveryCategoryKey;
  species?: string;
  city?: string;
  sort?: 'nearest' | 'rating' | 'relevant';
  verifiedOnly?: boolean;
  openNow?: boolean;
  includeExternal?: boolean;
}): Promise<DiscoveryNearbyResponse> {
  const qs = new URLSearchParams();
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    qs.set('lat', String(params.lat));
    qs.set('lng', String(params.lng));
  }
  if (params.locationLabel) qs.set('locationLabel', params.locationLabel);
  if (params.approximate) qs.set('approximate', 'true');
  if (params.radiusKm) qs.set('radiusKm', String(params.radiusKm));
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.species && params.species !== 'all') qs.set('species', params.species);
  if (params.city?.trim()) qs.set('city', params.city.trim());
  if (params.sort) qs.set('sort', params.sort);
  if (params.verifiedOnly) qs.set('verifiedOnly', 'true');
  if (params.openNow) qs.set('openNow', 'true');
  if (params.includeExternal === false) qs.set('includeExternal', 'false');

  const res = await fetch(`/api/discovery/nearby?${qs.toString()}`);
  return parseDiscoveryJson(res);
}

export async function fetchPublicVerifiedVetDetail(profileId: string): Promise<{
  veterinarian: VetPortalProfile;
  availability: VetAvailabilitySlot[];
  reviews: VetReviewItem[];
}> {
  const res = await fetch(`/api/discovery/veterinarians/${encodeURIComponent(profileId)}`);
  return parseDiscoveryJson(res);
}

export async function fetchExternalPlaceDetail(
  placeId: string,
): Promise<{ place: DiscoveryExternalPlaceDetail }> {
  const res = await fetch(`/api/discovery/places/${encodeURIComponent(placeId)}`);
  return parseDiscoveryJson(res);
}
