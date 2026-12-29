import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base + hash routing: the same build runs from a domain root,
// from a GitHub Pages subfolder, or from any other static host.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 1600, // Phaser is a single large chunk, loaded only when a battle starts
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
