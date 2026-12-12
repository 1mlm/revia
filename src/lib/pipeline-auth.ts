import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

/** GitHub Actions OIDC: the eval workflow proves who it is with a short-lived token GitHub signs, so no shared secret is stored in the repo settings. */
const GITHUB_ISSUER = 'https://token.actions.githubusercontent.com';
const jwks = createRemoteJWKSet(new URL(`${GITHUB_ISSUER}/.well-known/jwks`));
export const OIDC_AUDIENCE = 'revia-metrics';

export const sameSecret = (got: string, want: string) => !!want && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
export const bearer = (req: Request) => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

/** Accepts the METRICS_TOKEN secret, or a GitHub Actions OIDC token minted by a workflow of the allowed repository. */
export async function pipelineAllowed(req: Request) {
  const got = bearer(req);
  if (!got) return false;
  if (sameSecret(got, process.env.METRICS_TOKEN || '')) return true;
  try {
    const { payload } = await jwtVerify(got, jwks, { issuer: GITHUB_ISSUER, audience: OIDC_AUDIENCE });
    return payload.repository === (process.env.PIPELINE_REPOSITORY || '1mlm/revia');
  } catch { return false; }
}
