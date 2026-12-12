import { z } from 'zod';
import { desc, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, newId } from '@/lib/auth';
import { savePrivate } from '@/lib/storage';
import { transcribe, extractLoss, embed, aiStatus, type LossExtraction } from '@/lib/ai';
import { runMatching, reportText } from '@/lib/matching';
import { buildLocation, mergeFields, reportCode } from '@/lib/reports';
import { reference } from '@/lib/geo';
import { CATEGORY_LABEL, type Category } from '@/lib/fees';
import { consumeAi } from '@/lib/limits';

const num = z.preprocess(v => (v === '' || v == null ? undefined : Number(v)), z.number().finite().optional());
const str = z.preprocess(v => (v === '' || v == null ? undefined : v), z.string().max(200).optional());
const Form = z.object({
  text: z.preprocess(v => v ?? '', z.string().max(4000)),
  locationMode: z.preprocess(v => v || undefined, z.enum(['MY_CITY', 'OTHER_CITY', 'TRIP', 'NOT_SURE']).optional()),
  lostCityId: str, pinLat: num, pinLon: num, radiusKm: num,
  transport: z.preprocess(v => v || undefined, z.enum(['TRAIN', 'BUS', 'TAXI', 'WALKING']).optional()),
  origin: str, destination: str, timeFrom: num, timeTo: num,
  isStolen: z.preprocess(v => v === 'true' || v === '1' || v === 'on', z.boolean()),
  category: str, colour: str, brand: str
});

/** Trace: create a loss report from a real voice note and/or text, then run the matching agent. */
export const POST = route(async (req: Request) => {
  const u = await requireUser();
  if (u.flagged) throw new HttpError(403, 'Your account is under review after repeated failed ownership checks.');
  const f = await req.formData();
  const b = Form.parse(Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === 'string')));
  const audio = f.get('audio');
  const ai = aiStatus().configured;
  let audioSaved: Awaited<ReturnType<typeof savePrivate>> | null = null, transcript: string | null = null, lang: string | null = null;
  if (audio instanceof File && audio.size > 0) {
    if (!ai) throw new HttpError(503, 'Voice notes need speech-to-text, which is not configured on this server. Type your report instead.', 'AI_NOT_CONFIGURED');
    await consumeAi(u);
    audioSaved = await savePrivate(audio, 'audio');
    const t = await transcribe({ buf: audioSaved.buf, mime: audioSaved.mime });
    transcript = t.text.trim(); lang = t.language || null;
  }
  const fullText = [transcript, b.text.trim()].filter(Boolean).join('\n');
  if (!fullText && !b.category) throw new HttpError(400, 'Describe what you lost, by voice or text.');

  // AI is optional here: if it is busy, capped or failing, the report still saves from the form fields the person chose.
  let x: LossExtraction | null = null, aiNote = '';
  const useAi = !!fullText && ai && !!audioSaved ? true : !!fullText && ai && await consumeAi(u, { soft: true });
  if (fullText && ai && !useAi) aiNote = 'Daily AI allowance used: free text was not analysed.';
  if (useAi) {
    try { x = await extractLoss(fullText, `mode=${b.locationMode ?? 'not set'}; transport=${b.transport ?? 'not set'}; home city=${u.homeCityId ?? 'unknown'}`); }
    catch (e) {
      if (!(e instanceof HttpError) || !['AI_BUSY', 'AI_FAILED'].includes(e.code || '')) throw e;
      aiNote = e.code === 'AI_BUSY' ? 'AI busy (free-tier limit): free text was not analysed.' : 'AI failed: free text was not analysed.';
    }
  }
  if (aiNote && !b.category) throw new HttpError(429, `${aiNote.split(':')[0]}. Choose the category yourself (and the colour if you can), then save again.`, 'AI_BUSY');
  const fields = mergeFields({ category: b.category, colour: b.colour, brand: b.brand }, x);
  const now = Date.now();
  const timeTo = Math.min(b.timeTo ?? now, now), timeFrom = Math.min(b.timeFrom ?? timeTo - 24 * 3600e3, timeTo);
  if (now - timeFrom > 90 * 24 * 3600e3) throw new HttpError(400, 'REVIA covers losses from the last 90 days.');

  const mode = b.locationMode ?? (x && x.location_mode !== 'UNKNOWN' ? x.location_mode : (b.pinLat != null ? 'NOT_SURE' : 'MY_CITY'));
  const loc = await buildLocation({
    locationMode: mode, homeCityId: u.homeCityId, lostCityId: b.lostCityId ?? (mode === 'OTHER_CITY' ? x?.destination ?? x?.origin : null),
    pinLat: b.pinLat, pinLon: b.pinLon, radiusKm: b.radiusKm, transport: b.transport ?? x?.transport ?? null,
    origin: b.origin ?? x?.origin, destination: b.destination ?? x?.destination
  });
  const { routeNote, ...locRow } = loc;
  const id = newId(), code = reportCode();
  const row = {
    id, code, ownerId: u.id, inputText: b.text.trim() || null, audioPath: audioSaved?.rel ?? null, audioMime: audioSaved?.mime ?? null,
    transcript, detectedLang: x?.language || lang, translationEn: x?.translation_en || null, translationFr: x?.translation_fr || null,
    ...fields, isStolen: b.isStolen, ...locRow, timeFrom, timeTo, status: 'ACTIVE',
    embedding: useAi && !aiNote ? await embed(reportText({ ...fields, translationEn: x?.translation_en || null, inputText: fullText })) : null
  };
  await db.insert(schema.lossReports).values(row);
  if (transcript) await db.insert(schema.agentLogs).values({ reportId: id, kind: 'INFO', title: `Voice note transcribed${row.detectedLang ? ` (${row.detectedLang})` : ''}`, detail: transcript.slice(0, 500) });
  if (routeNote) await db.insert(schema.agentLogs).values({ reportId: id, kind: 'INFO', title: 'Route built', detail: routeNote });
  if (fullText && !ai) await db.insert(schema.agentLogs).values({ reportId: id, kind: 'WARN', title: 'AI not configured: free text was not analysed', detail: 'Matching uses the form fields only.' });
  if (aiNote) await db.insert(schema.agentLogs).values({ reportId: id, kind: 'WARN', title: aiNote, detail: 'Matching uses the form fields you chose.' });
  await runMatching(id, 'new report');
  return json({ id, code }, 201);
});

