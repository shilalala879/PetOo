import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { storageObjects } from '../db/schema.ts';

export const PET_MEDIA_BUCKET = 'pet-media';
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024; // 8 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// Server-side HMAC key for short-lived signed media URLs
const MEDIA_SIGNING_SECRET =
  process.env['MEDIA_SIGNING_SECRET'] ||
  process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
  process.env['SQL_PASSWORD'] ||
  crypto.randomBytes(32).toString('hex');

let supabaseClient: SupabaseClient | null = null;
let bucketEnsured = false;

export function isSupabaseStorageConfigured(): boolean {
  return Boolean(
    process.env['SUPABASE_URL']?.trim() &&
      process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim(),
  );
}

function getSupabaseAdminClient(): SupabaseClient {
  if (!supabaseClient) {
    const url = process.env['SUPABASE_URL']!.trim();
    const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']!.trim();
    supabaseClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

async function ensureSupabaseBucket(): Promise<void> {
  if (bucketEnsured || !isSupabaseStorageConfigured()) return;
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase.storage.getBucket(PET_MEDIA_BUCKET);
  if (!data) {
    await supabase.storage.createBucket(PET_MEDIA_BUCKET, {
      public: false,
      fileSizeLimit: MAX_DOCUMENT_BYTES,
      allowedMimeTypes: [...ALLOWED_DOCUMENT_MIME_TYPES, 'image/gif'],
    });
  }
  bucketEnsured = true;
}

/**
 * Inspect magic bytes to verify file payload matches declared MIME type.
 */
export function detectValidatedMimeType(buffer: Buffer, declaredMime: string): string | null {
  if (buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  // GIF: 47 49 46 38
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF: %PDF
  if (buffer.subarray(0, 4).toString('ascii') === '%PDF' && declaredMime === 'application/pdf') {
    return 'application/pdf';
  }

  return null;
}

export function buildStoragePath(
  ownerFirebaseUid: string,
  petId: string,
  folder: 'photos' | 'documents',
  mimeType: string,
): string {
  const safeUid = ownerFirebaseUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const safePetId = petId.replace(/[^a-zA-Z0-9-]/g, '');
  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'application/pdf': 'pdf',
  };
  const ext = extMap[mimeType] || 'bin';
  const uniqueId = crypto.randomUUID();
  return `${safeUid}/${safePetId}/${folder}/${uniqueId}.${ext}`;
}

export async function uploadPetMediaObject(params: {
  ownerFirebaseUid: string;
  petId: string;
  folder: 'photos' | 'documents';
  buffer: Buffer;
  mimeType: string;
}): Promise<{ storagePath: string }> {
  const storagePath = buildStoragePath(
    params.ownerFirebaseUid,
    params.petId,
    params.folder,
    params.mimeType,
  );

  if (isSupabaseStorageConfigured()) {
    await ensureSupabaseBucket();
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(PET_MEDIA_BUCKET)
      .upload(storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });
    if (error) {
      console.error('Supabase Storage upload error:', error);
      throw new Error('Failed to upload file to Supabase Storage.');
    }
    return { storagePath };
  }

  await db.insert(storageObjects).values({
    storagePath,
    ownerFirebaseUid: params.ownerFirebaseUid,
    mimeType: params.mimeType,
    byteSize: params.buffer.length,
    dataBase64: params.buffer.toString('base64'),
  });

  return { storagePath };
}

export async function uploadScopedMediaObject(params: {
  ownerFirebaseUid: string;
  scope: 'vet-credentials' | 'vet-photos' | 'consultations' | 'prescriptions';
  entityId: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ storagePath: string }> {
  const safeUid = params.ownerFirebaseUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeEntityId = params.entityId.replace(/[^a-zA-Z0-9_-]/g, '');
  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'application/pdf': 'pdf',
  };
  const ext = extMap[params.mimeType] || 'bin';
  const storagePath = `portal/${params.scope}/${safeUid}/${safeEntityId}/${crypto.randomUUID()}.${ext}`;

  if (isSupabaseStorageConfigured()) {
    await ensureSupabaseBucket();
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(PET_MEDIA_BUCKET)
      .upload(storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });
    if (error) {
      console.error('Supabase Storage upload error:', error);
      throw new Error('Failed to upload file to Supabase Storage.');
    }
    return { storagePath };
  }

  await db.insert(storageObjects).values({
    storagePath,
    ownerFirebaseUid: params.ownerFirebaseUid,
    mimeType: params.mimeType,
    byteSize: params.buffer.length,
    dataBase64: params.buffer.toString('base64'),
  });

  return { storagePath };
}

export async function deletePetMediaObject(storagePath: string): Promise<void> {
  if (!storagePath) return;

  if (isSupabaseStorageConfigured()) {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage.from(PET_MEDIA_BUCKET).remove([storagePath]);
    if (error) {
      console.error('Supabase Storage delete error:', error);
    }
    return;
  }

  await db.delete(storageObjects).where(eq(storageObjects.storagePath, storagePath));
}

function signStoragePath(storagePath: string, expiresAtMs: number): string {
  const payload = `${storagePath}:${expiresAtMs}`;
  return crypto.createHmac('sha256', MEDIA_SIGNING_SECRET).update(payload).digest('hex');
}

export function verifySignedMediaRequest(
  storagePath: string,
  expParam: string,
  sigParam: string,
): boolean {
  const exp = Number(expParam);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return false;
  }
  const expected = signStoragePath(storagePath, exp);
  const sigBuf = Buffer.from(sigParam, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function createSignedMediaUrl(storagePath: string): Promise<string> {
  if (isSupabaseStorageConfigured()) {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.storage
      .from(PET_MEDIA_BUCKET)
      .createSignedUrl(storagePath, 3600);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }

  const expiresAt = Date.now() + 60 * 60 * 1000; // 1 hour
  const sig = signStoragePath(storagePath, expiresAt);
  const query = new URLSearchParams({
    path: storagePath,
    exp: String(expiresAt),
    sig,
  });
  return `/api/storage/signed?${query.toString()}`;
}

export async function getStoredBinaryObject(storagePath: string) {
  const rows = await db
    .select()
    .from(storageObjects)
    .where(eq(storageObjects.storagePath, storagePath))
    .limit(1);
  return rows[0] ?? null;
}
