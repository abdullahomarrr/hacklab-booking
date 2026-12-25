import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.ts',
    setupFiles: './tests/useOwnDatabase.ts',
    poolOptions: { forks: { maxForks: 4, minForks: 1 } },
    testTimeout: 20_000,
  },
});
