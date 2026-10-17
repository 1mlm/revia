import { inArray, lt } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { runMatching } from '@/lib/matching';
import { autoReleaseDue } from '@/lib/handover';
import { pruneMetrics } from '@/lib/metrics';

/** Daily jobs, called by the scheduled GitHub Actions workflow with CRON_SECRET:
 *  re-run every searching report (so day 3 / day 7 widening happens on its own), release courier escrows after 48 h,
 *  delete expired live locations and old request metrics. */
export const POST = route(async (req: Request) => {
  const secret = process.env.CRON_SECRET || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) throw new HttpError(401, 'Unauthorized');
  const searching = await db.select({ id: schema.lossReports.id }).from(schema.lossReports).where(inArray(schema.lossReports.status, ['ACTIVE', 'WATCH']));
  for (const r of searching) await runMatching(r.id, 'daily re-run');
  await autoReleaseDue();
  await db.delete(schema.liveLocations).where(lt(schema.liveLocations.expiresAt, Date.now()));
  await pruneMetrics(30);
  return json({ ok: true, rerun: searching.length });
});
