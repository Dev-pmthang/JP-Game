# Phase 4 — Persistence, settings and learning feedback

Date: 2026-12-29
Status: **Complete**

Settings, battle history and per-question progress are stored in the browser and survive a reload. Four screens are new: settings, progress, review of mistakes, and practice.

## 1. Implemented

- **Storage ports** (`application/ports/Storage.ts`): settings, progress (battles and per-question counts) and player question packs.
- **IndexedDB storage** through Dexie, and an **in-memory fallback** used when the browser refuses storage. Both pass the same test suite.
- **Player data provider**: opens storage and reads the saved settings before any page renders; records battles and answers without ever interrupting play.
- **Settings screen**: difficulty presets, 16 numeric values, answer shuffling, explanation mode; save, restore defaults, export to a JSON file, import from one.
- **Progress screen**: totals over all recorded battles, the 20 most recent, deletion behind a second confirmation.
- **Review screen**: questions missed in battle or practice, with the correct answer, explanation and counts.
- **Practice mode**: untimed, up to 10 questions, from the whole bank or from the review list.
- **Difficulty presets** (`core/config/difficulty.ts`), which closes the Phase 2 limitation that `difficulty` had no effect.
- **Stage start-up watchdog**: a stage that has not started in 8 seconds is treated as failed.

### Data behaviour

| Question | Answer |
|---|---|
| Where is data kept? | In this browser's IndexedDB, database `japanese-quiz-battle`. Language and the furigana switch are in LocalStorage. |
| Does anything leave the device? | No. There is no server and no network request other than loading the site's own files. |
| What survives a reload? | Settings, battle history, per-question progress. |
| What does not? | The results screen of the battle just played (the battle itself is in the history), and a battle in progress. |
| What deletes it? | "Delete all progress" (history and question progress, not settings), "Restore defaults" (settings), or clearing the browser's site data (everything). |
| What if stored data is damaged? | Each record is validated when read. A damaged record is skipped; damaged settings fall back to the defaults. |
| What if the browser refuses storage? | The game runs on memory, and every page says the data will be lost when the page is closed. |
| What if a save fails mid-game? | The game continues, the results screen still appears, and a notice says the result may not have been recorded. |
| Is an abandoned battle recorded? | No. |

## 2. Files created or modified

Created:
- `src/core/schemas/progress.ts`, `src/core/progress/progress.ts`, `src/core/config/difficulty.ts`
- `src/application/ports/Storage.ts`, `src/application/services/configFile.ts`, `src/application/use-cases/recordBattle.ts`
- `src/infrastructure/storage/indexedDbStorage.ts`, `memoryStorage.ts`
- `src/app/providers/PlayerDataProvider.tsx`
- `src/pages/SettingsPage.tsx`, `ProgressPage.tsx`, `ReviewPage.tsx`, `PracticePage.tsx`, `shared/useLoaded.ts`, `shared/questions.ts`
- `src/components/quiz/AnswerGrid.tsx`, `AnswerNotes.tsx`, `src/components/common/StorageNotice.tsx`, `download.ts`
- `tests/unit/progress.test.ts`, `configFile.test.ts`
- `tests/integration/storage.test.ts`, `playerData.test.tsx`, `phaserStage.test.tsx`
- `tests/e2e/persistence.spec.ts`
- `docs/reports/phase-4/` (8 screenshots)

Modified:
- `src/core/schemas/config.ts` (strict schema for imported files)
- `src/app/App.tsx`, `src/main.tsx`, `src/app/router/AppRoutes.tsx`
- `src/pages/BattlePage.tsx`, `ResultPage.tsx`, `MainMenuPage.tsx`
- `src/components/quiz/QuizPanel.tsx`, `src/components/common/PageShell.tsx`
- `src/game/PhaserStage.tsx`, `src/localization/vi.ts`, `en.ts`
- `tests/integration/helpers/app.tsx`, `pages.test.tsx`, `tests/e2e/smoke.spec.ts`
- `package.json`, `package-lock.json` (`dexie` 4.4.7, `fake-indexeddb` 6.2.9)

## 3. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 0 warnings |
| Unit and integration tests | `npm run coverage` | 364 passed, 0 failed (18 files) |
| Production build | `npm run build` | Pass (app 544 kB / 169 kB gzip; stage chunk 1,205 kB / 322 kB gzip) |
| Browser tests, Edge | `npx playwright test` | 8 passed, 0 failed (4 tests × desktop and mobile) |
| Browser tests, repeated | `npx playwright test --repeat-each=2` | 16 passed, 0 failed |
| Console during the persistence tests | collected by the tests, warnings included | Clean |
| Visual check | screenshots in `docs/reports/phase-4/` | Looked at by me: settings (desktop), practice (mobile) |

