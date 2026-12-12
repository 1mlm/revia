// Creates .env on first run, applies migrations and seeds real Moroccan geography (plus demo data when DEMO_MODE=1).
// Safe to run repeatedly: runs automatically before `npm run dev` and `npm start`.
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDemo } from './seed-demo.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

// 1) .env bootstrap
if (!process.env.VERCEL && !process.env.CI && !existsSync('.env') && !existsSync('.env.local')) {
  copyFileSync('.env.example', '.env');
  const s = readFileSync('.env', 'utf8')
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${randomBytes(32).toString('hex')}`)
    .replace(/^STAFF_INVITE_CODE=.*$/m, `STAFF_INVITE_CODE=staff-${randomBytes(3).toString('hex')}`)
    .replace(/^ADMIN_INVITE_CODE=.*$/m, `ADMIN_INVITE_CODE=admin-${randomBytes(3).toString('hex')}`);
  writeFileSync('.env', s);
  console.log('[revia] created .env with fresh secrets. Open it to add OPENAI_API_KEY or GEMINI_API_KEY.');
}
const envFile = existsSync('.env.local') ? '.env.local' : existsSync('.env') ? '.env' : null;
const env = Object.fromEntries((envFile ? readFileSync(envFile, 'utf8') : '')
  .split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || env.DATABASE_URL || 'file:./data/revia.db';
mkdirSync('data', { recursive: true });
mkdirSync(env.STORAGE_DIR || process.env.STORAGE_DIR || 'storage', { recursive: true });

// 2) migrations
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || env.DATABASE_AUTH_TOKEN || undefined });
await migrate(drizzle(client), { migrationsFolder: './drizzle' });

// 3) seed geography (idempotent upserts; never seeds items or reports)
const geo = JSON.parse(readFileSync('data/morocco.json', 'utf8'));
const km = (a, b) => { const r = (x) => x * Math.PI / 180; const d = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(d)); };
const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const stmts = [];
for (const [id, name, reg, lat, lon] of geo.cities) stmts.push({ sql: 'INSERT INTO cities (id,name,region,lat,lon) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, region=excluded.region, lat=excluded.lat, lon=excluded.lon', args: [id, name, geo.regions[reg], lat, lon] });
for (const [id, name, city, lat, lon] of geo.stations) stmts.push({ sql: 'INSERT INTO stations (id,name,city_id,lat,lon) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, city_id=excluded.city_id, lat=excluded.lat, lon=excluded.lon', args: [id, name, city, lat, lon] });
stmts.push({ sql: 'DELETE FROM rail_edges', args: [] });
const st = Object.fromEntries(geo.stations.map(s => [s[0], [s[3], s[4]]]));
for (const [a, b, line] of geo.rail) stmts.push({ sql: 'INSERT INTO rail_edges (a,b,line,km) VALUES (?,?,?,?)', args: [a, b, line, Math.round(km(st[a], st[b]) * 10) / 10] });
for (const p of geo.points) stmts.push({ sql: 'INSERT INTO points (id,name,type,city_id,station_id,lat,lon,open_min,close_min,is_247,venue_name,active,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?) ON CONFLICT(id) DO NOTHING', args: [p.id, p.name, p.type, p.city, p.station, p.lat, p.lon, toMin(p.open), toMin(p.close), p.is247 ? 1 : 0, p.venue, Date.now()] });
await client.batch(stmts, 'write');
// 4) demo accounts and data, only on a demo deployment
if ((process.env.DEMO_MODE || env.DEMO_MODE) === '1') {
  const demo = await seedDemo(client, { storageDriver: process.env.STORAGE_DRIVER || env.STORAGE_DRIVER || 'local', storageDir: process.env.STORAGE_DIR || env.STORAGE_DIR || 'storage' });
  console.log(`[revia] demo data: ${demo.reason}`);
}
const c = await client.execute('SELECT (SELECT count(*) FROM cities) c, (SELECT count(*) FROM stations) s, (SELECT count(*) FROM points) p, (SELECT count(*) FROM found_items) i, (SELECT count(*) FROM users) u');
const r = c.rows[0];
console.log(`[revia] database ready · ${r.c} cities · ${r.s} stations · ${r.p} REVIA Points · ${r.i} found items · ${r.u} users`);
client.close();
