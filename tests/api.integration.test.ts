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
import { invalidateMaintenanceModeCache } from '../src/middleware/security.ts';
import { app } from '../server.ts';

const TEST_IDENTITIES: Record<string, { uid: string; email: string; name: string }> = {
  'token-admin': { uid: 'uid-http-admin', email: 'admin@petoo.app', name: 'Root Admin' },
  'token-owner': { uid: 'uid-http-owner', email: 'owner@petoo.app', name: 'Olivia Owner' },
  'token-vet': { uid: 'uid-http-vet', email: 'vet@petoo.app', name: 'Dr. Victor' },
  'token-biz': { uid: 'uid-http-biz', email: 'biz@petoo.app', name: 'Happy Paws Spa' },
};

let server: Server;
let baseUrl: string;
const originalVerifyIdToken = adminAuth.verifyIdToken.bind(adminAuth);

before(async () => {
  (adminAuth as unknown as { verifyIdToken: (token: string) => Promise<DecodedIdToken> }).verifyIdToken =
    async (token: string) => {
      const identity = TEST_IDENTITIES[token];
      if (!identity) {
        throw new Error('Invalid test token');
      }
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
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, headers: res.headers, json };
}

test('health, public-config, auth failures (401/403), invalid UUID (400), and headers', async () => {
  const health = await apiJson('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json['status'], 'ok');
  assert.equal(health.json['phase'], 8);
  assert.ok(health.headers.get('x-request-id'));
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

  const pubCfg = await apiJson('/api/platform/public-config');
  assert.equal(pubCfg.status, 200);
  assert.equal(pubCfg.json['appName'], 'PetOo');

  // Unauthenticated admin access -> 401
  const unauthAdmin = await apiJson('/api/admin/platform/overview');
  assert.equal(unauthAdmin.status, 401);

  // Sync non-admin roles and confirm 403 on admin endpoints
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-owner',
    body: { requestedRole: 'pet_owner', fullName: 'Olivia Owner' },
  });
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-vet',
    body: { requestedRole: 'veterinarian', fullName: 'Dr. Victor', clinicName: 'Victor Vet' },
  });
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-biz',
    body: { requestedRole: 'business_owner', businessName: 'Happy Paws Spa' },
  });

  for (const tok of ['token-owner', 'token-vet', 'token-biz']) {
    const r1 = await apiJson('/api/admin/platform/overview', { token: tok });
    assert.equal(r1.status, 403);
    const r2 = await apiJson('/api/admin/platform/settings', { token: tok });
    assert.equal(r2.status, 403);
  }

  // Sync admin & confirm malformed UUID returns 400 rather than 500
  await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-admin',
    body: { fullName: 'Root Admin' },
  });
  const badUuid = await apiJson('/api/admin/platform/users/not-a-valid-uuid', {
    token: 'token-admin',
  });
  assert.equal(badUuid.status, 400);
});

test('centralized suspension enforcement, last-admin guard, Phase 8 endpoints, and maintenance mode HTTP workflow', async () => {
  const adminSync = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-admin',
    body: { fullName: 'Root Admin' },
  });
  const adminId = adminSync.json['user']['id'] as string;

  const ownerSync = await apiJson('/api/auth/sync', {
    method: 'POST',
    token: 'token-owner',
    body: { requestedRole: 'pet_owner', fullName: 'Olivia Owner' },
  });
  const ownerId = ownerSync.json['user']['id'] as string;

  // Owner initially accesses /api/pets -> 200
  const ownerPetsOk = await apiJson('/api/pets', { token: 'token-owner' });
  assert.equal(ownerPetsOk.status, 200);

  // Admin suspends owner via HTTP
  const suspendRes = await apiJson(`/api/admin/users/${ownerId}/role`, {
    method: 'PATCH',
    token: 'token-admin',
    body: { accountStatus: 'suspended', reason: 'Policy hold' },
  });
  assert.equal(suspendRes.status, 200);
  assert.equal(suspendRes.json['user']['accountStatus'], 'suspended');

  // Suspended owner is blocked centrally on /api/pets and /api/care/planner, while /api/auth/me stays readable
  const suspendedPets = await apiJson('/api/pets', { token: 'token-owner' });
  assert.equal(suspendedPets.status, 403);
  assert.equal(suspendedPets.json['code'], 'ACCOUNT_SUSPENDED');

  const suspendedCare = await apiJson('/api/care/planner', { token: 'token-owner' });
  assert.equal(suspendedCare.status, 403);
  assert.equal(suspendedCare.json['code'], 'ACCOUNT_SUSPENDED');

  const suspendedMe = await apiJson('/api/auth/me', { token: 'token-owner' });
  assert.equal(suspendedMe.status, 200);
  assert.equal(suspendedMe.json['user']['accountStatus'], 'suspended');

  // Reactivate owner
  await apiJson(`/api/admin/users/${ownerId}/role`, {
    method: 'PATCH',
    token: 'token-admin',
    body: { accountStatus: 'active', reason: 'Hold cleared' },
  });

  // Attempting to demote last active admin returns 409 Conflict
  const lastAdminDemote = await apiJson(`/api/admin/users/${adminId}/role`, {
    method: 'PATCH',
    token: 'token-admin',
    body: { role: 'pet_owner' },
  });
  assert.equal(lastAdminDemote.status, 409);

  // Broadcast notification over HTTP
  const bcastRes = await apiJson('/api/admin/platform/notifications/broadcast', {
    method: 'POST',
    token: 'token-admin',
    body: {
      title: 'Welcome Update',
      message: 'Phase 8 governance console is live.',
      category: 'announcement',
      targetScope: 'role',
      targetRole: 'pet_owner',
    },
  });
  assert.equal(bcastRes.status, 201);
  assert.equal(bcastRes.json['broadcast']['deliveredCount'], 1);

  // Enable maintenance mode over HTTP -> blocks non-admins (503) while admin & health work
  const maintOn = await apiJson('/api/admin/platform/settings/maintenance_mode', {
    method: 'PATCH',
    token: 'token-admin',
    body: {
      enabled: true,
      message: 'Maintenance window active for test verification.',
    },
  });
  assert.equal(maintOn.status, 200);

  const ownerDuringMaint = await apiJson('/api/pets', { token: 'token-owner' });
  assert.equal(ownerDuringMaint.status, 503);
  assert.equal(ownerDuringMaint.json['code'], 'MAINTENANCE_MODE');

  const adminOverviewDuringMaint = await apiJson('/api/admin/platform/overview', {
    token: 'token-admin',
  });
  assert.equal(adminOverviewDuringMaint.status, 200);
  assert.equal(adminOverviewDuringMaint.json['metrics']['totalUsers'], 2);

  // Disable maintenance mode -> owner access restored
  await apiJson('/api/admin/platform/settings/maintenance_mode', {
    method: 'PATCH',
    token: 'token-admin',
    body: { enabled: false, message: 'Back online.' },
  });
  const ownerAfterMaint = await apiJson('/api/pets', { token: 'token-owner' });
  assert.equal(ownerAfterMaint.status, 200);

  // Analytics & Audit Logs over HTTP
  const analyticsRes = await apiJson('/api/admin/platform/analytics?range=7d', {
    token: 'token-admin',
  });
  assert.equal(analyticsRes.status, 200);
  assert.equal(analyticsRes.json['timeSeries'].length, 7);

  const auditRes = await apiJson('/api/admin/platform/audit-logs', { token: 'token-admin' });
  assert.equal(auditRes.status, 200);
  assert.ok(Array.isArray(auditRes.json['logs']) && auditRes.json['logs'].length >= 4);
});
