import { z } from 'zod';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, currentUser } from '@/lib/auth';
import { reference, publicPoint, invalidateReference, nearestCity } from '@/lib/geo';

/** Public: REVIA Points only (never found items). Optional ?lat&lon sorts by distance. */
export const GET = route(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get('lat')), lon = Number(q.get('lon'));
  const from = q.get('lat') && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined;
  const { points } = await reference();
  const u = await currentUser();
  const visible = points.filter(p => p.active || u?.role === 'ADMIN' || (u?.role === 'VENUE' && p.venueName === u.venueName));
  const out = visible.map(p => ({ ...publicPoint(p, from), active: p.active }));
  if (from) out.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  return json({ points: out });
});

const Body = z.object({
  name: z.string().trim().min(3).max(80), type: z.string().trim().min(3).max(60),
  lat: z.number().min(20).max(36.5), lon: z.number().min(-17.5).max(-0.9),
  cityId: z.string().optional(), stationId: z.string().nullable().optional(),
  is247: z.boolean().default(false), open: z.string().regex(/^\d{2}:\d{2}$/).default('08:00'), close: z.string().regex(/^\d{2}:\d{2}$/).default('20:00'),
  venueName: z.string().trim().max(80).optional()
});
const mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);

/** Admins add active points; venue managers propose points (inactive until an admin approves). */
export const POST = route(async (req: Request) => {
  const u = await requireUser(['ADMIN', 'VENUE']);
  const b = Body.parse(await req.json());
  const ref = await reference();
  const cityId = b.cityId && ref.cities.some(c => c.id === b.cityId) ? b.cityId : (await nearestCity(b))?.id;
  if (!cityId) throw new HttpError(400, 'Could not find the city for this location.');
  if (b.stationId && !ref.stations.some(s => s.id === b.stationId)) throw new HttpError(400, 'Unknown station.');
  const id = `pt-${Date.now().toString(36)}`;
  await db.insert(schema.points).values({
    id, name: b.name, type: b.type, cityId, stationId: b.stationId || null, lat: b.lat, lon: b.lon,
    is247: b.is247, openMin: b.is247 ? 0 : mins(b.open), closeMin: b.is247 ? 1440 : mins(b.close),
    venueName: u.role === 'VENUE' ? u.venueName : b.venueName || null, active: u.role === 'ADMIN'
  });
  invalidateReference();
  return json({ id, active: u.role === 'ADMIN' }, 201);
});
