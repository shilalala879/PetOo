import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env['NODE_ENV'] = 'test';
process.env['PETOO_TEST_USE_MOCK_DB'] = 'true';
process.env['MEDIA_SIGNING_SECRET'] = 'petoo_test_media_signing_secret_minimum_32_characters_long';
delete process.env['SUPABASE_URL'];
delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
delete process.env['ADMIN_EMAIL'];

import type { DecodedIdToken } from 'firebase-admin/auth';
import { resetMockDbStore } from '../src/db/mock-db.ts';
import { getUserWithRoleDetails, syncAuthenticatedUser } from '../src/db/users.ts';
import { claimBootstrapAdmin } from '../src/db/adminPlatform.ts';
import { createOwnerPet } from '../src/db/pets.ts';
import {
  PortalAuthorizationError,
  PortalConflictError,
  PortalNotFoundError,
  PortalValidationError,
} from '../src/db/vetPortal.ts';
import {
  adminModerateBusinessReview,
  adminSetBusinessVerificationStatus,
  adminSuspendBusiness,
  createBusinessService,
  createBusinessStaffMember,
  getBusinessDashboardOverview,
  getBusinessPortalMe,
  getPublicBusinessProfile,
  listBusinessCustomers,
  listMarketplaceCategories,
  listPublicMarketplaceBusinesses,
  listPublicMarketplaceServices,
  updateBusinessCustomerNotes,
  updateBusinessService,
  upsertBusinessOnboardingProfile,
} from '../src/db/businessMarketplace.ts';
import {
  addBusinessBookingAttachment,
  businessUpdateBooking,
  createBusinessAvailabilityRule,
  createBusinessBooking,
  getAvailableBusinessSlotsForDate,
  getBusinessChatMessages,
  getOrCreateBusinessChatConversation,
  listBusinessBookings,
  listBusinessChatConversations,
  listOwnerBusinessBookings,
  markBusinessChatRead,
  ownerUpdateBusinessBooking,
  reportBusinessReview,
  respondToBusinessReview,
  sendBusinessChatMessage,
  submitBusinessBookingReview,
} from '../src/db/businessBookings.ts';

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

function futureDateStr(daysFromNow = 5): string {
  const dt = new Date(Date.now() + daysFromNow * 86400000);
  return dt.toISOString().slice(0, 10);
}

beforeEach(() => {
  resetMockDbStore();
  delete process.env['ADMIN_EMAIL'];
});

