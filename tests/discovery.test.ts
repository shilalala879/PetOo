import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';

process.env['NODE_ENV'] = 'test';
process.env['PETOO_TEST_USE_MOCK_DB'] = 'true';
process.env['PETOO_DISABLE_SERVER_LISTEN'] = 'true';
process.env['MEDIA_SIGNING_SECRET'] = 'petoo_test_media_signing_secret_minimum_32_characters_long';
delete process.env['SUPABASE_URL'];
delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
delete process.env['ADMIN_EMAIL'];
delete process.env['GOOGLE_MAPS_API_KEY'];
delete process.env['VITE_GOOGLE_MAPS_API_KEY'];

import { adminAuth } from '../src/lib/firebase-admin.ts';
import { resetMockDbStore } from '../src/db/mock-db.ts';
import { invalidateMaintenanceModeCache } from '../src/middleware/security.ts';
import { syncAuthenticatedUser } from '../src/db/users.ts';
import { claimBootstrapAdmin } from '../src/db/adminPlatform.ts';
import {
  adminSetVetVerificationStatus,
  getVetPortalMe,
  upsertVetOnboardingProfile,
} from '../src/db/vetPortal.ts';
import {
  adminSetBusinessVerificationStatus,
  createBusinessService,
  getBusinessPortalMe,
  upsertBusinessOnboardingProfile,
} from '../src/db/businessMarketplace.ts';
import { searchNearbyProviders } from '../src/db/discovery.ts';
import {
  buildGoogleMapsDirectionsUrl,
  GoogleMapsValidationError,
  haversineDistanceKm,
  isValidCoordinatePair,
  validatePlaceId,
  validatePlacePhotoResourceName,
} from '../src/lib/googleMapsServer.ts';
import { app } from '../server.ts';

function fakeToken(uid: string, email: string, name: string): DecodedIdToken {
  return {
    uid,
    email,
    email_verified: true,
    name,
    aud: 'petoo-test',
    auth_time: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    firebase: { identities: {}, sign_in_provider: 'password' },
    iat: Math.floor(Date.now() / 1000),
    iss: 'https://securetoken.google.com/petoo-test',
    sub: uid,
  } as DecodedIdToken;
}

const TEST_IDENTITIES: Record<string, { uid: string; email: string; name: string }> = {
  'token-admin': { uid: 'uid-disc-admin', email: 'disc-admin@petoo.app', name: 'Discovery Admin' },
};

let server: Server;
let baseUrl: string;
const originalVerifyIdToken = adminAuth.verifyIdToken.bind(adminAuth);

