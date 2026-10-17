import { z } from 'zod';
import { desc, eq, inArray, or } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, publicUser } from '@/lib/auth';
import { reference, publicPoint } from '@/lib/geo';
import { paymentProvider } from '@/lib/handover';
import { aiStatus } from '@/lib/ai';

/** Admin: flagged accounts, disputes, pending points, system status. */
export const GET = route(async () => {
  await requireUser(['ADMIN']);
  const ref = await reference(true);
  const flagged = await db.select().from(schema.users).where(or(eq(schema.users.flagged, true)));
  const disputes = await db.select().from(schema.handovers).where(inArray(schema.handovers.escrowState, ['DISPUTED']));
  const fraud = await db.select({ id: schema.lossReports.id, code: schema.lossReports.code, status: schema.lossReports.status, isStolen: schema.lossReports.isStolen, proofStatus: schema.lossReports.proofStatus }).from(schema.lossReports).where(eq(schema.lossReports.fraudFlag, true)).orderBy(desc(schema.lossReports.createdAt)).limit(50);
  const counts = { users: (await db.$count(schema.users)), items: await db.$count(schema.foundItems), reports: await db.$count(schema.lossReports) };
  return json({
    ai: aiStatus(), payments: paymentProvider.name, counts,
    flagged: flagged.map(publicUser), disputes: disputes.map(d => ({ reportId: d.reportId, mode: d.mode, totalMad: d.totalMad, updatedAt: d.updatedAt })),
    fraud, pendingPoints: ref.points.filter(p => !p.active).map(p => publicPoint(p))
  });
});
export const POST = route(async (req: Request) => {
  await requireUser(['ADMIN']);
  const b = z.object({ action: z.literal('unflag'), userId: z.string() }).parse(await req.json());
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, b.userId) });
  if (!u) throw new HttpError(404, 'User not found.');
  await db.update(schema.users).set({ flagged: false, failedProofs: 0 }).where(eq(schema.users.id, u.id));
  return json({ ok: true });
});
