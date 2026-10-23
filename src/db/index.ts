import 'server-only';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';

const g = globalThis as unknown as { __reviaClient?: Client; __reviaDb?: LibSQLDatabase<typeof schema> };

export const client: Client = g.__reviaClient ?? createClient({
  url: process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || 'file:./data/revia.db',
  authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || undefined,
});
export const db: LibSQLDatabase<typeof schema> = g.__reviaDb ?? drizzle(client, { schema });
if (process.env.NODE_ENV !== 'production') { g.__reviaClient = client; g.__reviaDb = db; }
export { schema };
