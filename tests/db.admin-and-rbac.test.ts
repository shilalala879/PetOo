import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env['NODE_ENV'] = 'test';
process.env['PETOO_TEST_USE_MOCK_DB'] = 'true';
process.env['MEDIA_SIGNING_SECRET'] = 'petoo_test_media_signing_secret_minimum_32_characters_long';
delete process.env['SUPABASE_URL'];
delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
delete process.env['ADMIN_EMAIL'];

import { resetMockDbStore } from '../src/db/mock-db.ts';
import {
  AdminGuardError,
  adminUpdateUserRoleAndStatus,
  syncAuthenticatedUser,
} from '../src/db/users.ts';
import {
  adminCreateOrUpdatePetSpecies,
  adminGetPlatformSettingsAndHealth,
  adminGetUserDetail,
  adminListNotificationBroadcasts,
  adminListPlatformAuditLogs,
  adminListSpeciesAndCatalog,
  adminSaveNotificationTemplate,
  adminSendNotificationBroadcast,
  adminUpdatePlatformSettingKey,
  adminUpdatePlatformSpecies,
  claimBootstrapAdmin,
  getAdminFullOverview,
  getAdminPlatformAnalytics,
  getPublicPlatformConfig,
} from '../src/db/adminPlatform.ts';
import { createOwnerPet } from '../src/db/pets.ts';
import {
  adminSetVetVerificationStatus,
  createVetAvailabilitySlot,
  PortalAuthorizationError,
  PortalConflictError,
  requestAppointment,
  verifyVetCanAccessPet,
  vetUpdateAppointment,
} from '../src/db/vetPortal.ts';
import type { DecodedIdToken } from 'firebase-admin/auth';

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

beforeEach(() => {
  resetMockDbStore();
  delete process.env['ADMIN_EMAIL'];
});

test('bootstrap admin, last-admin protection, user detail, and audit history', async () => {
  const firstSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin-1',
    email: 'admin1@petoo.app',
    emailVerified: true,
    fullName: 'First Admin',
    requestedRole: 'pet_owner',
  });
  assert.ok(firstSync?.user);

  // First verified user can bootstrap when zero active admins exist
  const boot1 = await claimBootstrapAdmin(firstSync.user, 'req-boot-1');
  assert.equal(boot1.promoted, true);
  assert.equal(boot1.user.role, 'admin');

  const ownerSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-owner-1',
    email: 'owner1@petoo.app',
    emailVerified: true,
    fullName: 'Maya Patel',
    requestedRole: 'pet_owner',
  });
  assert.ok(ownerSync?.user);

  // Once an active admin exists, unconfigured user cannot bootstrap themselves
  await assert.rejects(
    () => claimBootstrapAdmin(ownerSync.user, 'req-boot-2'),
    /existing administrator/i,
  );

  // Cannot demote or suspend the last active admin
  await assert.rejects(
    () =>
      adminUpdateUserRoleAndStatus(
        boot1.user.id,
        { role: 'pet_owner' },
        { id: boot1.user.id, firebaseUid: boot1.user.firebaseUid, role: 'admin' },
      ),
    (err: unknown) => err instanceof AdminGuardError && err.statusCode === 409,
  );

  await assert.rejects(
    () =>
      adminUpdateUserRoleAndStatus(
        boot1.user.id,
        { accountStatus: 'suspended' },
        { id: boot1.user.id, firebaseUid: boot1.user.firebaseUid, role: 'admin' },
      ),
    (err: unknown) => err instanceof AdminGuardError && err.statusCode === 409,
  );

  // Promote a second admin, then suspending the first admin succeeds
  const owner2Sync = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin-2',
    email: 'admin2@petoo.app',
    emailVerified: true,
    fullName: 'Second Admin',
    requestedRole: 'pet_owner',
  });
  assert.ok(owner2Sync?.user);

  const promoted = await adminUpdateUserRoleAndStatus(
    owner2Sync.user.id,
    { role: 'admin', reason: 'Backup ops admin' },
    { id: boot1.user.id, firebaseUid: boot1.user.firebaseUid, role: 'admin', requestId: 'req-1' },
  );
  assert.equal(promoted?.role, 'admin');

  const detail = await adminGetUserDetail(owner2Sync.user.id);
  assert.equal(detail?.statusHistory.length, 1);
  assert.equal(detail?.statusHistory[0]?.newRole, 'admin');
  assert.equal(detail?.statusHistory[0]?.reason, 'Backup ops admin');

  const suspendedFirst = await adminUpdateUserRoleAndStatus(
    boot1.user.id,
    { accountStatus: 'suspended', reason: 'Rotating credential' },
    { id: promoted!.id, firebaseUid: promoted!.firebaseUid, role: 'admin' },
  );
  assert.equal(suspendedFirst?.accountStatus, 'suspended');

  const auditLogs = await adminListPlatformAuditLogs({ entity: 'user' });
  assert.ok(auditLogs.length >= 2);
});

