import { defineConfig, mergeConfig } from 'vitest/config';

import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      // A made-up origin: an unmocked request can never reach a real local server.
      environmentOptions: { jsdom: { url: 'http://fakestore.test' } },
      include: ['test/**/*.test.ts'],
      setupFiles: ['test/helpers/setup.ts'],
      restoreMocks: true,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/main.ts', 'src/api/schema.d.ts', 'src/**/*.d.ts'],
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
  }),
);
