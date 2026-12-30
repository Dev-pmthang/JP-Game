import { cpSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base + hash routing: the same build runs from a domain root,
// from a GitHub Pages subfolder, or from any other static host.
const CMAPS_SOURCE = resolve(import.meta.dirname, 'node_modules/pdfjs-dist/cmaps');
const CMAPS_URL = '/pdfjs/cmaps/';

/**
 * PDF.js needs its character maps to read Japanese text from PDFs whose fonts
 * are not embedded. They are served from node_modules during development and
 * copied into the build, so they are not duplicated in the repository.
 */
function pdfCharacterMaps(): Plugin {
  return {
    name: 'pdf-character-maps',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.startsWith(CMAPS_URL) ? request.url.slice(CMAPS_URL.length).split('?')[0] : undefined;
        if (!name || !/^[\w.-]+$/.test(name) || !existsSync(resolve(CMAPS_SOURCE, name))) return next();
        response.setHeader('Content-Type', 'application/octet-stream');
        response.end(readFileSync(resolve(CMAPS_SOURCE, name)));
      });
    },
    closeBundle() {
      cpSync(CMAPS_SOURCE, resolve(import.meta.dirname, `dist${CMAPS_URL}`), { recursive: true });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pdfCharacterMaps()],
  build: {
    chunkSizeWarningLimit: 1600, // Phaser is one large chunk, loaded only when the stage opens
    rolldownOptions: {
      output: {
        // The libraries every screen needs change far less often than the game: in a file of their own they
        // stay in the browser cache from one release to the next.
        advancedChunks: {
          groups: [{ name: 'vendor', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|zod|dexie|zustand)[\\/]/ }],
        },
      },
    },
  },
  test: {
    // Unit tests run in Node. Component tests opt into jsdom with a
    // `@vitest-environment jsdom` comment at the top of the file.
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.{ts,tsx}'],
    css: false,
  },
});
