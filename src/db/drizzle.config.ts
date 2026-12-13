import fs from 'fs';
import path from 'path';
import tls from 'tls';
import { fileURLToPath } from 'url';
import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const __drizzleDir = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_CA_CERT_PATH = path.resolve(__drizzleDir, 'certs/prod-ca-2021.crt');

const PLACEHOLDER_VALUES = new Set([
  '/app/cloudsql/project:region:instance',
  'MY_SQL_PASSWORD',
  'MY_SQL_USER',
  'MY_DB_NAME',
  'your-db-password',
  'your-supabase-db-password',
]);

function requireConfigValue(name: string, fallbackName?: string): string {
  const primary = process.env[name]?.trim();
  const fallback = fallbackName ? process.env[fallbackName]?.trim() : undefined;
  const value = primary || fallback;

  if (!value) {
    throw new Error(
      fallbackName
        ? `${name} (or ${fallbackName}) must be set in environment variables.`
        : `${name} must be set in environment variables.`,
    );
  }
  if (PLACEHOLDER_VALUES.has(value)) {
    throw new Error(
      `${name} still contains a placeholder value and must be set to a real PostgreSQL credential.`,
    );
  }
  return value;
}

function resolveDrizzlePort(): number {
  const rawPort = process.env['SQL_PORT']?.trim();
  if (!rawPort) return 5432;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid SQL_PORT "${rawPort}". Must be an integer between 1 and 65535.`);
  }
  return port;
}

function buildDrizzleTls(host: string): { rejectUnauthorized: true; ca?: string[] } {
  const sslCa = process.env['SQL_SSL_CA']?.trim();
  if (sslCa) {
    const resolvedCa =
      !sslCa.includes('BEGIN CERTIFICATE') && fs.existsSync(sslCa)
        ? fs.readFileSync(sslCa, 'utf8')
        : sslCa;
    return { rejectUnauthorized: true, ca: [resolvedCa, ...tls.rootCertificates] };
  }
  const normalizedHost = host.trim().toLowerCase();
  const isSupabase =
    normalizedHost.endsWith('.supabase.co') ||
    normalizedHost.endsWith('.supabase.com') ||
    normalizedHost.endsWith('.supabase.in');
  if (isSupabase && fs.existsSync(SUPABASE_CA_CERT_PATH)) {
    const supabaseCa = fs.readFileSync(SUPABASE_CA_CERT_PATH, 'utf8');
    return { rejectUnauthorized: true, ca: [supabaseCa, ...tls.rootCertificates] };
  }
  return { rejectUnauthorized: true };
}

function resolveDrizzleSsl(host: string): boolean | { rejectUnauthorized: true; ca?: string[] } {
  const rawSsl = process.env['SQL_SSL']?.trim().toLowerCase();
  const normalizedHost = host.trim().toLowerCase();
  const isLoopback =
    normalizedHost.startsWith('/') ||
    normalizedHost === 'localhost' ||
    normalizedHost === '127.0.0.1' ||
    normalizedHost === '::1';

  if (!rawSsl) {
    if (isLoopback) return false;
    return buildDrizzleTls(host);
  }
  if (rawSsl === 'false' || rawSsl === '0' || rawSsl === 'disable') {
    return false;
  }
  if (rawSsl === 'true' || rawSsl === '1' || rawSsl === 'require' || rawSsl === 'verify-full') {
    return buildDrizzleTls(host);
  }
  throw new Error(
    `Invalid SQL_SSL "${process.env['SQL_SSL']}". Expected "true", "false", "require", or "verify-full".`,
  );
}

const databaseUrl = process.env['DATABASE_URL']?.trim();
const sqlHostEnv = process.env['SQL_HOST']?.trim();

const dbCredentials =
  databaseUrl && (!sqlHostEnv || PLACEHOLDER_VALUES.has(sqlHostEnv))
    ? { url: databaseUrl }
    : (() => {
        const host = requireConfigValue('SQL_HOST');
        const database = requireConfigValue('SQL_DB_NAME');
        const user = requireConfigValue('SQL_ADMIN_USER', 'SQL_USER');
        const password = requireConfigValue('SQL_ADMIN_PASSWORD', 'SQL_PASSWORD');
        return {
          host,
          port: resolveDrizzlePort(),
          user,
          password,
          database,
          ssl: resolveDrizzleSsl(host),
        };
      })();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
