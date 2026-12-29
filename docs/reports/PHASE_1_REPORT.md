# Phase 1 — Project foundation and playable MVP skeleton

Date: 2026-12-29
Status: **Complete**

## 1. Implemented

- Vite + React + strict TypeScript project, with ESLint, Vitest, Testing Library and Playwright configured.
- Five-layer structure from the master specification: `core`, `application`, `infrastructure`, `game`, presentation (`components`, `pages`, `localization`, `app`).
- Application shell with hash routing: main menu, fighter selection, arena, about, not-found.
- Localization: Vietnamese dictionary (default) and English dictionary with an identical, type-checked shape. The choice persists on the device.
- Main menu with the working entries only: start battle, about, language.
- Fighter selection: two procedural fighters (Akari, Ren) for each of the player and opponent roles; the start button is disabled until both are chosen.
- Phaser stage loaded on demand: backdrop, two fighters drawn from their palettes with an idle animation, resized with the page.
- `FighterView` interface, so sprite-sheet fighters can replace the procedural ones without touching the scene. Unsupported visual types fall back to the procedural drawing.
- 24 original N5 questions with furigana, Vietnamese and English translations and explanations.
- Content loading through a `ContentRepository` port, with schema validation of every file, cross-file checks, an error screen and retry.
- Japanese rendering: bundled Noto Sans JP, `lang="ja"` on all Japanese text, `<ruby>` furigana with an on/off switch.

## 2. Files created or modified

Configuration: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `index.html`, `.gitignore`.

Content: `public/data/manifest.json`, `public/data/characters.json`, `public/question-packs/n5-starter.json`, `public/assets/icons/favicon.svg`.

Source (`src/`):
- `core/schemas/` — `question.ts`, `character.ts`, `config.ts`, `manifest.ts`, `localized.ts`, `validate.ts`
- `core/util/` — `rng.ts`, `emitter.ts`, `furigana.ts`; `core/battle/side.ts`; `core/character/questionPool.ts`
- `application/` — `ports/ContentRepository.ts`, `services/checkContent.ts`, `store/appStore.ts`
- `infrastructure/repositories/StaticContentRepository.ts`
- `game/` — `PhaserStage.tsx`, `createStage.ts`, `scenes/StageScene.ts`, `fighters/FighterView.ts`, `fighters/ProceduralFighter.ts`, `fighters/createFighterView.ts`, `effects/drawBackdrop.ts`
- `components/` — `common/NeonButton.tsx`, `common/LanguageSwitch.tsx`, `common/JapaneseText.tsx`, `common/PageShell.tsx`, `menu/FighterCard.tsx`, `menu/FighterPortrait.tsx`, `quiz/QuestionPreview.tsx`
- `pages/` — `MainMenuPage.tsx`, `FighterSelectPage.tsx`, `BattlePage.tsx`, `AboutPage.tsx`
- `localization/` — `vi.ts`, `en.ts`, `index.ts`, `useT.ts`
- `app/` — `App.tsx`, `router/AppRoutes.tsx`, `providers/ContentProvider.tsx`
- `styles/index.css`, `main.tsx`

Tests: `tests/unit/questionSchema.test.ts`, `tests/unit/bundledContent.test.ts`, `tests/unit/coreUtilities.test.ts`, `tests/integration/contentRepository.test.ts`, `tests/integration/pages.test.tsx`, `tests/e2e/smoke.spec.ts`.

Documents: `README.md`, `DEVELOPMENT_PLAN.md`, `CHANGELOG.md`, this report, six screenshots in `docs/reports/phase-1/`.

## 3. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 0 warnings |
| Unit and component tests | `npm run test` | 129 passed, 0 failed (5 files) |
| Production build | `npm run build` | Pass; `dist/` is 6.5 MB, of which about 5.5 MB is Japanese font slices fetched only as needed |
| Browser tests | `npx playwright test` | 4 passed, 0 failed (2 tests × desktop 1366×768 and mobile Pixel 7) |
| Development server | `npx vite` | Starts; page, content manifest and entry module all return HTTP 200 |

Build output: application 382 kB (119 kB gzipped), Phaser stage chunk 1,200 kB (321 kB gzipped, loaded only when the arena opens), CSS 121 kB (40 kB gzipped).

Manual checks: the six screenshots in `docs/reports/phase-1/` were inspected. Menu, selection and arena lay out correctly at both sizes; kanji, kana, furigana and Vietnamese diacritics render correctly; nothing overflows horizontally.

## 4. Test results

Passed:
- Question validation: four choices exactly, duplicate and invalid answer IDs, empty answers, missing or invalid correct answer, invalid question IDs, duplicate question IDs in a pack, review-flagged questions never playable.
- Bundled content: 24 playable N5 questions; every question has Japanese text, four distinct choices, furigana that matches its text, and both translations and explanations; correct answers are spread over A–D.
- Content repository: loads bundled files; reports missing files, network failure, malformed questions, missing answer keys and unknown pack references.
- Pages: Vietnamese by default, switch to English and back, only working menu entries, start locked until both fighters are chosen, furigana on and off, Japanese text unchanged by the language switch, error screen and retry, not-found page.
- Browser: full path menu → selection → arena; stage canvas present and drawn; Noto Sans JP loaded and applied; language survives a reload; arena refuses to open without fighters; **no console errors, page errors or failed requests**.

Failed: none.

Not run: Firefox and Safari. Only Microsoft Edge (Chromium) was used, at two viewport sizes.

Found and fixed during the phase:
- Furigana parser dropped the first reading after an annotation check (shared pattern state). Fixed, with a regression test.
- The browser requested a missing `favicon.ico` (404 in the console). An icon was added.

## 5. Known issues and limitations

- No battle yet. The arena shows the stage and a read-only question preview; answering, damage, HP, timers and results are Phases 2 and 3. The page says so on screen.
- Fighters have an idle animation only. Attack, hit, victory and defeat come with the battle loop.
- Sprite-sheet characters are accepted by the schema but not loaded; they are drawn with the procedural fallback.
- `src/core/schemas/config.ts` is tested but no configuration file is read yet.
- The fighter selection lasts only for the browser session; reloading the arena page returns to the "choose fighters" prompt.
- The Phaser chunk is large (321 kB gzipped). It is isolated from the menus; reducing it would need a custom Phaser build.
- Tested on Chromium only.
- No sound.

## 6. Git

- Commit: `feat: create application foundation` (see `git log`)
- Working tree: clean after the commit.

## 7. Acceptance criteria

- [x] App starts locally.
- [x] Main menu renders.
- [x] User can enter fighter selection.
- [x] Two fighters can be selected.
- [x] A battle scene can be opened.
- [x] Japanese text displays correctly.
- [x] No console errors during the basic flow.
- [x] TypeScript, lint, unit tests and build pass.
- [x] Browser smoke test passes.
- [x] 20+ valid N5 questions confirmed (24).
- [x] Desktop and mobile layouts verified.

## 8. Next phase proposal

Phase 2 — core quiz and battle domain, pure TypeScript with unit tests and no UI changes:
- Explicit battle state machine with a transition table; invalid transitions rejected.
- Quiz manager (question order, answer shuffling, evaluation), one answer per question, timeout resolved exactly once.
- Damage calculator and `public/data/config.default.json`, with the example values from the specification as tests (143, 117, 57, 258).
- Combo and critical-hit rules with an injected random source; HP never below zero; victory, defeat and draw resolved deterministically.
- Commands addressed to a side, so a second answering player can be added later without changing the rules.
