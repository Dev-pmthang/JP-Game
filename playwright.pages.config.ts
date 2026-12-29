import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The same browser tests, against the build served from a subfolder as on
// GitHub Pages. They pass only if every file is requested by a relative path.
const url = 'http://localhost:4174/japanese-quiz-battle/';

export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: url },
  webServer: {
    command: 'node scripts/serve-dist.mjs --base /japanese-quiz-battle/ --port 4174',
    url,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
