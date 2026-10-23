import { z } from 'zod';
import { and, asc, eq, gt, ne } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, mask, type User } from '@/lib/auth';
import { getReport, getItem, isFinderSide, isOperator, type Report, type Item } from '@/lib/access';
import { reference, km, railRoute, publicPoint } from '@/lib/geo';
import { quote, HANDOVER_MODES, type HandoverMode } from '@/lib/fees';
import { autoReleaseDue, canPayNow, transition, newCode, newHandoverId, paymentProvider, release } from '@/lib/handover';

const CODE_TTL = 7 * 24 * 3600e3, WINDOW = 30 * 60e3;

async function ctx(u: User, id: string) {
  await autoReleaseDue();
  const r = await getReport(id);
  if (r.proofStatus !== 'PASSED' || !r.matchedItemId) throw new HttpError(403, 'Handover opens after ownership is verified.');
  const item = await getItem(r.matchedItemId);
  const owner = r.ownerId === u.id, finder = isFinderSide(u, item), operator = await isOperator(u, r);
  if (!owner && !finder && !operator) throw new HttpError(403, 'Not part of this handover.');
  const h = await db.query.handovers.findFirst({ where: eq(schema.handovers.reportId, r.id) });
  return { r, item, h, owner, finder, operator };
}

/** Distances for quotes: rail distance when both ends have a station, else 1.25 × straight line. */
async function options(r: Report, item: Item, owner: User, destOverride?: string) {
  const ref = await reference();
  const itemPoint = ref.points.find(p => p.id === item.pointId)!;
  const home = ref.cities.find(c => c.id === (owner.homeCityId || r.lostCityId || r.destCityId));
  const dest = (destOverride && ref.points.find(p => p.id === destOverride && p.active)) || (home ? ref.points.filter(p => p.active && p.id !== itemPoint.id).sort((a, b) => km(home, a) - km(home, b))[0] : undefined);
  const dist = async (a: typeof itemPoint, b: { lat: number; lon: number; stationId?: string | null }) => {
    if (a.stationId && b.stationId) { const rr = await railRoute(a.stationId, b.stationId); if (rr) return rr.km; }
    return Math.round(km(a, b) * 1.25);
  };
  const base = { category: item.category, isDocument: item.isDocument, isStolen: r.isStolen };
  const holds = item.status === 'AWAITING_DROPOFF';
  const out: Record<HandoverMode, { available: boolean; why?: string; quote: ReturnType<typeof quote>; distKm?: number; dest?: ReturnType<typeof publicPoint> }> = {
    POINT_PICKUP: { available: true, quote: quote({ ...base, mode: 'POINT_PICKUP' }) },
    PROXY: { available: true, quote: quote({ ...base, mode: 'PROXY' }) },
    TRANSFER: dest ? { available: true, distKm: await dist(itemPoint, dest), dest: publicPoint(dest), quote: quote({ ...base, mode: 'TRANSFER', distKm: await dist(itemPoint, dest) }) } : { available: false, why: 'Set your home city in your profile to get a transfer quote.', quote: quote({ ...base, mode: 'TRANSFER' }) },
    COURIER: home ? { available: true, distKm: Math.round(km(itemPoint, home) * 1.25), quote: quote({ ...base, mode: 'COURIER', distKm: Math.round(km(itemPoint, home) * 1.25) }) } : { available: false, why: 'Set your home city in your profile to get a courier quote.', quote: quote({ ...base, mode: 'COURIER' }) },
    SAFE_SPOT: holds ? { available: true, quote: quote({ ...base, mode: 'SAFE_SPOT' }) } : { available: false, why: 'The item is already at a REVIA Point: pick it up there.', quote: quote({ ...base, mode: 'SAFE_SPOT' }) }
  };
  if (holds) out.TRANSFER = { ...out.TRANSFER, available: false, why: 'The finder has not dropped the item at the point yet.' };
  return { itemPoint, out, home };
}