Coverage of the core and application layers: 97.94% of statements, 96.98% of branches.

## 4. Test results

Passed (new in this phase):
- **Progress rules**: counting, streak, the review rule and its two-in-a-row exit, battle records for victory, defeat and draw, no record for an abandoned battle, overall statistics weighted by questions.
- **Difficulty presets**: values for easy and hard, normal equals the defaults, nothing else changes.
- **Configuration files**: the shipped file, the game's own export, a partial file and the brief's example are accepted. Rejected with a reason: broken JSON, non-objects, a question pack, a misspelled name, wrong types, out-of-range values, minimum above maximum, unknown version, an oversized file.
- **Storage** (IndexedDB and memory, same tests): empty start, save/replace/clear settings, battles newest first, answers accumulating, clearing progress but not settings, question packs, isolation from later changes to saved objects.
- **Reload**: everything is still there when the database is opened again; progress on a question continues.
- **Damaged data**: invalid saved settings ignored; damaged battle, progress and pack rows skipped; a damaged question starts over.
- **Refused storage**: falls back to memory with a warning and stays usable.
- **Settings screen**: defaults, save, invalid values named and not saved, presets, restore defaults, save failure reported, export, four kinds of rejected import, accepted import.
- **In battle**: saved settings apply from the first frame; all three explanation modes.
- **Recording**: finished battle recorded with its answers; abandoned battle not; storage failure does not block the results.
- **Progress, review, practice screens**: totals and history, empty states, two-step deletion, retry after a read failure, review ordering and exit rule, a full practice session, practice clearing the review list.
- **Stage host**: ready, creation failure, start-up timeout, late start ignored, clean-up.
- **Browser**: settings survive a reload and apply to a battle; history and a mistake survive a reload; practising the mistake twice clears it; deleting progress keeps settings; a real file download, a rejected upload, an accepted upload, restoring defaults.

Failed: none in the final runs.

Not run: Firefox and Safari. A browser that really refuses IndexedDB (the refusal is simulated in tests). Storage quota exhaustion (simulated by a rejected write).

### Intermittent failures seen during the phase

Across about 90 browser-test runs, three failed once each. None recurred in the final runs.

1. **Test race, fixed.** The full-battle test read the feedback of a correct answer in several steps; under load the two-second feedback had already given way to the next question. It now reads everything in one step.
2. **`Framebuffer status: Incomplete Attachment`, not reproduced.** A page error from Phaser's WebGL renderer, once, on the mobile persistence test, in the first run after a build with eight browsers in parallel. The battle in that run still completed. 56 targeted repeats did not reproduce it. My best explanation is graphics-resource contention between the parallel headless browsers, which I could not confirm. It led to the start-up watchdog, since a stage that never starts would otherwise have blocked the battle.
3. **One failure of the language-and-navigation test, cause not captured.** Same first run; that test does not open the stage. It has passed in every run since.

## 5. Known issues and limitations

- Nothing writes to the stored question packs yet; that table and its repository are for Phase 5.
- The review list uses a simple rule (missed, then two correct in a row). There is no spaced repetition.
- Practice sessions are fixed at up to 10 questions.
- History is shown as a list of the last 20 battles; there are no charts.
- The sound, music, animation quality and effects intensity settings exist in the configuration but have no controls, because nothing uses them yet.
- There is no export or import of progress, only of settings.
- Numeric fields are validated on save, not while typing.
- The app bundle grew from 412 kB to 544 kB (129 → 169 kB gzip), mostly Dexie.
- Item 2 above remains unexplained.

## 6. Git

- Commit: `feat: add persistence, settings, review and practice` (see `git log`)
- Working tree: clean after the commit.

## 7. Acceptance criteria

- [x] Data remains after page reload in the same browser.
- [x] Invalid settings imports are rejected with clear errors.
- [x] User can review incorrect questions.
- [x] Storage failures are handled without crashing the app.
- [x] UI clearly states that data is stored locally.

## 8. Next phase

Phase 5 — question bank import and export: JSON, CSV, XLSX, DOCX and text-PDF import with preview, validation, correction and confirmation; templates; export. No answer is ever assumed when the source gives none.
