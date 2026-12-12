import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport } from '@/lib/access';
import { extractLoss, embed, aiStatus } from '@/lib/ai';
import { runMatching, reportText } from '@/lib/matching';
import { buildLocation, mergeFields } from '@/lib/reports';
import { CATEGORIES, CATEGORY_LABEL, isDocumentCategory, type Category } from '@/lib/fees';
import { resolvePlace } from '@/lib/geo';
import { consumeAi } from '@/lib/limits';

/** Answers to the agent's follow-up questions. Re-extracts with AI when available, then re-runs matching. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.ownerId !== u.id) throw new HttpError(403, 'Not your report.');
  if (r.status !== 'NEEDS_INFO') throw new HttpError(409, 'No questions are pending.');
  const b = z.object({ answers: z.record(z.string(), z.string().trim().max(500)) }).parse(await req.json());
  const answers = { ...r.answers, ...b.answers };
  const text = [r.translationEn || r.inputText || r.transcript || '', ...r.followUps.map(q => b.answers[q.key] ? `${q.question} ${b.answers[q.key]}` : '')].filter(Boolean).join('\n');
  let upd: Partial<typeof schema.lossReports.$inferInsert> = { answers, updatedAt: Date.now() };
  let x = null;
  if (aiStatus().configured && await consumeAi(u, { soft: true })) {
    try { x = await extractLoss(text, `previous: category=${r.category}, colour=${r.colour}, brand=${r.brand}, mode=${r.locationMode}`); }
    catch (e) { if (!(e instanceof HttpError) || !['AI_BUSY', 'AI_FAILED'].includes(e.code || '')) throw e; }
  }
  if (x) {
    const f = mergeFields({ category: r.category, colour: r.colour, brand: r.brand, marks: r.distinctiveMarks }, x);
    upd = { ...upd, ...f, translationEn: x.translation_en || r.translationEn, translationFr: x.translation_fr || r.translationFr };
    const noPlace = !r.lostCityId && !r.routeStops.length && r.pinLat == null;
    if (noPlace && (x.origin || x.destination)) {
      const trip = !!(x.origin && x.destination);
      const loc = await buildLocation({ locationMode: trip ? 'TRIP' : 'OTHER_CITY', homeCityId: r.homeCityId, lostCityId: x.destination || x.origin, transport: x.transport, origin: x.origin, destination: x.destination });
      const { routeNote: _n, ...row } = loc; void _n; upd = { ...upd, ...row };
    }
  } else {
    // without AI: map typed answers directly
    const cat = b.answers.category?.toLowerCase();
    const hit = cat ? CATEGORIES.find(c => c === cat || CATEGORY_LABEL[c].toLowerCase().includes(cat)) : undefined;
    if (hit) { upd.category = hit; upd.isDocument = isDocumentCategory(hit); }
    if (b.answers.colour && !r.colour) upd.colour = b.answers.colour.slice(0, 40);
    if (b.answers.place && !r.lostCityId) { const p = await resolvePlace(b.answers.place); if (p) { upd.lostCityId = p.cityId; upd.locationMode = 'OTHER_CITY'; } }
  }
  if (b.answers.marks) upd.distinctiveMarks = [...new Set([...(upd.distinctiveMarks || r.distinctiveMarks), b.answers.marks])].slice(0, 8);
  const merged = { ...r, ...upd };
  if (x) upd.embedding = await embed(reportText({ category: merged.category ?? null, colour: merged.colour ?? null, brand: merged.brand ?? null, distinctiveMarks: merged.distinctiveMarks ?? [], translationEn: merged.translationEn ?? null, inputText: text }));
  upd.status = 'ACTIVE'; upd.followUps = [];
  await db.update(schema.lossReports).set(upd).where(eq(schema.lossReports.id, r.id));
  await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'INFO', title: 'Owner answered the follow-up questions', detail: Object.values(b.answers).filter(Boolean).join(' · ').slice(0, 400) });
  await runMatching(r.id, 'follow-up answers');
  return json({ ok: true, category: (merged.category as Category) ?? null });
});
