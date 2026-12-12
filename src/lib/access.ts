import 'server-only';
import { asc, desc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { HttpError } from './http';
import { mask, type User } from './auth';
import { reference, publicPoint } from './geo';
import { dayOf, levelFor, THRESHOLDS, WEIGHTS } from './matching';

export type Report = typeof schema.lossReports.$inferSelect;
export type Item = typeof schema.foundItems.$inferSelect;

export async function getReport(id: string) {
  const r = await db.query.lossReports.findFirst({ where: eq(schema.lossReports.id, id) });
  if (!r) throw new HttpError(404, 'Report not found.');
  return r;
}
export async function getItem(id: string) {
  const i = await db.query.foundItems.findFirst({ where: eq(schema.foundItems.id, id) });
  if (!i) throw new HttpError(404, 'Item not found.');
  return i;
}
/** Operator (internal) access: admins, and staff/venue clients whose point holds a candidate item. */
export async function isOperator(u: User, r: Report) {
  if (u.role === 'ADMIN') return true;
  if (u.role !== 'STAFF' && u.role !== 'VENUE') return false;
  const ms = await db.select({ pointId: schema.foundItems.pointId }).from(schema.matches).innerJoin(schema.foundItems, eq(schema.matches.itemId, schema.foundItems.id)).where(eq(schema.matches.reportId, r.id));
  const { points } = await reference();
  return ms.some(m => u.role === 'STAFF' ? m.pointId === u.pointId : points.find(p => p.id === m.pointId)?.venueName === u.venueName);
}
/** Finder side of a verified case: the person who logged the item, staff of its custody point, admins. */
export const isFinderSide = (u: User, item: Item) => u.role === 'ADMIN' || item.finderId === u.id || (u.role === 'STAFF' && u.pointId === item.pointId);

export async function reportView(u: User, r: Report) {
  const owner = r.ownerId === u.id, operator = await isOperator(u, r);
  let finderSide = false;
  if (!owner && !operator && r.matchedItemId && r.proofStatus === 'PASSED') finderSide = isFinderSide(u, await getItem(r.matchedItemId));
  if (!owner && !operator && !finderSide) throw new HttpError(403, 'You cannot view this report.');
  const ref = await reference();
  const ms = await db.select().from(schema.matches).where(eq(schema.matches.reportId, r.id)).orderBy(desc(schema.matches.total));
  const items = ms.length ? await db.select().from(schema.foundItems) : [];
  const logs = await db.select().from(schema.agentLogs).where(eq(schema.agentLogs.reportId, r.id)).orderBy(asc(schema.agentLogs.id));
  const day = dayOf(r);
  const showItems = operator; // claimants never see item identities, places or photos before proof
  const candidates = ms.map((m, i) => {
    const it = items.find(x => x.id === m.itemId);
    const p = it ? ref.points.find(pp => pp.id === it.pointId) : undefined;
    return {
      label: showItems && it ? it.code : `Candidate ${String.fromCharCode(65 + i)}`,
      item: showItems && it ? { code: it.code, category: it.category, colour: it.colour, brand: it.brand, point: p?.name, foundAt: it.foundAt, status: it.status } : null,
      total: m.total, decision: m.decision, level: m.level, semantic: m.semantic,
      parts: { category: m.sCategory, colour: m.sColour, brand: m.sBrand, place: m.sPlace, time: m.sTime }
    };
  });
  const stationById = new Map(ref.stations.map(s => [s.id, s]));
  const cityById = new Map(ref.cities.map(c => [c.id, c]));
  return {
    viewer: owner ? 'OWNER' : operator ? 'OPERATOR' : 'FINDER',
    report: {
      id: r.id, code: r.code, status: r.status, proofStatus: r.proofStatus, createdAt: r.createdAt, isStolen: r.isStolen, isDocument: r.isDocument, fraudFlag: operator ? r.fraudFlag : undefined,
      category: r.category, colour: r.colour, brand: r.brand, distinctiveMarks: owner || operator ? r.distinctiveMarks : [],
      inputText: owner ? r.inputText : undefined, transcript: owner || operator ? r.transcript : undefined, translationEn: owner || operator ? r.translationEn : undefined, translationFr: owner || operator ? r.translationFr : undefined,
      detectedLang: r.detectedLang, hasAudio: owner && !!r.audioPath,
      locationMode: r.locationMode, transport: r.transport, homeCity: cityById.get(r.homeCityId || '')?.name, lostCity: cityById.get(r.lostCityId || '')?.name,
      pin: r.pinLat != null ? { lat: r.pinLat, lon: r.pinLon, radiusKm: r.radiusKm } : null,
      route: r.transport === 'TRAIN' ? r.routeStops.map(s => stationById.get(s)?.name || s) : r.routeStops.map(c => cityById.get(c)?.name || c),
      routeGeometry: r.routeGeometry, timeFrom: r.timeFrom, timeTo: r.timeTo, followUps: r.followUps, answers: r.answers,
      day, level: levelFor(day), dayOffset: r.dayOffset, ownerHandle: mask('Owner', r.id, r.ownerId)
    },
    candidates,
    logs: logs.filter(l => operator || !l.internal).map(l => ({ id: l.id, kind: l.kind, title: l.title, detail: l.detail, internal: l.internal, at: l.createdAt })),
    scopePoints: ref.points.filter(p => p.active).map(p => publicPoint(p)),
    weights: WEIGHTS, thresholds: THRESHOLDS
  };
}
