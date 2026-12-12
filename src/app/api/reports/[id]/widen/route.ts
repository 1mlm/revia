import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, isOperator } from '@/lib/access';
import { runMatching } from '@/lib/matching';

/** "Simulate Day +3 / +7 widening": moves the report's clock forward so the Day 3 / Day 7 search runs now. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.ownerId !== u.id && !(await isOperator(u, r))) throw new HttpError(403, 'Not allowed.');
  if (!['ACTIVE', 'WATCH', 'NEEDS_INFO'].includes(r.status)) throw new HttpError(409, 'Widening only applies while the report is searching.');
  const b = z.object({ day: z.union([z.literal(1), z.literal(3), z.literal(7)]) }).parse(await req.json());
  const elapsed = Math.floor((Date.now() - r.createdAt) / 86400e3) + 1;
  const dayOffset = Math.max(0, b.day - elapsed);
  await db.update(schema.lossReports).set({ dayOffset, updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
  await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'INFO', title: `Clock moved to day ${Math.max(b.day, elapsed)} (simulated widening)`, detail: `Real time elapsed: day ${elapsed}.` });
  await runMatching(r.id, `widening to day ${b.day}`);
  return json({ ok: true });
});
