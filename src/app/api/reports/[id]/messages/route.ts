import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { requireUser, mask, type User } from '@/lib/auth';
import { getReport, getItem, isFinderSide } from '@/lib/access';
import { moderate } from '@/lib/moderation';
import { consumeAi } from '@/lib/limits';

async function chatAccess(u: User, id: string) {
  const r = await getReport(id);
  if (r.proofStatus !== 'PASSED' || !r.matchedItemId) throw new HttpError(403, 'Chat opens only after ownership is verified.');
  const item = await getItem(r.matchedItemId);
  const side = r.ownerId === u.id ? 'OWNER' : isFinderSide(u, item) ? 'FINDER' : null;
  if (!side) throw new HttpError(403, 'Not part of this conversation.');
  return { r, item, side };
}
const handles = (r: { id: string; ownerId: string }, item: { id: string; pointId: string; finderId: string }, side: string, senderRole?: string) =>
  side === 'OWNER' ? mask('Owner', r.id, r.ownerId) : senderRole === 'STAFF' ? mask('Point Staff', r.id, item.pointId) : mask('Finder', r.id, item.finderId);

export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { r, item, side } = await chatAccess(u, (await params).id);
  const rows = await db.select({ m: schema.messages, role: schema.users.role }).from(schema.messages).innerJoin(schema.users, eq(schema.messages.senderId, schema.users.id)).where(eq(schema.messages.reportId, r.id)).orderBy(asc(schema.messages.id));
  return json({
    me: handles(r, item, side, u.role), side, open: !['RETURNED', 'CLOSED'].includes(r.status),
    messages: rows.filter(x => !x.m.blocked || x.m.senderId === u.id).map(x => ({ id: x.m.id, from: handles(r, item, x.m.side, x.role), mine: x.m.senderId === u.id, text: x.m.text, blocked: x.m.blocked, reason: x.m.reason, at: x.m.createdAt }))
  });
});

/** Every message is moderated on the server before it is saved for the other side. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { r, item, side } = await chatAccess(u, (await params).id);
  if (['RETURNED', 'CLOSED'].includes(r.status)) throw new HttpError(409, 'This chat is closed: the item was returned.');
  const { text } = z.object({ text: z.string().trim().min(1).max(1000) }).parse(await req.json());
  const sealed = (await db.select().from(schema.sealedDetails).where(eq(schema.sealedDetails.itemId, item.id))).map(s => s.text);
  const mod = await moderate(text, sealed, await consumeAi(u, { soft: true }));
  // blocked messages are kept for audit and shown only to their sender, without the blocked content reaching the other side
  await db.insert(schema.messages).values({ reportId: r.id, senderId: u.id, side, text, blocked: !mod.allowed, reason: mod.allowed ? null : mod.reason });
  if (!mod.allowed) return json({ ok: false, blocked: true, reason: mod.reason, layer: mod.layer }, 422);
  return json({ ok: true, layer: mod.layer });
});
