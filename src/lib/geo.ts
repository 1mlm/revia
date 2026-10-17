import 'server-only';
import { db, schema } from '@/db';

export type LatLon = { lat: number; lon: number };
export const km = (a: LatLon, b: LatLon) => {
  const r = (x: number) => x * Math.PI / 180;
  const d = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(d));
};
/** distance from a point to a polyline (km, approximate, fine at city scale) */
export function kmToPolyline(p: LatLon, line: [number, number][]) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const kx = 111.32 * Math.cos(p.lat * Math.PI / 180), ky = 110.57;
    const ax = (a[1] - p.lon) * kx, ay = (a[0] - p.lat) * ky, bx = (b[1] - p.lon) * kx, by = (b[0] - p.lat) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  if (line.length === 1) best = km(p, { lat: line[0][0], lon: line[0][1] });
  return best;
}

export type Point = typeof schema.points.$inferSelect;
export type City = typeof schema.cities.$inferSelect;

/** minutes after midnight in Morocco right now */
export function localMinutes(at = Date.now()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: process.env.APP_TIMEZONE || 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(at));
  const h = +(f.find(x => x.type === 'hour')?.value || 0) % 24, m = +(f.find(x => x.type === 'minute')?.value || 0);
  return h * 60 + m;
}
export const isOpen = (p: Point, at = Date.now()) => p.is247 || (localMinutes(at) >= p.openMin && localMinutes(at) < p.closeMin);
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const hoursLabel = (p: Point) => p.is247 ? 'Open 24/7' : `${hm(p.openMin)}–${hm(p.closeMin)}`;

let cache: { at: number; cities: City[]; points: Point[]; stations: (typeof schema.stations.$inferSelect)[]; edges: (typeof schema.railEdges.$inferSelect)[] } | null = null;
export async function reference(force = false) {
  if (!cache || force || Date.now() - cache.at > 60e3) {
    const [cities, points, stations, edges] = await Promise.all([db.select().from(schema.cities), db.select().from(schema.points), db.select().from(schema.stations), db.select().from(schema.railEdges)]);
    cache = { at: Date.now(), cities, points, stations, edges };
  }
  return cache;
}
export const invalidateReference = () => { cache = null; };

export async function nearestPoints(at: LatLon, n = 5) {
  const { points } = await reference();
  return points.filter(p => p.active).map(p => ({ point: p, km: km(at, p), open: isOpen(p) })).sort((a, b) => a.km - b.km).slice(0, n);
}
export async function nearestCity(at: LatLon) {
  const { cities } = await reference();
  return cities.map(c => ({ c, d: km(at, c) })).sort((a, b) => a.d - b.d)[0]?.c;
}
export function publicPoint(p: Point, from?: LatLon) {
  return { id: p.id, name: p.name, type: p.type, cityId: p.cityId, stationId: p.stationId, lat: p.lat, lon: p.lon, hours: hoursLabel(p), openNow: isOpen(p), venueName: p.venueName, km: from ? Math.round(km(from, p) * 10) / 10 : undefined };
}

/* ---------- ONCF rail routing (Dijkstra on the seeded network) ---------- */
type St = { id: string; name: string; lat: number; lon: number };
type Edge = { a: string; b: string; line: string; km: number };
/** Pure shortest path on the rail graph. Al Boraq links are weighted 0.8 so the high-speed line is preferred. */
export function shortestRail(stations: St[], edges: Edge[], from: string, to: string) {
  const adj = new Map<string, { to: string; km: number; line: string }[]>();
  for (const e of edges) { (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)!).push({ to: e.b, km: e.km, line: e.line }); (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)!).push({ to: e.a, km: e.km, line: e.line }); }
  const dist = new Map<string, number>([[from, 0]]), prev = new Map<string, { s: string; line: string }>(), done = new Set<string>();
  while (true) {
    let u: string | null = null, best = Infinity;
    for (const [k, v] of dist) if (!done.has(k) && v < best) { best = v; u = k; }
    if (!u || u === to) break; done.add(u);
    for (const e of adj.get(u) ?? []) { const nd = best + e.km * (e.line === 'Al Boraq' ? 0.8 : 1); if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, { s: u, line: e.line }); } }
  }
  const byId = new Map(stations.map(s => [s.id, s]));
  if (!byId.has(from) || !byId.has(to) || (from !== to && !prev.has(to))) return null;
  const ids = [to]; const lines: string[] = [];
  for (let x = to; prev.has(x); x = prev.get(x)!.s) { ids.unshift(prev.get(x)!.s); lines.unshift(prev.get(x)!.line); }
  const stops = ids.map(i => byId.get(i)!);
  return { stops: stops.map(s => s.id), names: stops.map(s => s.name), geometry: stops.map(s => [s.lat, s.lon] as [number, number]), lines: [...new Set(lines)], km: Math.round(ids.slice(1).reduce((s, id, i) => s + km(byId.get(ids[i])!, byId.get(id)!), 0)) };
}
export async function railRoute(from: string, to: string) {
  const { stations, edges } = await reference();
  return shortestRail(stations, edges, from, to);
}

