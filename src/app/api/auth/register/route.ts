import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { createSession, hashPassword, newId, publicUser } from '@/lib/auth';
import { reference } from '@/lib/geo';

const Body = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/, '3–32 letters, digits, dot, dash or underscore'),
  name: z.string().trim().min(2).max(60),
  password: z.string().min(8, 'At least 8 characters').max(200),
  role: z.enum(['MEMBER', 'STAFF', 'VENUE', 'ADMIN']).default('MEMBER'),
  inviteCode: z.string().trim().optional(),
  pointId: z.string().optional(),
  venueName: z.string().trim().max(80).optional(),
  homeCityId: z.string().optional()
});

export const POST = route(async (req: Request) => {
  const b = Body.parse(await req.json());
  const ref = await reference();
  if (b.homeCityId && !ref.cities.some(c => c.id === b.homeCityId)) throw new HttpError(400, 'Unknown city.');
  if (b.role === 'STAFF' || b.role === 'VENUE') {
    if (!process.env.STAFF_INVITE_CODE || b.inviteCode !== process.env.STAFF_INVITE_CODE) throw new HttpError(403, 'Staff and venue accounts need the staff invite code from a REVIA admin.');
  }
  if (b.role === 'ADMIN' && (!process.env.ADMIN_INVITE_CODE || b.inviteCode !== process.env.ADMIN_INVITE_CODE)) throw new HttpError(403, 'Admin accounts need the admin invite code.');
  if (b.role === 'STAFF' && !ref.points.some(p => p.id === b.pointId)) throw new HttpError(400, 'Choose the REVIA Point you work at.');
  if (b.role === 'VENUE' && !b.venueName) throw new HttpError(400, 'Enter the venue / organisation you manage.');
  if (await db.query.users.findFirst({ where: eq(schema.users.username, b.username) })) throw new HttpError(409, 'That username is taken.');
  const id = newId();
  await db.insert(schema.users).values({
    id, username: b.username, name: b.name, passHash: await hashPassword(b.password), role: b.role,
    pointId: b.role === 'STAFF' ? b.pointId : null, venueName: b.role === 'VENUE' ? b.venueName : b.role === 'STAFF' ? ref.points.find(p => p.id === b.pointId)?.venueName ?? null : null,
    homeCityId: b.homeCityId || null
  });
  await createSession(id);
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  return json({ user: publicUser(u!) }, 201);
});
