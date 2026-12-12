import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { invalidateReference } from '@/lib/geo';

const mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);
/** Admin: approve / deactivate a point and edit its hours. Venue managers: edit hours of their own points. */
export const PATCH = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser(['ADMIN', 'VENUE']);
  const { id } = await params;
  const p = await db.query.points.findFirst({ where: eq(schema.points.id, id) });
  if (!p) throw new HttpError(404, 'Point not found.');
  if (u.role === 'VENUE' && p.venueName !== u.venueName) throw new HttpError(403, 'Not your venue.');
  const b = z.object({ active: z.boolean().optional(), is247: z.boolean().optional(), open: z.string().regex(/^\d{2}:\d{2}$/).optional(), close: z.string().regex(/^\d{2}:\d{2}$/).optional() }).parse(await req.json());
  if (b.active !== undefined && u.role !== 'ADMIN') throw new HttpError(403, 'Only admins approve points.');
  await db.update(schema.points).set({
    ...(b.active !== undefined ? { active: b.active } : {}), ...(b.is247 !== undefined ? { is247: b.is247 } : {}),
    ...(b.open ? { openMin: mins(b.open) } : {}), ...(b.close ? { closeMin: mins(b.close) } : {})
  }).where(eq(schema.points.id, id));
  invalidateReference();
  return json({ ok: true });
});
