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

import { adminAuth } from '../src/lib/firebase-admin.ts';
import { resetMockDbStore } from '../src/db/mock-db.ts';
import { listOwnerPets } from '../src/db/pets.ts';
import { invalidateMaintenanceModeCache } from '../src/middleware/security.ts';
import { app } from '../server.ts';

const TEST_USERS: Record<string, { uid: string; email: string; name: string }> = {
  'tok-admin': { uid: 'uid-reg-admin', email: 'admin@petoo.app', name: 'Platform Admin' },
  'tok-owner-new': { uid: 'uid-reg-owner-1', email: 'newowner@petoo.app', name: 'Owen Owner' },
  'tok-owner-alias': { uid: 'uid-reg-owner-alias', email: 'aliasowner@petoo.app', name: 'Amy Alias' },
  'tok-vet-new': { uid: 'uid-reg-vet-1', email: 'newvet@petoo.app', name: 'Dr. Nina Patel' },
  'tok-vet-alias': { uid: 'uid-reg-vet-alias', email: 'aliasvet@petoo.app', name: 'Dr. Leo Chen' },
  'tok-missing-role': { uid: 'uid-reg-missing', email: 'missing@petoo.app', name: 'Missing Role' },
  'tok-admin-attempt': { uid: 'uid-reg-evil', email: 'attacker@petoo.app', name: 'Eve Attacker' },
};

let server: Server;
let baseUrl: string;
const originalVerifyIdToken = adminAuth.verifyIdToken.bind(adminAuth);

before(async () => {
  (adminAuth as unknown as { verifyIdToken: (token: string) => Promise<DecodedIdToken> }).verifyIdToken =
    async (token: string) => {
      const identity = TEST_USERS[token];
      if (!identity) throw new Error('Invalid test token');
      return {
        uid: identity.uid,
        email: identity.email,
        email_verified: true,
        name: identity.name,
        aud: 'petoo-test',
        auth_time: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        firebase: { identities: {}, sign_in_provider: 'password' },
        iat: Math.floor(Date.now() / 1000),
        iss: 'https://securetoken.google.com/petoo-test',
        sub: identity.uid,
      } as DecodedIdToken;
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
  process.env['ADMIN_EMAIL'] = 'admin@petoo.app';
});

async function apiJson(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, json };
}

test('Scenario 1: New user registers as Pet Owner (pet_owner and owner alias) and cannot access Vet portal', async () => {
  const reg = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { requestedRole: 'pet_owner', mode: 'register', fullName: 'Owen Owner' },
  });
  assert.equal(reg.status, 200);
  assert.equal(reg.json['user']['role'], 'pet_owner');
  assert.equal(reg.json['veterinarianProfile'], null);

  const regAlias = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-owner-alias',
    body: { requestedRole: 'owner', mode: 'register', fullName: 'Amy Alias' },
  });
  assert.equal(regAlias.status, 200);
  assert.equal(regAlias.json['user']['role'], 'pet_owner');

  const vetPortalAttempt = await apiJson('/api/vet/me', { token: 'tok-owner-new' });
  assert.equal(vetPortalAttempt.status, 403);
});

test('Scenario 2 & 7: New user registers as Veterinarian, starts pending, keeps role across login/re-check', async () => {
  const reg = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-vet-new',
    body: {
      requestedRole: 'veterinarian',
      mode: 'register',
      fullName: 'Dr. Nina Patel',
      qualification: 'DVM',
      yearsExperience: 4.5,
      clinicName: 'Paws & Claws Clinic',
      clinicAddress: '100 Clinic Way',
      city: 'Seattle',
      licenseNumber: 'WA-VET-9981',
      specialization: 'Feline Medicine',
    },
  });

  assert.equal(reg.status, 200);
  assert.equal(reg.json['user']['role'], 'veterinarian');
  assert.ok(reg.json['veterinarianProfile']);
  assert.equal(reg.json['veterinarianProfile']['verificationStatus'], 'pending');
  assert.equal(reg.json['veterinarianProfile']['licenseNumber'], 'WA-VET-9981');

  // Supports 'vet' alias as well
  const regAlias = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-vet-alias',
    body: { requestedRole: 'vet', mode: 'register', fullName: 'Dr. Leo Chen' },
  });
  assert.equal(regAlias.status, 200);
  assert.equal(regAlias.json['user']['role'], 'veterinarian');

  // Re-check session via GET /api/auth/me and POST /api/auth/sync(mode='login') -> stays veterinarian
  const me = await apiJson('/api/auth/me', { token: 'tok-vet-new' });
  assert.equal(me.status, 200);
  assert.equal(me.json['user']['role'], 'veterinarian');
  assert.equal(me.json['veterinarianProfile']['verificationStatus'], 'pending');

  const loginSync = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-vet-new',
    body: { mode: 'login' },
  });
  assert.equal(loginSync.status, 200);
  assert.equal(loginSync.json['user']['role'], 'veterinarian');
});

