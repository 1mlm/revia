import { z } from 'zod';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, getItem } from '@/lib/access';
import { gradeProof } from '@/lib/ai';
import { consumeAi } from '@/lib/limits';
import { runMatching } from '@/lib/matching';

const MAX_PER_REPORT = 3, FLAG_AT = 3;

/** Neutral prompts shown to the claimant. They never depend on the sealed text. */
export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.ownerId !== u.id) throw new HttpError(403, 'Not your report.');
  const attempts = await db.select({ passed: schema.proofAttempts.passed, feedback: schema.proofAttempts.feedback, at: schema.proofAttempts.createdAt }).from(schema.proofAttempts).where(eq(schema.proofAttempts.reportId, r.id)).orderBy(asc(schema.proofAttempts.id));
  return json({
    status: r.proofStatus, attemptsLeft: Math.max(0, MAX_PER_REPORT - attempts.filter(a => !a.passed).length), attempts,
    prompts: ['Describe anything only you would know: marks, scratches, stickers, engravings, initials, a case or cover, contents, lock-screen picture.', 'Say where each detail is on the item. Any language is fine: Darija, French, Arabic or English.']
  });
});

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.ownerId !== u.id) throw new HttpError(403, 'Not your report.');
  if (u.flagged) throw new HttpError(403, 'Your account is under review after repeated failed checks. Contact a REVIA Point.');
  if (r.status !== 'PROOF' || r.proofStatus !== 'PENDING' || !r.matchedItemId) throw new HttpError(409, r.proofStatus === 'LOCKED' ? 'Too many failed attempts on this report.' : 'Nothing to verify right now.');
  const { answer } = z.object({ answer: z.string().trim().min(8, 'Write at least a short sentence.').max(2000) }).parse(await req.json());
  const item = await getItem(r.matchedItemId);
  if (item.reservedReportId && item.reservedReportId !== r.id) throw new HttpError(409, 'This candidate is no longer available.');
  const sealed = (await db.select().from(schema.sealedDetails).where(eq(schema.sealedDetails.itemId, item.id)).orderBy(asc(schema.sealedDetails.idx))).map(s => s.text);
  if (sealed.length < 2) throw new HttpError(409, 'This item is waiting for the desk to complete its sealed details.');

  await consumeAi(u); // a busy or capped AI returns 429 and the attempt is not counted
  const g = await gradeProof(sealed, answer);
  await db.insert(schema.proofAttempts).values({ reportId: r.id, itemId: item.id, claimantId: u.id, answer, passed: g.passed, matchedCount: g.matchedCount, feedback: g.feedback });

  if (!g.passed) {
    await db.update(schema.users).set({ failedProofs: sql`${schema.users.failedProofs} + 1` }).where(eq(schema.users.id, u.id));
    const fresh = (await db.query.users.findFirst({ where: eq(schema.users.id, u.id) }))!;
    const failsHere = (await db.select({ n: sql<number>`count(*)` }).from(schema.proofAttempts).where(and(eq(schema.proofAttempts.reportId, r.id), eq(schema.proofAttempts.passed, false))))[0].n;
    if (fresh.failedProofs >= FLAG_AT && !fresh.flagged) await db.update(schema.users).set({ flagged: true }).where(eq(schema.users.id, u.id));
    if (failsHere >= MAX_PER_REPORT) await db.update(schema.lossReports).set({ proofStatus: 'LOCKED', fraudFlag: true, updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
    await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'WARN', title: `Proof attempt failed (${failsHere}/${MAX_PER_REPORT})`, detail: fresh.failedProofs >= FLAG_AT ? 'Account flagged for review.' : 'Nothing about the item was revealed.' });
    await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'INFO', title: `Grader: ${g.matchedCount}/${sealed.length} sealed details matched`, detail: item.code, internal: true });
    return json({ passed: false, matchedCount: g.matchedCount, feedback: g.feedback, attemptsLeft: Math.max(0, MAX_PER_REPORT - failsHere), flagged: fresh.failedProofs >= FLAG_AT });
  }

  await db.update(schema.lossReports).set({ proofStatus: 'PASSED', status: 'VERIFIED', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
  await db.update(schema.foundItems).set({ reservedReportId: r.id }).where(eq(schema.foundItems.id, item.id));
  await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'DECISION', title: 'Ownership verified (2 of 2 sealed details): chat and handover unlocked', detail: 'The item is reserved for you. A person completes the handover with your one-time code.' });
  // other claimants waiting on the same item go back to Watch
  const others = await db.select({ id: schema.lossReports.id }).from(schema.lossReports).where(and(eq(schema.lossReports.matchedItemId, item.id), ne(schema.lossReports.id, r.id), eq(schema.lossReports.status, 'PROOF')));
  for (const o of others) {
    await db.update(schema.lossReports).set({ status: 'WATCH', matchedItemId: null, proofStatus: 'NONE', updatedAt: Date.now() }).where(eq(schema.lossReports.id, o.id));
    await runMatching(o.id, 'candidate claimed by another verified owner');
  }
  return json({ passed: true, matchedCount: g.matchedCount, feedback: g.feedback });
});
