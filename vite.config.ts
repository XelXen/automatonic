import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so that a build can be served from any folder.
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  worker: { format: 'es' },
  build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  server: { port: 5317, strictPort: true },
  preview: { port: 5318, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
});