test('Scenario 3: Missing or invalid role never silently defaults to pet_owner', async () => {
  // GET /api/auth/me with no existing DB record -> 404 PROFILE_NOT_FOUND
  const meBefore = await apiJson('/api/auth/me', { token: 'tok-missing-role' });
  assert.equal(meBefore.status, 404);
  assert.equal(meBefore.json['code'], 'PROFILE_NOT_FOUND');
  assert.equal(meBefore.json['needsRegistration'], true);

  // POST /api/auth/sync without requestedRole -> 400 ROLE_SELECTION_REQUIRED
  const syncNoRole = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-missing-role',
    body: { fullName: 'Missing Role', mode: 'register' },
  });
  assert.equal(syncNoRole.status, 400);
  assert.equal(syncNoRole.json['code'], 'ROLE_SELECTION_REQUIRED');

  // Confirm DB record was STILL NOT silently created as pet_owner
  const meAfter = await apiJson('/api/auth/me', { token: 'tok-missing-role' });
  assert.equal(meAfter.status, 404);
  assert.equal(meAfter.json['code'], 'PROFILE_NOT_FOUND');

  // Invalid role string rejected
  const invalidRole = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-missing-role',
    body: { requestedRole: 'superhero', mode: 'register' },
  });
  assert.equal(invalidRole.status, 400);
  assert.equal(invalidRole.json['code'], 'INVALID_ROLE');
});

