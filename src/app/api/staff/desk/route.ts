import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json } from '@/lib/http';
import { requireUser, mask } from '@/lib/auth';
import { reference, publicPoint } from '@/lib/geo';
import { CATEGORY_LABEL, type Category } from '@/lib/fees';

/** Intake desk: items at this point (with sealed details: staff only), expected pickups and transfers. */
export const GET = route(async () => {
  const u = await requireUser(['STAFF', 'ADMIN']);
  const ref = await reference();
  const pointIds = u.role === 'STAFF' ? [u.pointId!] : ref.points.map(p => p.id);
  const items = await db.select().from(schema.foundItems).where(inArray(schema.foundItems.pointId, pointIds)).orderBy(desc(schema.foundItems.createdAt)).limit(300);
  const sealed = items.length ? await db.select().from(schema.sealedDetails).where(inArray(schema.sealedDetails.itemId, items.map(i => i.id))).orderBy(asc(schema.sealedDetails.idx)) : [];
  const hs = await db.select({ h: schema.handovers, item: schema.foundItems }).from(schema.handovers).innerJoin(schema.foundItems, eq(schema.handovers.itemId, schema.foundItems.id))
    .where(and(inArray(schema.handovers.escrowState, ['ESCROW_HELD', 'DISPUTED']), or(inArray(schema.foundItems.pointId, pointIds), inArray(schema.handovers.destPointId, pointIds))));
  const name = (id: string | null) => ref.points.find(p => p.id === id)?.name ?? '';
  return json({
    points: ref.points.filter(p => pointIds.includes(p.id)).map(p => publicPoint(p)),
    items: items.map(i => ({
      id: i.id, code: i.code, status: i.status, point: name(i.pointId), category: CATEGORY_LABEL[i.category as Category] || i.category, colour: i.colour, brand: i.brand, description: i.description,
      visibleMarks: i.visibleMarks, isDocument: i.isDocument, feeMad: i.feeMad, foundAt: i.foundAt, createdAt: i.createdAt, reserved: !!i.reservedReportId, aiModel: i.aiModel,
      finder: mask('Finder', i.id, i.finderId), sealed: sealed.filter(s => s.itemId === i.id).map(s => s.text), photoUrl: `/api/items/${i.id}/photo`
    })),
    handovers: hs.map(({ h, item }) => ({
      reportId: h.reportId, itemCode: item.code, itemStatus: item.status, mode: h.mode, escrowState: h.escrowState, totalMad: h.totalMad, proxyName: h.proxyName,
      from: name(item.pointId), to: h.mode === 'TRANSFER' ? name(h.destPointId) : null, deliveredAt: h.deliveredAt,
      incoming: h.mode === 'TRANSFER' && pointIds.includes(h.destPointId || '') && item.status === 'IN_TRANSIT',
      outgoing: (h.mode === 'TRANSFER' || h.mode === 'COURIER') && pointIds.includes(item.pointId) && item.status === 'CUSTODY'
    }))
  });
});
