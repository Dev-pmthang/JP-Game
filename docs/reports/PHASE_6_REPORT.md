# Phase 6 — Polish and release

Date: 2026-12-29
Status: **Complete**, with one item that could not be verified here: the GitHub Pages workflow has not run, because the project has no remote repository. See section 6.

## 1. Implemented

- **Error state**: a page that throws while rendering is replaced by an explanation with the error text, a reload button and a link to the menu. Going to another page recovers.
- **Loading state**: the question pack and import screens are separate chunks loaded on first use, with a loading message meanwhile. CSV reading and writing is loaded on demand as well.
- **Keyboard and screen-reader support**: the browser tab is named after the page; focus moves to the page heading on navigation; a full round can be played with Tab, Space, Enter, Escape and the number keys.
- **Reduced motion**: when the system asks for it, the arena plays blows without camera shake or flash. Interface transitions were already switched off in that case.
- **Contrast**: white text on the bright pink had a ratio of 3.6:1. Primary buttons now use a deeper pink (4.9:1).
- **Base path**: unchanged — relative paths and hash routing — and now verified by serving the build from `/japanese-quiz-battle/` and running every browser test against it.
- **GitHub Actions workflow** `.github/workflows/deploy.yml`: install, type-check, lint, test, build, publish to GitHub Pages.
- **README** rewritten: setup, commands, testing, deployment, data storage, limitations.
- **Release notes** `docs/RELEASE_NOTES.md`; version set to 1.0.0.

## 2. Files created or modified

Created:
- `src/components/common/ErrorBoundary.tsx`, `src/components/common/usePageHeading.ts`
- `.github/workflows/deploy.yml`, `public/.nojekyll`
- `scripts/serve-dist.mjs`, `playwright.pages.config.ts`
- `tests/integration/appShell.test.tsx`, `tests/e2e/accessibility.spec.ts`
- `docs/RELEASE_NOTES.md`, `docs/reports/PHASE_6_REPORT.md`, `docs/reports/phase-6/` (3 screenshots)

Modified:
- `src/app/router/AppRoutes.tsx`, `src/components/common/PageShell.tsx`, `NeonButton.tsx`, `src/components/menu/FighterCard.tsx`
- `src/pages/MainMenuPage.tsx`, `ImportPage.tsx`
- `src/game/PhaserStage.tsx`, `createStage.ts`, `scenes/StageScene.ts`, `effects/impact.ts`
- `src/infrastructure/importers/questionFiles.ts`, `src/styles/index.css`, `src/localization/vi.ts`, `en.ts`
- `index.html`, `package.json`, `package-lock.json`, `README.md`, `CHANGELOG.md`, `DEVELOPMENT_PLAN.md`
- `tests/integration/phaserStage.test.tsx`

New development dependency: `@axe-core/playwright`. `npm audit`: 0 vulnerabilities.

## 3. Final test report

All run on 2026-12-29, Windows 11, Node.js 26.15.1, Microsoft Edge.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass, 0 errors |
| ESLint | `npm run lint` | Pass, 0 errors, 0 warnings |
| Unit and component tests | `npm run coverage` | 538 passed, 0 failed (24 files); run three times |
| Coverage of core and application | same | 98.44% statements, 92.38% branches |
| Production build | `npm run build` | Pass |
| Browser tests, build at the root | `npx playwright test --repeat-each=2` | 82 passed, 2 skipped, 0 failed |
| Browser tests, build in a subfolder | `npm run test:e2e:pages` | 41 passed, 1 skipped, 0 failed |
| Dependency audit | `npm audit` | 0 vulnerabilities |

The skipped test is the keyboard-only round at phone size, skipped on purpose.

Browser tests (21 per size): a full battle; persistence across a reload; settings file export and import; import of six formats; refused files; a pack's whole life from import to deletion; an accessibility scan of 12 screens; a keyboard-only round; a round with reduced motion.

### Clean clone

`git clone` of commit `8b7b4e4` into an empty folder, then:

| Step | Result |
|---|---|
| `npm ci` | Pass, 0 vulnerabilities |
| `npm run typecheck`, `npm run lint` | Pass |
| `npm run test` | 538 passed |
| `npm run build` | Pass, 317 files in `dist/` |
| `npx playwright test` | 41 passed, 1 skipped |
| `npm run test:e2e:pages` | 41 passed, 1 skipped |

The clone was made on the development machine, so Node.js, npm's cache and Edge were already there. A machine without them was not tried.

### Accessibility

The axe-core scan (WCAG 2.0 and 2.1, levels A and AA) reports no problem on: main menu, fighter selection, battle with a question, paused battle, practice, review, progress, question packs, import preview with an open editor, settings, about, and the unknown-address page — at both sizes. Its first run found the contrast problem described above on six of them.

Automated rules find only part of the possible problems. Not done: testing with a screen reader; the results screen and the feedback panel were not scanned.

### Build size

| File | Size | Gzip | Loaded |
|---|---|---|---|
| App | 586 kB | 183 kB | Always (was 629 kB before this phase) |
| Styles | 134 kB | 42 kB | Always |
| Arena (Phaser) | 1,205 kB | 322 kB | When a battle opens |
| Import screens, CSV | 46 kB | 15 kB | When the pack screens open |
| Spreadsheet, Word, PDF libraries | 1,225 kB + 1,272 kB worker | — | When such a file is read or written |
| Japanese font | about 120 files of 80 kB | — | Only the pieces whose characters appear |

Whole `dist/`: 10.3 MB.

## 4. Known issues

- Those in `docs/RELEASE_NOTES.md`.
- Phaser stays one 1.2 MB chunk. It is not needed until a battle opens.
- The app chunk is above Vite's default 500 kB advisory size; the limit is raised in `vite.config.ts` for the Phaser chunk.
- Focus moving to the heading shows the focus outline on it for keyboard users. That is intended.
- The interface has no skip link; each page has only a back link and the language switch before its content.

## 5. Git

- `8b7b4e4 feat: polish, accessibility and GitHub Pages deployment`
- A following `docs:` commit with this report, the release notes, plan and changelog, tagged `v1.0.0`.
- Working tree: clean. Nothing has been pushed; there is no remote.

## 6. Acceptance criteria

- [x] Production build succeeds.
- [ ] Hosted app loads under configured base path. **Verified locally only**: the build served from a subfolder passes every browser test. It has not been published, so the hosted site itself has not been seen.
- [x] Core flow works in production (browser tests run against the production build).
- [x] No critical console errors (the browser tests fail on any console error or warning; the only ones accepted are PDF.js's own warnings about a scanned and a corrupt file).
- [x] README explains setup, testing, deployment, data storage, limitations.
- [x] Known issues documented.

## 7. What remains for you

Publishing needs your decision, because it makes the project public:

1. Create a GitHub repository and push `main` (and the tag `v1.0.0`).
2. Settings → Pages → Source: GitHub Actions.
3. Check the first workflow run and open the site.

Open choices: a licence, and whether the repository is public or private (GitHub Pages on a private repository needs a paid plan).