test('Scenario 4: Existing Pet Owner blocked from silent role overwrite and upgrades cleanly via Admin-approved role-change request while preserving pets', async () => {
  // Sync admin & existing pet owner
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-admin',
    body: { fullName: 'Platform Admin' },
  });
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { requestedRole: 'pet_owner', mode: 'register', fullName: 'Owen Owner' },
  });

  // Owner adds a pet record
  const petRes = await apiJson('/api/pets', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { name: 'Milo', category: 'Dogs', species: 'Dog', breed: 'Beagle' },
  });
  assert.equal(petRes.status, 201);
  const createdPetId = petRes.json['pet']['id'] as string;

  // Attempting to register as veterinarian with same account returns 409 conflict & preserves pet_owner role
  const conflictRes = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { requestedRole: 'veterinarian', mode: 'register' },
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.json['code'], 'ROLE_CONFLICT_EXISTING_ACCOUNT');
  assert.equal(conflictRes.json['existingRole'], 'pet_owner');

  const ownerMe = await apiJson('/api/auth/me', { token: 'tok-owner-new' });
  assert.equal(ownerMe.json['user']['role'], 'pet_owner');

  // Submit formal Veterinarian onboarding request from Account Settings
  const roleReqRes = await apiJson('/api/profile/veterinarian-request', {
    method: 'POST',
    token: 'tok-owner-new',
    body: {
      fullName: 'Dr. Owen Owner',
      qualification: 'BVSc',
      specialization: 'Avian & Exotic',
      yearsExperience: 6,
      licenseNumber: 'VET-55210',
      clinicName: 'Owen Companion Care',
      city: 'Austin',
    },
  });
  assert.equal(roleReqRes.status, 201);
  const requestId = roleReqRes.json['request']['id'] as string;

  // Pet owner still cannot access admin role-request endpoints
  const nonAdminList = await apiJson('/api/admin/vet-role-requests', { token: 'tok-owner-new' });
  assert.equal(nonAdminList.status, 403);

  // Admin reviews and approves (with pending docs -> must verify credentials before clinical tools)
  const adminList = await apiJson('/api/admin/vet-role-requests', { token: 'tok-admin' });
  assert.equal(adminList.status, 200);
  assert.equal(adminList.json['requests'].length, 1);

  const approveRes = await apiJson(`/api/admin/vet-role-requests/${requestId}`, {
    method: 'PATCH',
    token: 'tok-admin',
    body: { decision: 'approve_pending_docs', reviewNotes: 'Please upload diploma scan' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.json['user']['role'], 'veterinarian');
  assert.deepEqual(approveRes.json['user']['approvedRoles'], ['pet_owner', 'veterinarian']);
  assert.equal(approveRes.json['vetProfile']['verificationStatus'], 'pending');

  // Re-fetch /api/auth/me confirms veterinarian role and multi-role approvedRoles
  const upgradedMe = await apiJson('/api/auth/me', { token: 'tok-owner-new' });
  assert.equal(upgradedMe.status, 200);
  assert.equal(upgradedMe.json['user']['role'], 'veterinarian');
  assert.deepEqual(upgradedMe.json['user']['approvedRoles'], ['pet_owner', 'veterinarian']);
  assert.equal(upgradedMe.json['veterinarianProfile']['verificationStatus'], 'pending');

  // Vet portal onboarding profile & updates are accessible while clinical endpoints remain locked (403)
  const vetPortalMe = await apiJson('/api/vet/me', { token: 'tok-owner-new' });
  assert.equal(vetPortalMe.status, 200);
  const vetOnboardingSave = await apiJson('/api/vet/onboarding', {
    method: 'PUT',
    token: 'tok-owner-new',
    body: {
      fullName: 'Dr. Owen Owner',
      specialization: 'Avian & Exotic',
      yearsExperience: 6,
      licenseNumber: 'VET-55210',
      clinicName: 'Owen Companion Care',
      city: 'Austin',
    },
  });
  assert.equal(vetOnboardingSave.status, 200);

  for (const lockedEndpoint of [
    '/api/vet/patients',
    '/api/vet/appointments',
    '/api/vet/consultations',
    '/api/vet/prescriptions',
    '/api/vet/availability',
    '/api/vet/dashboard',
  ]) {
    const res = await apiJson(lockedEndpoint, { token: 'tok-owner-new' });
    assert.equal(res.status, 403, `Expected ${lockedEndpoint} to be locked while verificationStatus is pending`);
  }

  // Cannot self-assign unapproved roles (admin or business_owner) via workspace switcher
  const evilSwitchAdmin = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { role: 'admin' },
  });
  assert.equal(evilSwitchAdmin.status, 403);

  const evilSwitchBiz = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { role: 'business_owner' },
  });
  assert.equal(evilSwitchBiz.status, 403);

  // Switch back to Pet Owner workspace and confirm existing pet record is still accessible via /api/pets
  const switchToOwner = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { role: 'pet_owner' },
  });
  assert.equal(switchToOwner.status, 200);
  assert.equal(switchToOwner.json['user']['role'], 'pet_owner');
  assert.deepEqual(switchToOwner.json['user']['approvedRoles'], ['pet_owner', 'veterinarian']);

  const petsViaApi = await apiJson('/api/pets', { token: 'tok-owner-new' });
  assert.equal(petsViaApi.status, 200);
  assert.ok((petsViaApi.json['pets'] as Array<{ id: string }>).some((p) => p.id === createdPetId));

  // Switch back to Veterinarian workspace, then Admin marks vet verified -> clinical endpoints unlock
  const switchBackToVet = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-new',
    body: { role: 'veterinarian' },
  });
  assert.equal(switchBackToVet.status, 200);
  assert.equal(switchBackToVet.json['user']['role'], 'veterinarian');

  const vetProfileId = vetPortalMe.json['profile']['id'] as string;
  const verifyVetRes = await apiJson(`/api/admin/vet-verifications/${vetProfileId}`, {
    method: 'PATCH',
    token: 'tok-admin',
    body: { status: 'verified' },
  });
  assert.equal(verifyVetRes.status, 200);

  const unlockedPatientsAfterVerify = await apiJson('/api/vet/patients', { token: 'tok-owner-new' });
  assert.equal(unlockedPatientsAfterVerify.status, 200);

  // Confirm previous Pet Owner pet record was NOT deleted in database across all role transitions
  const petsAfter = await listOwnerPets(TEST_USERS['tok-owner-new'].uid);
  assert.ok(petsAfter.pets.some((p) => p.id === createdPetId));
});