before(async () => {
  (adminAuth as unknown as { verifyIdToken: (token: string) => Promise<DecodedIdToken> }).verifyIdToken =
    async (token: string) => {
      const identity = TEST_IDENTITIES[token];
      if (!identity) throw new Error('Invalid test token');
      return fakeToken(identity.uid, identity.email, identity.name);
    };

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  (adminAuth as unknown as { verifyIdToken: typeof originalVerifyIdToken }).verifyIdToken =
    originalVerifyIdToken;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(() => {
  resetMockDbStore();
  invalidateMaintenanceModeCache();
});

test('Coordinate validation, Haversine distance, Directions URL, and photo/place ID SSRF guards', () => {
  assert.equal(isValidCoordinatePair(12.9716, 77.5946), true);
  assert.equal(isValidCoordinatePair(0, 0), false);
  assert.equal(isValidCoordinatePair(91, 77.5), false);
  assert.equal(isValidCoordinatePair(12.9, 181), false);
  assert.equal(isValidCoordinatePair(Number.NaN, 77.5), false);
  assert.equal(isValidCoordinatePair(null, null), false);

  // Indiranagar to Koramangala Bengaluru (~4.5 - 5.5 km)
  const distKm = haversineDistanceKm(
    { lat: 12.9784, lng: 77.6408 },
    { lat: 12.9352, lng: 77.6245 },
  );
  assert.ok(distKm > 4.0 && distKm < 6.0, `Expected ~5km, got ${distKm}`);

  const dirUrlWithCoords = buildGoogleMapsDirectionsUrl({
    lat: 12.9784,
    lng: 77.6408,
    placeId: 'ChIJ1234567890abcd',
  });
  assert.ok(dirUrlWithCoords?.startsWith('https://www.google.com/maps/dir/?'));
  assert.ok(dirUrlWithCoords?.includes('destination=12.9784%2C77.6408'));
  assert.ok(dirUrlWithCoords?.includes('destination_place_id=ChIJ1234567890abcd'));

  const dirUrlEmpty = buildGoogleMapsDirectionsUrl({});
  assert.equal(dirUrlEmpty, null);

  assert.equal(
    validatePlacePhotoResourceName('places/ChIJabc_1234/photos/AXCi2Q7_photoName99'),
    'places/ChIJabc_1234/photos/AXCi2Q7_photoName99',
  );
  assert.throws(
    () => validatePlacePhotoResourceName('https://evil.example/photo.jpg'),
    GoogleMapsValidationError,
  );
  assert.throws(
    () => validatePlacePhotoResourceName('places/abc/photos/../../secret'),
    GoogleMapsValidationError,
  );
  assert.equal(validatePlaceId('ChIJabc_1234'), 'ChIJabc_1234');
  assert.throws(() => validatePlaceId('bad/place?id=1'), GoogleMapsValidationError);
});

test('Nearby discovery enforces 3-tier verification separation, accurate coordinates/radii, and isolates unlocated PetOo records', async () => {
  const adminSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-disc-admin',
    email: 'disc-admin@petoo.app',
    emailVerified: true,
    fullName: 'Discovery Admin',
    requestedRole: 'pet_owner',
  });
  await claimBootstrapAdmin(adminSync!.user, 'req-disc-admin');

  // 1. Verified Veterinarian (~1.1 km from search center 12.9716, 77.5946)
  const vet1Token = fakeToken('uid-disc-vet-1', 'vet1@petoo.app', 'Dr. Asha Nair');
  await syncAuthenticatedUser({
    firebaseUid: vet1Token.uid,
    email: vet1Token.email!,
    emailVerified: true,
    fullName: 'Dr. Asha Nair',
    requestedRole: 'veterinarian',
  });
  const vet1Me = await getVetPortalMe(vet1Token);
  await upsertVetOnboardingProfile(vet1Token, {
    fullName: 'Asha Nair',
    specialization: 'Small Animal & Exotic Care',
    yearsExperience: 9,
    licenseNumber: 'KA-VET-9012',
    clinicName: 'Cubbon Paws Veterinary Clinic',
    clinicAddress: '18 Kasturba Road',
    city: 'Bengaluru',
    postalCode: '560001',
    latitude: 12.9765,
    longitude: 77.6032,
    supportedCategories: ['Dogs', 'Cats', 'Birds'],
  });
  await adminSetVetVerificationStatus({
    profileId: vet1Me.profile.id,
    adminFirebaseUid: 'uid-disc-admin',
    status: 'verified',
  });

  // 2. Registered but UNVERIFIED Veterinarian (~1.8 km away)
  const vet2Token = fakeToken('uid-disc-vet-2', 'vet2@petoo.app', 'Dr. Rohan Mehta');
  await syncAuthenticatedUser({
    firebaseUid: vet2Token.uid,
    email: vet2Token.email!,
    emailVerified: true,
    fullName: 'Dr. Rohan Mehta',
    requestedRole: 'veterinarian',
  });
  await upsertVetOnboardingProfile(vet2Token, {
    fullName: 'Rohan Mehta',
    specialization: 'General Practice',
    yearsExperience: 4,
    licenseNumber: 'KA-VET-4411',
    clinicName: 'Lavelle Pet Clinic',
    clinicAddress: '4 Lavelle Road',
    city: 'Bengaluru',
    latitude: 12.969,
    longitude: 77.611,
    supportedCategories: ['Dogs', 'Cats'],
  });

  // 3. Verified Grooming Business (~14 km away)
  const bizFarToken = fakeToken('uid-disc-biz-far', 'far@petoo.app', 'Far Groomer');
  await syncAuthenticatedUser({
    firebaseUid: bizFarToken.uid,
    email: bizFarToken.email!,
    emailVerified: true,
    fullName: 'Far Groomer',
    requestedRole: 'business_owner',
    businessName: 'Whitefield Fur & Spa',
    businessType: 'Pet grooming',
    city: 'Bengaluru',
  });
  const bizFarMe = await getBusinessPortalMe(bizFarToken);
  await upsertBusinessOnboardingProfile(bizFarToken, {
    name: 'Whitefield Fur & Spa',
    businessType: 'Pet grooming',
    city: 'Bengaluru',
    address: 'ITPL Main Road',
    latitude: 12.985,
    longitude: 77.736,
    supportedSpecies: ['Dogs', 'Cats'],
  });
  await adminSetBusinessVerificationStatus({
    businessId: bizFarMe.business.id,
    adminFirebaseUid: 'uid-disc-admin',
    status: 'verified',
  });
  await createBusinessService(bizFarToken, {
    name: 'Full Coat Hydrobath',
    category: 'Pet grooming',
    durationMinutes: 60,
    priceInr: 1200,
    supportedSpeciesSlugs: ['Dogs'],
    isActive: true,
  });

  // 4. Verified Boarding Business WITHOUT coordinates (should go to unlocatedPetooResults)
  const bizUnlocatedToken = fakeToken('uid-disc-biz-nocoord', 'nocoord@petoo.app', 'NoCoord');
  await syncAuthenticatedUser({
    firebaseUid: bizUnlocatedToken.uid,
    email: bizUnlocatedToken.email!,
    emailVerified: true,
    fullName: 'NoCoord',
    requestedRole: 'business_owner',
    businessName: 'Countryside Pet Retreat',
    businessType: 'Pet boarding',
    city: 'Bengaluru',
  });
  const bizNoCoordMe = await getBusinessPortalMe(bizUnlocatedToken);
  await adminSetBusinessVerificationStatus({
    businessId: bizNoCoordMe.business.id,
    adminFirebaseUid: 'uid-disc-admin',
    status: 'verified',
  });

  const searchCenter = { lat: 12.9716, lng: 77.5946 };

  // Within 2 km: should include vet1 & vet2, exclude Whitefield (~15 km), and put NoCoord in unlocatedPetooResults
  const within2Km = await searchNearbyProviders({
    lat: searchCenter.lat,
    lng: searchCenter.lng,
    radiusKm: 2,
    sort: 'nearest',
    includeExternal: false,
  });

  assert.equal(within2Km.results.length, 2);
  assert.equal(within2Km.unlocatedPetooResults.length, 1);
  assert.equal(within2Km.unlocatedPetooResults[0].name, 'Countryside Pet Retreat');
  assert.equal(within2Km.unlocatedPetooResults[0].distanceKm, null);

  const verifiedVetItem = within2Km.results.find((r) => r.internalRecordId === vet1Me.profile.id)!;
  const pendingVetItem = within2Km.results.find((r) => r.name === 'Rohan Mehta')!;

  assert.equal(verifiedVetItem.verificationTier, 'petoo_verified');
  assert.equal(verifiedVetItem.isPetooVerified, true);
  assert.equal(verifiedVetItem.isBookableOnPetoo, true);
  assert.ok(verifiedVetItem.distanceKm !== null && verifiedVetItem.distanceKm < 2);

  assert.equal(pendingVetItem.verificationTier, 'petoo_registered');
  assert.equal(pendingVetItem.isPetooVerified, false);
  assert.equal(pendingVetItem.isBookableOnPetoo, false);

  // verifiedOnly=true strictly removes unverified vet2
  const verifiedOnlyRes = await searchNearbyProviders({
    lat: searchCenter.lat,
    lng: searchCenter.lng,
    radiusKm: 25,
    verifiedOnly: true,
    sort: 'nearest',
  });
  assert.equal(verifiedOnlyRes.results.length, 2);
  assert.ok(verifiedOnlyRes.results.every((r) => r.isPetooVerified === true));
  assert.equal(verifiedOnlyRes.results[0].name, 'Asha Nair');
  assert.equal(verifiedOnlyRes.results[1].name, 'Whitefield Fur & Spa');
  assert.equal(verifiedOnlyRes.results[1].isBookableOnPetoo, true);
  assert.equal(verifiedOnlyRes.results[1].minPriceCents, 120000);

  // Category filter: grooming only
  const groomingOnly = await searchNearbyProviders({
    lat: searchCenter.lat,
    lng: searchCenter.lng,
    radiusKm: 25,
    category: 'grooming',
    includeExternal: false,
  });
  assert.equal(groomingOnly.results.length, 1);
  assert.equal(groomingOnly.results[0].categoryKey, 'grooming');

  // HTTP API verification (validation + verified-only public vet detail route)
  const badNearby = await fetch(`${baseUrl}/api/discovery/nearby?lat=0&lng=0`);
  assert.equal(badNearby.status, 400);

  const badPhoto = await fetch(
    `${baseUrl}/api/discovery/place-photo?name=${encodeURIComponent('http://169.254.169.254/latest')}`,
  );
  assert.equal(badPhoto.status, 400);

  const pendingVetDetailRes = await fetch(
    `${baseUrl}/api/discovery/veterinarians/${encodeURIComponent(pendingVetItem.internalRecordId!)}`,
  );
  assert.equal(pendingVetDetailRes.status, 404);

  const verifiedVetDetailRes = await fetch(
    `${baseUrl}/api/discovery/veterinarians/${encodeURIComponent(verifiedVetItem.internalRecordId!)}`,
  );
  assert.equal(verifiedVetDetailRes.status, 200);
  const vetJson = (await verifiedVetDetailRes.json()) as { veterinarian: { fullName: string } };
  assert.equal(vetJson.veterinarian.fullName, 'Asha Nair');
});
