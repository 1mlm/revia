import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { reference } from '@/lib/geo';

const K = 3; // k-anonymity: a heatmap cell is shown only if at least 3 reports fall in it
/** Venue dashboard: real counts and revenue share for the caller's points, plus an anonymized loss heatmap. */
export const GET = route(async () => {
  const u = await requireUser(['VENUE', 'STAFF', 'ADMIN']);
  const ref = await reference();
  const mine = ref.points.filter(p => u.role === 'ADMIN' || (u.role === 'STAFF' ? p.id === u.pointId : p.venueName === u.venueName));
  const ids = mine.map(p => p.id);
  const items = ids.length ? await db.select({ pointId: schema.foundItems.pointId, status: schema.foundItems.status, createdAt: schema.foundItems.createdAt, category: schema.foundItems.category }).from(schema.foundItems).where(inArray(schema.foundItems.pointId, ids)) : [];
  const released = ids.length ? await db.select({ h: schema.handovers, item: schema.foundItems }).from(schema.handovers).innerJoin(schema.foundItems, eq(schema.handovers.itemId, schema.foundItems.id)).where(and(inArray(schema.foundItems.pointId, ids), inArray(schema.handovers.escrowState, ['RELEASED_ON_SCAN', 'AUTO_RELEASED_48H']))) : [];
  const pointPay = ids.length ? await db.select({ ref: schema.payouts.partyRef, sum: sql<number>`sum(${schema.payouts.amountMad})` }).from(schema.payouts).where(and(eq(schema.payouts.party, 'POINT'), inArray(schema.payouts.partyRef, ids))).groupBy(schema.payouts.partyRef) : [];
  const days = released.map(x => (x.h.releasedAt! - x.item.createdAt) / 86400e3);
  const perPoint = mine.map(p => ({
    id: p.id, name: p.name, active: p.active,
    logged: items.filter(i => i.pointId === p.id).length,
    inCustody: items.filter(i => i.pointId === p.id && ['CUSTODY', 'AWAITING_DROPOFF'].includes(i.status)).length,
    returned: items.filter(i => i.pointId === p.id && i.status === 'RETURNED').length,
    documentsRouted: items.filter(i => i.pointId === p.id && i.status === 'ROUTED_AUTHORITIES').length,
    revenueMad: Math.round((pointPay.find(x => x.ref === p.id)?.sum || 0) * 100) / 100
  }));
  // anonymized heatmap of where people lose things (last 180 days), all of REVIA, 0.1° cells, k ≥ 3
  const reps = await db.select({ pinLat: schema.lossReports.pinLat, pinLon: schema.lossReports.pinLon, lost: schema.lossReports.lostCityId, dest: schema.lossReports.destCityId }).from(schema.lossReports).where(gte(schema.lossReports.createdAt, Date.now() - 180 * 86400e3));
  const cells = new Map<string, { lat: number; lon: number; n: number }>();
  for (const r of reps) {
    const c = r.pinLat != null ? { lat: r.pinLat, lon: r.pinLon! } : ref.cities.find(x => x.id === (r.lost || r.dest));
    if (!c) continue;
    const lat = Math.round(c.lat * 10) / 10, lon = Math.round(c.lon * 10) / 10, k = `${lat},${lon}`;
    cells.set(k, { lat, lon, n: (cells.get(k)?.n || 0) + 1 });
  }
  return json({
    scope: u.role === 'ADMIN' ? 'All REVIA Points' : u.role === 'STAFF' ? mine[0]?.name : u.venueName,
    totals: { logged: items.length, inCustody: perPoint.reduce((s, p) => s + p.inCustody, 0), returned: perPoint.reduce((s, p) => s + p.returned, 0), revenueMad: perPoint.reduce((s, p) => s + p.revenueMad, 0), medianDaysToReturn: days.length ? Math.round(days.sort((a, b) => a - b)[Math.floor(days.length / 2)] * 10) / 10 : null },
    perPoint, heatmap: [...cells.values()].filter(c => c.n >= K), k: K, hiddenCells: [...cells.values()].filter(c => c.n < K).length
  });
});
