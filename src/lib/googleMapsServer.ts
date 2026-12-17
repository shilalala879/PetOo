import type {
  DiscoveryCategoryKey,
  DiscoveryExternalPlaceDetail,
  DiscoveryLocationResult,
  DiscoveryPhotoAttribution,
  DiscoveryProviderItem,
} from '../types/petoo.ts';

const SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const PHOTO_NAME_REGEX = /^places\/[A-Za-z0-9_-]{4,160}\/photos\/[A-Za-z0-9_.-]{4,512}$/;
const PLACE_ID_REGEX = /^[A-Za-z0-9_-]{4,200}$/;

const EARTH_RADIUS_KM = 6371;
const MEMORY_CACHE_MAX_ENTRIES = 120;
const GEOCODE_TTL_MS = 10 * 60 * 1000;
const PLACES_EPHEMERAL_TTL_MS = 3 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const geocodeCache = new Map<string, CacheEntry<DiscoveryLocationResult[]>>();
const reverseGeocodeCache = new Map<string, CacheEntry<DiscoveryLocationResult | null>>();
const externalSearchCache = new Map<string, CacheEntry<DiscoveryProviderItem[]>>();

export class GoogleMapsQuotaError extends Error {
  readonly statusCode = 429;
  readonly code = 'GMP_QUOTA_EXCEEDED';

  constructor(message = 'Google Maps quota or rate limit exceeded.') {
    super(message);
    this.name = 'GoogleMapsQuotaError';
  }
}

export class GoogleMapsValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'GoogleMapsValidationError';
  }
}

export function getServerMapsApiKey(): string {
  return (
    process.env['GOOGLE_MAPS_API_KEY']?.trim() ||
    process.env['VITE_GOOGLE_MAPS_API_KEY']?.trim() ||
    ''
  );
}

export function isMapsIntegrationConfigured(): boolean {
  return getServerMapsApiKey().length > 0;
}

export function isValidCoordinatePair(
  lat: unknown,
  lng: unknown,
): lat is number {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // Reject uninitialized (0, 0) coordinate pairs
  if (Math.abs(lat) < 0.00001 && Math.abs(lng) < 0.00001) return false;
  return true;
}

export function hasValidCoords(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  return isValidCoordinatePair(lat, lng);
}

function validateLatLng(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return isValidCoordinatePair(lat, lng);
}

export function areValidCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  return validateLatLng(lat, lng);
}

export function haversineDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function buildGoogleMapsDirectionsUrl(params: {
  lat?: number | null;
  lng?: number | null;
  placeId?: string | null;
  address?: string | null;
  name?: string | null;
}): string | null {
  const qs = new URLSearchParams({ api: '1' });
  if (validateLatLng(params.lat, params.lng)) {
    qs.set('destination', `${params.lat},${params.lng}`);
  } else {
    const destText = [params.name, params.address].filter(Boolean).join(', ').trim();
    if (!destText) return null;
    qs.set('destination', destText);
  }
  if (params.placeId && PLACE_ID_REGEX.test(params.placeId)) {
    qs.set('destination_place_id', params.placeId);
  }
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}

export function validatePlacePhotoResourceName(name: string): string {
  const trimmed = name.trim();
  if (!PHOTO_NAME_REGEX.test(trimmed)) {
    throw new GoogleMapsValidationError('Invalid Google Place photo resource identifier.');
  }
  return trimmed;
}

