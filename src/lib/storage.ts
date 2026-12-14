import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { db, isMockDbActive } from '../db/index.ts';
import { storageObjects } from '../db/schema.ts';

export const PET_MEDIA_BUCKET = 'pet-media';
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB consistent limit
export const MAX_PHOTO_BYTES = MAX_UPLOAD_BYTES;
export const MAX_DOCUMENT_BYTES = MAX_UPLOAD_BYTES;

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

export const BUCKET_ALLOWED_MIME_TYPES = [
  ...ALLOWED_DOCUMENT_MIME_TYPES,
  'image/gif',
];

export class StorageConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageConfigurationError';
  }
}

export class MediaSigningConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaSigningConfigurationError';
  }
}

export interface StorageHealthStatus {
  mode: 'supabase' | 'isolated-test-mock';
  configured: boolean;
  connected: boolean;
  bucket: string;
  bucketExists?: boolean;
  privateBucket?: boolean;
  maxUploadBytes: number;
  error?: string;
}

const SUPABASE_PLACEHOLDERS = new Set([
  'https://your-project.supabase.co',
  'your-supabase-url',
  'your-supabase-service-role-key',
  'MY_SUPABASE_SERVICE_ROLE_KEY',
]);

let supabaseClient: SupabaseClient | null = null;
let cachedSupabaseSignature = '';
let bucketEnsured = false;

function stripSurroundingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function validateSupabaseStorageConfig(): {
  url: string;
  serviceRoleKey: string;
} {
  const rawUrl = stripSurroundingQuotes(process.env['SUPABASE_URL'] ?? '');
  const serviceRoleKey = stripSurroundingQuotes(
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '',
  );

  let normalizedUrl = rawUrl;
  const issues: string[] = [];
  if (!rawUrl) {
    issues.push('SUPABASE_URL is missing');
  } else if (SUPABASE_PLACEHOLDERS.has(rawUrl)) {
    issues.push('SUPABASE_URL contains a placeholder value');
  } else {
    try {
      const parsed = new URL(rawUrl);
      const isLocal =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
        issues.push('SUPABASE_URL must use https://');
      } else if (
        parsed.hostname === 'supabase.com' ||
        parsed.hostname === 'app.supabase.com'
      ) {
        issues.push(
          'SUPABASE_URL points to the Supabase Dashboard; use your Project API URL (https://<project-ref>.supabase.co)',
        );
      } else if (
        parsed.hostname.endsWith('.supabase.co') ||
        parsed.hostname.endsWith('.supabase.in')
      ) {
        normalizedUrl = parsed.origin;
      } else {
        const cleanedPath = parsed.pathname
          .replace(/\/(storage|rest|auth|functions|realtime)\/v1\/?.*$/i, '')
          .replace(/\/+$/, '');
        normalizedUrl = `${parsed.origin}${cleanedPath}`;
      }
    } catch {
      issues.push('SUPABASE_URL is not a valid URL');
    }
  }

  if (!serviceRoleKey) {
    issues.push('SUPABASE_SERVICE_ROLE_KEY is missing');
  } else if (SUPABASE_PLACEHOLDERS.has(serviceRoleKey)) {
    issues.push('SUPABASE_SERVICE_ROLE_KEY contains a placeholder value');
  }

  if (issues.length > 0) {
    throw new StorageConfigurationError(
      `Supabase Storage configuration is invalid: ${issues.join('; ')}.`,
    );
  }

  return { url: normalizedUrl, serviceRoleKey };
}

export function isSupabaseStorageConfigured(): boolean {
  try {
    validateSupabaseStorageConfig();
    return true;
  } catch {
    return false;
  }
}

let ephemeralMediaSigningSecret: string | null = null;

export function validateMediaSigningSecret(): string {
  const secret = process.env['MEDIA_SIGNING_SECRET']?.trim() ?? '';
  if (!secret || secret === 'your-media-signing-secret') {
    if (!isSupabaseStorageConfigured() && isMockDbActive()) {
      if (!ephemeralMediaSigningSecret) {
        ephemeralMediaSigningSecret = crypto.randomBytes(32).toString('hex');
      }
      return ephemeralMediaSigningSecret;
    }
    throw new MediaSigningConfigurationError(
      'MEDIA_SIGNING_SECRET must be set to a persistent server-side secret.',
    );
  }
  if (secret.length < 32) {
    throw new MediaSigningConfigurationError(
      'MEDIA_SIGNING_SECRET must be at least 32 characters long.',
    );
  }
  return secret;
}

