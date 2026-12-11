import fs from 'fs';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { createMockDb } from './mock-db.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isDatabaseConfigured(): boolean {
  const host = process.env['SQL_HOST']?.trim();
  const user = process.env['SQL_USER']?.trim();
  const dbName = process.env['SQL_DB_NAME']?.trim();
  const password = process.env['SQL_PASSWORD']?.trim();

  if (!host || !user || !dbName) return false;
  if (host === '/app/cloudsql/project:region:instance' || password === 'MY_SQL_PASSWORD') {
    return false;
  }
  if (host.startsWith('/') && !fs.existsSync(host)) {
    return false;
  }
  return true;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

let db: NodePgDatabase<typeof schema>;

if (isDatabaseConfigured()) {
  try {
    const pool = createPool();
    db = drizzle(pool, { schema });
  } catch {
    console.warn('[AI Studio] Database not connected — using in-memory store');
    db = createMockDb() as unknown as NodePgDatabase<typeof schema>;
  }
} else {
  console.warn('[AI Studio] Database not provisioned — using in-memory store');
  db = createMockDb() as unknown as NodePgDatabase<typeof schema>;
}

export { db };