export function validatePlaceId(placeId: string): string {
  const trimmed = placeId.trim();
  if (!PLACE_ID_REGEX.test(trimmed)) {
    throw new GoogleMapsValidationError('Invalid Google Place identifier.');
  }
  return trimmed;
}

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number) {
  if (map.size >= MEMORY_CACHE_MAX_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

function checkQuotaExceeded(res: Response, bodyJson: any): void {
  if (res.status === 429) {
    throw new GoogleMapsQuotaError('Google Maps Platform daily or per-minute quota exceeded.');
  }
  const statusStr = String(bodyJson?.error?.status ?? bodyJson?.status ?? '');
  const messageStr = String(bodyJson?.error?.message ?? bodyJson?.error_message ?? '');
  if (
    statusStr === 'RESOURCE_EXHAUSTED' ||
    statusStr === 'OVER_QUERY_LIMIT' ||
    statusStr === 'OVER_DAILY_LIMIT' ||
    /quota|rate limit|resource_exhausted|over_query_limit/i.test(messageStr)
  ) {
    throw new GoogleMapsQuotaError('Google Maps Platform quota or rate limit exceeded.');
  }
}

function extractCityAndPostalFromComponents(
  components: Array<{
    longText?: string;
    long_name?: string;
    types?: string[];
  }> = [],
): { city: string | null; postalCode: string | null } {
  let city: string | null = null;
  let postalCode: string | null = null;
  for (const comp of components) {
    const types = comp.types ?? [];
    const label = comp.longText ?? comp.long_name ?? null;
    if (!label) continue;
    if (!city && types.includes('locality')) {
      city = label;
    } else if (!city && types.includes('administrative_area_level_2')) {
      city = label;
    } else if (!city && types.includes('sublocality_level_1')) {
      city = label;
    }
    if (!postalCode && types.includes('postal_code')) {
      postalCode = label;
    }
  }
  return { city, postalCode };
}

export async function geocodeAddressServer(
  query: string,
): Promise<DiscoveryLocationResult[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) {
    return [];
  }
  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    return [];
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = getBoundedCache(geocodeCache, cacheKey);
  if (cached) return cached;

  // Attempt Geocoding API v4 first
  const v4Url = `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(cleaned)}`;
  const v4Res = await fetch(v4Url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-Maps-Solution-ID': SOLUTION_ID,
      'X-Goog-FieldMask':
        'results.placeId,results.location,results.formattedAddress,results.granularity,results.addressComponents',
    },
  });

  const v4Body = (await v4Res.json().catch(() => ({}))) as any;
  checkQuotaExceeded(v4Res, v4Body);

  if (v4Res.ok && Array.isArray(v4Body.results)) {
    const normalized: DiscoveryLocationResult[] = v4Body.results
      .map((r: any) => {
        const lat = Number(r?.location?.latitude);
        const lng = Number(r?.location?.longitude);
        if (!validateLatLng(lat, lng)) return null;
        const { city, postalCode } = extractCityAndPostalFromComponents(r?.addressComponents);
        return {
          formattedAddress: String(r?.formattedAddress || cleaned),
          city,
          postalCode,
          latitude: lat,
          longitude: lng,
          placeId: typeof r?.placeId === 'string' ? r.placeId : null,
          granularity: typeof r?.granularity === 'string' ? r.granularity : null,
        };
      })
      .filter((x: DiscoveryLocationResult | null): x is DiscoveryLocationResult => Boolean(x));

    setBoundedCache(geocodeCache, cacheKey, normalized, GEOCODE_TTL_MS);
    return normalized;
  }

  // Fallback to Geocoding JSON endpoint only if v4 endpoint isn't enabled on the key
  if (v4Res.status === 403 || v4Res.status === 404) {
    const legacyUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      cleaned,
    )}&key=${encodeURIComponent(apiKey)}`;
    const legacyRes = await fetch(legacyUrl, {
      headers: { 'X-Goog-Maps-Solution-ID': SOLUTION_ID },
    });
    const legacyBody = (await legacyRes.json().catch(() => ({}))) as any;
    checkQuotaExceeded(legacyRes, legacyBody);

    if (legacyRes.ok && Array.isArray(legacyBody.results)) {
      const normalized: DiscoveryLocationResult[] = legacyBody.results
        .map((r: any) => {
          const lat = Number(r?.geometry?.location?.lat);
          const lng = Number(r?.geometry?.location?.lng);
          if (!validateLatLng(lat, lng)) return null;
          const { city, postalCode } = extractCityAndPostalFromComponents(r?.address_components);
          return {
            formattedAddress: String(r?.formatted_address || cleaned),
            city,
            postalCode,
            latitude: lat,
            longitude: lng,
            placeId: typeof r?.place_id === 'string' ? r.place_id : null,
            granularity: typeof r?.geometry?.location_type === 'string'
              ? r.geometry.location_type
              : null,
          };
        })
        .filter((x: DiscoveryLocationResult | null): x is DiscoveryLocationResult => Boolean(x));

      setBoundedCache(geocodeCache, cacheKey, normalized, GEOCODE_TTL_MS);
      return normalized;
    }
  }

  return [];
}

export async function reverseGeocodeServer(
  lat: number,
  lng: number,
): Promise<DiscoveryLocationResult | null> {
  if (!validateLatLng(lat, lng)) return null;
  const apiKey = getServerMapsApiKey();
  if (!apiKey) return null;

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = getBoundedCache(reverseGeocodeCache, cacheKey);
  if (cached !== undefined) return cached;

  const v4Url = `https://geocode.googleapis.com/v4/geocode/location?location.latitude=${encodeURIComponent(
    String(lat),
  )}&location.longitude=${encodeURIComponent(String(lng))}`;
  const v4Res = await fetch(v4Url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-Maps-Solution-ID': SOLUTION_ID,
      'X-Goog-FieldMask':
        'results.placeId,results.location,results.formattedAddress,results.granularity,results.addressComponents',
    },
  });
  const v4Body = (await v4Res.json().catch(() => ({}))) as any;
  checkQuotaExceeded(v4Res, v4Body);

  if (v4Res.ok && Array.isArray(v4Body.results) && v4Body.results.length > 0) {
    const first = v4Body.results[0];
    const { city, postalCode } = extractCityAndPostalFromComponents(first?.addressComponents);
    const result: DiscoveryLocationResult = {
      formattedAddress: String(first?.formattedAddress || `${lat.toFixed(3)}, ${lng.toFixed(3)}`),
      city,
      postalCode,
      latitude: lat,
      longitude: lng,
      placeId: typeof first?.placeId === 'string' ? first.placeId : null,
      granularity: typeof first?.granularity === 'string' ? first.granularity : null,
    };
    setBoundedCache(reverseGeocodeCache, cacheKey, result, GEOCODE_TTL_MS);
    return result;
  }

  if (v4Res.status === 403 || v4Res.status === 404) {
    const legacyUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
      apiKey,
    )}`;
    const legacyRes = await fetch(legacyUrl, {
      headers: { 'X-Goog-Maps-Solution-ID': SOLUTION_ID },
    });
    const legacyBody = (await legacyRes.json().catch(() => ({}))) as any;
    checkQuotaExceeded(legacyRes, legacyBody);

    if (legacyRes.ok && Array.isArray(legacyBody.results) && legacyBody.results.length > 0) {
      const first = legacyBody.results[0];
      const { city, postalCode } = extractCityAndPostalFromComponents(first?.address_components);
      const result: DiscoveryLocationResult = {
        formattedAddress: String(first?.formatted_address || `${lat.toFixed(3)}, ${lng.toFixed(3)}`),
        city,
        postalCode,
        latitude: lat,
        longitude: lng,
        placeId: typeof first?.place_id === 'string' ? first.place_id : null,
        granularity: typeof first?.geometry?.location_type === 'string'
          ? first.geometry.location_type
          : null,
      };
      setBoundedCache(reverseGeocodeCache, cacheKey, result, GEOCODE_TTL_MS);
      return result;
    }
  }

  setBoundedCache(reverseGeocodeCache, cacheKey, null, 60_000);
  return null;
}

