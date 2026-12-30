import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // src/game/arena/engine holds the owner's Momo-Kana renderer in its original JavaScript; see the README there.
  { ignores: ['dist', 'node_modules', '.claude', '.venv-assets', 'assets-production', 'test-results', 'playwright-report', 'coverage', 'src/game/arena/engine/*.js'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Maintenance scripts run in Node and, through Playwright, hand functions to a browser.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // The core domain is pure TypeScript: no UI, rendering, state or storage libraries,
    // and no imports from the outer layers.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-dom', 'react-*', 'phaser', 'zustand', 'zustand/*', 'dexie'], message: 'src/core must stay free of UI, rendering and storage libraries.' },
            { group: ['**/application/**', '**/infrastructure/**', '**/game/**', '**/components/**', '**/pages/**', '**/app/**', '**/localization/**'], message: 'src/core must not import from outer layers.' },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'indexedDB', 'fetch'],
    },
  },
  {
    // Rendering must not reach into pages or storage; it receives everything it needs as arguments.
    files: ['src/game/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/infrastructure/**', '**/pages/**', '**/application/**'], message: 'src/game only depends on src/core types.' }] },
      ],
    },
  },
);