function getSupabaseAdminClient(): SupabaseClient {
  const { url, serviceRoleKey } = validateSupabaseStorageConfig();
  const signature = `${url}:${serviceRoleKey.length}`;
  if (!supabaseClient || cachedSupabaseSignature !== signature) {
    supabaseClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedSupabaseSignature = signature;
    bucketEnsured = false;
  }
  return supabaseClient;
}

export async function ensureSupabaseBucket(): Promise<void> {
  if (bucketEnsured) return;
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage.getBucket(PET_MEDIA_BUCKET);

  if (error && !/not found/i.test(error.message)) {
    throw new Error(`Unable to inspect Supabase Storage bucket "${PET_MEDIA_BUCKET}": ${error.message}`);
  }

  if (!data) {
    const { error: createError } = await supabase.storage.createBucket(PET_MEDIA_BUCKET, {
      public: false,
      fileSizeLimit: MAX_UPLOAD_BYTES,
      allowedMimeTypes: BUCKET_ALLOWED_MIME_TYPES,
    });
    if (createError) {
      throw new Error(`Unable to create private bucket "${PET_MEDIA_BUCKET}": ${createError.message}`);
    }
  } else if (data.public !== false || data.file_size_limit !== MAX_UPLOAD_BYTES) {
    const { error: updateError } = await supabase.storage.updateBucket(PET_MEDIA_BUCKET, {
      public: false,
      fileSizeLimit: MAX_UPLOAD_BYTES,
      allowedMimeTypes: BUCKET_ALLOWED_MIME_TYPES,
    });
    if (updateError) {
      throw new Error(`Unable to update bucket "${PET_MEDIA_BUCKET}" policy: ${updateError.message}`);
    }
  }

  bucketEnsured = true;
}

export async function checkStorageConnectivity(): Promise<StorageHealthStatus> {
  if (isMockDbActive() && !isSupabaseStorageConfigured()) {
    return {
      mode: 'isolated-test-mock',
      configured: true,
      connected: true,
      bucket: PET_MEDIA_BUCKET,
      bucketExists: true,
      privateBucket: true,
      maxUploadBytes: MAX_UPLOAD_BYTES,
    };
  }

  try {
    validateSupabaseStorageConfig();
  } catch (error) {
    return {
      mode: 'supabase',
      configured: false,
      connected: false,
      bucket: PET_MEDIA_BUCKET,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      error: error instanceof Error ? error.message : 'Supabase Storage is not configured.',
    };
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data: buckets, error } = await supabase.storage.listBuckets();
    if (error) {
      return {
        mode: 'supabase',
        configured: true,
        connected: false,
        bucket: PET_MEDIA_BUCKET,
        maxUploadBytes: MAX_UPLOAD_BYTES,
        error: `Supabase Storage connectivity check failed: ${error.message}`,
      };
    }

    const bucket = buckets?.find((b) => b.name === PET_MEDIA_BUCKET || b.id === PET_MEDIA_BUCKET);
    return {
      mode: 'supabase',
      configured: true,
      connected: true,
      bucket: PET_MEDIA_BUCKET,
      bucketExists: Boolean(bucket),
      privateBucket: bucket ? bucket.public === false : undefined,
      maxUploadBytes: bucket?.file_size_limit ?? MAX_UPLOAD_BYTES,
      error: bucket
        ? bucket.public
          ? `Bucket "${PET_MEDIA_BUCKET}" is public; expected private.`
          : undefined
        : `Private bucket "${PET_MEDIA_BUCKET}" has not been created yet.`,
    };
  } catch (error) {
    return {
      mode: 'supabase',
      configured: true,
      connected: false,
      bucket: PET_MEDIA_BUCKET,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      error:
        error instanceof Error
          ? error.message
          : 'Unable to reach Supabase Storage.',
    };
  }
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

