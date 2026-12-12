import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { createSession, publicUser } from '@/lib/auth';
import accounts from '../../../../../data/demo/accounts.json';

/** One-tap sign-in for the seeded demo accounts. Exists only on a demo deployment (DEMO_MODE=1). */
export const POST = route(async (req: Request) => {
  if (process.env.DEMO_MODE !== '1') throw new HttpError(404, 'Not found.');
  const { username } = z.object({ username: z.string() }).parse(await req.json());
  if (!accounts.some(a => a.username === username)) throw new HttpError(404, 'Not a demo account.');
  const u = await db.query.users.findFirst({ where: eq(schema.users.username, username) });
  if (!u) throw new HttpError(404, 'The demo data has not been loaded yet.');
  await createSession(u.id);
  return json({ user: publicUser(u) });
});
