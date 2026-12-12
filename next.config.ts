import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@libsql/client', 'libsql'],
  experimental: { serverActions: { bodySizeLimit: '15mb' } },
  poweredByHeader: false,
};
export default nextConfig;