const PLACES_SEARCH_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.addressComponents',
  'places.location',
  'places.primaryType',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.rating',
  'places.userRatingCount',
  'places.currentOpeningHours',
  'places.regularOpeningHours',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
  'places.photos',
  'places.businessStatus',
  'places.editorialSummary',
].join(',');

function classifyGooglePlaceCategory(place: any): {
  categoryKey: Exclude<DiscoveryCategoryKey, 'all'>;
  categoryLabel: string;
} {
  const name = String(place?.displayName?.text ?? '').toLowerCase();
  const primaryType = String(place?.primaryType ?? '').toLowerCase();
  const types: string[] = Array.isArray(place?.types)
    ? place.types.map((t: unknown) => String(t).toLowerCase())
    : [];

  if (
    /hospital|emergency|24\s*hr|urgent\s*vet/i.test(name) &&
    (primaryType === 'veterinary_care' || types.includes('veterinary_care') || /vet|animal|pet/.test(name))
  ) {
    return { categoryKey: 'pet_hospital', categoryLabel: 'Pet hospital' };
  }
  if (primaryType === 'veterinary_care' || types.includes('veterinary_care') || /\b(vet|veterinary|clinic)\b/i.test(name)) {
    return { categoryKey: 'veterinary_clinic', categoryLabel: 'Veterinary clinic' };
  }
  if (/groom|salon|spa|bath|styling/.test(name)) {
    return { categoryKey: 'grooming', categoryLabel: 'Pet grooming' };
  }
  if (/board|kennel|hotel|resort|hostel/.test(name)) {
    return { categoryKey: 'boarding', categoryLabel: 'Pet boarding' };
  }
  if (/daycare|day\s*care|playcare|creche/.test(name)) {
    return { categoryKey: 'daycare', categoryLabel: 'Pet daycare' };
  }
  if (/train|obedience|agility|behavio/.test(name)) {
    return { categoryKey: 'training', categoryLabel: 'Pet training' };
  }
  if (/sitter|sitting/.test(name)) {
    return { categoryKey: 'sitting', categoryLabel: 'Pet sitting' };
  }
  if (/transport|taxi|ambulance|relocation|travel/.test(name)) {
    return { categoryKey: 'transport', categoryLabel: 'Pet transportation' };
  }
  if (/walk/.test(name)) {
    return { categoryKey: 'walking', categoryLabel: 'Pet walking' };
  }
  if (primaryType === 'pet_store' || types.includes('pet_store') || /pet\s*(shop|store|suppl|mart|world|emporium)/i.test(name)) {
    return { categoryKey: 'pet_shop', categoryLabel: 'Pet shop & supplies' };
  }
  return {
    categoryKey: 'other',
    categoryLabel: String(place?.primaryTypeDisplayName?.text || 'Pet-care service'),
  };
}

