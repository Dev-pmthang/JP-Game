import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base + hash routing: the same build runs from a domain root,
// from a GitHub Pages subfolder, or from any other static host.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 1600, // Phaser is one large chunk, loaded only when the stage opens
  },
  test: {
    // Unit tests run in Node. Component tests opt into jsdom with a
    // `@vitest-environment jsdom` comment at the top of the file.
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.{ts,tsx}'],
    css: false,
  },
});
