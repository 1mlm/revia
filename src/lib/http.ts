import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { recordRequest } from './metrics';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/** Wrap a route handler: turns thrown HttpErrors / validation errors into clean JSON responses. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const t0 = performance.now();
    const req = args[0] instanceof Request ? args[0] : null;
    let res: Response, code: string | undefined;
    try { res = await fn(...args); }
    catch (e) {
      if (e instanceof HttpError) { code = e.code; res = json({ error: e.message, code: e.code }, e.status); }
      else if (e instanceof ZodError) res = json({ error: 'Invalid input', issues: e.issues.map(i => `${i.path.join('.')}: ${i.message}`) }, 400);
      else { console.error('[revia] unhandled', e); res = json({ error: 'Something went wrong on our side.' }, 500); }
    }
    if (req) recordRequest(req.method, new URL(req.url).pathname, res.status, performance.now() - t0, code);
    return res;
  };
}