test('Scenario 5: Unverified vet restricted from clinical tools; verified vet unlocked after Admin approval', async () => {
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-admin',
    body: { fullName: 'Platform Admin' },
  });
  const vetReg = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-vet-new',
    body: {
      requestedRole: 'veterinarian',
      mode: 'register',
      fullName: 'Dr. Nina Patel',
      clinicName: 'Paws & Claws',
      licenseNumber: 'WA-VET-9981',
      specialization: 'General Companion Medicine',
    },
  });
  const vetProfileId = vetReg.json['veterinarianProfile']['id'] as string;

  // Can view own onboarding profile, blocked from clinical endpoints while pending
  const ownProfile = await apiJson('/api/vet/me', { token: 'tok-vet-new' });
  assert.equal(ownProfile.status, 200);

  const blockedPatients = await apiJson('/api/vet/patients', { token: 'tok-vet-new' });
  assert.equal(blockedPatients.status, 403);

  const blockedAppts = await apiJson('/api/vet/appointments', { token: 'tok-vet-new' });
  assert.equal(blockedAppts.status, 403);

  const blockedConsults = await apiJson('/api/vet/consultations', { token: 'tok-vet-new' });
  assert.equal(blockedConsults.status, 403);

  // Admin approves veterinarian verification
  const verifyRes = await apiJson(`/api/admin/vet-verifications/${vetProfileId}`, {
    method: 'PATCH',
    token: 'tok-admin',
    body: { status: 'verified' },
  });
  assert.equal(verifyRes.status, 200);

  // Clinical endpoints now unlocked
  const unlockedPatients = await apiJson('/api/vet/patients', { token: 'tok-vet-new' });
  assert.equal(unlockedPatients.status, 200);

  const unlockedDash = await apiJson('/api/vet/dashboard', { token: 'tok-vet-new' });
  assert.equal(unlockedDash.status, 200);
});

test('Scenario 6: Frontend/API cannot self-assign admin role via registration', async () => {
  const res = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-admin-attempt',
    body: { requestedRole: 'admin', mode: 'register', fullName: 'Eve Attacker' },
  });
  assert.equal(res.status, 403);
  assert.equal(res.json['code'], 'FORBIDDEN_ADMIN_REGISTRATION');

  const me = await apiJson('/api/auth/me', { token: 'tok-admin-attempt' });
  assert.equal(me.status, 404);
});

test('Scenario 8: Single-role user cannot self-switch to unapproved veterinarian role; approve_verified unlocks both portal & clinical tools', async () => {
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-admin',
    body: { fullName: 'Platform Admin' },
  });
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'tok-owner-alias',
    body: { requestedRole: 'pet_owner', mode: 'register', fullName: 'Amy Alias' },
  });

  // Unapproved role switch blocked
  const forbiddenSwitch = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-alias',
    body: { role: 'veterinarian' },
  });
  assert.equal(forbiddenSwitch.status, 403);

  const reqRes = await apiJson('/api/profile/veterinarian-request', {
    method: 'POST',
    token: 'tok-owner-alias',
    body: {
      fullName: 'Dr. Amy Alias',
      specialization: 'Small Animal Surgery',
      yearsExperience: 8,
      licenseNumber: 'VET-88412',
      clinicName: 'Alias Surgical Clinic',
    },
  });
  assert.equal(reqRes.status, 201);
  const requestId = reqRes.json['request']['id'] as string;

  const approveVerifiedRes = await apiJson(`/api/admin/vet-role-requests/${requestId}`, {
    method: 'PATCH',
    token: 'tok-admin',
    body: { decision: 'approve_verified', reviewNotes: 'All credentials verified offline' },
  });
  assert.equal(approveVerifiedRes.status, 200);
  assert.equal(approveVerifiedRes.json['user']['role'], 'veterinarian');
  assert.deepEqual(approveVerifiedRes.json['user']['approvedRoles'], ['pet_owner', 'veterinarian']);
  assert.equal(approveVerifiedRes.json['vetProfile']['verificationStatus'], 'verified');

  // Clinical endpoints immediately unlocked
  const vetDash = await apiJson('/api/vet/dashboard', { token: 'tok-owner-alias' });
  assert.equal(vetDash.status, 200);

  // Can switch back to pet_owner anytime
  const switchToOwner = await apiJson('/api/auth/switch-role', {
    method: 'POST',
    token: 'tok-owner-alias',
    body: { role: 'pet_owner' },
  });
  assert.equal(switchToOwner.status, 200);
  assert.equal(switchToOwner.json['user']['role'], 'pet_owner');
});
