import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { currentUser, publicUser, requireUser } from '@/lib/auth';
import { aiStatus } from '@/lib/ai';
import { reference } from '@/lib/geo';

export const GET = route(async () => {
  const u = await currentUser();
  const ai = aiStatus();
  return json({ user: u ? publicUser(u) : null, ai: { configured: ai.configured, provider: ai.configured ? ai.provider : null }, demo: process.env.DEMO_MODE === '1' });
});
/** update own profile (home city is used for "My city" reports and transfer quotes) */
export const PATCH = route(async (req: Request) => {
  const u = await requireUser();
  const b = z.object({ name: z.string().trim().min(2).max(60).optional(), homeCityId: z.string().nullable().optional() }).parse(await req.json());
  if (b.homeCityId && !(await reference()).cities.some(c => c.id === b.homeCityId)) throw new HttpError(400, 'Unknown city.');
  await db.update(schema.users).set({ ...(b.name ? { name: b.name } : {}), ...(b.homeCityId !== undefined ? { homeCityId: b.homeCityId } : {}) }).where(eq(schema.users.id, u.id));
  return json({ user: publicUser((await db.query.users.findFirst({ where: eq(schema.users.id, u.id) }))!) });
});
