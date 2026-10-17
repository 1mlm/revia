import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, mask } from '@/lib/auth';
import { codeEquals, release } from '@/lib/handover';
import { CATEGORY_LABEL, type Category } from '@/lib/fees';

/** Human-in-the-loop release. Step 1 (confirm=false): staff / finder types or scans the owner's code and sees what to hand over.
 *  Step 2 (confirm=true): after physically checking, they release; escrow, Karma, chat and dashboards update. */
const tries = new Map<string, { n: number; until: number }>();
export const POST = route(async (req: Request) => {
  const u = await requireUser();
  const t = tries.get(u.id);
  if (t && t.until > Date.now()) throw new HttpError(429, 'Too many wrong codes. Wait 15 minutes.');
  const b = z.object({ code: z.string().trim().transform(s => s.replace(/^REVIA:/i, '').replace(/\D/g, '')).pipe(z.string().length(6, 'Codes have 6 digits.')), confirm: z.boolean().default(false) }).parse(await req.json());
  const live = await db.select().from(schema.handovers).where(inArray(schema.handovers.escrowState, ['ESCROW_HELD']));
  const h = live.find(x => x.code && codeEquals(x.code, b.code) && (x.codeExpiresAt || 0) > Date.now());
  const fail = async () => {
    const n = (t?.n || 0) + 1; tries.set(u.id, { n, until: n >= 5 ? Date.now() + 15 * 60e3 : 0 });
    throw new HttpError(404, 'Code not valid (wrong, expired or already used).');
  };
  if (!h) return fail();
  const item = (await db.query.foundItems.findFirst({ where: eq(schema.foundItems.id, h.itemId) }))!;
  const r = (await db.query.lossReports.findFirst({ where: eq(schema.lossReports.id, h.reportId) }))!;
  const pointId = h.mode === 'TRANSFER' ? h.destPointId : item.pointId;
  const staffHere = u.role === 'ADMIN' || (u.role === 'STAFF' && u.pointId === pointId);
  let allowed = false, why = '';
  if (h.mode === 'SAFE_SPOT') { allowed = item.finderId === u.id || staffHere; why = 'Only the finder can confirm a Safe Spot handover.'; }
  else if (h.mode === 'COURIER') { why = 'Courier deliveries are confirmed by the owner.'; }
  else { allowed = staffHere; why = 'Only staff of the point holding the item can release it.'; }
  if (!allowed) {
    await db.update(schema.handovers).set({ codeAttempts: sql`${schema.handovers.codeAttempts} + 1` }).where(eq(schema.handovers.id, h.id));
    throw new HttpError(403, why);
  }
  if (h.mode !== 'SAFE_SPOT' && item.status !== 'CUSTODY') throw new HttpError(409, item.status === 'AWAITING_DROPOFF' ? 'Check the item in at the desk first (the finder has not dropped it off).' : 'The item is still in transit.');
  tries.delete(u.id);
  const summary = { itemCode: item.code, item: [CATEGORY_LABEL[item.category as Category], item.colour, item.brand].filter(Boolean).join(' · '), mode: h.mode, proxyName: h.proxyName, owner: mask('Owner', r.id, r.ownerId), totalMad: h.totalMad, photoUrl: `/api/items/${item.id}/photo` };
  if (!b.confirm) return json({ ok: true, released: false, summary, check: h.mode === 'PROXY' ? `Check the ID of ${h.proxyName} before releasing.` : 'Check the item matches the photo before releasing.' });
  await release(h, 'RELEASED_ON_SCAN', `Code verified by ${u.role === 'STAFF' ? 'point staff' : u.role === 'ADMIN' ? 'admin' : 'the finder'}${h.mode === 'PROXY' ? ` · collected by proxy ${h.proxyName}` : ''}`, u.id);
  return json({ ok: true, released: true, summary });
});
void and;
