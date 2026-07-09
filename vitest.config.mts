import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    clearMocks: true,
    exclude: ['e2e/**', 'node_modules/**', '.next/**'],
  },
});
