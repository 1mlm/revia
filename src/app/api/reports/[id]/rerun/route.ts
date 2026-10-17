import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, isOperator } from '@/lib/access';
import { runMatching } from '@/lib/matching';
export const POST = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.ownerId !== u.id && !(await isOperator(u, r))) throw new HttpError(403, 'Not allowed.');
  await runMatching(r.id, 'manual re-run');
  return json({ ok: true });
});