export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { r, item, h, owner } = await ctx(u, (await params).id);
  const ownerUser = (await db.query.users.findFirst({ where: eq(schema.users.id, r.ownerId) }))!;
  const { itemPoint, out } = await options(r, item, ownerUser, h?.destPointId || undefined);
  const ref = await reference();
  const events = h ? await db.select().from(schema.escrowEvents).where(eq(schema.escrowEvents.handoverId, h.id)).orderBy(asc(schema.escrowEvents.id)) : [];
  const live = h ? await db.select().from(schema.liveLocations).where(and(eq(schema.liveLocations.handoverId, h.id), gt(schema.liveLocations.expiresAt, Date.now()))) : [];
  const showCode = owner && h && ['ESCROW_HELD', 'DISPUTED'].includes(h.escrowState) && h.code && (h.codeExpiresAt || 0) > Date.now();
  return json({
    viewer: owner ? 'OWNER' : 'FINDER_SIDE', provider: paymentProvider.name,
    item: { code: item.code, status: item.status, category: item.category, colour: item.colour, brand: item.brand, point: publicPoint(itemPoint), heldByFinder: item.status === 'AWAITING_DROPOFF', photoUrl: `/api/items/${item.id}/photo` },
    report: { status: r.status, isStolen: r.isStolen, ownerHandle: mask('Owner', r.id, r.ownerId), finderHandle: mask('Finder', r.id, item.finderId) },
    options: h && h.escrowState !== 'UNPAID' ? null : out,
    handover: h ? {
      mode: h.mode, escrowState: h.escrowState, feeMad: h.feeMad, extraMad: h.extraMad, tipMad: h.tipMad, totalMad: h.totalMad,
      split: { finder: h.splitFinder, point: h.splitPoint, revia: h.splitRevia }, destPoint: h.destPointId ? publicPoint(ref.points.find(p => p.id === h.destPointId)!) : null,
      proxyName: h.proxyName, safeSpot: h.safeSpot, windowStart: h.windowStart, windowEnd: h.windowEnd, deliveredAt: h.deliveredAt, releasedAt: h.releasedAt, releaseReason: h.releaseReason,
      code: showCode ? h.code : null, codeExpiresAt: showCode ? h.codeExpiresAt : null, paymentRef: owner ? h.paymentRef : null,
      autoReleaseAt: h.deliveredAt ? h.deliveredAt + 48 * 3600e3 : null
    } : null,
    events: events.map(e => ({ from: e.from, to: e.to, note: e.note, at: e.createdAt })),
    live: live.filter(l => l.userId !== u.id).map(l => ({ side: l.side, lat: l.lat, lon: l.lon, expiresAt: l.expiresAt }))
  });
});

