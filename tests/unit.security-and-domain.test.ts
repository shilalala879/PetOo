import test from 'node:test';
import assert from 'node:assert/strict';

process.env['NODE_ENV'] = 'test';
process.env['PETOO_TEST_USE_MOCK_DB'] = 'true';
process.env['MEDIA_SIGNING_SECRET'] = 'petoo_test_media_signing_secret_minimum_32_characters_long';

import { sanitizeAuditMetadata } from '../src/db/adminPlatform.ts';
import { getConfiguredAdminEmails, isConfiguredAdminEmail } from '../src/db/users.ts';
import {
  detectValidatedMimeType,
  signStoragePath,
  verifySignedMediaRequest,
} from '../src/lib/storage.ts';
import {
  minutesToHhMm,
  normalizeHhMm,
  timeToMinutes,
} from '../src/db/vetPortal.ts';
import { computeTaskOverdue, doesScheduleMatchDate } from '../src/db/care.ts';

test('sanitizeAuditMetadata strips sensitive credentials while keeping audit context', () => {
  const sanitized = sanitizeAuditMetadata({
    previousRole: 'pet_owner',
    newRole: 'admin',
    apiKey: 'AIza-secret-should-not-leak',
    service_role_secret: 'sb-secret',
    nested: {
      authToken: 'bearer-123',
      password: 'plain-password',
      deliveredCount: 12,
    },
  });

  assert.equal(sanitized['previousRole'], 'pet_owner');
  assert.equal(sanitized['newRole'], 'admin');
  assert.equal('apiKey' in sanitized, false);
  assert.equal('service_role_secret' in sanitized, false);
  const nested = sanitized['nested'] as Record<string, unknown>;
  assert.equal('authToken' in nested, false);
  assert.equal('password' in nested, false);
  assert.equal(nested['deliveredCount'], 12);
});

test('isConfiguredAdminEmail relies solely on ADMIN_EMAIL and has no hardcoded fallback', () => {
  const prev = process.env['ADMIN_EMAIL'];
  try {
    delete process.env['ADMIN_EMAIL'];
    assert.deepEqual(getConfiguredAdminEmails(), []);
    assert.equal(isConfiguredAdminEmail('nidhikumari8781@gmail.com'), false);
    assert.equal(isConfiguredAdminEmail('admin@petoo.app'), false);

    process.env['ADMIN_EMAIL'] = 'ops@petoo.app, lead-admin@petoo.app ';
    assert.deepEqual(getConfiguredAdminEmails(), ['ops@petoo.app', 'lead-admin@petoo.app']);
    assert.equal(isConfiguredAdminEmail('OPS@PETOO.APP'), true);
    assert.equal(isConfiguredAdminEmail('lead-admin@petoo.app'), true);
    assert.equal(isConfiguredAdminEmail('owner@petoo.app'), false);
  } finally {
    if (prev === undefined) {
      delete process.env['ADMIN_EMAIL'];
    } else {
      process.env['ADMIN_EMAIL'] = prev;
    }
  }
});

test('detectValidatedMimeType validates magic bytes and rejects spoofed headers', () => {
  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
  const webpBytes = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
  const pdfBytes = Buffer.from('%PDF-1.7\n');
  const exeSpoof = Buffer.from('MZ\x90\x00\x03\x00', 'binary');

  assert.equal(detectValidatedMimeType(jpegBytes, 'image/jpeg'), 'image/jpeg');
  assert.equal(detectValidatedMimeType(pngBytes, 'image/png'), 'image/png');
  assert.equal(detectValidatedMimeType(webpBytes, 'image/webp'), 'image/webp');
  assert.equal(detectValidatedMimeType(pdfBytes, 'application/pdf'), 'application/pdf');
  assert.equal(detectValidatedMimeType(exeSpoof, 'image/png'), null);
  assert.equal(detectValidatedMimeType(jpegBytes, 'application/pdf'), 'image/jpeg');
});

test('HMAC signed media verification accepts valid signatures and rejects expired/tampered URLs', () => {
  const storagePath = 'uid-123/pet-456/photos/avatar.jpg';
  const futureExp = Date.now() + 60_000;
  const sig = signStoragePath(storagePath, futureExp);

  assert.equal(verifySignedMediaRequest(storagePath, String(futureExp), sig), true);
  const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith('0') ? '1' : '0'}`;
  assert.equal(verifySignedMediaRequest(storagePath, String(futureExp), tamperedSig), false);
  assert.equal(verifySignedMediaRequest('uid-999/other.jpg', String(futureExp), sig), false);

  const expiredExp = Date.now() - 5_000;
  const expiredSig = signStoragePath(storagePath, expiredExp);
  assert.equal(verifySignedMediaRequest(storagePath, String(expiredExp), expiredSig), false);
});

test('vet time utilities and care planner schedule/overdue rules behave deterministically', () => {
  assert.equal(normalizeHhMm('9:5'), '09:05');
  assert.equal(timeToMinutes('14:30'), 870);
  assert.equal(minutesToHhMm(870), '14:30');

  assert.equal(
    doesScheduleMatchDate(
      {
        startDate: '2026-04-01',
        endDate: '2026-04-30',
        repeatFrequency: 'custom_interval',
        repeatRule: { intervalDays: 3 },
      },
      '2026-04-04',
    ),
    true,
  );
  assert.equal(
    doesScheduleMatchDate(
      {
        startDate: '2026-04-01',
        endDate: '2026-04-30',
        repeatFrequency: 'custom_interval',
        repeatRule: { intervalDays: 3 },
      },
      '2026-04-05',
    ),
    false,
  );
  assert.equal(
    doesScheduleMatchDate(
      {
        startDate: '2026-04-01',
        endDate: null,
        repeatFrequency: 'monthly',
        repeatRule: { dayOfMonth: 31 },
      },
      '2026-04-30',
    ),
    true,
  );

  assert.equal(
    computeTaskOverdue({
      status: 'completed',
      scheduledDate: '2020-01-01',
      scheduledTime: '09:00',
      timezone: 'UTC',
    }),
    false,
  );
  assert.equal(
    computeTaskOverdue({
      status: 'pending',
      scheduledDate: '2020-01-01',
      scheduledTime: '09:00',
      timezone: 'UTC',
    }),
    true,
  );
  assert.equal(
    computeTaskOverdue({
      status: 'pending',
      scheduledDate: '2099-01-01',
      scheduledTime: '09:00',
      timezone: 'UTC',
    }),
    false,
  );
});
