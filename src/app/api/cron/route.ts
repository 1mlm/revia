import { inArray, lt } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { runMatching } from '@/lib/matching';
import { autoReleaseDue } from '@/lib/handover';
import { pruneMetrics } from '@/lib/metrics';
import { bearer, sameSecret } from '@/lib/pipeline-auth';

/** Daily jobs, run by Vercel Cron (vercel.json), which sends `Authorization: Bearer $CRON_SECRET`:
 *  re-run every searching report (so day 3 / day 7 widening happens on its own), release courier escrows after 48 h,
 *  delete expired live locations and old request metrics. */
const daily = route(async (req: Request) => {
  if (!sameSecret(bearer(req), process.env.CRON_SECRET || '')) throw new HttpError(401, 'Unauthorized');
  const searching = await db.select({ id: schema.lossReports.id }).from(schema.lossReports).where(inArray(schema.lossReports.status, ['ACTIVE', 'WATCH']));
  for (const r of searching) await runMatching(r.id, 'daily re-run');
  await autoReleaseDue();
  await db.delete(schema.liveLocations).where(lt(schema.liveLocations.expiresAt, Date.now()));
  await pruneMetrics(30);
  return json({ ok: true, rerun: searching.length });
});
export const GET = daily;
export const POST = daily;
