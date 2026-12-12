import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { reference, km, kmToPolyline } from './geo';
import { cosine, followUpQuestions } from './ai';
import { CATEGORY_LABEL, type Category } from './fees';

/**
 * REVIA matching agent.
 * Score = 0.35·category + 0.20·colour + 0.15·brand + 0.20·place/route + 0.10·time
 * Deterministic field/geo/route matching, blended with embedding similarity when available.
 * ≥ 0.80 → Prove it · 0.50–0.80 → Watch · < 0.50 → ignore.
 */
export const WEIGHTS = { category: 0.35, colour: 0.2, brand: 0.15, place: 0.2, time: 0.1 } as const;
export const THRESHOLDS = { strong: 0.8, watch: 0.5 } as const;
const DAY = 24 * 3600e3, H = 3600e3;
const SEM_BLEND = 0.15;

type Report = typeof schema.lossReports.$inferSelect;
type Item = typeof schema.foundItems.$inferSelect;

const FAMILIES: string[][] = [['earbuds'], ['phone', 'tablet'], ['laptop', 'tablet'], ['wallet', 'bag'], ['watch', 'jewellery'], ['glasses'], ['keys'], ['clothes'], ['camera'], ['umbrella'], ['bottle'], ['notebook']];
const COLOURS: Record<string, string[]> = {
  black: ['black', 'noir', 'dark'], white: ['white', 'blanc', 'cream', 'ivory', 'off-white'], grey: ['grey', 'gray', 'silver', 'gris', 'space grey', 'graphite'],
  blue: ['blue', 'navy', 'bleu', 'turquoise', 'teal'], red: ['red', 'rouge', 'burgundy', 'maroon', 'pink'], green: ['green', 'vert', 'olive', 'khaki'],
  brown: ['brown', 'marron', 'tan', 'beige', 'camel'], yellow: ['yellow', 'gold', 'jaune', 'golden'], purple: ['purple', 'violet', 'lilac'], orange: ['orange']
};
const lc = (s?: string | null) => (s || '').toLowerCase().trim();
const colourFamily = (c: string) => Object.entries(COLOURS).find(([, v]) => v.some(w => c.includes(w)))?.[0] ?? c;

export function catScore(a?: string | null, b?: string | null) {
  if (!a || !b) return 0.3;
  if (a === b) return 1;
  return FAMILIES.some(f => f.includes(a) && f.includes(b)) ? 0.5 : 0;
}
export function colourScore(a?: string | null, b?: string | null) {
  const x = lc(a), y = lc(b); if (!x || !y) return 0.5;
  if (x === y) return 1;
  return colourFamily(x) === colourFamily(y) ? 0.8 : 0;
}
export function brandScore(a?: string | null, b?: string | null) {
  const x = lc(a).replace(/[^a-z0-9 ]/g, ''), y = lc(b).replace(/[^a-z0-9 ]/g, ''); if (!x || !y) return 0.5;
  if (x === y || x.includes(y) || y.includes(x)) return 1;
  const tx = x.split(' '), ty = y.split(' ');
  return tx.some(w => w.length > 2 && ty.includes(w)) ? 0.8 : 0;
}
export function timeScore(foundAt: number, from: number, to: number) {
  if (foundAt < from - 2 * H) return 0;              // found before it was lost
  if (foundAt <= to + 24 * H) return 1;
  if (foundAt <= to + 72 * H) return 0.6;
  if (foundAt <= to + 7 * DAY) return 0.3;
  return 0.1;
}
export const levelFor = (day: number) => (day >= 7 ? 'NATIONAL' : day >= 3 ? 'REGION' : 'LOCAL') as 'LOCAL' | 'REGION' | 'NATIONAL';
export const dayOf = (r: Report, now = Date.now()) => Math.floor((now - r.createdAt) / DAY) + 1 + r.dayOffset;

type Fields = { category: string | null; colour: string | null; brand: string | null };

