import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Runs the real setup script on a throwaway database, then lets the real matching agent look at the seeded reports.
const url = `file:${path.join(mkdtempSync(path.join(tmpdir(), 'revia-demo-')), 'demo.db')}`;
const env = { ...process.env, DATABASE_URL: url, DEMO_MODE: '1', STORAGE_DRIVER: 'db', CI: '1' };
const setup = () => execFileSync('node', ['scripts/ensure-db.mjs'], { env, encoding: 'utf8' });

describe('demo seed', () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
    process.env.GEMINI_API_KEY = ''; process.env.OPENAI_API_KEY = '';
  });

  it('loads once, and a second run adds nothing', () => {
    expect(setup()).toContain('4 accounts, 14 items, 9 reports');
    expect(setup()).toContain('demo data already present');
  }, 60_000);

  it('lets each demo account sign in with its username as the password', async () => {
    const { db } = await import('@/db');
    const { verifyPassword } = await import('@/lib/auth');
    const users = await db.query.users.findMany();
    expect(users).toHaveLength(4);
    for (const u of users) expect(await verifyPassword(u.username, u.passHash)).toBe(true);
  });

  it('seeds reports the matching agent agrees with', async () => {
    const { db, schema } = await import('@/db');
    const { runMatching } = await import('@/lib/matching');
    const snapshot = async () => ({
      reports: (await db.select().from(schema.lossReports)).map(r => `${r.code} ${r.status}`).sort(),
      matches: (await db.select().from(schema.matches)).map(m => `${m.reportId} ${m.itemId} ${m.total} ${m.decision}`)
    });
    const before = await snapshot();
    for (const r of await db.select().from(schema.lossReports)) await runMatching(r.id, 'seed check');
    const after = await snapshot();
    expect(after.reports).toEqual(before.reports);
    expect(after.matches).toEqual(expect.arrayContaining(before.matches));
  }, 60_000);
});
