import { route, json } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, reportView } from '@/lib/access';

/** Role-aware view: claimants never receive item ids, points, photos or sealed details before proof. */
export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  return json(await reportView(u, await getReport((await params).id)));
});