/** Members: their own reports. Staff / venue / admin: reports with candidates at their points (?scope=ops). */
export const GET = route(async (req: Request) => {
  const u = await requireUser();
  const ops = new URL(req.url).searchParams.get('scope') === 'ops' && u.role !== 'MEMBER';
  let rows;
  if (!ops) rows = await db.select().from(schema.lossReports).where(eq(schema.lossReports.ownerId, u.id)).orderBy(desc(schema.lossReports.createdAt));
  else if (u.role === 'ADMIN') rows = await db.select().from(schema.lossReports).orderBy(desc(schema.lossReports.createdAt)).limit(200);
  else {
    const { points } = await reference();
    const mine = points.filter(p => u.role === 'STAFF' ? p.id === u.pointId : p.venueName === u.venueName).map(p => p.id);
    const ids = mine.length ? (await db.select({ id: schema.matches.reportId }).from(schema.matches).innerJoin(schema.foundItems, eq(schema.matches.itemId, schema.foundItems.id)).where(inArray(schema.foundItems.pointId, mine))).map(r => r.id) : [];
    rows = ids.length ? await db.select().from(schema.lossReports).where(inArray(schema.lossReports.id, [...new Set(ids)])).orderBy(desc(schema.lossReports.createdAt)) : [];
  }
  return json({ reports: rows.map(r => ({ id: r.id, code: r.code, status: r.status, proofStatus: r.proofStatus, category: r.category, categoryLabel: r.category ? CATEGORY_LABEL[r.category as Category] : 'Not sure yet', colour: r.colour, brand: r.brand, isStolen: r.isStolen, isDocument: r.isDocument, createdAt: r.createdAt, locationMode: r.locationMode, mine: r.ownerId === u.id })) });
});