test('Phase 7 onboarding, verification lifecycle, re-verification, suspension, and all 10 service categories', async () => {
  const adminSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin-mkt',
    email: 'admin@petoo.app',
    emailVerified: true,
    fullName: 'Marketplace Admin',
    requestedRole: 'pet_owner',
  });
  await claimBootstrapAdmin(adminSync!.user, 'req-mkt-admin');

  const bizToken = fakeToken('uid-biz-1', 'paws@petoo.app', 'Riya Sharma');
  await syncAuthenticatedUser({
    firebaseUid: bizToken.uid,
    email: bizToken.email!,
    emailVerified: true,
    fullName: 'Riya Sharma',
    requestedRole: 'business_owner',
    businessName: 'Paws & Whiskers Studio',
    businessType: 'Pet grooming',
    city: 'Bengaluru',
  });

  const me = await getBusinessPortalMe(bizToken);
  assert.equal(me.business.verificationStatus, 'pending');
  assert.equal(me.business.isSuspended, false);

  // All 10 service categories must exist
  const categories = await listMarketplaceCategories();
  assert.equal(categories.length, 10);
  assert.ok(categories.some((c) => c.name === 'Pet grooming'));
  assert.ok(categories.some((c) => c.name === 'Veterinary services'));
  assert.ok(categories.some((c) => c.name === 'Pet walking'));
  assert.ok(categories.some((c) => c.name === 'Pet supplies'));

  // Draft service allowed while pending; live publish blocked
  const draft = await createBusinessService(bizToken, {
    name: 'Luxury Coat Deshedding',
    category: 'Pet grooming',
    description: 'Gentle double-coat spa.',
    durationMinutes: 60,
    priceInr: 1299,
    supportedSpeciesSlugs: ['Dogs', 'Cats'],
    isActive: false,
  });
  assert.equal(draft.isActive, false);
  assert.equal(draft.priceCents, 129900);
  assert.equal(draft.currency, 'INR');

  await assert.rejects(
    () =>
      createBusinessService(bizToken, {
        name: 'Unauthorized Live Service',
        category: 'Pet grooming',
        durationMinutes: 60,
        priceInr: 500,
        isActive: true,
      }),
    PortalAuthorizationError,
  );

  // Admin requests info -> requires reason
  await assert.rejects(
    () =>
      adminSetBusinessVerificationStatus({
        businessId: me.business.id,
        adminFirebaseUid: 'uid-admin-mkt',
        status: 'requires_info',
        reason: '   ',
      }),
    PortalValidationError,
  );

  const infoRequested = await adminSetBusinessVerificationStatus({
    businessId: me.business.id,
    adminFirebaseUid: 'uid-admin-mkt',
    status: 'requires_info',
    reason: 'Upload shop trade license PDF',
  });
  assert.equal(infoRequested?.verificationStatus, 'requires_info');

  // Business resubmits onboarding -> moves back to pending & notifies admins
  const resubmitted = await upsertBusinessOnboardingProfile(bizToken, {
    name: 'Paws & Whiskers Studio',
    businessType: 'Pet grooming',
    description: 'Certified fear-free grooming and cat spa in Indiranagar.',
    city: 'Bengaluru',
    location: 'Indiranagar',
    address: '100 Feet Road, Indiranagar',
    registrationNumber: 'KA-BLR-2026-0091',
    supportedSpecies: ['Dogs', 'Cats', 'Rabbits'],
    resubmitForVerification: true,
  });
  assert.equal(resubmitted.verificationStatus, 'pending');

  // Admin verifies business -> can publish and appear in discovery
  const verified = await adminSetBusinessVerificationStatus({
    businessId: me.business.id,
    adminFirebaseUid: 'uid-admin-mkt',
    status: 'verified',
  });
  assert.equal(verified?.verificationStatus, 'verified');

  const published = await updateBusinessService(bizToken, draft.id, { isActive: true });
  assert.equal(published.isActive, true);

  const publicServices = await listPublicMarketplaceServices({
    category: 'Pet grooming',
    species: 'Dogs',
    city: 'Bengaluru',
    minPriceInr: 1000,
    maxPriceInr: 1500,
  });
  assert.equal(publicServices.length, 1);
  assert.equal(publicServices[0].name, 'Luxury Coat Deshedding');

  // Editing verified registration number triggers re-verification & hides public profile
  const reverifyTriggered = await upsertBusinessOnboardingProfile(bizToken, {
    name: 'Paws & Whiskers Studio',
    businessType: 'Pet grooming',
    city: 'Bengaluru',
    registrationNumber: 'KA-BLR-2026-CHANGED',
  });
  assert.equal(reverifyTriggered.verificationStatus, 'pending');
  assert.equal(reverifyTriggered.reverificationRequired, true);
  assert.equal((await listPublicMarketplaceBusinesses()).length, 0);
  await assert.rejects(() => getPublicBusinessProfile(me.business.id), PortalNotFoundError);

  // Re-verify and test suspension
  await adminSetBusinessVerificationStatus({
    businessId: me.business.id,
    adminFirebaseUid: 'uid-admin-mkt',
    status: 'verified',
  });
  assert.equal((await listPublicMarketplaceBusinesses()).length, 1);

  const suspended = await adminSuspendBusiness({
    businessId: me.business.id,
    adminFirebaseUid: 'uid-admin-mkt',
    suspended: true,
    reason: 'Safety inspection hold',
  });
  assert.equal(suspended?.isSuspended, true);
  assert.equal((await listPublicMarketplaceBusinesses()).length, 0);
});

