import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getItem } from '@/lib/access';
import { evaluateNewItem } from '@/lib/matching';
import { addKarma } from '@/lib/handover';

/** Desk check-in: the finder handed the physical item over; custody starts at this point. */
export const POST = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser(['STAFF', 'ADMIN']);
  const item = await getItem((await params).id);
  if (u.role === 'STAFF' && u.pointId !== item.pointId) throw new HttpError(403, 'This item is expected at another point.');
  if (item.status !== 'AWAITING_DROPOFF') throw new HttpError(409, `Item is ${item.status.toLowerCase().replace('_', ' ')}.`);
  await db.update(schema.foundItems).set({ status: 'CUSTODY' }).where(eq(schema.foundItems.id, item.id));
  await addKarma(item.finderId, 5, `Dropped off ${item.code}`);
  await evaluateNewItem({ ...item, status: 'CUSTODY' });
  return json({ ok: true });
});
