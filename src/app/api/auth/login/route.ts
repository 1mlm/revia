import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { createSession, verifyPassword, publicUser } from '@/lib/auth';
import { assertNotBlocked, recordFailure, clearCounter } from '@/lib/limits';

// 5 wrong passwords for one username → blocked for 15 minutes. Stored in the database, so a restart does not reset it.
export const POST = route(async (req: Request) => {
  const b = z.object({ username: z.string().trim().toLowerCase(), password: z.string() }).parse(await req.json());
  const key = `login:${b.username}`;
  await assertNotBlocked(key, 5, 'Too many attempts. Try again in 15 minutes.');
  const u = await db.query.users.findFirst({ where: eq(schema.users.username, b.username) });
  if (!u || !(await verifyPassword(b.password, u.passHash))) {
    await recordFailure(key, 15 * 60e3);
    throw new HttpError(401, 'Wrong username or password.');
  }
  await clearCounter(key);
  await createSession(u.id);
  return json({ user: publicUser(u) });
});
