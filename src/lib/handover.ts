import 'server-only';
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { HttpError } from './http';

/**
 * Escrow state machine (modelled for a payment institution licensed by Bank Al-Maghrib, Law 103-12):
 * UNPAID → ESCROW_HELD → RELEASED_ON_SCAN | AUTO_RELEASED_48H | DISPUTED (→ RELEASED_ON_SCAN | REFUNDED)
 * REVIA never holds funds: the PaymentProvider is the licensed partner's API. The sandbox provider below only
 * records state so the full flow can run before a partner contract exists. No real money moves.
 */
export type EscrowState = 'UNPAID' | 'ESCROW_HELD' | 'RELEASED_ON_SCAN' | 'AUTO_RELEASED_48H' | 'DISPUTED' | 'REFUNDED';
const ALLOWED: Record<EscrowState, EscrowState[]> = {
  UNPAID: ['ESCROW_HELD'], ESCROW_HELD: ['RELEASED_ON_SCAN', 'AUTO_RELEASED_48H', 'DISPUTED', 'REFUNDED'],
  DISPUTED: ['RELEASED_ON_SCAN', 'REFUNDED'], RELEASED_ON_SCAN: [], AUTO_RELEASED_48H: [], REFUNDED: []
};
export interface PaymentProvider { name: string; authorize(amountMad: number, ref: string): Promise<{ paymentRef: string }>; release(paymentRef: string): Promise<void>; refund(paymentRef: string): Promise<void> }
export const paymentProvider: PaymentProvider = {
  name: process.env.PAYMENT_PROVIDER_NAME || 'Sandbox escrow (no real money · connect a licensed payment institution)',
  async authorize(_amount, ref) { return { paymentRef: `SBX-${ref.slice(0, 8)}-${Date.now().toString(36)}` }; },
  async release() { /* partner API call goes here */ },
  async refund() { /* partner API call goes here */ }
};

export async function transition(h: typeof schema.handovers.$inferSelect, to: EscrowState, note: string, extra: Partial<typeof schema.handovers.$inferInsert> = {}) {
  const from = h.escrowState as EscrowState;
  if (!ALLOWED[from].includes(to)) throw new HttpError(409, `Escrow cannot go from ${from} to ${to}.`);
  await db.update(schema.handovers).set({ escrowState: to, updatedAt: Date.now(), ...extra }).where(eq(schema.handovers.id, h.id));
  await db.insert(schema.escrowEvents).values({ handoverId: h.id, from, to, note });
}

/** cryptographically random 6-digit one-time code, unique among live handovers */
export async function newCode() {
  for (let i = 0; i < 20; i++) {
    const c = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const clash = await db.query.handovers.findFirst({ where: and(eq(schema.handovers.code, c), inArray(schema.handovers.escrowState, ['ESCROW_HELD', 'DISPUTED'])) });
    if (!clash) return c;
  }
  throw new HttpError(500, 'Could not generate a code.');
}
/**
 * Payment rule: an owner can prove ownership as soon as an item matches, but cannot pay into escrow
 * for a pickup, proxy, transfer or courier until the desk has checked the item in. A Safe Spot meetup
 * is the exception: the finder brings the item, and the money is only released when the code is scanned there.
 */
export const canPayNow = (mode: string, itemStatus: string) => mode === 'SAFE_SPOT' || itemStatus !== 'AWAITING_DROPOFF';

export const codeEquals = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function addKarma(userId: string | null | undefined, delta: number, reason: string) {
  if (!userId) return;
  await db.update(schema.users).set({ karma: sql`${schema.users.karma} + ${delta}` }).where(eq(schema.users.id, userId));
  await db.insert(schema.karmaEvents).values({ userId, delta, reason });
}

/** Final release: payouts, Karma, item returned, report closed (which closes the chat). */
export async function release(h: typeof schema.handovers.$inferSelect, to: 'RELEASED_ON_SCAN' | 'AUTO_RELEASED_48H', reason: string, verifierId?: string) {
  if (h.paymentRef) await paymentProvider.release(h.paymentRef);
  await transition(h, to, reason, { releasedAt: Date.now(), releaseReason: reason, verifiedBy: verifierId ?? null, code: null });
  const item = await db.query.foundItems.findFirst({ where: eq(schema.foundItems.id, h.itemId) });
  const report = await db.query.lossReports.findFirst({ where: eq(schema.lossReports.id, h.reportId) });
  const pay: { party: string; partyRef: string | null; amountMad: number }[] = [];
  if (h.splitFinder + h.tipMad > 0) pay.push({ party: 'FINDER', partyRef: item?.finderId ?? null, amountMad: h.splitFinder + h.tipMad });
  if (h.splitPoint > 0) pay.push({ party: 'POINT', partyRef: item?.pointId ?? null, amountMad: h.splitPoint });
  if (h.splitRevia > 0) pay.push({ party: 'REVIA', partyRef: null, amountMad: h.splitRevia });
  for (const p of pay) await db.insert(schema.payouts).values({ handoverId: h.id, ...p });
  await db.update(schema.foundItems).set({ status: 'RETURNED' }).where(eq(schema.foundItems.id, h.itemId));
  await db.update(schema.lossReports).set({ status: 'RETURNED', updatedAt: Date.now() }).where(eq(schema.lossReports.id, h.reportId));
  await db.delete(schema.liveLocations).where(eq(schema.liveLocations.handoverId, h.id));
  if (!report?.isStolen) await addKarma(item?.finderId, 20, `Returned ${item?.code}`);
  if (verifierId && verifierId !== item?.finderId) await addKarma(verifierId, 5, `Verified handover ${item?.code}`);
  await addKarma(report?.ownerId, 5, `Completed return ${item?.code}`);
  await db.insert(schema.agentLogs).values({ reportId: h.reportId, kind: 'DECISION', title: 'Handover verified by a person: escrow released', detail: reason });
}

/** 48h after a courier delivery with no dispute → automatic release (evaluated lazily on reads). */
export async function autoReleaseDue() {
  const due = await db.select().from(schema.handovers).where(and(eq(schema.handovers.escrowState, 'ESCROW_HELD'), lte(schema.handovers.deliveredAt, Date.now() - 48 * 3600e3)));
  for (const h of due) if (h.deliveredAt) await release(h, 'AUTO_RELEASED_48H', 'Automatic release 48 h after delivery, no problem reported');
  return due.length;
}
export const newHandoverId = () => randomUUID();
