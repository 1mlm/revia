import { route, json } from '@/lib/http';
import { kpis } from '@/lib/metrics';
/** Public: the two KPIs shown on /status. Aggregates only. */
export const GET = route(async () => json(await kpis()));
