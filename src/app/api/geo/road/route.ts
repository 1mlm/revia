import { route, json, HttpError } from '@/lib/http';
import { roadRoute } from '@/lib/geo';
const pt = (s: string | null) => { const [lat, lon] = (s || '').split(',').map(Number); if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new HttpError(400, 'Use lat,lon'); return { lat, lon }; };
export const GET = route(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  return json(await roadRoute(pt(q.get('from')), pt(q.get('to')), q.get('profile') === 'foot' ? 'foot' : 'driving'));
});
