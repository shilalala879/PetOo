import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { platformSettings } from '../db/schema.ts';
import type { AuthRequest } from './auth.ts';

export interface RequestWithContext extends AuthRequest {
  requestId?: string;
}

const REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function requestCorrelationMiddleware(
  req: RequestWithContext,
  res: Response,
  next: NextFunction,
): void {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && REQUEST_ID_REGEX.test(incomingId.trim())
      ? incomingId.trim()
      : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
}

function parseAllowedOrigins(): string[] {
  const raw = process.env['ALLOWED_ORIGINS']?.trim() ?? '';
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function isTrustedDevelopmentOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    ) {
      return true;
    }
    // AI Studio / Cloud Run preview origin domains
    if (
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname.endsWith('.aistudio.google.com')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function corsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const allowedList = parseAllowedOrigins();
  const hostHeader = req.get('host');
  const sameHostOrigin =
    hostHeader &&
    (normalizedOrigin === `https://${hostHeader}` ||
      normalizedOrigin === `http://${hostHeader}`);

  const isAllowed =
    Boolean(sameHostOrigin) ||
    allowedList.includes(normalizedOrigin) ||
    (allowedList.length === 0 &&
      process.env['NODE_ENV'] !== 'production' &&
      isTrustedDevelopmentOrigin(normalizedOrigin));

  if (!isAllowed) {
    if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origin not permitted by CORS policy.' });
      return;
    }
    next();
    return;
  }

  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  );
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Request-Id',
  );
  res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id');
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  name: string;
  keyGenerator?: (req: RequestWithContext) => string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  return (req: RequestWithContext, res: Response, next: NextFunction): void => {
    const key =
      options.keyGenerator?.(req) ??
      `${req.user?.uid ?? req.ip ?? 'unknown'}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (existing.length >= options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existing[0] + options.windowMs - now) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait briefly before trying again.',
        code: 'RATE_LIMIT_EXCEEDED',
      });
      buckets.set(key, existing);
      return;
    }

    existing.push(now);
    buckets.set(key, existing);

    if (buckets.size > 1500) {
      for (const [bucketKey, timestamps] of buckets.entries()) {
        if (timestamps.every((t) => t <= cutoff)) {
          buckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}

export const authRateLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 60_000,
  maxRequests: 45,
});

export const publicWriteRateLimiter = createRateLimiter({
  name: 'public_write',
  windowMs: 60_000,
  maxRequests: 15,
});

export const adminMutationRateLimiter = createRateLimiter({
  name: 'admin_mutation',
  windowMs: 60_000,
  maxRequests: 90,
});

export const generalApiRateLimiter = createRateLimiter({
  name: 'general_api',
  windowMs: 60_000,
  maxRequests: 240,
});

export interface MaintenanceModeState {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
}

const DEFAULT_MAINTENANCE_STATE: MaintenanceModeState = {
  enabled: false,
  message: 'PetOo is undergoing scheduled maintenance. Please check back shortly.',
  updatedAt: null,
};

let cachedMaintenance: { value: MaintenanceModeState; expiresAt: number } | null = null;

export function invalidateMaintenanceModeCache(): void {
  cachedMaintenance = null;
}

export async function getMaintenanceModeState(): Promise<MaintenanceModeState> {
  if (cachedMaintenance && Date.now() < cachedMaintenance.expiresAt) {
    return cachedMaintenance.value;
  }

  try {
    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.settingKey, 'maintenance_mode'))
      .limit(1);

    const val = (rows[0]?.settingValue ?? {}) as Record<string, unknown>;
    const state: MaintenanceModeState = {
      enabled: Boolean(val['enabled']),
      message:
        typeof val['message'] === 'string' && val['message'].trim()
          ? val['message'].trim()
          : DEFAULT_MAINTENANCE_STATE.message,
      updatedAt: typeof val['updatedAt'] === 'string' ? val['updatedAt'] : null,
    };
    cachedMaintenance = { value: state, expiresAt: Date.now() + 5000 };
    return state;
  } catch {
    return DEFAULT_MAINTENANCE_STATE;
  }
}

const MAINTENANCE_EXEMPT_PREFIXES = [
  '/api/health',
  '/api/platform/public-config',
  '/api/auth/',
  '/api/admin/',
];

export async function maintenanceModeMiddleware(
  req: RequestWithContext,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }

  if (MAINTENANCE_EXEMPT_PREFIXES.some((prefix) => req.path.startsWith(prefix))) {
    next();
    return;
  }

  // Only enforce strict blocking on state-changing requests and non-public portal reads
  const state = await getMaintenanceModeState();
  if (!state.enabled) {
    next();
    return;
  }

  // Allow administrators to operate freely during maintenance mode.
  if (req.dbUser?.role === 'admin') {
    next();
    return;
  }

  // Public read catalog endpoints remain readable so landing page renders nicely.
  if (
    req.method === 'GET' &&
    (req.path === '/api/species' || req.path.startsWith('/api/marketplace/'))
  ) {
    next();
    return;
  }

  // Check if Bearer token belongs to an admin user when dbUser wasn't preloaded yet.
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const { adminAuth } = await import('../lib/firebase-admin.ts');
      const { getUserByFirebaseUid } = await import('../db/users.ts');
      const decoded = await adminAuth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
      const dbUser = await getUserByFirebaseUid(decoded.uid);
      if (dbUser && dbUser.role === 'admin' && dbUser.accountStatus !== 'suspended') {
        req.user = decoded;
        req.dbUser = dbUser;
        next();
        return;
      }
    } catch {
      // Proceed to maintenance response
    }
  }

  res.status(503).json({
    error: state.message,
    code: 'MAINTENANCE_MODE',
  });
}

export function sanitizePublicErrorMessage(error: unknown, fallback: string): string {
  if (process.env['NODE_ENV'] === 'production') {
    return fallback;
  }
  if (error instanceof Error && error.message) {
    // Avoid exposing raw SQL statements or stack details even in dev
    if (/\b(select|insert|update|delete|relation|column|constraint)\b/i.test(error.message)) {
      return fallback;
    }
    return error.message;
  }
  return fallback;
}