function mapPlacePhotoAttributions(photo: any): DiscoveryPhotoAttribution[] {
  const attrs = Array.isArray(photo?.authorAttributions) ? photo.authorAttributions : [];
  return attrs
    .map((a: any) => ({
      displayName: typeof a?.displayName === 'string' ? a.displayName : '',
      uri:
        typeof a?.uri === 'string'
          ? a.uri.startsWith('//')
            ? `https:${a.uri}`
            : a.uri
          : null,
    }))
    .filter((a: DiscoveryPhotoAttribution) => a.displayName.length > 0);
}

function buildPlacePhotoProxyUrl(photoName: string | undefined | null, maxWidthPx = 800): string | null {
  if (!photoName || !PHOTO_NAME_REGEX.test(photoName)) return null;
  const qs = new URLSearchParams({
    name: photoName,
    maxWidthPx: String(maxWidthPx),
  });
  return `/api/discovery/place-photo?${qs.toString()}`;
}

function normalizeGooglePlaceItem(
  place: any,
  userCenter: { lat: number; lng: number },
): DiscoveryProviderItem | null {
  const placeId = typeof place?.id === 'string' ? place.id : null;
  const name = typeof place?.displayName?.text === 'string' ? place.displayName.text.trim() : '';
  const lat = Number(place?.location?.latitude);
  const lng = Number(place?.location?.longitude);
  if (!placeId || !name || !validateLatLng(lat, lng)) {
    return null;
  }

  // Skip permanently closed places
  if (place?.businessStatus === 'CLOSED_PERMANENTLY') {
    return null;
  }

  const { categoryKey, categoryLabel } = classifyGooglePlaceCategory(place);
  const { city, postalCode } = extractCityAndPostalFromComponents(place?.addressComponents);
  const distanceKm = haversineDistanceKm(userCenter, { lat, lng });

  const openingHoursObj = place?.currentOpeningHours ?? place?.regularOpeningHours;
  const openNow =
    typeof place?.currentOpeningHours?.openNow === 'boolean'
      ? place.currentOpeningHours.openNow
      : null;
  const weekdayDescriptions = Array.isArray(openingHoursObj?.weekdayDescriptions)
    ? openingHoursObj.weekdayDescriptions.map(String)
    : null;

  const firstPhoto = Array.isArray(place?.photos) && place.photos.length > 0 ? place.photos[0] : null;
  const photoUrl = firstPhoto ? buildPlacePhotoProxyUrl(firstPhoto.name, 720) : null;
  const photoAttributions = firstPhoto ? mapPlacePhotoAttributions(firstPhoto) : [];

  const formattedAddress =
    (typeof place?.formattedAddress === 'string' && place.formattedAddress) ||
    (typeof place?.shortFormattedAddress === 'string' && place.shortFormattedAddress) ||
    null;

  return {
    id: `gplaces:${placeId}`,
    entityKind: 'external_place',
    source: 'google_places',
    verificationTier: 'external_maps',
    petooVerificationStatus: 'external_unverified',
    isPetooVerified: false,
    isPetooRegistered: false,
    isBookableOnPetoo: false,
    internalRecordId: null,
    googlePlaceId: placeId,
    name,
    clinicName:
      categoryKey === 'veterinary_clinic' || categoryKey === 'pet_hospital' ? name : null,
    specialization:
      categoryKey === 'veterinary_clinic' || categoryKey === 'pet_hospital'
        ? String(place?.primaryTypeDisplayName?.text || 'Veterinary listing via Google Maps')
        : null,
    categoryKey,
    categoryLabel,
    address: formattedAddress,
    city,
    postalCode,
    latitude: lat,
    longitude: lng,
    distanceKm,
    hasValidCoordinates: true,
    averageRating:
      typeof place?.rating === 'number' && Number.isFinite(place.rating) ? place.rating : null,
    reviewCount:
      typeof place?.userRatingCount === 'number' && Number.isFinite(place.userRatingCount)
        ? place.userRatingCount
        : null,
    openNow,
    openingHoursSummary: weekdayDescriptions?.[0] ?? null,
    weekdayDescriptions,
    phone:
      (typeof place?.nationalPhoneNumber === 'string' && place.nationalPhoneNumber) ||
      (typeof place?.internationalPhoneNumber === 'string' && place.internationalPhoneNumber) ||
      null,
    website: typeof place?.websiteUri === 'string' ? place.websiteUri : null,
    googleMapsUri: typeof place?.googleMapsUri === 'string' ? place.googleMapsUri : null,
    directionsUrl: buildGoogleMapsDirectionsUrl({
      lat,
      lng,
      placeId,
      address: formattedAddress,
      name,
    }),
    photoUrl,
    photoAttributions,
    supportedSpecies: [],
    description:
      typeof place?.editorialSummary?.text === 'string' ? place.editorialSummary.text : null,
    dataSourceLabel: 'Listed via Google Maps (PetOo credentials not verified)',
    lastUpdatedAt: new Date().toISOString(),
  };
}

