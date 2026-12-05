import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolve @fakestore/* workspace packages to their TypeScript source: no build step in tests.
  ssr: {
    resolve: { conditions: ['@fakestore/source', 'module', 'node', 'development|production'] },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/index.ts'],
      // Paths relative to the repository root, so SonarQube Cloud can match them to sources.
      reporter: ['text', ['lcov', { projectRoot: '../..' }]],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
