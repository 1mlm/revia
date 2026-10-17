import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { aiStatus } from '@/lib/ai';

/** Uptime / deploy check. Public, returns no data about users or items. */
export async function GET() {
  let dbOk = true;
  try { await db.run(sql`select 1`); } catch { dbOk = false; }
  const ai = aiStatus();
  return Response.json({ ok: dbOk, db: dbOk, ai: ai.configured, commit: (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'dev').slice(0, 7), time: new Date().toISOString() }, { status: dbOk ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
