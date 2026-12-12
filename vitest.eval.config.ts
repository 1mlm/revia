import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Eval: calls the REAL AI provider (needs OPENAI_API_KEY or GEMINI_API_KEY). Not part of `npm test`.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts') } },
  test: { include: ['evals/**/*.eval.ts'], environment: 'node', testTimeout: 300_000, env: { DATABASE_URL: ':memory:' } }
});
