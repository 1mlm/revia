import { z } from 'zod';
import { db, schema } from '@/db';
import { route, json, HttpError } from '@/lib/http';
import { pipelineAllowed } from '@/lib/pipeline-auth';

const Body = z.object({
  batchId: z.string().min(4).max(80), evalName: z.string().min(2).max(120), model: z.string().max(80).default(''), commit: z.string().max(40).default(''),
  runs: z.array(z.object({ run: z.number().int().min(1), passed: z.boolean(), detail: z.string().max(1000).default('') })).min(1).max(20)
});
/** The eval workflow posts its 5 runs here. Protected by a GitHub Actions OIDC token from this repository (or METRICS_TOKEN). */
export const POST = route(async (req: Request) => {
  if (!(await pipelineAllowed(req))) throw new HttpError(401, 'Unauthorized');
  const b = Body.parse(await req.json());
  const at = Date.now();
  await db.insert(schema.evalRuns).values(b.runs.map(r => ({ batchId: b.batchId, evalName: b.evalName, model: b.model, commit: b.commit, run: r.run, passed: r.passed, detail: r.detail, at })));
  return json({ ok: true, stored: b.runs.length }, 201);
});
