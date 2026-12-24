import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test-setup.ts'],
    include: ['**/*.{test,spec}.{ts,tsx,js,mjs}'],
    exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov', 'json-summary'],
      include: ['src/**'],
      exclude: ['**/*.d.ts', '**/*.test.*', '**/*.spec.*', 'src/main.tsx', 'src/test-setup.ts'],
      // Raise these as the suite matures. A floor, not a goal.
      thresholds: { lines: 70, functions: 70, branches: 60, statements: 70 },
    },
  },
});
