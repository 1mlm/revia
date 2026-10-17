import 'server-only';
import { cookies } from 'next/headers';
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { HttpError } from './http';

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, k: number) => Promise<Buffer>;
const COOKIE = 'revia_session';
const TTL = 30 * 24 * 3600e3;
/** MEMBER = anyone who loses or finds things (one account does both). STAFF = REVIA Point intake desk. VENUE = partner venue manager. */
export type Role = 'MEMBER' | 'STAFF' | 'VENUE' | 'ADMIN';
export type User = typeof schema.users.$inferSelect;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16); const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, s, k] = stored.split('$'); if (!s || !k) return false;
  const key = await scrypt(pw, Buffer.from(s, 'hex'), 64);
  return timingSafeEqual(key, Buffer.from(k, 'hex'));
}
const sha = (t: string) => createHash('sha256').update(t + (process.env.SESSION_SECRET || '')).digest('hex');

export async function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await db.insert(schema.sessions).values({ id: sha(token), userId, expiresAt: Date.now() + TTL });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== '1', path: '/', maxAge: TTL / 1000 });
}
export async function destroySession() {
  const c = await cookies(); const t = c.get(COOKIE)?.value;
  if (t) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha(t)));
  c.delete(COOKIE);
}
export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value; if (!t) return null;
  const s = await db.query.sessions.findFirst({ where: eq(schema.sessions.id, sha(t)) });
  if (!s || s.expiresAt < Date.now()) return null;
  return (await db.query.users.findFirst({ where: eq(schema.users.id, s.userId) })) ?? null;
}
export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, 'Please sign in.');
  if (roles && !roles.includes(u.role as Role)) throw new HttpError(403, 'Your role cannot do this.');
  return u;
}
export const newId = () => randomUUID();
/** Public, non-identifying handle shown in chats: "Owner #7F3A" */
export const mask = (prefix: string, ...parts: string[]) => `${prefix} #${createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 4).toUpperCase()}`;
export const publicUser = (u: User) => ({ id: u.id, username: u.username, name: u.name, role: u.role, pointId: u.pointId, venueName: u.venueName, homeCityId: u.homeCityId, karma: u.karma, flagged: u.flagged });
