import { z } from 'zod';
import { timingSafeEqual } from 'node:crypto';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';

const Body = z.object({
  batchId: z.string().min(4).max(80), evalName: z.string().min(2).max(120), model: z.string().max(80).default(''), commit: z.string().max(40).default(''),
  runs: z.array(z.object({ run: z.number().int().min(1), passed: z.boolean(), detail: z.string().max(1000).default('') })).min(1).max(20)
});
/** The eval workflow posts its 5 runs here. Protected by METRICS_TOKEN (a pipeline secret). */
export const POST = route(async (req: Request) => {
  const token = process.env.METRICS_TOKEN || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token || got.length !== token.length || !timingSafeEqual(Buffer.from(got), Buffer.from(token))) throw new HttpError(401, 'Unauthorized');
  const b = Body.parse(await req.json());
  const at = Date.now();
  await db.insert(schema.evalRuns).values(b.runs.map(r => ({ batchId: b.batchId, evalName: b.evalName, model: b.model, commit: b.commit, run: r.run, passed: r.passed, detail: r.detail, at })));
  return json({ ok: true, stored: b.runs.length }, 201);
});
