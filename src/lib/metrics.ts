import 'server-only';
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { db, schema } from '@/db';

/** Replace ids in a path so metrics group by route, not by record: /api/reports/abc-123/proof -> /api/reports/:id/proof */
export const normalizePath = (p: string) => p.split('/').map(seg => (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(seg) || /^\d+$/.test(seg) || /^[A-Za-z0-9_-]{20,}$/.test(seg) ? ':id' : seg)).join('/');

/** Error codes that mean "AI unavailable on purpose" (no key, free-tier busy, daily cap). They are not app errors. */
export const KPI_EXCLUDED_CODES = ['AI_NOT_CONFIGURED', 'AI_BUSY', 'AI_LIMIT'];
export const isKpiExcluded = (code?: string | null) => !!code && KPI_EXCLUDED_CODES.includes(code);

/** Fire-and-forget: a failed metric write must never break a user request. */
export function recordRequest(method: string, path: string, status: number, ms: number, code?: string | null) {
  if (path.startsWith('/api/metrics') || path === '/api/health') return; // don't measure the board itself
  db.insert(schema.requestMetrics).values({ at: Date.now(), method, path: normalizePath(path), status, ms: Math.round(ms), excluded: isKpiExcluded(code) }).catch(() => {});
}

export const KPI = {
  errorRate: { worryAbove: 0.02, windowH: 24 },
  evalPass: { worryBelow: 0.8 }
};

export async function kpis() {
  const since = Date.now() - KPI.errorRate.windowH * 3600e3;
  const [agg] = await db.select({ total: sql<number>`count(*)`, errors: sql<number>`sum(case when ${schema.requestMetrics.status} >= 500 and ${schema.requestMetrics.excluded} = 0 then 1 else 0 end)`, p95: sql<number>`0` })
    .from(schema.requestMetrics).where(gte(schema.requestMetrics.at, since));
  const hourly = await db.select({ h: sql<number>`(${schema.requestMetrics.at} / 3600000)`, total: sql<number>`count(*)`, errors: sql<number>`sum(case when ${schema.requestMetrics.status} >= 500 and ${schema.requestMetrics.excluded} = 0 then 1 else 0 end)` })
    .from(schema.requestMetrics).where(gte(schema.requestMetrics.at, since)).groupBy(sql`1`).orderBy(sql`1`);
  const latest = await db.select().from(schema.evalRuns).orderBy(desc(schema.evalRuns.at)).limit(1);
  let evalBatch: { evalName: string; passed: number; total: number; at: number; model: string; commit: string; runs: { run: number; passed: boolean; detail: string }[] } | null = null;
  if (latest[0]) {
    const runs = await db.select().from(schema.evalRuns).where(eq(schema.evalRuns.batchId, latest[0].batchId)).orderBy(schema.evalRuns.run);
    evalBatch = { evalName: latest[0].evalName, passed: runs.filter(r => r.passed).length, total: runs.length, at: latest[0].at, model: latest[0].model, commit: latest[0].commit, runs: runs.map(r => ({ run: r.run, passed: r.passed, detail: r.detail })) };
  }
  const history = await db.select({ batchId: schema.evalRuns.batchId, at: sql<number>`max(${schema.evalRuns.at})`, passed: sql<number>`sum(${schema.evalRuns.passed})`, total: sql<number>`count(*)` })
    .from(schema.evalRuns).groupBy(schema.evalRuns.batchId).orderBy(desc(sql`2`)).limit(10);
  const total = Number(agg?.total || 0), errors = Number(agg?.errors || 0);
  return {
    errorRate: { total, errors, rate: total ? errors / total : null, windowH: KPI.errorRate.windowH, worryAbove: KPI.errorRate.worryAbove, hourly: hourly.map(h => ({ hour: Number(h.h) * 3600000, total: Number(h.total), errors: Number(h.errors) })) },
    evalPass: { latest: evalBatch, worryBelow: KPI.evalPass.worryBelow, history: history.reverse().map(h => ({ at: Number(h.at), passed: Number(h.passed), total: Number(h.total) })) }
  };
}

export async function pruneMetrics(days = 30) {
  await db.delete(schema.requestMetrics).where(lt(schema.requestMetrics.at, Date.now() - days * 86400e3));
}
void and;