/** One report against one found item: the score and what the agent decides (≥ 0.80 → notify the owner to prove it). */
export function scoreItem(r: Fields & { timeFrom: number; timeTo: number }, it: Fields & { foundAt: number }, place: number, sem: number | null) {
  const semN = sem == null ? null : Math.max(0, Math.min(1, (sem - 0.45) / 0.4));
  const blend = (det: number) => semN == null ? det : det * (1 - SEM_BLEND) + semN * SEM_BLEND;
  const s = { category: blend(catScore(r.category, it.category)), colour: blend(colourScore(r.colour, it.colour)), brand: blend(brandScore(r.brand, it.brand)), place, time: timeScore(it.foundAt, r.timeFrom, r.timeTo) };
  const total = Math.round((WEIGHTS.category * s.category + WEIGHTS.colour * s.colour + WEIGHTS.brand * s.brand + WEIGHTS.place * s.place + WEIGHTS.time * s.time) * 1000) / 1000;
  const decision = total >= THRESHOLDS.strong ? 'PROOF' : total >= THRESHOLDS.watch ? 'WATCH' : 'IGNORE';
  return { s, total, decision } as const;
}

async function placeContext(r: Report) {
  const ref = await reference();
  const stationById = new Map(ref.stations.map(s => [s.id, s]));
  const cityById = new Map(ref.cities.map(c => [c.id, c]));
  const routeCities = new Set<string>(); let baseCities: string[] = [];
  if (r.locationMode === 'TRIP') {
    if (r.transport === 'TRAIN') r.routeStops.forEach(s => { const st = stationById.get(s); if (st) routeCities.add(st.cityId); });
    else r.routeStops.forEach(c => routeCities.add(c));
    baseCities = [...routeCities];
  } else if (r.lostCityId) baseCities = [r.lostCityId];
  if (!baseCities.length && r.pinLat != null && r.pinLon != null) {
    const near = ref.cities.map(c => ({ c, d: km({ lat: r.pinLat!, lon: r.pinLon! }, c) })).sort((a, b) => a.d - b.d)[0]; if (near) baseCities = [near.c.id];
  }
  const regions = new Set(baseCities.map(c => cityById.get(c)?.region).filter(Boolean) as string[]);
  return { ref, cityById, routeCities, regions };
}

export function placeScore(r: Report, p: typeof schema.points.$inferSelect, level: ReturnType<typeof levelFor>, ctx: Awaited<ReturnType<typeof placeContext>>) {
  let base = 0;
  if (r.locationMode === 'TRIP' && r.routeStops.length) {
    if (r.transport === 'TRAIN') {
      const i = p.stationId ? r.routeStops.indexOf(p.stationId) : -1;
      if (i === r.routeStops.length - 1) base = 1; else if (i >= 0) base = 0.65; else if (ctx.routeCities.has(p.cityId)) base = 0.65;
    } else {
      const i = r.routeStops.indexOf(p.cityId);
      if (i === r.routeStops.length - 1) base = 1; else if (i >= 0) base = 0.65;
      else if (r.routeGeometry.length > 1 && kmToPolyline(p, r.routeGeometry) <= 8) base = 0.65;
    }
  } else {
    if (r.lostCityId && p.cityId === r.lostCityId) base = 1;
    if (r.pinLat != null && r.pinLon != null && km({ lat: r.pinLat, lon: r.pinLon }, p) <= (r.radiusKm || 15)) base = 1;
  }
  if (base) return base;
  const region = ctx.cityById.get(p.cityId)?.region;
  if ((level === 'REGION' || level === 'NATIONAL') && region && ctx.regions.has(region)) return 0.5;
  if (level === 'NATIONAL') return 0.25;
  return 0;
}

function missingFields(r: Report) {
  const m: string[] = [];
  if (!r.category) m.push('category');
  if (!r.isDocument && !r.colour && !r.brand && !r.distinctiveMarks.length) m.push('colour');
  const hasPlace = (r.locationMode === 'TRIP' && r.routeStops.length > 0) || !!r.lostCityId || (r.pinLat != null && r.pinLon != null);
  if (!hasPlace) m.push('place');
  return m.filter(k => !(k in (r.answers || {})));
}
const TEMPLATE: Record<string, string> = { category: 'What kind of item is it (phone, wallet, earbuds, keys…)?', colour: 'What colour is it, and is there a brand or anything special about it?', place: 'Where did you last have it? A city, a station or a trip.' };

async function log(reportId: string, kind: 'INFO' | 'DECISION' | 'WARN', title: string, detail = '', internal = false) {
  await db.insert(schema.agentLogs).values({ reportId, kind, title, detail, internal });
}

