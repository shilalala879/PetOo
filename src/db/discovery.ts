import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  businesses,
  reviews,
  services,
  users,
  veterinarianProfiles,
  veterinarianReviews,
} from './schema.ts';
import { createSignedMediaUrl } from '../lib/storage.ts';
import {
  buildGoogleMapsDirectionsUrl,
  GoogleMapsQuotaError,
  haversineDistanceKm,
  isMapsIntegrationConfigured,
  isValidCoordinatePair,
  searchNearbyGooglePlaces,
} from '../lib/googleMapsServer.ts';
import type {
  BusinessOperatingHoursEntry,
  DiscoveryCategoryKey,
  DiscoveryNearbyResponse,
  DiscoveryProviderItem,
} from '../types/petoo.ts';

async function safeSignedUrl(storagePath: string | null | undefined): Promise<string | null> {
  if (!storagePath) return null;
  try {
    return await createSignedMediaUrl(storagePath);
  } catch {
    return null;
  }
}

export function mapBusinessTypeToDiscoveryCategory(businessType: string): {
  categoryKey: Exclude<DiscoveryCategoryKey, 'all'>;
  categoryLabel: string;
} {
  const lower = businessType.trim().toLowerCase();
  if (lower.includes('hospital')) {
    return { categoryKey: 'pet_hospital', categoryLabel: businessType };
  }
  if (lower.includes('veterin') || lower.includes('vet')) {
    return { categoryKey: 'veterinary_clinic', categoryLabel: businessType };
  }
  if (lower.includes('groom')) {
    return { categoryKey: 'grooming', categoryLabel: businessType };
  }
  if (lower.includes('board')) {
    return { categoryKey: 'boarding', categoryLabel: businessType };
  }
  if (lower.includes('daycare')) {
    return { categoryKey: 'daycare', categoryLabel: businessType };
  }
  if (lower.includes('train')) {
    return { categoryKey: 'training', categoryLabel: businessType };
  }
  if (lower.includes('sit')) {
    return { categoryKey: 'sitting', categoryLabel: businessType };
  }
  if (lower.includes('transport')) {
    return { categoryKey: 'transport', categoryLabel: businessType };
  }
  if (lower.includes('walk')) {
    return { categoryKey: 'walking', categoryLabel: businessType };
  }
  if (lower.includes('suppl') || lower.includes('shop') || lower.includes('store')) {
    return { categoryKey: 'pet_shop', categoryLabel: businessType };
  }
  return { categoryKey: 'other', categoryLabel: businessType || 'Pet-care service' };
}

function computeBusinessOpenNow(
  operatingHours: Record<string, BusinessOperatingHoursEntry> | null | undefined,
  timezone: string,
): { openNow: boolean | null; summary: string | null } {
  if (!operatingHours || Object.keys(operatingHours).length === 0) {
    return { openNow: null, summary: null };
  }
  try {
    const now = new Date();
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'Asia/Kolkata',
      weekday: 'long',
    })
      .format(now)
      .toLowerCase();

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const currentMins = hh * 60 + mm;

    const entry = operatingHours[weekday];
    if (!entry) {
      return { openNow: null, summary: null };
    }
    if (entry.closed) {
      return { openNow: false, summary: 'Closed today' };
    }
    const [openH, openM] = String(entry.open || '09:00').split(':').map(Number);
    const [closeH, closeM] = String(entry.close || '18:00').split(':').map(Number);
    if (!Number.isFinite(openH) || !Number.isFinite(closeH)) {
      return { openNow: null, summary: null };
    }
    const openMins = openH * 60 + (Number.isFinite(openM) ? openM : 0);
    const closeMins = closeH * 60 + (Number.isFinite(closeM) ? closeM : 0);
    const isOpen = currentMins >= openMins && currentMins <= closeMins;
    return {
      openNow: isOpen,
      summary: `${entry.open}–${entry.close}`,
    };
  } catch {
    return { openNow: null, summary: null };
  }
}