const Action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('choose'), mode: z.enum(HANDOVER_MODES), tipMad: z.number().min(0).max(1000).default(0), destPointId: z.string().optional(), proxyName: z.string().trim().max(60).optional() }),
  z.object({ action: z.literal('pay') }),
  z.object({ action: z.literal('regenerate-code') }),
  z.object({ action: z.literal('safe-spot'), name: z.string().max(120), lat: z.number(), lon: z.number(), kind: z.string().max(40) }),
  z.object({ action: z.literal('start-window') }),
  z.object({ action: z.literal('location'), lat: z.number().min(20).max(37), lon: z.number().min(-18).max(0) }),
  z.object({ action: z.literal('stop-location') }),
  z.object({ action: z.literal('transfer-sent') }),
  z.object({ action: z.literal('transfer-received') }),
  z.object({ action: z.literal('courier-dispatched') }),
  z.object({ action: z.literal('delivered') }),
  z.object({ action: z.literal('confirm-received') }),
  z.object({ action: z.literal('dispute'), reason: z.string().trim().min(5).max(500) }),
  z.object({ action: z.literal('resolve'), outcome: z.enum(['release', 'refund']), note: z.string().max(300).default('') })
]);
const log = (reportId: string, title: string, detail = '') => db.insert(schema.agentLogs).values({ reportId, kind: 'INFO', title, detail });

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { r, item, h, owner, finder } = await ctx(u, (await params).id);
  const a = Action.parse(await req.json());
  const need = (c: unknown, msg: string, status = 409) => { if (!c) throw new HttpError(status, msg); };
  const staffAt = (pointId?: string | null) => u.role === 'ADMIN' || (u.role === 'STAFF' && u.pointId === pointId);
  const live = !!h && ['ESCROW_HELD', 'DISPUTED'].includes(h.escrowState);

  switch (a.action) {
    case 'choose': {
      need(owner, 'Only the owner chooses the handover.', 403);
      need(!h || h.escrowState === 'UNPAID', 'Payment is already in escrow; the mode can no longer change.');
      const ownerUser = u;
      const { out } = await options(r, item, ownerUser, a.destPointId);
      const o = out[a.mode];
      need(o.available, o.why || 'Not available.');
      if (a.mode === 'PROXY') need(a.proxyName && a.proxyName.length >= 3, 'Enter the full name of the person collecting for you.', 400);
      const q = a.mode === 'POINT_PICKUP' || a.mode === 'PROXY' || a.mode === 'SAFE_SPOT' ? quote({ category: item.category, isDocument: item.isDocument, isStolen: r.isStolen, mode: a.mode, tipMad: a.tipMad })
        : quote({ category: item.category, isDocument: item.isDocument, isStolen: r.isStolen, mode: a.mode, tipMad: a.tipMad, distKm: o.distKm });
      const row = {
        mode: a.mode, destPointId: a.mode === 'TRANSFER' ? o.dest!.id : null, proxyName: a.mode === 'PROXY' ? a.proxyName! : null,
        feeMad: q.fee, extraMad: q.extra, tipMad: q.tip, totalMad: q.total, splitFinder: q.split.finder, splitPoint: q.split.point, splitRevia: q.split.revia, updatedAt: Date.now()
      };
      if (h) await db.update(schema.handovers).set(row).where(eq(schema.handovers.id, h.id));
      else await db.insert(schema.handovers).values({ id: newHandoverId(), reportId: r.id, itemId: item.id, ...row });
      await db.update(schema.lossReports).set({ status: 'HANDOVER', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
      await log(r.id, `Handover chosen: ${a.mode.replace('_', ' ').toLowerCase()}`, `Total ${q.total} MAD (fee ${q.fee} + extra ${q.extra} + tip ${q.tip})`);
      return json({ ok: true, quote: q });
    }
    case 'pay': {
      need(owner, 'Only the owner pays.', 403); need(h && h.escrowState === 'UNPAID', 'Choose a handover first.');
      need(canPayNow(h!.mode, item.status), 'The finder has not dropped the item at the REVIA Point yet. You can pay as soon as the desk checks it in.');
      const pay = h!.totalMad > 0 ? await paymentProvider.authorize(h!.totalMad, h!.id) : { paymentRef: null };
      await transition(h!, 'ESCROW_HELD', h!.totalMad > 0 ? `${h!.totalMad} MAD held in escrow (${paymentProvider.name})` : 'Free handover: nothing to pay', { paymentRef: pay.paymentRef, code: await newCode(), codeExpiresAt: Date.now() + CODE_TTL, codeAttempts: 0 });
      await log(r.id, 'One-time handover code issued', 'Show it only to the staff member (or finder at the Safe Spot) when you receive the item.');
      return json({ ok: true });
    }
    case 'regenerate-code': {
      need(owner, 'Only the owner can do this.', 403); need(live, 'No active handover.');
      await db.update(schema.handovers).set({ code: await newCode(), codeExpiresAt: Date.now() + CODE_TTL, codeAttempts: 0, updatedAt: Date.now() }).where(eq(schema.handovers.id, h!.id));
      return json({ ok: true });
    }
    case 'safe-spot': {
      need(h?.mode === 'SAFE_SPOT', 'Safe Spot is not the chosen handover.');
      await db.update(schema.handovers).set({ safeSpot: { name: a.name, lat: a.lat, lon: a.lon, kind: a.kind }, updatedAt: Date.now() }).where(eq(schema.handovers.id, h!.id));
      await log(r.id, `Safe Spot proposed by ${owner ? 'the owner' : 'the finder'}`, a.name);
      return json({ ok: true });
    }
    case 'start-window': {
      need(h?.mode === 'SAFE_SPOT' && live, 'Pay first, then start the meeting window.'); need(h!.safeSpot, 'Pick a Safe Spot first.');
      const s = Date.now();
      await db.update(schema.handovers).set({ windowStart: s, windowEnd: s + WINDOW, updatedAt: s }).where(eq(schema.handovers.id, h!.id));
      await log(r.id, '30-minute meeting window started', 'Live location can be shared until the window ends; it is deleted afterwards.');
      return json({ ok: true });
    }
    case 'location': {
      need(h?.windowEnd && h.windowEnd > Date.now(), 'Live location is only shared during an active 30-minute window.');
      const side = owner ? 'OWNER' : 'FINDER';
      const v = { handoverId: h!.id, userId: u.id, side, lat: a.lat, lon: a.lon, expiresAt: h!.windowEnd!, updatedAt: Date.now() };
      await db.insert(schema.liveLocations).values(v).onConflictDoUpdate({ target: [schema.liveLocations.handoverId, schema.liveLocations.userId], set: v });
      return json({ ok: true });
    }
    case 'stop-location': {
      if (h) await db.delete(schema.liveLocations).where(and(eq(schema.liveLocations.handoverId, h.id), eq(schema.liveLocations.userId, u.id)));
      return json({ ok: true });
    }
    case 'transfer-sent': {
      need(h?.mode === 'TRANSFER' && live, 'No paid transfer.'); need(staffAt(item.pointId), 'Only staff of the custody point.', 403); need(item.status === 'CUSTODY', 'Item is not in custody here.');
      await db.update(schema.foundItems).set({ status: 'IN_TRANSIT' }).where(eq(schema.foundItems.id, item.id));
      await log(r.id, 'Item sent to the destination point', `${item.code} left its custody point.`);
      return json({ ok: true });
    }
    case 'transfer-received': {
      need(h?.mode === 'TRANSFER' && live, 'No paid transfer.'); need(staffAt(h!.destPointId), 'Only staff of the destination point.', 403); need(item.status === 'IN_TRANSIT', 'The item has not been sent yet.');
      await db.update(schema.foundItems).set({ status: 'CUSTODY', pointId: h!.destPointId! }).where(eq(schema.foundItems.id, item.id));
      await log(r.id, 'Item arrived at the destination point', 'Ready for pickup with the one-time code.');
      return json({ ok: true });
    }
    case 'courier-dispatched':
    case 'delivered': {
      need(h?.mode === 'COURIER' && live, 'No paid courier handover.');
      need(staffAt(item.pointId) || (finder && item.finderId === u.id && item.status === 'AWAITING_DROPOFF'), 'Only staff of the custody point.', 403);
      if (a.action === 'courier-dispatched') { await db.update(schema.foundItems).set({ status: 'IN_TRANSIT' }).where(eq(schema.foundItems.id, item.id)); await log(r.id, 'Handed to the courier'); }
      else { need(!h!.deliveredAt, 'Already marked delivered.'); await db.update(schema.handovers).set({ deliveredAt: Date.now(), updatedAt: Date.now() }).where(eq(schema.handovers.id, h!.id)); await log(r.id, 'Courier marked the parcel delivered', 'The owner can confirm or report a problem. Escrow releases automatically after 48 h without a problem.'); }
      return json({ ok: true });
    }
    case 'confirm-received': {
      need(owner, 'Only the owner confirms receipt.', 403); need(h?.mode === 'COURIER' && h.escrowState === 'ESCROW_HELD' && h.deliveredAt, 'Nothing delivered yet.');
      await release(h!, 'RELEASED_ON_SCAN', 'Owner confirmed receipt of the courier delivery', u.id);
      return json({ ok: true });
    }
    case 'dispute': {
      need(owner, 'Only the owner can report a problem.', 403); need(h?.escrowState === 'ESCROW_HELD', 'Nothing in escrow.');
      await transition(h!, 'DISPUTED', a.reason);
      await db.insert(schema.agentLogs).values({ reportId: r.id, kind: 'WARN', title: 'Problem reported: escrow frozen for review', detail: a.reason });
      return json({ ok: true });
    }
    case 'resolve': {
      need(u.role === 'ADMIN', 'Admins resolve disputes.', 403); need(h?.escrowState === 'DISPUTED', 'No open dispute.');
      if (a.outcome === 'release') await release(h!, 'RELEASED_ON_SCAN', `Dispute resolved by admin: release. ${a.note}`, u.id);
      else {
        if (h!.paymentRef) await paymentProvider.refund(h!.paymentRef);
        await transition(h!, 'REFUNDED', `Dispute resolved by admin: refund. ${a.note}`, { code: null });
        await db.update(schema.foundItems).set({ reservedReportId: null, status: item.status === 'IN_TRANSIT' ? 'CUSTODY' : item.status }).where(eq(schema.foundItems.id, item.id));
        await db.update(schema.lossReports).set({ status: 'CLOSED', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
      }
      return json({ ok: true });
    }
  }
});
void ne;
