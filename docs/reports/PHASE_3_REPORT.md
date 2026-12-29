# Phase 3 — Complete playable battle loop

Date: 2026-12-29
Status: **Complete**

A Solo battle can be played from the main menu to the results screen, with animations, feedback, pause and a rematch.

## 1. Implemented

- **Quiz panel**: question with furigana, four answers, countdown bar, keyboard shortcuts (1–4, A–D, Enter), feedback with the correct answer, explanation and meaning.
- **HUD**: names, HP bars and figures, battle clock, question number, combo counter, pause button.
- **Stage animations**, played from battle events: melee lunge and swing, ranged projectile, hit reaction, knockout fall, victory pose, impact sparks and ring, floating damage numbers, camera shake and flash on critical hits.
- **Pause**: button or Esc; the question is removed from the page while paused; the tab going into the background pauses automatically; a paused battle can be abandoned.
- **Results screen**: victory, defeat or draw with the reason, remaining HP, ten figures, and a review of missed questions. Rematch, change fighters, or return to the menu.
- **`useBattle`**: creates the battle through `createSoloBattle`, advances it from a ticker, and republishes snapshots to React. It holds no rules.
- **Replaceable clock and seed** (`BattleEnvironment`), so tests play whole battles instantly and repeatably.

### How the rules stay separate from the animation

The battle decides HP, damage and the outcome the moment an answer is resolved, then emits an event. The stage only plays that event back and reports when it has finished; if it never does, the battle moves on after `attackAnimationDuration` (0.9 s). The numbers drawn on the stage are the ones in the event.

## 2. Files created or modified

Created:
- `src/pages/ResultPage.tsx`, `src/pages/battle/useBattle.ts`
- `src/components/quiz/QuizPanel.tsx`, `src/components/battle/BattleHud.tsx`, `src/components/battle/PauseOverlay.tsx`
- `src/app/providers/BattleEnvironment.tsx`, `src/application/services/ticker.ts`
- `src/game/StageHandle.ts`, `src/game/effects/impact.ts`
- `tests/integration/battleFlow.test.tsx`, `tests/integration/helpers/app.tsx`, `tests/unit/listenerFailure.test.ts`
- `docs/reports/phase-3/` (14 screenshots)

Modified:
- `src/pages/BattlePage.tsx`, `src/app/router/AppRoutes.tsx`, `src/application/store/appStore.ts`
- `src/game/PhaserStage.tsx`, `createStage.ts`, `scenes/StageScene.ts`, `fighters/FighterView.ts`, `fighters/ProceduralFighter.ts`
- `src/core/util/emitter.ts`, `src/components/common/NeonButton.tsx`, `src/localization/vi.ts`, `en.ts`
- `tests/integration/pages.test.tsx`, `tests/e2e/smoke.spec.ts`

Deleted:
- `src/components/quiz/QuestionPreview.tsx` (the Phase 1 preview, replaced by the quiz panel)

## 3. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 0 warnings |
| Unit and integration tests | `npm run coverage` | 275 passed, 0 failed (13 files) |
| Production build | `npm run build` | Pass (app 412 kB / 128 kB gzip; stage chunk 1,205 kB / 322 kB gzip) |
| Browser tests, Edge | `npx playwright test` | 4 passed, 0 failed (desktop 1366×768, mobile Pixel 7) |
| Console during the browser tests | collected by the tests | No errors, failed requests or page errors |
| Horizontal overflow | checked by the browser tests | None at either size |
| Visual check | screenshots in `docs/reports/phase-3/`, plus a burst of frames during an attack | Looked at by me: layout, Japanese, furigana, animations |

Coverage of the core and application layers: 97.97% of statements, 97.01% of branches. The fall from Phase 2 is `ticker.ts`, which needs a real browser frame loop and is exercised only by the browser tests.

## 4. Test results

Passed (new in this phase):
- **Starting**: full HP on both sides, intro, first question with four enabled answers; the battle waits for the stage and still starts if the stage fails.
- **Answering**: correct answer damages the opponent by the amount shown; a second click changes nothing; faster answers deal more (143 against 83 at 1 s and 10 s); wrong answer costs 30 HP and shows the correct answer and explanation; timeout resolves once; Continue and automatic advance; combo shown and lost.
- **Keyboard**: number and letter keys, Enter, Esc; focus never rests on a locked answer.
- **Stage link**: the stage receives each result; it can end the animation early; HP on screen is final before the animation plays.
- **Pause**: clocks frozen for a minute of paused time, question hidden, resume restores the remaining time, hidden tab pauses, quitting leaves no result.
- **Endings**: victory by knockout with matching figures; defeat by knockout with the review list; draw on time; a timeout listed as unanswered; rematch starts fresh.
- **Language and furigana**: switching language mid-battle leaves the Japanese untouched; the furigana switch is remembered.
- **Browser**: menu → fighters → pause → wrong answer → correct answers by mouse and keyboard → knockout → results → review → rematch → language switch.

Failed: none.

Not run: Firefox and Safari. No device was tested by hand; the mobile check is Edge emulating a Pixel 7.

### Defects found and fixed during the phase

1. **A rendering error could corrupt a battle.** Stopping a Phaser tween chain with the wrong call threw an error; the error travelled through the battle event back into the rules and left the answer recorded but the state not advanced, so the answer buttons stayed locked. Fixed twice over: the call is corrected, and the event emitter now logs and isolates listener errors. A regression test covers it.
2. **Late Enter answered the next question.** After a mouse click the focus stayed on the answer button, which is reused for the next question. Focus now leaves a locked answer and moves to Continue. A regression test covers it.
3. **The lunge snapped back at impact.** Phaser fixes a chained tween's starting value when the chain is built. Each step now states its start. Seen and confirmed in frame captures; not covered by an automated test.

## 5. Known issues and limitations

- Results are kept in memory only and are lost on reload (Phase 4).
- No sound. The `soundEffects` and `music` settings are still unused.
- `animationQuality` and `effectsIntensity` are not applied yet; there is no reduced-motion mode. Planned for Phase 6.
- Clocks on screen refresh every 80 ms, so a displayed second can lag by that much. The rules use exact time.
- The opponent never attacks on its own (decision D5).
- Animations are verified by eye from screenshots, not by automated assertions.
- The stage chunk is 1.2 MB (322 kB gzip) because it contains all of Phaser. It loads only when the arena opens.

## 6. Git

- Commit: `feat: complete playable battle loop` (see `git log`)
- Working tree: clean after the commit.

## 7. Acceptance criteria

- [x] A user can complete a full battle from menu to result.
- [x] Correct answers cause player attacks.
- [x] Faster correct answers deal more damage according to the formula.
- [x] Wrong answers and timeouts follow configured behaviour.
- [x] Animations do not control gameplay calculations.
- [x] No duplicate answer or timer race conditions.

## 8. Next phase

Phase 4 — persistence, settings and learning feedback: IndexedDB storage behind repository interfaces, saved battle history and statistics, a settings screen with validated JSON import and export, review of incorrect questions across battles, and a practice mode.
