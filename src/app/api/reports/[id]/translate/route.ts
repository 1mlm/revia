import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { getReport, getItem, isFinderSide } from '@/lib/access';
import { translate } from '@/lib/ai';
import { consumeAi } from '@/lib/limits';

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const r = await getReport((await params).id);
  if (r.proofStatus !== 'PASSED' || !r.matchedItemId) throw new HttpError(403, 'Chat is not open.');
  if (r.ownerId !== u.id && !isFinderSide(u, await getItem(r.matchedItemId))) throw new HttpError(403, 'Not part of this conversation.');
  const b = z.object({ messageId: z.number().int(), target: z.enum(['darija', 'french', 'arabic', 'english']) }).parse(await req.json());
  const m = await db.query.messages.findFirst({ where: and(eq(schema.messages.id, b.messageId), eq(schema.messages.reportId, r.id)) });
  if (!m || (m.blocked && m.senderId !== u.id)) throw new HttpError(404, 'Message not found.');
  await consumeAi(u);
  return json({ translation: await translate(m.text, b.target) });
});
