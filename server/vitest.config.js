import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    testTimeout: 30_000,
    hookTimeout: 120_000, // first run downloads the mongod binary
    fileParallelism: false,
    coverage: { include: ['src/**'], exclude: ['src/seed/**', 'src/server.js'] },
  },
});