function getCategorySearchTextQuery(category: DiscoveryCategoryKey, q?: string): string {
  const custom = q?.trim();
  const baseByCategory: Record<DiscoveryCategoryKey, string> = {
    all: 'veterinary clinic pet hospital pet grooming boarding daycare pet shop',
    veterinary_clinic: 'veterinary clinic',
    pet_hospital: 'pet hospital animal emergency',
    grooming: 'pet grooming salon',
    boarding: 'pet boarding kennel hotel',
    daycare: 'pet daycare dog daycare',
    training: 'pet training obedience school',
    sitting: 'pet sitting pet sitter',
    transport: 'pet transport pet taxi relocation',
    walking: 'dog walking pet walker',
    pet_shop: 'pet shop pet store supplies',
    other: 'pet care aquarium exotic animal service',
  };
  if (custom) {
    if (category === 'all') {
      return `${custom} pet veterinary care`;
    }
    return `${custom} ${baseByCategory[category]}`;
  }
  return baseByCategory[category];
}

export async function searchNearbyGooglePlaces(params: {
  lat: number;
  lng: number;
  radiusKm: number;
  category: DiscoveryCategoryKey;
  q?: string;
  openNow?: boolean;
}): Promise<{ items: DiscoveryProviderItem[]; warning: string | null }> {
  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    return {
      items: [],
      warning: 'Google Maps Places discovery is not configured on the server; showing PetOo database providers.',
    };
  }

  const clampedRadiusMeters = Math.max(500, Math.min(50_000, Math.round(params.radiusKm * 1000)));
  const cacheKey = JSON.stringify({
    lat: Number(params.lat.toFixed(3)),
    lng: Number(params.lng.toFixed(3)),
    r: clampedRadiusMeters,
    cat: params.category,
    q: (params.q ?? '').trim().toLowerCase(),
    openNow: Boolean(params.openNow),
  });

  const cached = getBoundedCache(externalSearchCache, cacheKey);
  if (cached) {
    // Recalculate exact distance from caller's exact coordinates for accuracy
    const updatedDistances = cached.map((item) =>
      validateLatLng(item.latitude, item.longitude)
        ? {
            ...item,
            distanceKm: haversineDistanceKm(
              { lat: params.lat, lng: params.lng },
              { lat: item.latitude!, lng: item.longitude! },
            ),
          }
        : item,
    );
    return { items: updatedDistances, warning: null };
  }

  const center = { lat: params.lat, lng: params.lng };
  const requests: Array<Promise<any[]>> = [];

  const shouldUseNearbyTypes =
    !params.q?.trim() &&
    (params.category === 'all' ||
      params.category === 'veterinary_clinic' ||
      params.category === 'pet_hospital' ||
      params.category === 'pet_shop');

  if (shouldUseNearbyTypes) {
    const includedTypes =
      params.category === 'pet_shop'
        ? ['pet_store']
        : params.category === 'veterinary_clinic' || params.category === 'pet_hospital'
          ? ['veterinary_care']
          : ['veterinary_care', 'pet_store'];

    requests.push(
      (async () => {
        const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': PLACES_SEARCH_FIELD_MASK,
            'X-Goog-Maps-Solution-ID': SOLUTION_ID,
          },
          body: JSON.stringify({
            includedTypes,
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
            locationRestriction: {
              circle: {
                center: { latitude: params.lat, longitude: params.lng },
                radius: clampedRadiusMeters,
              },
            },
          }),
        });
        const json = (await res.json().catch(() => ({}))) as any;
        checkQuotaExceeded(res, json);
        if (!res.ok) {
          throw new Error(json?.error?.message || `Places Nearby Search failed (${res.status})`);
        }
        return Array.isArray(json.places) ? json.places : [];
      })(),
    );
  }

  const shouldRunTextSearch =
    Boolean(params.q?.trim()) ||
    params.category === 'all' ||
    (params.category !== 'veterinary_clinic' && params.category !== 'pet_shop');

  if (shouldRunTextSearch) {
    requests.push(
      (async () => {
        const payload: Record<string, unknown> = {
          textQuery: getCategorySearchTextQuery(params.category, params.q),
          pageSize: 20,
          rankPreference: 'DISTANCE',
          locationBias: {
            circle: {
              center: { latitude: params.lat, longitude: params.lng },
              radius: clampedRadiusMeters,
            },
          },
        };
        if (params.openNow) {
          payload['openNow'] = true;
        }
        const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': PLACES_SEARCH_FIELD_MASK,
            'X-Goog-Maps-Solution-ID': SOLUTION_ID,
          },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as any;
        checkQuotaExceeded(res, json);
        if (!res.ok) {
          throw new Error(json?.error?.message || `Places Text Search failed (${res.status})`);
        }
        return Array.isArray(json.places) ? json.places : [];
      })(),
    );
  }

  const settled = await Promise.allSettled(requests);
  const byPlaceId: Record<string, DiscoveryProviderItem> = {};
  let firstErrorMessage: string | null = null;

  for (const outcome of settled) {
    if (outcome.status === 'rejected') {
      if (outcome.reason instanceof GoogleMapsQuotaError) {
        throw outcome.reason;
      }
      if (!firstErrorMessage) {
        firstErrorMessage =
          outcome.reason instanceof Error ? outcome.reason.message : 'External Places query failed';
      }
      continue;
    }

    for (const rawPlace of outcome.value) {
      const normalized = normalizeGooglePlaceItem(rawPlace, center);
      if (!normalized || !normalized.googlePlaceId) continue;
      // Enforce radius filter strictly using Haversine distance
      if (
        normalized.distanceKm !== null &&
        normalized.distanceKm > params.radiusKm + 0.25
      ) {
        continue;
      }
      if (!byPlaceId[normalized.googlePlaceId]) {
        byPlaceId[normalized.googlePlaceId] = normalized;
      }
    }
  }

  const items = Object.values(byPlaceId);
  if (items.length > 0 || !firstErrorMessage) {
    setBoundedCache(externalSearchCache, cacheKey, items, PLACES_EPHEMERAL_TTL_MS);
  }

  return {
    items,
    warning:
      items.length === 0 && firstErrorMessage
        ? 'External map listings could not be loaded right now; showing verified PetOo listings.'
        : null,
  };
}

