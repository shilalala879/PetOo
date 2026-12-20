import fs from 'fs';
import path from 'path';
import tls, { type ConnectionOptions } from 'tls';
import { fileURLToPath } from 'url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { createMockDb } from './mock-db.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export class DatabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigurationError';
  }
}

export class DatabaseConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConnectionError';
  }
}

export interface ResolvedDatabaseConfig {
  mode: 'postgres' | 'isolated-test-mock';
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  sslEnabled: boolean;
  poolConfig?: PoolConfig;
}

export interface DatabaseHealthStatus {
  mode: 'postgres' | 'isolated-test-mock';
  configured: boolean;
  connected: boolean;
  sslEnabled: boolean;
  host?: string;
  port?: number;
  database?: string;
  error?: string;
}

const PLACEHOLDER_VALUES = new Set([
  '/app/cloudsql/project:region:instance',
  'MY_SQL_PASSWORD',
  'MY_SQL_USER',
  'MY_DB_NAME',
  'your-db-password',
  'your-supabase-db-password',
]);

export function isIsolatedMockDbAllowed(): boolean {
  return (
    process.env['NODE_ENV'] === 'test' &&
    process.env['PETOO_TEST_USE_MOCK_DB'] === 'true'
  );
}

export function isMockDbActive(): boolean {
  if (isIsolatedMockDbAllowed()) {
    return true;
  }
  if (process.env['NODE_ENV'] === 'production') {
    return false;
  }
  return getDatabaseConfigurationError() !== null;
}

function isLoopbackOrSocketHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return (
    normalized.startsWith('/') ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1'
  );
}

const __dbDirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_CA_CERT_CANDIDATES = [
  path.resolve(__dbDirname, 'certs/prod-ca-2021.crt'),
  path.resolve(process.cwd(), 'src/db/certs/prod-ca-2021.crt'),
  path.resolve(__dbDirname, '../src/db/certs/prod-ca-2021.crt'),
];
let cachedSupabaseCaPem: string | null | undefined;

function getBundledSupabaseCaPem(): string | null {
  if (cachedSupabaseCaPem !== undefined) {
    return cachedSupabaseCaPem;
  }
  try {
    for (const candidate of SUPABASE_CA_CERT_CANDIDATES) {
      if (fs.existsSync(candidate)) {
        cachedSupabaseCaPem = fs.readFileSync(candidate, 'utf8');
        return cachedSupabaseCaPem;
      }
    }
  } catch {
    // Fall through if certificate file cannot be read
  }
  cachedSupabaseCaPem = null;
  return null;
}

function isSupabasePostgresHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return (
    normalized.endsWith('.supabase.co') ||
    normalized.endsWith('.supabase.com') ||
    normalized.endsWith('.supabase.in')
  );
}

function buildTlsOptions(host: string): ConnectionOptions {
  const sslCaInput = process.env['SQL_SSL_CA']?.trim();
  if (sslCaInput) {
    const resolvedCa =
      !sslCaInput.includes('BEGIN CERTIFICATE') && fs.existsSync(sslCaInput)
        ? fs.readFileSync(sslCaInput, 'utf8')
        : sslCaInput;
    return {
      rejectUnauthorized: true,
      ca: [resolvedCa, ...tls.rootCertificates],
    };
  }

  if (isSupabasePostgresHost(host)) {
    const supabaseCa = getBundledSupabaseCaPem();
    if (supabaseCa) {
      return {
        rejectUnauthorized: true,
        ca: [supabaseCa, ...tls.rootCertificates],
      };
    }
  }

  return { rejectUnauthorized: true };
}

export function resolveSslConfig(host: string): boolean | ConnectionOptions {
  const rawSsl = process.env['SQL_SSL']?.trim().toLowerCase();

  if (!rawSsl) {
    if (isLoopbackOrSocketHost(host)) {
      return false;
    }
    return buildTlsOptions(host);
  }

  if (rawSsl === 'false' || rawSsl === '0' || rawSsl === 'disable') {
    return false;
  }

  if (
    rawSsl === 'true' ||
    rawSsl === '1' ||
    rawSsl === 'require' ||
    rawSsl === 'verify-full'
  ) {
    return buildTlsOptions(host);
  }

  throw new DatabaseConfigurationError(
    `Invalid SQL_SSL value "${process.env['SQL_SSL']}". Expected "true", "false", "require", or "verify-full".`,
  );
}

