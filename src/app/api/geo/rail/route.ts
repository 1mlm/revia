import { route, json, HttpError } from '@/lib/http';
import { railRoute } from '@/lib/geo';
export const GET = route(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const r = await railRoute(q.get('from') || '', q.get('to') || '');
  if (!r) throw new HttpError(404, 'No rail connection between these stations.');
  return json(r);
});
