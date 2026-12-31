import { defineConfig } from 'vitest/config';

// Suíte de contrato: mesma bateria contra o adaptador mock e contra o backend HTTP real (se API_URL estiver definida).
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], maxWorkers: 6, testTimeout: 20_000 },
});