export async function getGooglePlaceDetailServer(
  rawPlaceId: string,
): Promise<DiscoveryExternalPlaceDetail | null> {
  const placeId = validatePlaceId(rawPlaceId);
  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    throw new GoogleMapsValidationError('Google Maps API key is not configured.');
  }

  const fieldMask = [
    'id',
    'displayName',
    'formattedAddress',
    'location',
    'primaryType',
    'primaryTypeDisplayName',
    'types',
    'rating',
    'userRatingCount',
    'currentOpeningHours',
    'regularOpeningHours',
    'nationalPhoneNumber',
    'internationalPhoneNumber',
    'websiteUri',
    'googleMapsUri',
    'photos',
    'reviews',
    'businessStatus',
    'editorialSummary',
  ].join(',');

  const res = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': SOLUTION_ID,
      },
    },
  );

  const json = (await res.json().catch(() => ({}))) as any;
  checkQuotaExceeded(res, json);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(json?.error?.message || `Failed to load place details (${res.status})`);
  }

  const lat = Number(json?.location?.latitude);
  const lng = Number(json?.location?.longitude);
  const hasCoords = validateLatLng(lat, lng);
  const { categoryKey, categoryLabel } = classifyGooglePlaceCategory(json);
  const openingHoursObj = json?.currentOpeningHours ?? json?.regularOpeningHours;

  const photos = (Array.isArray(json?.photos) ? json.photos.slice(0, 6) : [])
    .map((p: any) => {
      const url = buildPlacePhotoProxyUrl(p?.name, 1000);
      if (!url) return null;
      return {
        url,
        attributions: mapPlacePhotoAttributions(p),
      };
    })
    .filter(
      (
        x: { url: string; attributions: DiscoveryPhotoAttribution[] } | null,
      ): x is { url: string; attributions: DiscoveryPhotoAttribution[] } => Boolean(x),
    );

  const reviews = (Array.isArray(json?.reviews) ? json.reviews.slice(0, 8) : []).map((rev: any) => ({
    authorName: String(rev?.authorAttribution?.displayName || 'Google Maps reviewer'),
    rating: typeof rev?.rating === 'number' ? rev.rating : null,
    text: typeof rev?.text?.text === 'string'
      ? rev.text.text
      : typeof rev?.originalText?.text === 'string'
        ? rev.originalText.text
        : null,
    relativePublishTimeDescription:
      typeof rev?.relativePublishTimeDescription === 'string'
        ? rev.relativePublishTimeDescription
        : null,
    publishTime: typeof rev?.publishTime === 'string' ? rev.publishTime : null,
  }));

  const name = String(json?.displayName?.text || 'Listed Business');
  const formattedAddress =
    typeof json?.formattedAddress === 'string' ? json.formattedAddress : null;

  return {
    placeId,
    name,
    primaryTypeDisplayName:
      typeof json?.primaryTypeDisplayName?.text === 'string'
        ? json.primaryTypeDisplayName.text
        : null,
    categoryKey,
    categoryLabel,
    formattedAddress,
    latitude: hasCoords ? lat : null,
    longitude: hasCoords ? lng : null,
    rating: typeof json?.rating === 'number' ? json.rating : null,
    userRatingCount:
      typeof json?.userRatingCount === 'number' ? json.userRatingCount : null,
    openNow:
      typeof json?.currentOpeningHours?.openNow === 'boolean'
        ? json.currentOpeningHours.openNow
        : null,
    weekdayDescriptions: Array.isArray(openingHoursObj?.weekdayDescriptions)
      ? openingHoursObj.weekdayDescriptions.map(String)
      : [],
    nationalPhoneNumber:
      typeof json?.nationalPhoneNumber === 'string' ? json.nationalPhoneNumber : null,
    internationalPhoneNumber:
      typeof json?.internationalPhoneNumber === 'string'
        ? json.internationalPhoneNumber
        : null,
    websiteUri: typeof json?.websiteUri === 'string' ? json.websiteUri : null,
    googleMapsUri: typeof json?.googleMapsUri === 'string' ? json.googleMapsUri : null,
    directionsUrl: buildGoogleMapsDirectionsUrl({
      lat: hasCoords ? lat : null,
      lng: hasCoords ? lng : null,
      placeId,
      address: formattedAddress,
      name,
    }),
    businessStatus: typeof json?.businessStatus === 'string' ? json.businessStatus : null,
    editorialSummary:
      typeof json?.editorialSummary?.text === 'string' ? json.editorialSummary.text : null,
    photos,
    reviews,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchGooglePlacePhotoBinary(
  rawPhotoName: string,
  maxWidthPx = 800,
): Promise<{ buffer: Buffer; contentType: string }> {
  const photoName = validatePlacePhotoResourceName(rawPhotoName);
  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    throw new GoogleMapsValidationError('Google Maps API key is not configured.');
  }

  const width = Math.max(120, Math.min(1600, Math.round(maxWidthPx)));
  const mediaUrl = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${width}`;
  const res = await fetch(mediaUrl, {
    method: 'GET',
    headers: {
      'X-Goog-Api-Key': apiKey,
      'X-Goog-Maps-Solution-ID': SOLUTION_ID,
    },
    redirect: 'follow',
  });

  if (res.status === 429) {
    throw new GoogleMapsQuotaError('Google Maps Places photo quota exceeded.');
  }
  if (!res.ok) {
    throw new Error(`Unable to fetch place photo (${res.status})`);
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    throw new Error('Upstream photo endpoint did not return an image.');
  }

  const arrayBuffer = await res.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType,
  };
}