function assertUploadSizeWithinLimit(buffer: Buffer): void {
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File exceeds the maximum allowed upload size of 8 MB (${MAX_UPLOAD_BYTES} bytes).`);
  }
}

export async function uploadPetMediaObject(params: {
  ownerFirebaseUid: string;
  petId: string;
  folder: 'photos' | 'documents';
  buffer: Buffer;
  mimeType: string;
}): Promise<{ storagePath: string }> {
  assertUploadSizeWithinLimit(params.buffer);

  const storagePath = buildStoragePath(
    params.ownerFirebaseUid,
    params.petId,
    params.folder,
    params.mimeType,
  );

  if (isMockDbActive() && !isSupabaseStorageConfigured()) {
    await db.insert(storageObjects).values({
      storagePath,
      ownerFirebaseUid: params.ownerFirebaseUid,
      mimeType: params.mimeType,
      byteSize: params.buffer.length,
      dataBase64: params.buffer.toString('base64'),
    });
    return { storagePath };
  }

  validateSupabaseStorageConfig();
  await ensureSupabaseBucket();
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage
    .from(PET_MEDIA_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });
  if (error) {
    console.error('Supabase Storage upload error:', error.message);
    throw new Error(`Failed to upload file to Supabase Storage: ${error.message}`);
  }
  return { storagePath };
}

export type ScopedMediaFolder =
  | 'vet-credentials'
  | 'vet-photos'
  | 'consultations'
  | 'prescriptions'
  | 'business-logos'
  | 'business-covers'
  | 'business-photos'
  | 'business-verification-docs'
  | 'business-services'
  | 'business-booking-attachments'
  | 'platform-branding'
  | 'species-media';

export async function uploadScopedMediaObject(params: {
  ownerFirebaseUid: string;
  scope: ScopedMediaFolder;
  entityId: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ storagePath: string }> {
  assertUploadSizeWithinLimit(params.buffer);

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

  if (isMockDbActive() && !isSupabaseStorageConfigured()) {
    await db.insert(storageObjects).values({
      storagePath,
      ownerFirebaseUid: params.ownerFirebaseUid,
      mimeType: params.mimeType,
      byteSize: params.buffer.length,
      dataBase64: params.buffer.toString('base64'),
    });
    return { storagePath };
  }

  validateSupabaseStorageConfig();
  await ensureSupabaseBucket();
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage
    .from(PET_MEDIA_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });
  if (error) {
    console.error('Supabase Storage upload error:', error.message);
    throw new Error(`Failed to upload file to Supabase Storage: ${error.message}`);
  }
  return { storagePath };
}

export async function deletePetMediaObject(storagePath: string): Promise<void> {
  if (!storagePath) return;

  if (isMockDbActive() && !isSupabaseStorageConfigured()) {
    await db.delete(storageObjects).where(eq(storageObjects.storagePath, storagePath));
    return;
  }

  validateSupabaseStorageConfig();
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage.from(PET_MEDIA_BUCKET).remove([storagePath]);
  if (error) {
    console.error('Supabase Storage delete error:', error.message);
    throw new Error(`Failed to delete file from Supabase Storage: ${error.message}`);
  }
}

export function signStoragePath(storagePath: string, expiresAtMs: number): string {
  const secret = validateMediaSigningSecret();
  const payload = `${storagePath}:${expiresAtMs}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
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
  // Fails safely with MediaSigningConfigurationError if MEDIA_SIGNING_SECRET is missing/invalid.
  const expected = signStoragePath(storagePath, exp);
  const sigBuf = Buffer.from(sigParam, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function createSignedMediaUrl(storagePath: string): Promise<string> {
  if (isMockDbActive() && !isSupabaseStorageConfigured()) {
    const expiresAt = Date.now() + 60 * 60 * 1000; // 1 hour
    const sig = signStoragePath(storagePath, expiresAt);
    const query = new URLSearchParams({
      path: storagePath,
      exp: String(expiresAt),
      sig,
    });
    return `/api/storage/signed?${query.toString()}`;
  }

  validateSupabaseStorageConfig();
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(PET_MEDIA_BUCKET)
    .createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) {
    throw new Error(
      `Failed to generate signed URL for "${storagePath}": ${error?.message ?? 'Empty signedUrl response'}`,
    );
  }
  return data.signedUrl;
}

export async function getStoredBinaryObject(storagePath: string) {
  if (!isMockDbActive()) {
    throw new StorageConfigurationError(
      'Local database binary media fallback is disabled outside local mock environments.',
    );
  }
  const rows = await db
    .select()
    .from(storageObjects)
    .where(eq(storageObjects.storagePath, storagePath))
    .limit(1);
  return rows[0] ?? null;
}