function parsePort(rawPort: string | undefined): number {
  if (!rawPort || !rawPort.trim()) return 5432;
  const parsed = Number(rawPort.trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new DatabaseConfigurationError(
      `Invalid SQL_PORT value "${rawPort}". Must be an integer between 1 and 65535.`,
    );
  }
  return parsed;
}

function resolveDatabaseConfig(): ResolvedDatabaseConfig {
  if (isIsolatedMockDbAllowed()) {
    return { mode: 'isolated-test-mock', sslEnabled: false };
  }

  const host = process.env['SQL_HOST']?.trim() ?? '';
  const user = process.env['SQL_USER']?.trim() ?? '';
  const dbName = process.env['SQL_DB_NAME']?.trim() ?? '';
  const password = process.env['SQL_PASSWORD'] ?? '';
  const databaseUrl = process.env['DATABASE_URL']?.trim() ?? '';

  const hasIndividualSqlVars = Boolean(host || user || dbName || password);
  const usingPlaceholderIndividualVars =
    PLACEHOLDER_VALUES.has(host) ||
    PLACEHOLDER_VALUES.has(password.trim()) ||
    PLACEHOLDER_VALUES.has(user) ||
    PLACEHOLDER_VALUES.has(dbName);

  if (databaseUrl && (!hasIndividualSqlVars || usingPlaceholderIndividualVars)) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(databaseUrl);
    } catch {
      throw new DatabaseConfigurationError(
        'DATABASE_URL is not a valid PostgreSQL connection URL.',
      );
    }
    if (
      parsedUrl.protocol !== 'postgres:' &&
      parsedUrl.protocol !== 'postgresql:'
    ) {
      throw new DatabaseConfigurationError(
        'DATABASE_URL must use postgres:// or postgresql:// protocol.',
      );
    }
    const urlHost = parsedUrl.hostname;
    const urlDb = parsedUrl.pathname.replace(/^\/+/, '');
    const urlUser = decodeURIComponent(parsedUrl.username);
    const urlPassword = decodeURIComponent(parsedUrl.password);
    const urlPort = parsedUrl.port ? parsePort(parsedUrl.port) : 5432;

    if (!urlHost || !urlDb || !urlUser || !urlPassword) {
      throw new DatabaseConfigurationError(
        'DATABASE_URL is missing host, database name, username, or password.',
      );
    }

    const isServerless = Boolean(process.env['VERCEL']);
    const ssl = resolveSslConfig(urlHost);
    return {
      mode: 'postgres',
      host: urlHost,
      port: urlPort,
      database: urlDb,
      user: urlUser,
      sslEnabled: Boolean(ssl),
      poolConfig: {
        host: urlHost,
        port: urlPort,
        database: urlDb,
        user: urlUser,
        password: urlPassword,
        ssl,
        max: isServerless ? 2 : 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: isServerless ? 10000 : 30000,
      },
    };
  }

  const issues: string[] = [];
  if (!host) {
    issues.push('SQL_HOST is missing');
  } else if (PLACEHOLDER_VALUES.has(host)) {
    issues.push('SQL_HOST contains an unconfigured placeholder value');
  } else if (host.startsWith('/') && !fs.existsSync(host)) {
    issues.push(`SQL_HOST Unix socket path does not exist (${host})`);
  }

  if (!dbName) {
    issues.push('SQL_DB_NAME is missing');
  } else if (PLACEHOLDER_VALUES.has(dbName)) {
    issues.push('SQL_DB_NAME contains an unconfigured placeholder value');
  }

  if (!user) {
    issues.push('SQL_USER is missing');
  } else if (PLACEHOLDER_VALUES.has(user)) {
    issues.push('SQL_USER contains an unconfigured placeholder value');
  }

  if (!password.trim()) {
    issues.push('SQL_PASSWORD is missing');
  } else if (PLACEHOLDER_VALUES.has(password.trim())) {
    issues.push('SQL_PASSWORD contains an unconfigured placeholder value');
  }

  if (issues.length > 0) {
    throw new DatabaseConfigurationError(
      `PostgreSQL configuration is incomplete or invalid: ${issues.join('; ')}. Configure Supabase PostgreSQL credentials (SQL_HOST, SQL_PORT, SQL_DB_NAME, SQL_USER, SQL_PASSWORD, SQL_SSL) or DATABASE_URL.`,
    );
  }

  const isServerless = Boolean(process.env['VERCEL']);
  const port = parsePort(process.env['SQL_PORT']);
  const ssl = resolveSslConfig(host);

  return {
    mode: 'postgres',
    host,
    port,
    database: dbName,
    user,
    sslEnabled: Boolean(ssl),
    poolConfig: {
      host,
      port,
      user,
      password,
      database: dbName,
      ssl,
      max: isServerless ? 2 : 10,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: isServerless ? 10000 : 30000,
    },
  };
}

