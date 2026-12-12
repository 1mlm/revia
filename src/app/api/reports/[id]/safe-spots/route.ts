import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, getItem, isFinderSide } from '@/lib/access';
import { reference, km } from '@/lib/geo';

type Spot = { name: string; lat: number; lon: number; kind: string; km: number; source: 'osm' | 'revia' };
/** 2–3 real, public, staffed places near the midpoint between owner and finder (OpenStreetMap Overpass), with a REVIA fallback. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.proofStatus !== 'PASSED' || !r.matchedItemId) throw new HttpError(403, 'Not available.');
  const item = await getItem(r.matchedItemId);
  if (r.ownerId !== u.id && !isFinderSide(u, item)) throw new HttpError(403, 'Not part of this handover.');
  const ref = await reference();
  const owner = (await db.query.users.findFirst({ where: eq(schema.users.id, r.ownerId) }))!;
  const q = new URL(req.url).searchParams;
  const ownerCity = ref.cities.find(c => c.id === (owner.homeCityId || r.lostCityId || r.destCityId));
  const a = r.ownerId === u.id && q.get('lat') ? { lat: +q.get('lat')!, lon: +q.get('lon')! } : ownerCity ?? ref.points.find(p => p.id === item.pointId)!;
  const b = ref.points.find(p => p.id === item.pointId)!; // the finder's chosen drop-off point = where the finder is
  const mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
  const spots: Spot[] = [];
  try {
    const radius = Math.min(3000, Math.max(800, km(a, b) * 150));
    const ql = `[out:json][timeout:8];(node(around:${Math.round(radius)},${mid.lat},${mid.lon})["amenity"~"^(cafe|police|fuel|bank|townhall)$"]["name"];node(around:${Math.round(radius)},${mid.lat},${mid.lon})["shop"="mall"]["name"];node(around:${Math.round(radius)},${mid.lat},${mid.lon})["railway"="station"]["name"];);out 40;`;
    const res = await fetch(process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(ql), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': `REVIA/1.0 (${process.env.CONTACT_EMAIL || 'contact'})` }, signal: AbortSignal.timeout(9000) });
    if (res.ok) {
      const j = await res.json() as { elements: { lat: number; lon: number; tags: Record<string, string> }[] };
      const rank: Record<string, number> = { police: 0, station: 1, mall: 2, townhall: 3, cafe: 4, bank: 5, fuel: 6 };
      const kind = (t: Record<string, string>) => t.railway === 'station' ? 'station' : t.shop === 'mall' ? 'mall' : t.amenity;
      const sorted = j.elements.map(e => ({ name: e.tags.name, lat: e.lat, lon: e.lon, kind: kind(e.tags), km: Math.round(km(mid, e) * 10) / 10, source: 'osm' as const }))
        .sort((x, y) => ((rank[x.kind] ?? 9) - (rank[y.kind] ?? 9)) || x.km - y.km);
      for (const s of sorted) if (spots.length < 3 && !spots.some(o => o.kind === s.kind)) spots.push(s); // prefer variety
      for (const s of sorted) if (spots.length < 3 && !spots.includes(s)) spots.push(s);
    }
  } catch { /* offline or rate-limited: fall back below */ }
  if (spots.length < 2) {
    const near = [...ref.points.filter(p => p.active).map(p => ({ name: p.name, lat: p.lat, lon: p.lon, kind: 'REVIA Point' })), ...ref.stations.map(s => ({ name: `Gare ${s.name}`, lat: s.lat, lon: s.lon, kind: 'station' }))]
      .map(s => ({ ...s, km: Math.round(km(mid, s) * 10) / 10, source: 'revia' as const })).sort((x, y) => x.km - y.km);
    for (const s of near) if (spots.length < 3 && !spots.some(o => o.name === s.name)) spots.push(s);
  }
  return json({ midpoint: mid, spots, note: 'Meet in daylight, inside a staffed public place. The window lasts 30 minutes.' });
});
