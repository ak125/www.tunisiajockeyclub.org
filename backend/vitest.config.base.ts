import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Tests sur une vraie base PostgreSQL (DATABASE_URL), un fichier à la fois.
export default defineConfig({
  test: {
    globals: true,
    root: './',
    environment: 'node',
    include: ['src/**/*.db-spec.ts'],
    fileParallelism: false,
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
