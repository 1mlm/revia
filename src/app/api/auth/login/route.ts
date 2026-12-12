import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { createSession, verifyPassword, publicUser } from '@/lib/auth';

const fails = new Map<string, { n: number; until: number }>();
export const POST = route(async (req: Request) => {
  const b = z.object({ username: z.string().trim().toLowerCase(), password: z.string() }).parse(await req.json());
  const f = fails.get(b.username);
  if (f && f.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
  const u = await db.query.users.findFirst({ where: eq(schema.users.username, b.username) });
  if (!u || !(await verifyPassword(b.password, u.passHash))) {
    const n = (f?.n || 0) + 1; fails.set(b.username, { n, until: n >= 5 ? Date.now() + 5 * 60e3 : 0 });
    throw new HttpError(401, 'Wrong username or password.');
  }
  fails.delete(b.username);
  await createSession(u.id);
  return json({ user: publicUser(u) });
});
