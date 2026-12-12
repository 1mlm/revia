import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@libsql/client', 'libsql'],
  experimental: { serverActions: { bodySizeLimit: '15mb' } },
  poweredByHeader: false,
  // Baked in at build time so /api/health can report which commit is live (the pipeline waits for it).
  env: { GIT_COMMIT: process.env.GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || 'dev' },
};
export default nextConfig;
