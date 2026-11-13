import { defineConfig, configDefaults } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    exclude: [...configDefaults.exclude, 'tests/integration/**'],
    environment: 'node',
    // Integración se ejecuta por separado con destino explícito y guard.
    // Se conserva ejecución serial de las unitarias existentes.
    fileParallelism: false,
    env: {
      DATABASE_URL: 'postgresql://unit_only:unit_only@127.0.0.1:1/media_bias_atlas_unit_test?connect_timeout=1',
      NODE_ENV: 'test',
      VITEST: 'true',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/**/*.test.ts',
        // Prisma-generated clients and declarations are tooling, not application code.
        'src/generated/**',
        'src/**/*.d.ts',
        'src/index.ts',
      ],
      thresholds: {
        lines: 80,
      },
    },
  },
});