export async function runMatching(reportId: string, reason: string) {
  const r = await db.query.lossReports.findFirst({ where: eq(schema.lossReports.id, reportId) });
  if (!r || ['VERIFIED', 'HANDOVER', 'RETURNED', 'CLOSED', 'DOCUMENT_ROUTED'].includes(r.status)) return;
  await log(r.id, 'INFO', `Agent run · ${reason}`, `Report ${r.code}`);
  const cat = r.category ? CATEGORY_LABEL[r.category as Category] : 'unknown item';
  await log(r.id, 'INFO', 'Report understood', [cat, r.colour, r.brand, r.distinctiveMarks.join(', '), r.isStolen ? 'marked stolen' : null].filter(Boolean).join(' · '));
  if (r.isStolen && !r.fraudFlag) {
    await db.update(schema.lossReports).set({ fraudFlag: true }).where(eq(schema.lossReports.id, r.id));
    await log(r.id, 'DECISION', 'Stolen, not lost: police guidance, 0 MAD, no finder payout', 'Flagged for anti-fraud review.');
  }

  // 1) vague report → follow-up questions
  const missing = missingFields(r);
  if (missing.length) {
    let qs: { key: string; question: string }[];
    try { qs = (await followUpQuestions(`${cat}; colour ${r.colour ?? '?'}; brand ${r.brand ?? '?'}; mode ${r.locationMode}`, missing)).questions.slice(0, 3); }
    catch { qs = missing.map(k => ({ key: k, question: TEMPLATE[k] })); }
    if (!qs.length) qs = missing.map(k => ({ key: k, question: TEMPLATE[k] }));
    await db.update(schema.lossReports).set({ status: 'NEEDS_INFO', followUps: qs, updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
    await log(r.id, 'DECISION', `Report too vague: asking ${qs.length} follow-up question${qs.length > 1 ? 's' : ''}`, qs.map(q => q.question).join(' '));
    return;
  }

  // 2) scope by day (widening)
  const day = dayOf(r), level = levelFor(day);
  const ctx = await placeContext(r);
  const scope = ctx.ref.points.filter(p => p.active).map(p => ({ p, place: placeScore(r, p, level, ctx) })).filter(x => x.place > 0);
  const lvlTxt = level === 'LOCAL' ? (r.locationMode === 'TRIP' ? 'the route' : 'the city / pin area') : level === 'REGION' ? `the region (${[...ctx.regions].join(', ')})` : 'all of Morocco';
  await log(r.id, 'INFO', `Day ${day}: searching ${lvlTxt}`, `${scope.length} REVIA Point${scope.length === 1 ? '' : 's'} in scope`, false);
  await log(r.id, 'INFO', 'Points in scope', scope.map(x => `${x.p.name} (place ${x.place})`).join(' · ') || 'none', true);

  const pointIds = scope.map(x => x.p.id);
  const items = pointIds.length ? await db.select().from(schema.foundItems).where(and(inArray(schema.foundItems.pointId, pointIds), inArray(schema.foundItems.status, ['AWAITING_DROPOFF', 'CUSTODY', 'ROUTED_AUTHORITIES']))) : [];
  const pool = items.filter(i => (!i.reservedReportId || i.reservedReportId === r.id) && i.isDocument === r.isDocument && i.finderId !== r.ownerId); // nobody can claim an item they logged themselves

  // 3) documents lane
  if (r.isDocument) {
    const doc = pool.find(i => i.category === r.category && timeScore(i.foundAt, r.timeFrom, r.timeTo) > 0);
    if (doc) {
      const pt = ctx.ref.points.find(p => p.id === doc.pointId)!;
      await db.update(schema.lossReports).set({ status: 'DOCUMENT_ROUTED', matchedItemId: doc.id, updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
      await log(r.id, 'DECISION', 'Documents lane: a matching document was routed to the authorities', `Logged at ${pt.name}. Collect it through the official documents desk (police / DGSN) with proof of identity. Always free.`);
    } else await log(r.id, 'DECISION', 'Documents lane: no matching document yet. Watch mode on.', 'If it is found, it is routed to the authorities, never displayed, and free.');
    if (!doc) await db.update(schema.lossReports).set({ status: 'WATCH', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
    return;
  }

  // 4) score
  const placeOf = new Map(scope.map(x => [x.p.id, x.place]));
  const scored = pool.map(it => {
    const sem = cosine(r.embedding, it.embedding);
    const { s, total, decision } = scoreItem(r, it, placeOf.get(it.pointId) || 0, sem);
    return { it, s, sem, total, decision };
  }).sort((a, b) => b.total - a.total);

  for (const x of scored) {
    const v = { reportId: r.id, itemId: x.it.id, total: x.total, sCategory: x.s.category, sColour: x.s.colour, sBrand: x.s.brand, sPlace: x.s.place, sTime: x.s.time, semantic: x.sem, level, decision: x.decision, updatedAt: Date.now() };
    await db.insert(schema.matches).values(v).onConflictDoUpdate({ target: [schema.matches.reportId, schema.matches.itemId], set: v });
    const pt = ctx.ref.points.find(p => p.id === x.it.pointId)!;
    await log(r.id, x.decision === 'PROOF' ? 'DECISION' : 'INFO', `${x.it.code} at ${pt.name}: ${x.total.toFixed(2)} → ${x.decision === 'PROOF' ? 'Prove it' : x.decision === 'WATCH' ? 'Watch' : 'ignore'}`,
      `category ${(WEIGHTS.category * x.s.category).toFixed(2)} + colour ${(WEIGHTS.colour * x.s.colour).toFixed(2)} + brand ${(WEIGHTS.brand * x.s.brand).toFixed(2)} + place ${(WEIGHTS.place * x.s.place).toFixed(2)} + time ${(WEIGHTS.time * x.s.time).toFixed(2)}${x.sem != null ? ` · semantic ${x.sem.toFixed(2)}` : ''}`, true);
  }
  const strong = scored.filter(x => x.decision === 'PROOF'), weak = scored.filter(x => x.decision === 'WATCH');
  await log(r.id, 'INFO', `${scored.length} candidate${scored.length === 1 ? '' : 's'} scored`, scored.length ? `${strong.length} strong · ${weak.length} weak · ${scored.length - strong.length - weak.length} below 0.50` : 'No items in custody in this area yet.');

  if (strong.length) {
    const best = strong[0];
    await db.update(schema.lossReports).set({ status: 'PROOF', matchedItemId: best.it.id, proofStatus: r.proofStatus === 'LOCKED' ? 'LOCKED' : 'PENDING', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
    await log(r.id, 'DECISION', `Strong match (${best.total.toFixed(2)}): reveal nothing, start Prove it`, 'The item stays hidden. To claim it, describe its sealed details. A person still completes the handover.');
  } else {
    await db.update(schema.lossReports).set({ status: 'WATCH', updatedAt: Date.now() }).where(eq(schema.lossReports.id, r.id));
    const next = level === 'LOCAL' ? 'day 3 (region)' : level === 'REGION' ? 'day 7 (all of Morocco)' : 'new items only';
    await log(r.id, 'DECISION', weak.length ? `Weak match${weak.length > 1 ? 'es' : ''} kept on Watch` : 'No strong match yet: Watch mode on', `New items are evaluated automatically. Next widening: ${next}.`);
  }
}

/** Watch mode: every new item is evaluated against open reports. */
export async function evaluateNewItem(item: Item) {
  const open = await db.select({ id: schema.lossReports.id }).from(schema.lossReports).where(inArray(schema.lossReports.status, ['ACTIVE', 'WATCH', 'PROOF']));
  for (const r of open) await runMatching(r.id, `Watch mode: new item ${item.code} logged`);
}

export const itemText = (i: { category: string; colour: string | null; brand: string | null; visibleMarks: string[]; description: string }) => [CATEGORY_LABEL[i.category as Category] || i.category, i.colour, i.brand, i.visibleMarks.join(', '), i.description].filter(Boolean).join('. ');
export const reportText = (r: { category: string | null; colour: string | null; brand: string | null; distinctiveMarks: string[]; translationEn: string | null; inputText: string | null }) => [r.category ? CATEGORY_LABEL[r.category as Category] : '', r.colour, r.brand, r.distinctiveMarks.join(', '), r.translationEn || r.inputText].filter(Boolean).join('. ');