test('species catalog, targeted broadcasts, analytics, and platform settings work end-to-end', async () => {
  const adminRes = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin',
    email: 'ops@petoo.app',
    emailVerified: true,
    fullName: 'Platform Ops',
  });
  const adminBoot = await claimBootstrapAdmin(adminRes!.user);

  const ownerRes = await syncAuthenticatedUser({
    firebaseUid: 'uid-owner',
    email: 'alice@petoo.app',
    emailVerified: true,
    fullName: 'Alice Owner',
    requestedRole: 'pet_owner',
  });
  const vetRes = await syncAuthenticatedUser({
    firebaseUid: 'uid-vet',
    email: 'dr@petoo.app',
    emailVerified: true,
    fullName: 'Dr. Roy',
    requestedRole: 'veterinarian',
    clinicName: 'Paws Clinic',
    licenseNumber: 'VET-100',
  });
  const suspendedRes = await syncAuthenticatedUser({
    firebaseUid: 'uid-susp',
    email: 'susp@petoo.app',
    emailVerified: true,
    fullName: 'Suspended User',
    requestedRole: 'pet_owner',
  });
  await adminUpdateUserRoleAndStatus(
    suspendedRes!.user.id,
    { accountStatus: 'suspended', reason: 'Spam test' },
    { id: adminBoot.user.id, firebaseUid: adminBoot.user.firebaseUid, role: 'admin' },
  );

  // Create multi-species pets (Bird & Aquatic)
  await createOwnerPet(ownerRes!.user, {
    name: 'Kiwi',
    category: 'Birds',
    species: 'Cockatiel',
    petStatus: 'Active',
  });
  await createOwnerPet(ownerRes!.user, {
    name: 'Coral',
    category: 'Fish & Aquatic',
    species: 'Betta',
    petStatus: 'Active',
  });

  // Species & breed management
  const spCatalog = await adminListSpeciesAndCatalog();
  assert.ok(spCatalog.species.length >= 6);
  assert.ok(spCatalog.petSpeciesCatalog.length >= 6);

  const firstSpeciesId = spCatalog.species[0]!.id;
  const updatedSp = await adminUpdatePlatformSpecies(firstSpeciesId, { isActive: false });
  assert.equal(updatedSp?.isActive, false);

  const createdCat = await adminCreateOrUpdatePetSpecies({
    category: 'Birds',
    speciesName: 'Macaw',
    defaultBreeds: ['Blue-and-Gold', 'Scarlet'],
  });
  assert.equal(createdCat?.speciesName, 'Macaw');

  // Notification template + targeted broadcast
  const actor = {
    userId: adminBoot.user.id,
    firebaseUid: adminBoot.user.firebaseUid,
    role: 'admin',
    requestId: 'req-bcast',
  };
  const tpl = await adminSaveNotificationTemplate(actor, {
    name: 'Vet Alert',
    titleTemplate: 'Clinic Update',
    messageTemplate: 'Verify clinic availability slots this week.',
    category: 'verification',
    defaultTargetScope: 'role',
    defaultTargetRole: 'veterinarian',
  });
  assert.ok(tpl?.id);

  // Role-targeted broadcast should deliver ONLY to the veterinarian
  const roleBroadcast = await adminSendNotificationBroadcast(actor, {
    templateId: tpl!.id,
    title: 'Clinic Schedule Reminder',
    message: 'Please review your clinic weekly calendar.',
    category: 'verification',
    targetScope: 'role',
    targetRole: 'veterinarian',
  });
  assert.equal(roleBroadcast.deliveredCount, 1);
  assert.equal(roleBroadcast.deliveryStatus, 'sent');

  // All-active broadcast excludes suspended user (3 active accounts: admin, owner, vet)
  const allBroadcast = await adminSendNotificationBroadcast(actor, {
    title: 'Scheduled Maintenance',
    message: 'Database upgrades Sunday 02:00 UTC.',
    category: 'maintenance',
    targetScope: 'all',
  });
  assert.equal(allBroadcast.deliveredCount, 3);

  const history = await adminListNotificationBroadcasts();
  assert.equal(history.length, 2);

  // Overview & analytics reflect real DB totals
  const overview = await getAdminFullOverview();
  assert.equal(overview.metrics.totalUsers, 4);
  assert.equal(overview.metrics.suspendedUsersCount, 1);
  assert.equal(overview.metrics.registeredPetsCount, 2);
  assert.equal(overview.metrics.totalBroadcastsSent, 2);

  const analytics30d = await getAdminPlatformAnalytics('30d');
  assert.equal(analytics30d.summary.newUsersInRange, 4);
  assert.equal(analytics30d.summary.newPetsInRange, 2);
  assert.ok(analytics30d.timeSeries.length === 30);

  // Platform settings update & public config reflection
  await adminUpdatePlatformSettingKey(actor, 'app_branding', {
    appName: 'PetOo Enterprise',
    tagline: 'Unified Multi-Species Care',
    supportEmail: 'help@petoo.app',
  });
  await adminUpdatePlatformSettingKey(actor, 'maintenance_mode', {
    enabled: true,
    message: 'Upgrading storage buckets.',
  });

  const pub = await getPublicPlatformConfig();
  assert.equal(pub.appName, 'PetOo Enterprise');
  assert.equal(pub.maintenanceMode.enabled, true);
  assert.equal(pub.maintenanceMode.message, 'Upgrading storage buckets.');

  const settingsHealth = await adminGetPlatformSettingsAndHealth();
  assert.equal(settingsHealth.systemHealth.database.connected, true);
  assert.equal(settingsHealth.systemHealth.activeAdminsCount, 1);
  assert.ok(vetRes?.user);
});

