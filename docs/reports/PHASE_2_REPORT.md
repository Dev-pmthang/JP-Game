# Phase 2 — Core quiz and battle domain

Date: 2026-12-29
Status: **Complete**

Nothing changes on screen in this phase. The rules are implemented and tested in pure TypeScript; Phase 3 connects them to the arena.

## 1. Implemented

- **Battle state machine** (`core/battle/stateMachine.ts`): twelve states and a table of allowed moves. Anything else throws `InvalidTransitionError`.
- **Battle manager** (`core/battle/BattleManager.ts`): owns HP, combo, timers and state. Driven by commands (`start`, `submitAnswer`, `update`, `completeAnimation`, `skipFeedback`, `pause`, `resume`, `cancel`) and observed through events and snapshots. A command that does not fit the state is rejected with a reason and changes nothing.
- **Quiz manager** (`core/quiz/QuizManager.ts`): playable questions only, random order with no repeats until the pool is used, optional answer shuffling, per-question time limit, and the single function that judges an answer.
- **Damage calculator** (`core/damage/DamageCalculator.ts`): the formula from the specification, rounding once after all multipliers, plus the critical-hit roll.
- **Combo rules** (`core/combo/combo.ts`).
- **Results summary** (`core/stats/summary.ts`): accuracy, average response time, highest combo, criticals, damage dealt and taken.
- **Configuration**: `public/data/config.default.json`, listed in the manifest, validated and loaded with the other content.
- **Use case** `application/use-cases/createSoloBattle.ts`: builds a seeded Solo battle from two characters, the packs and the configuration.

### Rules as defined

| Topic | Rule |
|---|---|
| Answers | One per side per question, only while the question is active. Later or repeated submissions are rejected. |
| Timeout | Resolved exactly once, with `timeoutPenalty`. No response time is recorded for it. |
| Wrong answer | The player loses `wrongAnswerPenalty`; shown as the opponent striking back. |
| Clocks | The battle clock and question clock run only while a question is active. The question clock stops when the answer is resolved. Pause freezes everything. |
| Damage rounding | Once, after all multipliers. Always a non-negative integer. |
| HP | Never below zero; calculated damage and HP actually removed are both recorded. |
| Combo | Consecutive correct answers in one battle. Wrong answers and timeouts reset it; pausing does not. Multiplier 1, 1.1, 1.2 … capped at `comboMaxMultiplier`. |
| Critical | One roll per correct answer, critical when below `criticalChance` (0–1). Characters do not change the chance. Mistakes never use a roll. |
| Knockout | Decided when the answer resolves; declared when the attack animation ends. |
| Time or question limit | Larger share of HP wins; equal shares draw. |
| Coinciding endings | Knockout beats time, which beats the question limit. A question timeout is resolved before a time limit expiring in the same instant. |
| Victory / defeat | From the left side's point of view. Ending on time gives reason `time`; there is no separate timeout state. |
| Animation | The battle waits for `completeAnimation()` or `attackAnimationDuration`, whichever is first. Animations never change HP or damage. |

## 2. Files created or modified

Created:
- `src/core/battle/stateMachine.ts`, `BattleManager.ts`, `types.ts`
- `src/core/quiz/QuizManager.ts`, `src/core/damage/DamageCalculator.ts`, `src/core/combo/combo.ts`, `src/core/stats/summary.ts`
- `src/application/use-cases/createSoloBattle.ts`
- `public/data/config.default.json`
- `tests/unit/damage.test.ts`, `quiz.test.ts`, `stateMachine.test.ts`, `battleManager.test.ts`, `contentRules.test.ts`, `helpers/battleFixture.ts`
- `tests/integration/soloBattle.test.ts`

Modified:
- `src/core/schemas/config.ts` (removed `enemy`, added `attackAnimationDuration`), `src/core/schemas/manifest.ts` (added `config`)
- `src/application/ports/ContentRepository.ts`, `src/infrastructure/repositories/StaticContentRepository.ts` (load the configuration)
- `src/core/util/emitter.ts` (removed an unused method)
- `public/data/manifest.json`, `tests/unit/bundledContent.test.ts`, `tests/unit/coreUtilities.test.ts`, `tests/unit/stateMachine.test.ts`
- `package.json` (coverage script and tool), `DEVELOPMENT_PLAN.md`, `CHANGELOG.md`

## 3. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 0 warnings |
| Unit and integration tests | `npm run test` | 249 passed, 0 failed (11 files) |
| Production build | `npm run build` | Pass |
| Browser regression | `npx playwright test` | 4 passed, 0 failed (desktop and mobile) |
| Domain purity | ESLint boundary rules on `src/core` | Pass: no React, Phaser, Zustand, browser globals or outer-layer imports |

`Math.random` is not called anywhere in `src/`. Its only occurrence is a comment in `DamageCalculator.ts` stating that it must not be used.

### Coverage (`npm run coverage`, core and application layers)

| | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| All files | 99.73% | 97.47% | 98.96% | 99.69% |
| `core/battle` | 100% | 98.36% | 100% | 100% |
| `core/damage`, `core/combo`, `core/quiz`, `core/stats`, `core/character` | 100% | 100% | 100% | 100% |
| `core/schemas` | 100% | 93.33% | 100% | 100% |
| `application/store` | 90.9% | 75% | 88.88% | 88.88% |

## 4. Test results

Passed (new in this phase, 120 tests):
- **Damage**: the four specification examples (143, 117, 57, 258) and two more; both boundaries; out-of-range times; a slower answer never out-damages a faster one (checked every 125 ms across combos and criticals); minimum and maximum clamping; multipliers after the clamp; integer and non-negative results; single rounding.
- **Combo**: increment, reset on wrong answer, reset on timeout, kept across pause, multiplier progression and cap, configured step and cap.
- **Critical**: threshold, chance 0 and 1, one roll per correct answer, no roll on mistakes, configured multiplier, invalid chance rejected by configuration.
- **Quiz**: answer evaluation; no playable questions refused; review-flagged questions never served; no repeats before the pool is used; no immediate repeat across a reshuffle; same seed gives the same order; shuffled answers stay tied to their ids; time-limit override.
- **State machine**: the full transition table; fourteen specific invalid moves rejected; terminal states have no exits; every state reachable; pause and cancel rules.
- **Battle manager**: start; correct, incorrect and unknown answers; duplicate submissions; answers in every non-accepting state; timeout exactly once, including a single huge time step; clock behaviour; animation by time or signal; feedback durations; battle speed; pause, resume and cancel from every state; HP floor; victory, defeat and draw by knockout, time and question limit; share-of-HP comparison; coinciding endings; snapshots cannot mutate the battle; two answering sides.
- **Integration**: full Solo battles on the bundled content, won by knockout, lost by knockout, lost on time; no question repeated across 24 rounds; identical replay from the same seed.
- **Random play**: 300 seeded battles of 1,500 arbitrary commands each, over a million invariant checks (HP in range and never rising, clocks never negative, one resolution per question, finished and paused battles never change, the result announced exactly once, knockout reason consistent with HP).

Failed: none.

Not run: nothing was skipped. Firefox and Safari remain untested (no UI change in this phase).

Found during the phase, all in test code rather than in the rules:
- A test helper measured thinking time 100 ms short. It now reads the question clock.
- The first version of the random-play test took 66 seconds. It now runs in about 10.
- One test scenario was wrong about which side would win on time; corrected after working the numbers.

### Untested or weakly tested edges

- `BattleManager.ts` lines 320 and 393: two defensive fallbacks (a character with no skills; a knockout with no surviving side). The character schema requires at least one skill and hits are applied one at a time, so neither can occur through valid content.
- `appStore.ts` line 32 (`clearSelection`) is unused until the results screen in Phase 3.
- Random play covers Solo only. Two answering sides are covered by three directed tests, not by random play.
- Floating-point time: clocks are compared with exact zero after clamping, which is safe, but response times can carry fractional milliseconds when the caller passes fractional steps.
- Time left over after a state ends is dropped (each `update` makes at most one move). At 60 updates per second this is at most one frame per transition.

## 5. Known issues and limitations

- No screen uses the rules yet; the game looks the same as after Phase 1.
- `difficulty` and the sound and quality settings in the configuration are stored but have no effect yet. `battleSpeed` does.
- Difficulty presets (easy, normal, hard) are not implemented.
- Per-character critical chance is not supported, by decision D8.
- Timed enemy attacks were removed from the configuration; they belong to the Boss mode in the backlog.
- The configuration cannot be edited, imported or exported yet (Phase 4).

## 6. Git

- Commit: `feat: implement quiz and battle domain` (see `git log`)
- Working tree: clean after the commit.

## 7. Acceptance criteria

- [x] Core rules can be tested without React or Phaser.
- [x] Exactly one answer is resolved per question.
- [x] Timer and timeout resolve exactly once.
- [x] Damage respects configured bounds.
- [x] HP and battle terminal states are deterministic.
- [x] Invalid transitions are rejected.
- [x] Unit tests for all rules and edge cases; TypeScript, lint, tests and build pass.
- [x] Domain modules reviewed for UI and rendering imports (enforced by lint).

## 8. Next phase proposal

Phase 3 — complete playable battle loop:
- Replace the question preview on the arena page with the quiz panel: prompt, four answer buttons, countdown, keyboard shortcuts.
- HP bars, names, battle clock, combo indicator, pause control.
- Drive the battle from a frame loop and forward its events to Phaser: attack, hit, victory and defeat animations for the procedural fighters, damage numbers.
- Feedback after each answer (correct answer, explanation, translation) with a continue button.
- Results screen with the summary and the list of missed questions; rematch and return to menu.
- Component tests for the battle screen and a Playwright test of the full path from menu to result at desktop and mobile sizes.
