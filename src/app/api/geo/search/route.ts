import { route, json } from '@/lib/http';
import { reference, normPlace } from '@/lib/geo';

/** Place search: seeded cities / stations / points first, then OpenStreetMap Nominatim (Morocco only), proxied server-side. */
const cache = new Map<string, { at: number; data: unknown[] }>();
let last = 0;
export const GET = route(async (req: Request) => {
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80);
  if (q.length < 2) return json({ results: [] });
  const n = normPlace(q);
  const { cities, stations, points } = await reference();
  const local = [
    ...points.filter(p => p.active && normPlace(p.name).includes(n)).map(p => ({ kind: 'point', id: p.id, name: p.name, lat: p.lat, lon: p.lon })),
    ...stations.filter(s => normPlace(s.name).includes(n)).map(s => ({ kind: 'station', id: s.id, name: `Gare ${s.name}`, lat: s.lat, lon: s.lon, cityId: s.cityId })),
    ...cities.filter(c => normPlace(c.name).includes(n)).map(c => ({ kind: 'city', id: c.id, name: c.name, lat: c.lat, lon: c.lon }))
  ].slice(0, 8);
  let osm: unknown[] = [];
  const hit = cache.get(n);
  if (hit && Date.now() - hit.at < 3600e3) osm = hit.data;
  else if (Date.now() - last > 1000) { // Nominatim policy: max 1 request / second, identify the app
    last = Date.now();
    try {
      const base = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
      const r = await fetch(`${base}/search?format=jsonv2&countrycodes=ma&limit=6&accept-language=fr,en&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': `REVIA/1.0 (${process.env.CONTACT_EMAIL || 'contact'})` } });
      if (r.ok) {
        const j = await r.json() as { display_name: string; lat: string; lon: string; type: string }[];
        osm = j.map(x => ({ kind: 'osm', id: `${x.lat},${x.lon}`, name: x.display_name.split(',').slice(0, 3).join(','), lat: +x.lat, lon: +x.lon }));
        cache.set(n, { at: Date.now(), data: osm });
      }
    } catch { /* offline: local results only */ }
  }
  return json({ results: [...local, ...osm].slice(0, 12) });
});