test('veterinarian slot conflicts and unauthorized patient access are blocked', async () => {
  const adminSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-admin-v',
    email: 'admin-v@petoo.app',
    emailVerified: true,
  });
  await claimBootstrapAdmin(adminSync!.user);

  const vetSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-vet-v',
    email: 'vet-v@petoo.app',
    emailVerified: true,
    fullName: 'Dr. Nina',
    requestedRole: 'veterinarian',
    clinicName: 'Care Clinic',
    licenseNumber: 'VET-777',
  });
  const ownerSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-owner-v',
    email: 'owner-v@petoo.app',
    emailVerified: true,
    fullName: 'Sam Owner',
    requestedRole: 'pet_owner',
  });
  const otherOwnerSync = await syncAuthenticatedUser({
    firebaseUid: 'uid-owner-other',
    email: 'other@petoo.app',
    emailVerified: true,
    fullName: 'Other Owner',
    requestedRole: 'pet_owner',
  });

  const vetToken = fakeToken('uid-vet-v', 'vet-v@petoo.app', 'Dr. Nina');
  const ownerToken = fakeToken('uid-owner-v', 'owner-v@petoo.app', 'Sam Owner');

  const petA = await createOwnerPet(ownerSync!.user, {
    name: 'Milo',
    category: 'Dogs',
    species: 'Dog',
    petStatus: 'Active',
  });
  const petB = await createOwnerPet(otherOwnerSync!.user, {
    name: 'Luna',
    category: 'Cats',
    species: 'Cat',
    petStatus: 'Active',
  });

  // Find vet profile created during sync and approve it
  const vetDetail = await adminGetUserDetail(vetSync!.user.id);
  const vetProfileId = vetDetail!.activitySummary.veterinarianProfile!.id;
  await adminSetVetVerificationStatus({
    profileId: vetProfileId,
    adminFirebaseUid: 'uid-admin-v',
    status: 'verified',
  });

  // Vet cannot inspect Pet B (no appointment / access grant)
  await assert.rejects(
    () => verifyVetCanAccessPet(vetProfileId, petB.id),
    (err: unknown) => err instanceof PortalAuthorizationError,
  );

  // Add open slot on tomorrow's date and book twice -> second booking must 409 conflict
  const tomorrow = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  await createVetAvailabilitySlot(vetToken, {
    specificDate: tomorrow,
    startTime: '10:00',
    endTime: '12:00',
    slotDurationMinutes: 30,
    timezone: 'UTC',
    isAvailable: true,
  });

  const appt1 = await requestAppointment(ownerToken, {
    petId: petA.id,
    veterinarianProfileId: vetProfileId,
    appointmentDate: tomorrow,
    startTime: '10:00',
    timezone: 'UTC',
    reason: 'Annual checkup',
  });
  assert.equal(appt1[0]?.status, 'pending');

  // Pending appointment grants appointment_limited access; confirming keeps access active
  const pendingAccess = await verifyVetCanAccessPet(vetProfileId, petA.id);
  assert.equal(pendingAccess.accessScope, 'appointment_limited');
  await vetUpdateAppointment(vetToken, appt1[0]!.id, { action: 'confirm' });

  const access = await verifyVetCanAccessPet(vetProfileId, petA.id);
  assert.equal(access.pet.id, petA.id);

  await assert.rejects(
    () =>
      requestAppointment(ownerToken, {
        petId: petA.id,
        veterinarianProfileId: vetProfileId,
        appointmentDate: tomorrow,
        startTime: '10:00',
        timezone: 'UTC',
        reason: 'Double booking same slot',
      }),
    (err: unknown) => err instanceof PortalConflictError && err.statusCode === 409,
  );
});