test('Phase 7 concurrency-safe bookings, holiday blocks, attachments, honest INR revenue, staff RBAC, CRM, reviews, and chat', async () => {
  const adminSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin-2',
    email: 'admin2@petoo.app',
    emailVerified: true,
    fullName: 'Admin Two',
    requestedRole: 'pet_owner',
  });
  await claimBootstrapAdmin(adminSync!.user, 'req-mkt-admin-2');

  const bizAToken = fakeToken('uid-biz-a', 'biza@petoo.app', 'Business A Owner');
  await syncAuthenticatedUser({
    firebaseUid: bizAToken.uid,
    email: bizAToken.email!,
    emailVerified: true,
    fullName: 'Business A Owner',
    requestedRole: 'business_owner',
    businessName: 'Urban Tails Resort',
    businessType: 'Pet boarding',
    city: 'Mumbai',
  });

  const bizBToken = fakeToken('uid-biz-b', 'bizb@petoo.app', 'Business B Owner');
  await syncAuthenticatedUser({
    firebaseUid: bizBToken.uid,
    email: bizBToken.email!,
    emailVerified: true,
    fullName: 'Business B Owner',
    requestedRole: 'business_owner',
    businessName: 'Other Business',
    businessType: 'Pet walking',
    city: 'Pune',
  });

  const meA = await getBusinessPortalMe(bizAToken);
  await adminSetBusinessVerificationStatus({
    businessId: meA.business.id,
    adminFirebaseUid: 'uid-admin-2',
    status: 'verified',
  });

  const dogService = await createBusinessService(bizAToken, {
    name: 'Canine Full Groom & Hydrobath',
    category: 'Pet grooming',
    durationMinutes: 60,
    priceInr: 1499,
    supportedSpeciesSlugs: ['Dogs'],
    isActive: true,
  });

  // Add service_staff member before they sign up -> auto-linked by email on sync
  const staffMember = await createBusinessStaffMember(bizAToken, {
    fullName: 'Karan Groomer',
    email: 'karan.staff@petoo.app',
    role: 'service_staff',
    specialization: 'Coat Styling',
  });

  const staffToken = fakeToken('uid-staff-1', 'karan.staff@petoo.app', 'Karan Groomer');
  const staffSync = await syncAuthenticatedUser({
    firebaseUid: staffToken.uid,
    email: staffToken.email!,
    emailVerified: true,
    fullName: 'Karan Groomer',
    requestedRole: 'pet_owner',
  });
  assert.equal(staffSync?.businessStaffMembership?.businessId, meA.business.id);
  assert.equal(staffSync?.businessStaffMembership?.role, 'service_staff');

  // Verify service_staff RBAC blocks management mutations
  await assert.rejects(
    () =>
      createBusinessService(staffToken, {
        name: 'Blocked Staff Service',
        category: 'Pet grooming',
        durationMinutes: 30,
        priceInr: 400,
      }),
    PortalAuthorizationError,
  );
  await assert.rejects(
    () =>
      createBusinessStaffMember(staffToken, {
        fullName: 'Blocked Hire',
        email: 'x@petoo.app',
        role: 'service_staff',
      }),
    PortalAuthorizationError,
  );

  // Set availability for target date and holiday block on next date
  const openDate = futureDateStr(4);
  const holidayDate = futureDateStr(6);

  await createBusinessAvailabilityRule(bizAToken, {
    specificDate: openDate,
    startTime: '10:00',
    endTime: '13:00',
    slotDurationMinutes: 60,
    maxConcurrentBookings: 1,
    isAvailable: true,
  });

  await createBusinessAvailabilityRule(bizAToken, {
    specificDate: holidayDate,
    startTime: '00:00',
    endTime: '23:59',
    isAvailable: false,
    blockReason: 'Annual Deep Clean',
  });

  const openSlots = await getAvailableBusinessSlotsForDate({
    businessId: meA.business.id,
    serviceId: dogService.id,
    date: openDate,
  });
  assert.equal(openSlots.slots.length, 3);
  assert.equal(openSlots.slots[0].startTime, '10:00');

  const holidaySlots = await getAvailableBusinessSlotsForDate({
    businessId: meA.business.id,
    serviceId: dogService.id,
    date: holidayDate,
  });
  assert.equal(holidaySlots.slots.length, 0);
  assert.equal(holidaySlots.blockedReason, 'Annual Deep Clean');

  // Owner + two pets (Dog & Bird)
  const owner1Token = fakeToken('uid-owner-1', 'owner1@petoo.app', 'Ananya Verma');
  const owner1Sync = await syncAuthenticatedUser({
    firebaseUid: owner1Token.uid,
    email: owner1Token.email!,
    emailVerified: true,
    fullName: 'Ananya Verma',
    requestedRole: 'pet_owner',
  });

  const owner2Token = fakeToken('uid-owner-2', 'owner2@petoo.app', 'Vikram Rao');
  const owner2Sync = await syncAuthenticatedUser({
    firebaseUid: owner2Token.uid,
    email: owner2Token.email!,
    emailVerified: true,
    fullName: 'Vikram Rao',
    requestedRole: 'pet_owner',
  });

  const dogPet = await createOwnerPet(owner1Sync!.user, {
    name: 'Milo',
    category: 'Dogs',
    species: 'Dog',
    breed: 'Golden Retriever',
    allergies: 'Oatmeal sensitive',
  });
  const birdPet = await createOwnerPet(owner1Sync!.user, {
    name: 'Kiwi',
    category: 'Birds',
    species: 'Cockatiel',
  });
  const owner2Dog = await createOwnerPet(owner2Sync!.user, {
    name: 'Bruno',
    category: 'Dogs',
    species: 'Dog',
  });

  // Species mismatch rejected
  await assert.rejects(
    () =>
      createBusinessBooking(owner1Token, {
        businessId: meA.business.id,
        serviceId: dogService.id,
        petId: birdPet.id,
        bookingDate: openDate,
        startTime: '10:00',
      }),
    PortalValidationError,
  );

  // Holiday date rejected
  await assert.rejects(
    () =>
      createBusinessBooking(owner1Token, {
        businessId: meA.business.id,
        serviceId: dogService.id,
        petId: dogPet.id,
        bookingDate: holidayDate,
        startTime: '10:00',
      }),
    PortalConflictError,
  );

  // Business cannot initiate chat with Owner 2 before any booking exists
  await assert.rejects(
    () =>
      getOrCreateBusinessChatConversation(bizAToken, {
        ownerFirebaseUid: owner2Token.uid,
      }),
    PortalAuthorizationError,
  );

  // Owner 1 books 10:00
  const booking1 = await createBusinessBooking(owner1Token, {
    businessId: meA.business.id,
    serviceId: dogService.id,
    petId: dogPet.id,
    bookingDate: openDate,
    startTime: '10:00',
    ownerNotes: 'Warm water only',
  });
  assert.equal(booking1.status, 'pending');
  assert.equal(booking1.paymentStatus, 'unpaid');

  // Owner 2 competing for same 10:00 slot fails with PortalConflictError
  await assert.rejects(
    () =>
      createBusinessBooking(owner2Token, {
        businessId: meA.business.id,
        serviceId: dogService.id,
        petId: owner2Dog.id,
        bookingDate: openDate,
        startTime: '10:00',
      }),
    PortalConflictError,
  );

  // Add attachment and verify hydrated signed URL + customerFirebaseUid
  await addBusinessBookingAttachment(owner1Token, booking1.id, {
    name: 'vaccination.pdf',
    storagePath: `${owner1Token.uid}/bookings/${booking1.id}/vaccination.pdf`,
    mimeType: 'application/pdf',
    byteSize: 2048,
  });

  const bizBookings = await listBusinessBookings(bizAToken);
  assert.equal(bizBookings.length, 1);
  assert.equal(bizBookings[0].customerFirebaseUid, owner1Token.uid);
  assert.equal(bizBookings[0].attachments?.length, 1);
  assert.ok(bizBookings[0].attachments?.[0].signedUrl?.includes('/api/storage/signed'));

  const ownerBookings = await listOwnerBusinessBookings(owner1Token);
  assert.equal(ownerBookings[0].attachments?.length, 1);

  // service_staff cannot assign_staff, owner/manager can
  await assert.rejects(
    () =>
      businessUpdateBooking(staffToken, booking1.id, {
        action: 'assign_staff',
        staffId: staffMember.id,
      }),
    PortalAuthorizationError,
  );
  await businessUpdateBooking(bizAToken, booking1.id, {
    action: 'assign_staff',
    staffId: staffMember.id,
  });

  // Review blocked before completion
  await assert.rejects(
    () =>
      submitBusinessBookingReview(owner1Token, {
        bookingId: booking1.id,
        rating: 5,
        comment: 'Too early',
      }),
    PortalValidationError,
  );

  // Confirm & complete booking; verify honest revenue stays 0 when unpaid
  await businessUpdateBooking(bizAToken, booking1.id, { action: 'confirm' });
  await businessUpdateBooking(staffToken, booking1.id, { action: 'complete' });

  const overview = await getBusinessDashboardOverview(bizAToken);
  assert.equal(overview.metrics.completedBookings, 1);
  assert.equal(overview.paymentSummary.paidBookingsCount, 0);
  assert.equal(overview.paymentSummary.recordedRevenueCents, 0);

  // Submit review once, block duplicate, reply, report & hide moderation
  const rev = await submitBusinessBookingReview(owner1Token, {
    bookingId: booking1.id,
    rating: 5,
    comment: 'Milo came home spotless!',
  });
  await assert.rejects(
    () =>
      submitBusinessBookingReview(owner1Token, {
        bookingId: booking1.id,
        rating: 4,
      }),
    PortalConflictError,
  );

  // service_staff cannot reply publicly; owner can
  await assert.rejects(
    () => respondToBusinessReview(staffToken, rev.id, 'Thanks!'),
    PortalAuthorizationError,
  );
  const replied = await respondToBusinessReview(bizAToken, rev.id, 'Thank you Ananya & Milo!');
  assert.equal(replied.businessResponse, 'Thank you Ananya & Milo!');

  // Report & Admin hide removes review from public listing
  await reportBusinessReview(bizAToken, rev.id, 'Testing moderation workflow');
  const beforeHide = await getPublicBusinessProfile(meA.business.id);
  assert.equal(beforeHide.reviews.length, 0); // reported reviews aren't 'published'
  await adminModerateBusinessReview(rev.id, 'uid-admin-2', 'hide');
  const afterHide = await getPublicBusinessProfile(meA.business.id);
  assert.equal(afterHide.reviews.length, 0);

  // Customer CRM scoping: Owner 1 visible to Business A; Owner 2 NOT visible; Business B sees neither
  const crmA = await listBusinessCustomers(bizAToken);
  assert.equal(crmA.length, 1);
  assert.equal(crmA[0].customerFirebaseUid, owner1Token.uid);
  await updateBusinessCustomerNotes(bizAToken, owner1Token.uid, {
    notes: 'Prefers lavender-free shampoo',
    tags: ['VIP', 'Gentle'],
  });
  await assert.rejects(
    () => updateBusinessCustomerNotes(bizAToken, owner2Token.uid, { notes: 'Unauthorized' }),
    PortalAuthorizationError,
  );
  assert.equal((await listBusinessCustomers(bizBToken)).length, 0);
  await assert.rejects(
    () => listBusinessBookings(bizBToken).then((rows) => {
      assert.equal(rows.length, 0);
      return businessUpdateBooking(bizBToken, booking1.id, { action: 'confirm' });
    }),
    PortalAuthorizationError,
  );

  // Business-to-Owner chat with booked customer + read receipts + third-party isolation
  const convo = await getOrCreateBusinessChatConversation(bizAToken, {
    ownerFirebaseUid: owner1Token.uid,
    bookingId: booking1.id,
    petId: dogPet.id,
  });
  await sendBusinessChatMessage(bizAToken, convo.id, 'Milo is ready for pickup!');
  const ownerConvos = await listBusinessChatConversations(owner1Token, 'owner');
  assert.equal(ownerConvos.length, 1);
  assert.equal(ownerConvos[0].unreadCount, 1);

  await markBusinessChatRead(owner1Token, convo.id);
  const msgs = await getBusinessChatMessages(owner1Token, convo.id);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].isRead, true);

  // Unrelated Owner 2 cannot read conversation
  await assert.rejects(
    () => getBusinessChatMessages(owner2Token, convo.id),
    PortalAuthorizationError,
  );

  // Also test owner reschedule & cancel on a fresh booking
  const booking2 = await createBusinessBooking(owner2Token, {
    businessId: meA.business.id,
    serviceId: dogService.id,
    petId: owner2Dog.id,
    bookingDate: openDate,
    startTime: '11:00',
  });
  const rescheduled = await ownerUpdateBusinessBooking(owner2Token, booking2.id, {
    action: 'reschedule',
    bookingDate: openDate,
    startTime: '12:00',
    reason: 'Running late',
  });
  assert.equal(rescheduled.status, 'rescheduled');
  assert.equal(rescheduled.startTime, '12:00');

  const cancelled = await ownerUpdateBusinessBooking(owner2Token, booking2.id, {
    action: 'cancel',
    reason: 'Plans changed',
  });
  assert.equal(cancelled.status, 'cancelled');

  // Verify getUserWithRoleDetails returns businessStaffMembership cleanly
  const staffDetails = await getUserWithRoleDetails(staffToken.uid);
  assert.equal(staffDetails?.businessStaffMembership?.role, 'service_staff');
});
