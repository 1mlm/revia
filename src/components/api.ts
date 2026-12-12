'use client';
import type { Tone } from './ui';
export class ApiError extends Error { constructor(public status: number, message: string, public code?: string, public data?: unknown) { super(message); } }
/** fetch wrapper: JSON in/out, FormData passthrough, throws ApiError with the server's message */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const res = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'), credentials: 'same-origin',
    headers: opts.body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? (isForm ? (opts.body as FormData) : JSON.stringify(opts.body)) : undefined
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || data?.reason || `Request failed (${res.status})`, data?.code, data);
  return data as T;
}
export const fmtTime = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const mad = (n: number) => `${Math.round(n * 100) / 100} MAD`;
export const STATUS_LABEL: Record<string, string> = {
  NEEDS_INFO: 'Needs a few details', ACTIVE: 'Searching', WATCH: 'Watch mode', PROOF: 'Prove it', VERIFIED: 'Verified', HANDOVER: 'Handover',
  RETURNED: 'Returned', DOCUMENT_ROUTED: 'Routed to authorities', CLOSED: 'Closed',
  AWAITING_DROPOFF: 'Awaiting drop-off', CUSTODY: 'In custody', IN_TRANSIT: 'In transit', ROUTED_AUTHORITIES: 'Routed to authorities'
};
export const statusToTone = (s: string): Tone => ['RETURNED', 'VERIFIED', 'CUSTODY'].includes(s) ? 'teal' : ['PROOF', 'NEEDS_INFO', 'AWAITING_DROPOFF', 'HANDOVER', 'IN_TRANSIT'].includes(s) ? 'sand' : ['DOCUMENT_ROUTED', 'ROUTED_AUTHORITIES'].includes(s) ? 'blue' : 'gray';
