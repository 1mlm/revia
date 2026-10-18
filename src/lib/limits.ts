import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { HttpError } from './http';
import type { User } from './auth';

/** UTC day key, e.g. "2026-12-12" (pure, unit-tested). */
export const dayKey = (ts = Date.now()) => new Date(ts).toISOString().slice(0, 10);
const endOfUtcDay = (ts = Date.now()) => { const d = new Date(ts); d.setUTCHours(24, 0, 0, 0); return d.getTime(); };

/** Atomically add `by` to a counter that resets at `resetAt`; returns the new count. */
export async function bump(key: string, resetAt: number, by = 1): Promise<number> {
  const now = Date.now();
  const rows = await db.insert(schema.counters).values({ key, count: by, resetAt })
    .onConflictDoUpdate({ target: schema.counters.key, set: {
      count: sql`case when ${schema.counters.resetAt} <= ${now} then ${by} else ${schema.counters.count} + ${by} end`,
      resetAt: sql`case when ${schema.counters.resetAt} <= ${now} then ${resetAt} else ${schema.counters.resetAt} end` } })
    .returning({ count: schema.counters.count });
  return rows[0]?.count ?? by;
}
export async function peek(key: string): Promise<number> {
  const r = await db.query.counters.findFirst({ where: eq(schema.counters.key, key) });
  return r && r.resetAt > Date.now() ? r.count : 0;
}
export const clearCounter = (key: string) => db.delete(schema.counters).where(eq(schema.counters.key, key));

/** Failed-attempt limiter (login, handover codes): throws 429 once `max` failures happened inside the window. */
export async function assertNotBlocked(key: string, max: number, msg: string) { if ((await peek(key)) >= max) throw new HttpError(429, msg); }
export const recordFailure = (key: string, windowMs: number) => bump(key, Date.now() + windowMs);

export const AI_LIMITS = () => ({ perUser: Number(process.env.AI_DAILY_LIMIT_PER_USER || 40), total: Number(process.env.AI_DAILY_LIMIT_TOTAL || 600) });
/**
 * Daily AI allowance (one unit per AI-backed action). Protects the shared free-tier quota from a public link.
 * soft=true returns false instead of throwing, so the caller can fall back to the no-AI path.
 */
export async function consumeAi(u: User, opts: { soft?: boolean; units?: number } = {}): Promise<boolean> {
  const { perUser, total } = AI_LIMITS(), day = dayKey(), reset = endOfUtcDay(), units = opts.units ?? 1;
  const deny = (why: string) => { if (opts.soft) return false; throw new HttpError(429, why, 'AI_LIMIT'); };
  if ((await peek(`ai:all:${day}`)) + units > total) return deny('REVIA has used today’s shared AI allowance. You can still fill the form by hand.');
  if (u.role !== 'ADMIN' && (await peek(`ai:u:${u.id}:${day}`)) + units > perUser) return deny(`You have used your ${perUser} AI actions for today. You can still fill the form by hand.`);
  await bump(`ai:all:${day}`, reset, units);
  if (u.role !== 'ADMIN') await bump(`ai:u:${u.id}:${day}`, reset, units);
  return true;
}
