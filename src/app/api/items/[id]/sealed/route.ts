import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getItem } from '@/lib/access';

/** Sealed details: intake staff of the custody point and admins only. */
async function guard(id: string) {
  const u = await requireUser(['STAFF', 'ADMIN']);
  const item = await getItem(id);
  if (u.role === 'STAFF' && u.pointId !== item.pointId) throw new HttpError(403, 'Only staff of the custody point can see sealed details.');
  return { u, item };
}
export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { item } = await guard((await params).id);
  const rows = await db.select().from(schema.sealedDetails).where(eq(schema.sealedDetails.itemId, item.id)).orderBy(asc(schema.sealedDetails.idx));
  return json({ details: rows.map(r => ({ idx: r.idx, text: r.text, updatedAt: r.updatedAt })) });
});
export const PUT = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { u, item } = await guard((await params).id);
  if (item.isDocument) throw new HttpError(400, 'Documents have no sealed details; they go to the authorities.');
  if (item.reservedReportId) throw new HttpError(409, 'This item is already verified for a claimant; sealed details are frozen.');
  const b = z.object({ details: z.array(z.string().trim().min(6).max(200)).length(2) }).parse(await req.json());
  await db.delete(schema.sealedDetails).where(eq(schema.sealedDetails.itemId, item.id));
  for (const [i, t] of b.details.entries()) await db.insert(schema.sealedDetails).values({ itemId: item.id, idx: i, text: t, editedBy: u.id });
  return json({ ok: true });
});
