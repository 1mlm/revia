import { route, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, isOperator } from '@/lib/access';
import { readPrivate } from '@/lib/storage';
export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (!r.audioPath) throw new HttpError(404, 'No voice note.');
  if (r.ownerId !== u.id && !(await isOperator(u, r))) throw new HttpError(403, 'Not allowed.');
  return new Response(new Uint8Array(await readPrivate(r.audioPath)), { headers: { 'Content-Type': r.audioMime || 'audio/webm', 'Cache-Control': 'private, no-store' } });
});
