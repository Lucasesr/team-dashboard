import { defineConfig } from 'vitest/config';

// Testes usam o MongoDB real do docker-compose (127.0.0.1:4732). Limite de 6 workers: a máquina é compartilhada.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    fileParallelism: true,
    maxWorkers: 6,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
