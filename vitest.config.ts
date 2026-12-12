import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Unit tests: deterministic functions only (no network, no AI, in-memory database).
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts') } },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', env: { DATABASE_URL: ':memory:', APP_TIMEZONE: 'Africa/Casablanca' } }
});