export function getDatabaseConfigurationError(): Error | null {
  try {
    resolveDatabaseConfig();
    return null;
  } catch (error) {
    return error instanceof Error
      ? error
      : new DatabaseConfigurationError('Invalid PostgreSQL configuration.');
  }
}

export function createPool(): Pool {
  const config = resolveDatabaseConfig();
  if (config.mode === 'isolated-test-mock' || !config.poolConfig) {
    throw new DatabaseConfigurationError(
      'Cannot create PostgreSQL pool while isolated test mock mode is active.',
    );
  }

  if (!global._postgresPool) {
    global._postgresPool = new Pool(config.poolConfig);

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL pool client:', err.message);
    });
  }

  return global._postgresPool;
}

export async function verifyDatabaseConnection(): Promise<DatabaseHealthStatus> {
  let config: ResolvedDatabaseConfig;
  try {
    config = resolveDatabaseConfig();
  } catch (error) {
    if (process.env['NODE_ENV'] === 'production') {
      return {
        mode: 'postgres',
        configured: false,
        connected: false,
        sslEnabled: false,
        error: formatPgConnectionError(error),
      };
    }
    return {
      mode: 'isolated-test-mock',
      configured: true,
      connected: true,
      sslEnabled: false,
    };
  }

  if (config.mode === 'isolated-test-mock') {
    return {
      mode: 'isolated-test-mock',
      configured: true,
      connected: true,
      sslEnabled: false,
    };
  }

  try {
    const pool = createPool();
    await pool.query('SELECT 1');
    return {
      mode: 'postgres',
      configured: true,
      connected: true,
      sslEnabled: config.sslEnabled,
      host: config.host,
      port: config.port,
      database: config.database,
    };
  } catch (error) {
    const message = formatPgConnectionError(error);
    return {
      mode: 'postgres',
      configured: true,
      connected: false,
      sslEnabled: config.sslEnabled,
      host: config.host,
      port: config.port,
      database: config.database,
      error: message,
    };
  }
}

export function formatPgConnectionError(error: unknown): string {
  if (error instanceof DatabaseConfigurationError) {
    return error.message;
  }
  const err = error as { code?: string; message?: string } | undefined;
  const code = err?.code ? `[${err.code}] ` : '';
  const msg = err?.message || 'Unable to connect to PostgreSQL.';
  return `${code}${msg}`;
}

export async function closeDatabasePool(): Promise<void> {
  if (global._postgresPool) {
    const pool = global._postgresPool;
    global._postgresPool = undefined;
    await pool.end();
  }
}

let db: NodePgDatabase<typeof schema>;

if (isIsolatedMockDbAllowed()) {
  console.warn(
    '[PetOo Test Mode] Using isolated in-memory mock database (NODE_ENV=test & PETOO_TEST_USE_MOCK_DB=true).',
  );
  db = createMockDb() as unknown as NodePgDatabase<typeof schema>;
} else {
  const configError = getDatabaseConfigurationError();
  if (configError) {
    if (process.env['NODE_ENV'] === 'production') {
      throw configError;
    }
    console.warn(`[PetOo Dev] PostgreSQL not configured — using in-memory database.`);
    db = createMockDb() as unknown as NodePgDatabase<typeof schema>;
  } else {
    try {
      const pool = createPool();
      db = drizzle(pool, { schema });
    } catch (err) {
      if (process.env['NODE_ENV'] === 'production') {
        throw err instanceof Error ? err : new DatabaseConnectionError(String(err));
      }
      console.warn('[PetOo Dev] PostgreSQL pool failed — falling back to in-memory database:', err);
      db = createMockDb() as unknown as NodePgDatabase<typeof schema>;
    }
  }
}

export { db };
