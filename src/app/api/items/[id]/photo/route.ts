import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getItem } from '@/lib/access';
import { readPrivate } from '@/lib/storage';

/** Photos are private: the finder, staff of the custody point, admins, and the owner after Prove it passed. */
export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const item = await getItem((await params).id);
  let ok = u.role === 'ADMIN' || item.finderId === u.id || (u.role === 'STAFF' && u.pointId === item.pointId);
  if (!ok && item.reservedReportId) {
    const r = await db.query.lossReports.findFirst({ where: eq(schema.lossReports.id, item.reservedReportId) });
    ok = !!r && r.ownerId === u.id && r.proofStatus === 'PASSED';
  }
  if (!ok) throw new HttpError(403, 'Not allowed.');
  const buf = await readPrivate(item.imagePath);
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': item.imageMime, 'Cache-Control': 'private, no-store' } });
});