/* ---------- road routing via OSRM (free, no key) with a clear straight-line fallback ---------- */
export async function roadRoute(a: LatLon, b: LatLon, profile: 'driving' | 'foot' = 'driving') {
  const base = process.env.OSRM_URL || 'https://router.project-osrm.org';
  try {
    const r = await fetch(`${base}/route/v1/${profile}/${a.lon},${a.lat};${b.lon},${b.lat}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': `REVIA/1.0 (${process.env.CONTACT_EMAIL || 'contact'})` } });
    if (!r.ok) throw new Error('osrm ' + r.status);
    const j = await r.json() as { routes?: { geometry: { coordinates: [number, number][] }; distance: number }[] };
    const rt = j.routes?.[0]; if (!rt) throw new Error('no route');
    return { geometry: rt.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]), km: Math.round(rt.distance / 1000), source: 'osrm' as const };
  } catch {
    return { geometry: [[a.lat, a.lon], [b.lat, b.lon]] as [number, number][], km: Math.round(km(a, b)), source: 'straight-line' as const };
  }
}

/* ---------- place-name resolution (Darija / French / English spellings) ---------- */
const ALIASES: Record<string, string> = {
  tanja: 'tangier', tanger: 'tangier', tangiers: 'tangier', rbat: 'rabat', casa: 'casablanca', 'dar bida': 'casablanca', 'dar el beida': 'casablanca', 'ed-dar el-beida': 'casablanca',
  mrakech: 'marrakech', marrakesh: 'marrakech', mraksh: 'marrakech', fas: 'fes', fez: 'fes', meknas: 'meknes', knitra: 'kenitra', qnitra: 'kenitra', tetuan: 'tetouan', titwan: 'tetouan',
  agadir: 'agadir', jdida: 'el-jadida', 'el jadida': 'el-jadida', mohammadia: 'mohammedia', sla: 'sale', 'sale': 'sale', ifran: 'ifrane', wjda: 'oujda'
};
export const normPlace = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(gare( de)?|station|mahattat|ville de|city of|l-|el-)\s*/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Resolve a spoken / typed place to a seeded station and/or city. */
export async function resolvePlace(name?: string | null) {
  if (!name) return null;
  const { cities, stations } = await reference();
  const n = normPlace(name);
  if (!n) return null;
  const st = stations.find(s => normPlace(s.name) === n || normPlace(s.id.replace(/-/g, ' ')) === n) || stations.find(s => n.includes(normPlace(s.name)) && normPlace(s.name).includes(' '));
  if (st) return { stationId: st.id, cityId: st.cityId };
  const alias = Object.entries(ALIASES).find(([k]) => n === k || n.split(' ').includes(k))?.[1];
  const city = cities.find(c => c.id === alias) || cities.find(c => normPlace(c.name) === n || normPlace(c.id.replace(/-/g, ' ')) === n) || cities.find(c => n.split(' ').includes(normPlace(c.name)));
  if (!city) return null;
  const main = stations.filter(s => s.cityId === city.id);
  const pref = main.find(s => /ville|voyageurs/.test(s.id)) || main[0];
  return { stationId: pref?.id ?? null, cityId: city.id };
}
