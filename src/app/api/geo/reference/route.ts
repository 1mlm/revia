import { route, json } from '@/lib/http';
import { reference, publicPoint } from '@/lib/geo';
import { CATEGORIES, CATEGORY_LABEL, TIER_FEE, tierFor } from '@/lib/fees';

/** Public reference data: real Moroccan cities, ONCF stations, rail links and active REVIA Points. Never items. */
export const GET = route(async () => {
  const { cities, stations, edges, points } = await reference();
  const byId = new Map(stations.map(s => [s.id, s]));
  return json({
    tileUrl: process.env.MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    cities: cities.map(c => ({ id: c.id, name: c.name, region: c.region, lat: c.lat, lon: c.lon })),
    stations: stations.map(s => ({ id: s.id, name: s.name, cityId: s.cityId, lat: s.lat, lon: s.lon })),
    rail: edges.map(e => ({ line: e.line, km: Math.round(e.km), coords: [[byId.get(e.a)!.lat, byId.get(e.a)!.lon], [byId.get(e.b)!.lat, byId.get(e.b)!.lon]] })),
    points: points.filter(p => p.active).map(p => publicPoint(p)),
    categories: CATEGORIES.map(c => ({ id: c, label: CATEGORY_LABEL[c], fee: TIER_FEE[tierFor(c)] }))
  });
});