function normalizeNameForDedup(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(dr\.?|clinic|hospital|pet|care|center|centre|studio|salon|the|and|&)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function isDuplicateExternalListing(
  external: DiscoveryProviderItem,
  petooItems: DiscoveryProviderItem[],
): boolean {
  const extPlaceId = external.googlePlaceId;
  const extNormName = normalizeNameForDedup(external.name);

  for (const p of petooItems) {
    if (extPlaceId && p.googlePlaceId && extPlaceId === p.googlePlaceId) {
      return true;
    }
    if (
      isValidCoordinatePair(external.latitude, external.longitude) &&
      isValidCoordinatePair(p.latitude, p.longitude)
    ) {
      const sepKm = haversineDistanceKm(
        { lat: external.latitude!, lng: external.longitude! },
        { lat: p.latitude!, lng: p.longitude! },
      );
      const pNormName = normalizeNameForDedup(p.clinicName || p.name);
      if (sepKm <= 0.08 && extNormName && pNormName && (extNormName.includes(pNormName) || pNormName.includes(extNormName))) {
        return true;
      }
    }
  }
  return false;
}

export interface DiscoveryNearbyFilters {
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
}

export async function searchNearbyProviders(
  filters: DiscoveryNearbyFilters,
): Promise<DiscoveryNearbyResponse> {
  const hasCenter = isValidCoordinatePair(filters.lat, filters.lng);
  const center = hasCenter ? { lat: filters.lat!, lng: filters.lng! } : null;
  const radiusKm = Math.max(1, Math.min(100, Number(filters.radiusKm ?? 10)));
  const category = filters.category ?? 'all';
  const qLower = filters.q?.trim().toLowerCase() ?? '';
  const speciesLower =
    filters.species && filters.species !== 'all' ? filters.species.trim().toLowerCase() : '';
  const cityLower = filters.city?.trim().toLowerCase() ?? '';
  const sort = filters.sort ?? (hasCenter ? 'nearest' : 'relevant');

  const [
    allUsers,
    allVetProfiles,
    allVetReviews,
    allBusinesses,
    allServices,
    allBizReviews,
  ] = await Promise.all([
    db.select().from(users),
    db.select().from(veterinarianProfiles),
    db.select().from(veterinarianReviews),
    db.select().from(businesses),
    db.select().from(services),
    db.select().from(reviews),
  ]);

  const userMap = new Map<string, typeof users.$inferSelect>(
    allUsers.map((u) => [u.id, u]),
  );

  // Aggregate vet reviews
  const vetReviewAgg = new Map<string, { sum: number; count: number }>();
  for (const rev of allVetReviews) {
    const prev = vetReviewAgg.get(rev.veterinarianProfileId) ?? { sum: 0, count: 0 };
    prev.sum += rev.rating;
    prev.count += 1;
    vetReviewAgg.set(rev.veterinarianProfileId, prev);
  }

  // Aggregate business reviews
  const bizReviewAgg = new Map<string, { sum: number; count: number }>();
  for (const rev of allBizReviews) {
    if (!rev.businessId || rev.moderationStatus !== 'published') continue;
    const prev = bizReviewAgg.get(rev.businessId) ?? { sum: 0, count: 0 };
    prev.sum += rev.rating;
    prev.count += 1;
    bizReviewAgg.set(rev.businessId, prev);
  }

  const petooCandidates: DiscoveryProviderItem[] = [];

  // 1. Veterinarian profiles (strict 3-tier distinction)
  for (const vet of allVetProfiles) {
    const accountUser = userMap.get(vet.userId);
    if (accountUser?.accountStatus === 'suspended') continue;
    if (vet.verificationStatus === 'rejected') continue;

    const isVerified = vet.verificationStatus === 'verified' && !vet.reverificationRequired;
    if (filters.verifiedOnly && !isVerified) continue;

    const isHospital = /hospital|emergency|critical\s*care/i.test(vet.clinicName ?? '');
    const catKey: Exclude<DiscoveryCategoryKey, 'all'> = isHospital
      ? 'pet_hospital'
      : 'veterinary_clinic';

    if (category !== 'all' && category !== catKey) {
      // Allow veterinary_clinic searches to match verified clinics, or pet_hospital to match hospitals
      if (!(category === 'veterinary_clinic' && catKey === 'pet_hospital')) {
        continue;
      }
    }

    const supportedSpecies = Array.isArray(vet.supportedCategories)
      ? vet.supportedCategories
      : [];
    if (
      speciesLower &&
      !supportedSpecies.some((sp) => sp.toLowerCase().includes(speciesLower))
    ) {
      continue;
    }

    if (cityLower) {
      const locHay = `${vet.city ?? ''} ${vet.clinicAddress ?? ''} ${vet.postalCode ?? ''}`.toLowerCase();
      if (!locHay.includes(cityLower)) continue;
    }

    if (qLower) {
      const hay = [
        vet.fullName,
        vet.clinicName ?? '',
        vet.specialization,
        vet.qualification ?? '',
        vet.city ?? '',
        vet.clinicAddress ?? '',
        ...supportedSpecies,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) continue;
    }

    const validCoords = isValidCoordinatePair(vet.latitude, vet.longitude);
    const distanceKm =
      center && validCoords
        ? haversineDistanceKm(center, { lat: vet.latitude!, lng: vet.longitude! })
        : null;

    const stats = vetReviewAgg.get(vet.id);
    const photoUrl = await safeSignedUrl(vet.profilePhotoPath);
    const fullAddress = [vet.clinicAddress, vet.city, vet.postalCode]
      .filter(Boolean)
      .join(', ') || null;

    petooCandidates.push({
      id: `vet:${vet.id}`,
      entityKind: 'veterinarian',
      source: 'petoo_db',
      verificationTier: isVerified ? 'petoo_verified' : 'petoo_registered',
      petooVerificationStatus: vet.verificationStatus as DiscoveryProviderItem['petooVerificationStatus'],
      isPetooVerified: isVerified,
      isPetooRegistered: true,
      isBookableOnPetoo: isVerified,
      internalRecordId: vet.id,
      googlePlaceId: vet.googlePlaceId ?? null,
      name: vet.fullName,
      clinicName: vet.clinicName ?? null,
      specialization: vet.specialization,
      qualification: vet.qualification ?? null,
      yearsExperience: vet.yearsExperience,
      categoryKey: catKey,
      categoryLabel: isHospital ? 'Pet hospital (Veterinarian)' : 'Veterinary clinic',
      address: fullAddress,
      city: vet.city ?? null,
      postalCode: vet.postalCode ?? null,
      latitude: validCoords ? vet.latitude! : null,
      longitude: validCoords ? vet.longitude! : null,
      distanceKm,
      hasValidCoordinates: validCoords,
      averageRating: stats ? Number((stats.sum / stats.count).toFixed(1)) : null,
      reviewCount: stats ? stats.count : null,
      openNow: null, // Vet opening hours are date-specific schedule slots rather than static weekly hours
      openingHoursSummary: null,
      weekdayDescriptions: null,
      phone: vet.phone ?? null,
      website: null,
      googleMapsUri: null,
      directionsUrl: buildGoogleMapsDirectionsUrl({
        lat: validCoords ? vet.latitude : null,
        lng: validCoords ? vet.longitude : null,
        placeId: vet.googlePlaceId ?? null,
        address: fullAddress,
        name: vet.clinicName || vet.fullName,
      }),
      photoUrl,
      photoAttributions: [],
      supportedSpecies,
      consultationFeeCents: vet.consultationFeeCents ?? null,
      currency: vet.currency || 'USD',
      description: vet.bio ?? null,
      dataSourceLabel: isVerified
        ? 'PetOo Verified Veterinarian'
        : 'Registered on PetOo (Credentials Pending Verification)',
      lastUpdatedAt: vet.updatedAt.toISOString(),
    });
  }

  // 2. Pet Service Businesses (strict verification tier enforcement)
  for (const biz of allBusinesses) {
    if (biz.isSuspended || biz.verificationStatus === 'rejected') continue;
    const isVerified = biz.verificationStatus === 'verified' && !biz.reverificationRequired;
    if (filters.verifiedOnly && !isVerified) continue;

    const bizServices = allServices.filter(
      (s) => s.businessId === biz.id && s.isActive && !s.isArchived,
    );
    const { categoryKey: primaryCatKey, categoryLabel: primaryCatLabel } =
      mapBusinessTypeToDiscoveryCategory(biz.businessType);
    const serviceCatKeys = new Set(
      bizServices.map((s) => mapBusinessTypeToDiscoveryCategory(s.category).categoryKey),
    );

    if (category !== 'all') {
      const matchesPrimary = primaryCatKey === category;
      const matchesService = serviceCatKeys.has(category);
      if (!matchesPrimary && !matchesService) continue;
    }

    const supportedSpecies = Array.isArray(biz.supportedSpecies) ? biz.supportedSpecies : [];
    if (
      speciesLower &&
      !supportedSpecies.some((sp) => sp.toLowerCase().includes(speciesLower))
    ) {
      continue;
    }

    if (cityLower) {
      const locHay = `${biz.city ?? ''} ${biz.location ?? ''} ${biz.address ?? ''} ${biz.postalCode ?? ''}`.toLowerCase();
      if (!locHay.includes(cityLower)) continue;
    }

    if (qLower) {
      const hay = [
        biz.name,
        biz.businessType,
        biz.description ?? '',
        biz.city ?? '',
        biz.location ?? '',
        biz.address ?? '',
        ...bizServices.map((s) => `${s.name} ${s.category} ${s.description ?? ''}`),
        ...supportedSpecies,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) continue;
    }

    const validCoords = isValidCoordinatePair(biz.latitude, biz.longitude);
    const distanceKm =
      center && validCoords
        ? haversineDistanceKm(center, { lat: biz.latitude!, lng: biz.longitude! })
        : null;

    const hoursStatus = computeBusinessOpenNow(biz.operatingHours, biz.timezone);
    if (filters.openNow && hoursStatus.openNow !== true) {
      continue;
    }

    const stats = bizReviewAgg.get(biz.id);
    const [coverUrl, logoUrl] = await Promise.all([
      safeSignedUrl(biz.coverPhotoPath),
      safeSignedUrl(biz.logoPath),
    ]);
    const fullAddress =
      [biz.address, biz.location, biz.city, biz.postalCode].filter(Boolean).join(', ') || null;
    const minPriceCents =
      bizServices.length > 0 ? Math.min(...bizServices.map((s) => s.priceCents)) : null;

    petooCandidates.push({
      id: `biz:${biz.id}`,
      entityKind: 'business',
      source: 'petoo_db',
      verificationTier: isVerified ? 'petoo_verified' : 'petoo_registered',
      petooVerificationStatus: biz.verificationStatus as DiscoveryProviderItem['petooVerificationStatus'],
      isPetooVerified: isVerified,
      isPetooRegistered: true,
      isBookableOnPetoo: isVerified && bizServices.length > 0,
      internalRecordId: biz.id,
      googlePlaceId: biz.googlePlaceId ?? null,
      name: biz.name,
      categoryKey: primaryCatKey,
      categoryLabel: primaryCatLabel,
      address: fullAddress,
      city: biz.city ?? null,
      postalCode: biz.postalCode ?? null,
      latitude: validCoords ? biz.latitude! : null,
      longitude: validCoords ? biz.longitude! : null,
      distanceKm,
      hasValidCoordinates: validCoords,
      averageRating: stats ? Number((stats.sum / stats.count).toFixed(1)) : null,
      reviewCount: stats ? stats.count : null,
      openNow: hoursStatus.openNow,
      openingHoursSummary: hoursStatus.summary,
      weekdayDescriptions: null,
      operatingHours:
        biz.operatingHours && Object.keys(biz.operatingHours).length > 0
          ? biz.operatingHours
          : null,
      phone: biz.phone ?? null,
      website: biz.website ?? null,
      googleMapsUri: null,
      directionsUrl: buildGoogleMapsDirectionsUrl({
        lat: validCoords ? biz.latitude : null,
        lng: validCoords ? biz.longitude : null,
        placeId: biz.googlePlaceId ?? null,
        address: fullAddress,
        name: biz.name,
      }),
      photoUrl: coverUrl || logoUrl,
      photoAttributions: [],
      supportedSpecies,
      minPriceCents,
      currency: bizServices[0]?.currency ?? 'INR',
      servicesPreview: bizServices.slice(0, 3).map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        priceCents: s.priceCents,
        currency: s.currency,
        durationMinutes: s.durationMinutes,
      })),
      description: biz.description ?? null,
      dataSourceLabel: isVerified
        ? 'PetOo Verified Business'
        : 'Registered on PetOo (Verification Pending)',
      lastUpdatedAt: biz.updatedAt.toISOString(),
    });
  }

  // Partition PetOo results when a geospatial center is active
  const locatedPetoo: DiscoveryProviderItem[] = [];
  const unlocatedPetooResults: DiscoveryProviderItem[] = [];

  for (const item of petooCandidates) {
    if (center) {
      if (item.hasValidCoordinates && item.distanceKm !== null) {
        if (item.distanceKm <= radiusKm) {
          locatedPetoo.push(item);
        }
      } else {
        unlocatedPetooResults.push(item);
      }
    } else {
      locatedPetoo.push(item);
    }
  }

  // 3. External Google Maps Places results (never mixed as PetOo Verified!)
  let externalItems: DiscoveryProviderItem[] = [];
  let externalWarning: string | null = null;
  let quotaExceeded = false;
  const externalAllowed =
    center !== null && !filters.verifiedOnly && filters.includeExternal !== false;

  if (externalAllowed && center) {
    try {
      const placesRes = await searchNearbyGooglePlaces({
        lat: center.lat,
        lng: center.lng,
        radiusKm,
        category,
        q: filters.q,
        openNow: filters.openNow,
      });
      externalWarning = placesRes.warning;
      externalItems = placesRes.items.filter((ext) => {
        if (category !== 'all' && ext.categoryKey !== category) {
          // Allow hospital + clinic synergy when filtering clinics
          if (!(category === 'veterinary_clinic' && ext.categoryKey === 'pet_hospital')) {
            return false;
          }
        }
        if (filters.openNow && ext.openNow !== true) return false;
        return !isDuplicateExternalListing(ext, locatedPetoo);
      });
    } catch (err) {
      if (err instanceof GoogleMapsQuotaError) {
        quotaExceeded = true;
        externalWarning =
          'Google Maps external place search reached its request quota. Showing PetOo database listings.';
      } else {
        externalWarning =
          'External Google Maps listings are temporarily unavailable. Showing PetOo database listings.';
      }
    }
  }

  const combined = [...locatedPetoo, ...externalItems];

  const computeRelevanceScore = (item: DiscoveryProviderItem): number => {
    let score = 0;
    if (item.verificationTier === 'petoo_verified') score += 35;
    else if (item.verificationTier === 'petoo_registered') score += 15;

    if (qLower) {
      const nameLower = item.name.toLowerCase();
      if (nameLower === qLower) score += 40;
      else if (nameLower.startsWith(qLower)) score += 25;
      else if (nameLower.includes(qLower)) score += 15;
    }
    if (item.distanceKm !== null) {
      score += Math.max(0, 20 - item.distanceKm);
    }
    if (item.averageRating !== null) {
      score += item.averageRating * 2;
    }
    return score;
  };

  combined.sort((a, b) => {
    if (sort === 'nearest') {
      const distA = a.distanceKm ?? Number.POSITIVE_INFINITY;
      const distB = b.distanceKm ?? Number.POSITIVE_INFINITY;
      if (distA !== distB) return distA - distB;
      if (a.isPetooVerified !== b.isPetooVerified) return a.isPetooVerified ? -1 : 1;
      return (b.averageRating ?? -1) - (a.averageRating ?? -1);
    }
    if (sort === 'rating') {
      const ratA = a.averageRating ?? -1;
      const ratB = b.averageRating ?? -1;
      if (ratA !== ratB) return ratB - ratA;
      const revA = a.reviewCount ?? 0;
      const revB = b.reviewCount ?? 0;
      if (revA !== revB) return revB - revA;
      return (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY);
    }
    // 'relevant'
    return computeRelevanceScore(b) - computeRelevanceScore(a);
  });

  return {
    center: center
      ? {
          lat: center.lat,
          lng: center.lng,
          label: filters.locationLabel ?? null,
          approximate: Boolean(filters.approximate),
        }
      : null,
    radiusKm,
    results: combined,
    unlocatedPetooResults,
    mapsEnabled: isMapsIntegrationConfigured(),
    externalIncluded: externalAllowed && !quotaExceeded && isMapsIntegrationConfigured(),
    externalWarning,
    quotaExceeded,
    generatedAt: new Date().toISOString(),
  };
}
