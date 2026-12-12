import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, newId } from '@/lib/auth';
import { reference, publicPoint } from '@/lib/geo';
import { savePrivate } from '@/lib/storage';
import { analyzeFoundItem, embed, aiStatus, type ItemAnalysis } from '@/lib/ai';
import { CATEGORIES, CATEGORY_LABEL, TIER_FEE, tierFor, isDocumentCategory, type Category } from '@/lib/fees';
import { evaluateNewItem, itemText } from '@/lib/matching';
import { consumeAi } from '@/lib/limits';

/**
 * Snap & Seal intake. Members log what they found and choose the REVIA Point where they will drop it
 * (status AWAITING_DROPOFF until the desk checks it in). Point staff log items handed to them (CUSTODY at once).
 * The response contains public fields only. Sealed details are stored server-side and only counted here.
 */
export const POST = route(async (req: Request) => {
  const u = await requireUser();
  if (u.flagged) throw new HttpError(403, 'Your account is under review.');
  const f = await req.formData();
  const photo = f.get('photo');
  if (!(photo instanceof File) || !photo.size) throw new HttpError(400, 'Add a photo of the item.');
  const ref = await reference();
  const pointId = u.role === 'STAFF' ? u.pointId! : String(f.get('pointId') || '');
  const point = ref.points.find(p => p.id === pointId && p.active);
  if (!point) throw new HttpError(400, 'Choose an open REVIA Point.');
  const foundAt = Number(f.get('foundAt')) || Date.now();
  if (foundAt > Date.now() + 5 * 60e3 || foundAt < Date.now() - 60 * 24 * 3600e3) throw new HttpError(400, 'The found date must be within the last 60 days.');

  const saved = await savePrivate(photo, 'photos');
  let a: ItemAnalysis, model: string, canEmbed = false;
  if (f.get('manual') !== '1' && aiStatus().configured) {
    await consumeAi(u); canEmbed = true;
    a = await analyzeFoundItem({ buf: saved.buf, mime: saved.mime });
    const st = aiStatus(); model = st.configured ? `${st.provider}:${st.model}` : 'ai';
  } else if (f.get('manual') === '1') {
    // AI not configured: the person at the desk types the fields and sealed details themselves.
    const m = z.object({ category: z.enum(CATEGORIES), colour: z.string().max(40).optional(), brand: z.string().max(40).optional(), description: z.string().max(300).default(''), sealed1: z.string().max(200).default(''), sealed2: z.string().max(200).default('') })
      .parse(Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === 'string')));
    const doc = isDocumentCategory(m.category);
    if (!doc && (m.sealed1.trim().length < 6 || m.sealed2.trim().length < 6)) throw new HttpError(400, 'Write two specific sealed details (marks only the owner would know).');
    a = { category: m.category, colour: m.colour || null, brand: m.brand || null, visible_marks: [], is_identity_or_bank_document: doc, description: m.description, sealed_details: doc ? [] : [m.sealed1.trim(), m.sealed2.trim()], confidence: 1 };
    model = 'manual-entry';
    canEmbed = aiStatus().configured && await consumeAi(u, { soft: true });
  } else throw new HttpError(503, 'AI vision is not configured on this server. Add an API key, or fill the manual form.', 'AI_NOT_CONFIGURED');

  const isDoc = a.is_identity_or_bank_document || isDocumentCategory(a.category);
  const sealed = isDoc ? [] : a.sealed_details.map(s => s.trim()).filter(Boolean).slice(0, 2);
  if (!isDoc && sealed.length < 2) throw new HttpError(422, 'The photo does not show two distinctive details. Take a closer photo showing marks, stickers, engravings or contents.');
  const tier = isDoc ? 'FREE' : tierFor(a.category);
  const n = (await db.select({ n: sql<number>`count(*)` }).from(schema.foundItems).where(eq(schema.foundItems.pointId, point.id)))[0].n + 1;
  const id = newId(), code = `RV-${point.id.toUpperCase().slice(0, 3)}-${String(n).padStart(4, '0')}`;
  const base = { category: a.category, colour: a.colour, brand: a.brand, visibleMarks: a.visible_marks.slice(0, 4), description: a.description };
  const item = {
    id, code, pointId: point.id, finderId: u.id, imagePath: saved.rel, imageMime: saved.mime, ...base, isDocument: isDoc,
    feeTier: tier, feeMad: TIER_FEE[tier], foundAt, aiModel: model,
    status: isDoc ? 'ROUTED_AUTHORITIES' : u.role === 'STAFF' ? 'CUSTODY' : 'AWAITING_DROPOFF',
    embedding: canEmbed ? await embed(itemText(base)) : null
  };
  await db.insert(schema.foundItems).values(item);
  for (const [i, t] of sealed.entries()) await db.insert(schema.sealedDetails).values({ itemId: id, idx: i, text: t, editedBy: u.role === 'STAFF' ? u.id : null });
  const row = (await db.query.foundItems.findFirst({ where: eq(schema.foundItems.id, id) }))!;
  await evaluateNewItem(row);
  return json({
    item: { id, code, status: item.status, category: a.category, categoryLabel: CATEGORY_LABEL[a.category as Category], colour: a.colour, brand: a.brand, visibleMarks: base.visibleMarks, description: a.description, isDocument: isDoc, feeTier: tier, feeMad: TIER_FEE[tier], confidence: a.confidence, model },
    sealedLocked: sealed.length, point: publicPoint(point)
  }, 201);
});

/** The finder's own items (public fields only, no sealed details). */
export const GET = route(async () => {
  const u = await requireUser();
  const rows = await db.select().from(schema.foundItems).where(and(eq(schema.foundItems.finderId, u.id))).orderBy(desc(schema.foundItems.createdAt));
  const { points } = await reference();
  return json({ items: rows.map(i => ({ id: i.id, code: i.code, status: i.status, category: i.category, categoryLabel: CATEGORY_LABEL[i.category as Category] || i.category, colour: i.colour, brand: i.brand, description: i.description, isDocument: i.isDocument, feeMad: i.feeMad, foundAt: i.foundAt, reserved: !!i.reservedReportId, reportId: i.reservedReportId, point: points.find(p => p.id === i.pointId)?.name })) });
});
