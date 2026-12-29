# MASTER IMPLEMENTATION SPECIFICATION

## Japanese Quiz Fighting Game --- Product, Architecture, MVP Roadmap & Execution Rules

**Document purpose:** This is the master technical contract for Claude
Code. Use it as the single source of truth for architecture, scope,
implementation phases, verification, and acceptance criteria.

**Project status at document creation:** Phase 0 planning was reported
as complete. No application code had been implemented in the reported
baseline. Node.js availability and Git status must be checked on the
actual development machine before implementation.

------------------------------------------------------------------------

# 1. Product Vision

Build a browser-based 2D anime/RPG fighting game in which players answer
Japanese multiple-choice questions to attack opponents.

The game must make Japanese study engaging without sacrificing
correctness or maintainability. Game rules and quiz evaluation must be
independent of rendering, UI framework, and storage.

## 1.1 Core gameplay loop

1.  Player selects a game mode and fighter.
2.  The game loads a validated question set.
3.  A question appears with four answer choices.
4.  The player selects an answer before the timer expires.
5.  A correct answer triggers an attack. Faster correct answers deal
    more damage.
6.  Incorrect answers or timeouts trigger the configured
    penalty/opponent response.
7.  HP, combo, critical hits, and battle feedback are updated.
8.  The battle continues until victory, defeat, draw, or time limit.
9.  The result screen shows performance and learning statistics.
10. Incorrect questions can be reviewed and practiced again.

## 1.2 Product principles

-   Vietnamese is the default UI language; keep the architecture ready
    for English localization.
-   Start with procedural placeholder fighters. Replace them with custom
    sprites/sprite sheets without changing battle rules.
-   Keep game logic deterministic and independently testable.
-   Keep Japanese text, furigana, and answer choices in accessible DOM
    components where practical.
-   Use original question content. Do not bundle copyrighted JLPT exam
    papers without permission.
-   Do not claim a feature is complete unless it is implemented and
    verified.
-   Prefer small, reviewable phases over one large, risky
    implementation.

## 1.3 Initial product decisions

  -----------------------------------------------------------------------
  Topic                               Initial decision
  ----------------------------------- -----------------------------------
  Interface language                  Vietnamese first; English-ready

  Visual direction                    2D anime fighting game

  Initial fighters                    Procedural placeholders

  Future art                          Replaceable custom sprite sheets

  Game modes                          Solo MVP; architecture should allow
                                      PvP later

  Backend                             Not required for MVP

  Persistence                         IndexedDB in the user's browser

  Hosting                             GitHub Pages for a public
                                      repository; Cloudflare Pages if
                                      private hosting/build constraints
                                      require it

  Question content                    Original N5 starter questions

  Enemy behavior                      Enemy responds to wrong
                                      answers/timeouts in standard
                                      battle; timed enemy attacks
                                      reserved for a later Boss mode
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 2. MVP Scope

## 2.1 MVP must include

-   Main menu.
-   Fighter selection with at least two playable placeholder characters.
-   One standard Solo battle mode.
-   At least 20 original Japanese N5 questions.
-   Four answer options per question.
-   Question timer.
-   Player and opponent HP.
-   Speed-based damage.
-   Correct/incorrect/timeout feedback.
-   Combo tracking.
-   Critical-hit mechanic.
-   Basic attack and hit animations.
-   Victory, defeat, and draw handling.
-   Result summary.
-   Vietnamese UI.
-   English localization foundation.
-   Automated unit tests for core battle and quiz rules.
-   TypeScript validation, lint, tests, and production build.
-   Responsive layout for desktop and mobile-sized screens.

## 2.2 Explicitly out of MVP

Do not implement these unless the user approves a scope change:

-   Online multiplayer or matchmaking.
-   Accounts, cloud synchronization, or server-side database.
-   Real-time PvP networking.
-   Full character customization.
-   Complex skill trees or inventory.
-   Large-scale animated cinematic sequences.
-   OCR for scanned documents.
-   Payment, advertisements, or monetization.
-   Advanced Boss mode.
-   Full JLPT N4/N3 question libraries.

The architecture should not prevent these future features, but MVP
implementation must remain focused.

------------------------------------------------------------------------

# 3. Recommended Technology Stack

Use stable, compatible versions and record the actual versions in the
project documentation.

  -----------------------------------------------------------------------
  Area                    Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Language                TypeScript              Strict typing across
                                                  application

  Build tool              Vite                    Development server and
                                                  production build

  UI                      React                   Menus, question panels,
                                                  HUD, settings, results

  Game rendering          Phaser 3                Stage, fighters, attack
                                                  effects, hit effects

  Styling                 CSS Modules or Tailwind Responsive interface
                          CSS                     and visual system

  State                   Zustand or a small      UI/application state
                          Context-based store     only

  Persistence             IndexedDB via Dexie or  Local settings,
                          repository abstraction  progress, custom
                                                  question banks

  PDF import              PDF.js                  Text extraction from
                                                  text-based PDFs

  DOCX import             Mammoth                 DOCX text extraction

  XLSX import             SheetJS (`xlsx`)        Spreadsheet
                                                  import/export

  CSV import              A reliable CSV parser   CSV import/export

  Unit testing            Vitest                  Domain and application
                                                  tests

  UI testing              React Testing Library   Component behavior

  E2E testing             Playwright              Critical user flows

  Quality                 ESLint + TypeScript     Static checks

  CI                      GitHub Actions          Automated checks and
                                                  deployment
  -----------------------------------------------------------------------

Do not add dependencies without a reason. Before installing packages,
inspect the existing project and package manager state.

------------------------------------------------------------------------

# 4. Architecture

## 4.1 Required separation of concerns

Use five logical layers:

1.  **Core domain:** Pure TypeScript rules and entities. No React,
    Phaser, browser APIs, or database calls.
2.  **Application:** Use cases that coordinate domain rules,
    repositories, and application events.
3.  **Infrastructure:** IndexedDB, import/export parsers, file handling,
    and persistence implementations.
4.  **Game rendering:** Phaser scenes, fighter sprites, animation
    playback, and visual effects.
5.  **Presentation:** React pages, menus, HUD, question UI, settings,
    and results.

The core must not import or call rendering code. Rendering must not
calculate damage or decide whether an answer is correct.

## 4.2 Battle result and animation separation

Resolve the gameplay action first and produce a domain result/event.
Then let Phaser play the corresponding animation.

Example sequence:

-   User submits answer.
-   Application validates the answer.
-   Core calculates damage and updates battle state.
-   Core emits a result such as `PLAYER_ATTACK_RESOLVED`.
-   React updates HP and feedback.
-   Phaser plays the attack/hit animation.
-   Application advances to the next question after the
    animation/feedback phase.

Animations must never be the source of truth for HP or damage.

## 4.3 Suggested project structure

``` text
jp-game/
├── public/
│   ├── assets/
│   │   ├── fighters/
│   │   ├── backgrounds/
│   │   ├── effects/
│   │   ├── audio/
│   │   └── icons/
│   └── question-packs/
│       └── n5-starter.json
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── router/
│   │   └── providers/
│   ├── core/
│   │   ├── battle/
│   │   ├── quiz/
│   │   ├── damage/
│   │   ├── combo/
│   │   ├── character/
│   │   ├── config/
│   │   ├── stats/
│   │   └── events/
│   ├── application/
│   │   ├── use-cases/
│   │   ├── services/
│   │   └── ports/
│   ├── infrastructure/
│   │   ├── persistence/
│   │   ├── importers/
│   │   ├── exporters/
│   │   └── repositories/
│   ├── game/
│   │   ├── PhaserGame.tsx
│   │   ├── scenes/
│   │   ├── fighters/
│   │   ├── animations/
│   │   └── effects/
│   ├── components/
│   │   ├── common/
│   │   ├── menu/
│   │   ├── battle/
│   │   ├── quiz/
│   │   ├── results/
│   │   └── settings/
│   ├── pages/
│   ├── localization/
│   │   ├── vi.ts
│   │   └── en.ts
│   ├── styles/
│   ├── types/
│   └── main.tsx
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
│   ├── DEVELOPMENT_PLAN.md
│   ├── CHANGELOG.md
│   ├── ARCHITECTURE.md
│   └── TEST_REPORTS/
├── scripts/
├── .github/
│   └── workflows/
├── MASTER_IMPLEMENTATION.md
├── package.json
├── tsconfig.json
└── vite.config.ts
```

Adapt this structure if the repository already has a sound convention.
Do not move or delete existing files without explaining why and
obtaining approval when the change is destructive.

------------------------------------------------------------------------

# 5. Core Domain Design

## 5.1 Question model

Use a stable, validated data structure. Example:

``` ts
export type QuestionCategory =
  | "vocabulary"
  | "kanji"
  | "grammar"
  | "reading";

export interface QuizQuestion {
  id: string;
  level: "N5" | "N4" | "N3";
  category: QuestionCategory;
  prompt: string;
  furigana?: string;
  meaning?: string;
  options: [string, string, string, string];
  correctOptionIndex: 0 | 1 | 2 | 3;
  explanation?: string;
  source?: string;
  tags?: string[];
}
```

Validation requirements:

-   `id` must be unique within a question pack.
-   Exactly four non-empty options are required.
-   `correctOptionIndex` must be 0--3.
-   Level and category must be supported values.
-   Prompt must not be empty.
-   Invalid records must be rejected or quarantined with a useful error
    report.
-   Never silently guess the correct answer during import.

## 5.2 Character model

``` ts
export interface FighterDefinition {
  id: string;
  name: string;
  description?: string;
  portrait?: string;
  spriteSheet?: string;
  maxHp: number;
  baseDamage: number;
  speedBonus: number;
  criticalChance: number;
  criticalMultiplier: number;
}
```

Character definitions are data-driven. A character's visual asset must
be replaceable independently of its gameplay definition.

## 5.3 Battle state machine

Implement an explicit state machine. Suggested states:

``` text
IDLE
PREPARING
QUESTION_ACTIVE
ANSWER_RESOLVING
ATTACK_ANIMATION
FEEDBACK
NEXT_QUESTION
PAUSED
VICTORY
DEFEAT
DRAW
TIMEOUT
CANCELLED
```

Define valid transitions. Reject invalid transitions rather than
allowing arbitrary state mutation.

Important rules:

-   Only accept one answer submission per question.
-   Ignore or reject duplicate submissions.
-   Stop the question timer when the answer is resolved.
-   Pause must freeze the relevant battle timer.
-   A completed battle cannot accept further answers.
-   Timeout must resolve exactly once.
-   Handle simultaneous terminal conditions deterministically.

## 5.4 Damage formula

Initial formula:

``` text
speedDamage = baseDamage + speedBonus * remainingTime / timeLimit
clampedDamage = clamp(speedDamage, minDamage, maxDamage)
finalDamage = clampedDamage * comboMultiplier * criticalMultiplier * skillMultiplier
```

Apply rounding consistently and document whether rounding occurs before
or after multipliers. Ensure the result is an integer and never
negative.

Example values from the planning prototype using a 15-second limit:

                                                 Answer time   Example damage
  ---------------------------------------------------------- ----------------
                                                    1 second              143
                                                   5 seconds              117
                                                  14 seconds               57
    1 second, third consecutive correct answer, critical hit              258

These are illustrative values, not immutable constants. Put tuning
values in validated configuration and test the formula.

## 5.5 Combo rules

Define and test:

-   What counts as a combo.
-   Whether timeout breaks a combo.
-   Whether wrong answers break a combo.
-   Combo multiplier progression.
-   Maximum combo multiplier.
-   Whether a combo resets after a battle state transition.

Keep combo calculation in the core domain, not in React components.

## 5.6 Critical-hit rules

Define:

-   Critical chance range.
-   Critical multiplier.
-   Whether critical chance can be modified by character/configuration.
-   Deterministic random injection for tests.

Do not call `Math.random()` directly in business logic. Inject a
random-number provider or use a deterministic seedable abstraction.

------------------------------------------------------------------------

# 6. Battle Configuration

Provide validated settings for:

-   Battle duration.
-   Player HP and opponent HP.
-   Question timeout.
-   Base damage.
-   Speed bonus.
-   Minimum and maximum damage.
-   Combo progression and maximum multiplier.
-   Critical chance and multiplier.
-   Wrong-answer penalty.
-   Timeout penalty.
-   Feedback duration.
-   Animation duration or animation completion policy.

Allow configuration export/import as JSON. Validate imported settings
and show clear errors. Never overwrite valid settings with malformed
input.

------------------------------------------------------------------------

# 7. UI and Game Screens

## 7.1 Main menu

Include:

-   Game title/logo.
-   Start battle.
-   Practice.
-   Question bank management (may be a simple MVP entry point or
    deferred if not in MVP).
-   Settings.
-   Language selection.
-   Credits/about.

## 7.2 Fighter selection

-   Show at least two placeholder fighters.
-   Display name and basic stats.
-   Clearly indicate the selected fighter.
-   Prevent starting if required selection is missing.
-   Make it easy to replace placeholder visuals later.

## 7.3 Battle screen

Include:

-   Phaser stage for fighters and visual effects.
-   Player and opponent HP bars.
-   Character names.
-   Question prompt.
-   Four answer buttons.
-   Countdown timer.
-   Combo indicator.
-   Feedback for correct/incorrect/timeout.
-   Pause control.
-   Battle state indicator for accessibility/debugging where
    appropriate.

Japanese text must render correctly. Use suitable fonts and test
Japanese glyph coverage.

## 7.4 Results screen

Show:

-   Win/loss/draw.
-   Correct answers.
-   Incorrect answers.
-   Timeouts.
-   Accuracy.
-   Average response time.
-   Highest combo.
-   Questions answered.
-   Review incorrect questions action.
-   Return to menu.

------------------------------------------------------------------------

# 8. Question Bank Import and Export

Support the following formats in later phases:

-   JSON.
-   CSV.
-   XLSX.
-   PDF with selectable text.
-   DOCX.

Important constraints:

-   Scanned PDFs require OCR; do not claim scanned-PDF support unless
    OCR is implemented and tested.
-   Legacy `.doc` should be converted to `.docx` before import.
-   Document extraction may be ambiguous. Always show a preview and
    validation report before saving.
-   Do not silently infer answer keys or repair ambiguous questions.
-   Let users manually correct parsed questions.
-   Provide a downloadable template and example pack.
-   Export question packs in a documented JSON schema.

Import pipeline:

1.  Select file.
2.  Detect format.
3.  Parse into an intermediate representation.
4.  Normalize fields.
5.  Validate each record.
6.  Show valid/invalid counts and errors.
7.  Let user edit or remove invalid records.
8.  Confirm import.
9.  Save through repository interface.
10. Show import summary.

------------------------------------------------------------------------

# 9. Persistence and Data Ownership

For MVP, use browser-local IndexedDB.

Persist:

-   User settings.
-   Imported question packs.
-   Practice history.
-   Incorrect-question list.
-   Basic progress/statistics.

Use repository interfaces so storage can later be replaced by a backend.

Static hosting does not automatically synchronize data across browsers
or users. Each browser has its own local IndexedDB. If a shared question
bank is required without a backend, package question banks as static
JSON files in the repository. Do not describe local browser storage as
cloud storage.

A static-site admin PIN is not real security. Do not store secrets or
rely on a client-side PIN to protect sensitive data.

------------------------------------------------------------------------

# 10. Visual and Asset Strategy

## 10.1 MVP visual direction

-   2D anime fighting-game presentation.
-   Clear character silhouettes.
-   Strong attack/hit feedback.
-   Readable question panel.
-   Responsive layout.
-   Lightweight placeholder art before custom assets are ready.

## 10.2 Asset pipeline

Use a consistent asset naming convention and central asset manifest.
Keep fighter definitions separate from file paths.

Suggested animation labels:

-   `idle`
-   `attack`
-   `hit`
-   `victory`
-   `defeat`

Provide fallback visuals if an asset is missing. Missing art must not
crash the battle.

Do not spend the MVP phase building a full animation editor or complex
asset pipeline.

------------------------------------------------------------------------

# 11. Localization and Japanese Text

-   Vietnamese is the default language.
-   English is supported through a localization dictionary.
-   Do not hardcode UI strings throughout components.
-   Japanese question text must remain unchanged when switching UI
    language.
-   Test Japanese characters, punctuation, kana, kanji, and furigana.
-   Provide readable line wrapping and avoid clipping long
    questions/options.

------------------------------------------------------------------------

# 12. Testing Strategy

## 12.1 Unit tests

At minimum, test:

-   Question validation.
-   Correct/incorrect answer evaluation.
-   Duplicate answer submission prevention.
-   Timer expiration.
-   Damage formula boundaries.
-   Faster answer produces greater or equal damage under the same
    configuration.
-   Minimum/maximum damage clamping.
-   Combo increment/reset.
-   Critical-hit calculation using deterministic random values.
-   HP cannot fall below zero.
-   Victory/defeat/draw resolution.
-   Invalid battle-state transitions.
-   Configuration validation.
-   Import validation and malformed records.

## 12.2 Integration tests

Test:

-   Starting a battle with a valid question pack.
-   Resolving correct and incorrect answers.
-   Timeout flow.
-   Battle ending and results generation.
-   Saving and loading settings/progress.
-   Import preview and confirmation.

## 12.3 End-to-end tests

Critical user flow:

1.  Open app.
2.  Start a Solo battle.
3.  Select a fighter.
4.  Answer a question correctly.
5.  Verify opponent HP decreases.
6.  Answer incorrectly or allow timeout.
7.  Verify expected penalty/response.
8.  Complete a battle.
9.  Verify results screen.
10. Restart or return to menu.

Test at desktop and mobile viewport sizes.

------------------------------------------------------------------------

# 13. Mandatory Verification Protocol

At the end of every implementation phase, Claude Code must perform and
report the following checks. Adapt command names to the actual package
scripts, but do not silently omit a check.

1.  Review changed files and remove dead/debug code.

2.  Run TypeScript validation:

    ``` bash
    npx tsc --noEmit
    ```

3.  Run lint:

    ``` bash
    npx eslint .
    ```

4.  Run unit tests:

    ``` bash
    npm run test
    ```

5.  Run integration/E2E tests when relevant.

6.  Run production build:

    ``` bash
    npm run build
    ```

7.  Manually verify the phase's acceptance criteria in the browser.

8.  Check browser console for errors.

9.  Check responsive behavior if UI changed.

10. Update `DEVELOPMENT_PLAN.md`.

11. Update `CHANGELOG.md`.

12. Record test output and known limitations.

13. Commit the completed phase as a Git checkpoint.

If a command cannot run, report the exact reason and do not mark the
phase fully verified. Never fabricate test results.

------------------------------------------------------------------------

# 14. MVP Roadmap and Phase Gates

Each phase is a separate delivery. Complete the phase, verify it,
document it, and stop for user review before starting the next phase
unless the user explicitly authorizes multiple phases.

## Phase 0 --- Repository and environment audit

### Tasks

-   Inspect the project directory and all existing files.
-   Check Git status and existing history.
-   Check whether Node.js and npm are installed.
-   Check available package managers.
-   Check operating system and shell.
-   Review existing `DEVELOPMENT_PLAN.md` and `CHANGELOG.md`.
-   Confirm the actual project root.
-   Identify conflicts between existing code/docs and this master
    specification.
-   Do not overwrite or delete user work.

### Acceptance criteria

-   A concise environment report exists.
-   Existing files and Git state are documented.
-   Required dependencies and missing dependencies are identified.
-   No application code is changed without approval if the repository
    contains unreviewed existing work.

### Verification

-   `node --version` if Node exists.
-   `npm --version` if npm exists.
-   `git status --short` if Git is initialized.
-   Confirm project root and package manager.

### Gate

Stop and report. Ask before installing system-level dependencies if
Node.js is missing. If Node is already installed and compatible, do not
reinstall it.

## Phase 1 --- Project foundation and playable MVP skeleton

### Tasks

-   Initialize or repair Vite + React + TypeScript project.
-   Configure strict TypeScript.
-   Configure linting and Vitest.
-   Set up the proposed directory structure.
-   Add application shell and routing/navigation.
-   Add Vietnamese localization foundation and English dictionary
    structure.
-   Create main menu.
-   Create fighter selection with two placeholder fighters.
-   Create Phaser integration with a simple stage and placeholder
    fighter visuals.
-   Add basic responsive styling.
-   Add a minimal original N5 question pack with at least 20 validated
    questions.

### Acceptance criteria

-   App starts locally.
-   Main menu renders.
-   User can enter fighter selection.
-   Two fighters can be selected.
-   A battle scene can be opened.
-   Japanese text displays correctly.
-   No console errors during the basic flow.

### Verification

-   TypeScript, lint, unit tests, build.
-   Browser smoke test.
-   Confirm 20+ valid N5 questions.
-   Verify desktop and mobile layout.

### Gate

Stop. Report files changed, commands/results, screenshots or
reproducible manual steps, and known issues. Do not start Phase 2
without approval.

## Phase 2 --- Core quiz and battle domain

### Tasks

-   Implement question model and validation.
-   Implement battle state machine.
-   Implement answer evaluation.
-   Implement timer behavior.
-   Implement damage formula and configuration.
-   Implement HP and terminal-state resolution.
-   Implement combo and critical-hit rules.
-   Inject deterministic randomness for tests.
-   Keep all rules in pure TypeScript modules.

### Acceptance criteria

-   Core rules can be tested without React or Phaser.
-   Exactly one answer is resolved per question.
-   Timer and timeout resolve exactly once.
-   Damage respects configured bounds.
-   HP and battle terminal states are deterministic.
-   Invalid transitions are rejected.

### Verification

-   Unit tests for all rules and edge cases.
-   TypeScript, lint, tests, build.
-   Review domain modules for UI/rendering imports.

### Gate

Stop and report test coverage and any untested edge cases. Wait for
approval.

## Phase 3 --- Complete playable battle loop

### Tasks

-   Connect React quiz UI to application use cases.
-   Connect battle domain events to Phaser animation playback.
-   Display player/opponent HP.
-   Display question, four answers, and countdown.
-   Implement correct/incorrect/timeout feedback.
-   Implement attack, hit, and idle placeholder animations.
-   Implement pause/resume if included in the approved MVP scope.
-   Implement victory, defeat, and draw screens.
-   Implement battle result summary.

### Acceptance criteria

-   A user can complete a full battle from menu to result.
-   Correct answers cause player attacks.
-   Faster correct answers deal more damage according to the formula.
-   Wrong answers/timeouts follow configured behavior.
-   Animations do not control gameplay calculations.
-   No duplicate answer or timer race conditions.

### Verification

-   Integration tests for battle flow.
-   E2E critical path.
-   Manual browser test.
-   TypeScript, lint, tests, build.
-   Check console and responsive layout.

### Gate

Stop and request review before adding persistence or import features.

## Phase 4 --- Persistence, settings, and learning feedback

### Tasks

-   Implement repository interfaces.
-   Implement IndexedDB storage.
-   Persist settings and question packs.
-   Persist basic progress and battle statistics.
-   Add incorrect-question review.
-   Add practice mode if it fits the approved MVP schedule.
-   Add settings UI and validated JSON configuration import/export.

### Acceptance criteria

-   Data remains after page reload in the same browser.
-   Invalid settings imports are rejected with clear errors.
-   User can review incorrect questions.
-   Storage failures are handled without crashing the app.
-   UI clearly states that data is stored locally.

### Verification

-   Repository unit/integration tests.
-   Reload persistence test.
-   Malformed configuration tests.
-   TypeScript, lint, tests, build.
-   Manual settings and review flow.

### Gate

Stop and report persistence limitations and data behavior. Wait for
approval.

## Phase 5 --- Question bank import/export

### Tasks

-   Implement JSON import/export.
-   Implement CSV import/export.
-   Implement XLSX import/export.
-   Implement DOCX extraction.
-   Implement text-based PDF extraction.
-   Add preview, validation, correction, and confirmation workflow.
-   Add downloadable templates and sample files.
-   Keep OCR and legacy DOC conversion explicitly unsupported unless
    separately approved and implemented.

### Acceptance criteria

-   Supported formats produce a preview before saving.
-   Invalid rows/records are identified.
-   Correct answer is never guessed silently.
-   User can correct or remove invalid records.
-   Exported JSON matches the documented schema.
-   Unsupported formats produce clear explanations.

### Verification

-   Test valid, malformed, empty, and partially invalid files.
-   Test duplicate question IDs.
-   Test Japanese text and encoding.
-   Test PDF/DOCX extraction limitations.
-   TypeScript, lint, tests, build.

### Gate

Stop and provide a format-by-format compatibility report. Wait for
approval.

## Phase 6 --- Polish, deployment, and release

### Tasks

-   Improve visual consistency and responsiveness.
-   Optimize asset sizes and loading.
-   Add loading/error/empty states.
-   Check keyboard navigation and accessible labels.
-   Configure production base path for GitHub Pages.
-   Configure GitHub Actions build/deploy workflow.
-   Document deployment and local development.
-   Verify clean clone/install/build.
-   Create release notes and final test report.

### Acceptance criteria

-   Production build succeeds.
-   Hosted app loads assets correctly under the configured base path.
-   Core game flow works in production.
-   No critical console errors.
-   README explains setup, testing, deployment, data storage, and
    limitations.
-   Known issues are documented.

### Verification

-   Clean install.
-   Full test suite.
-   Production build.
-   Production deployment smoke test.
-   Desktop/mobile manual test.
-   Final Git status and release commit/tag as approved.

### Gate

Provide final release report and wait for user acceptance.

------------------------------------------------------------------------

# 15. Git and Change Management

-   Initialize Git only after checking whether a repository already
    exists.
-   Never overwrite existing user changes.
-   Commit a clean baseline before major implementation where possible.
-   Commit after each approved phase.
-   Use meaningful commit messages, for example:
    -   `docs: add master implementation specification`
    -   `feat: create application foundation`
    -   `feat: implement quiz and battle domain`
    -   `feat: connect playable battle loop`
    -   `feat: persist settings and progress`
    -   `feat: add question bank import and export`
    -   `build: configure production deployment`
-   Do not amend or rewrite user commits unless explicitly requested.
-   Keep `DEVELOPMENT_PLAN.md` as the live progress tracker.
-   Keep `CHANGELOG.md` as a chronological record of user-visible
    changes.

------------------------------------------------------------------------

# 16. Claude Code Execution Rules

Claude Code must follow these rules throughout the project:

1.  Read this entire `MASTER_IMPLEMENTATION.md` before coding.
2.  Read `DEVELOPMENT_PLAN.md` and `CHANGELOG.md`.
3.  Inspect the actual repository before assuming its state.
4.  Do not assume Node.js is missing; check first.
5.  Do not reinstall Node.js if a compatible version is already
    available.
6.  Ask for authorization before installing system-level dependencies or
    changing global environment settings.
7.  Do not implement all phases in one run.
8.  Work only on the current approved phase.
9.  Before editing, state the planned files and intended changes.
10. Preserve existing working functionality.
11. Avoid large rewrites when a targeted change is sufficient.
12. Use strict TypeScript and meaningful types; avoid `any` unless
    justified and documented.
13. Keep domain logic independent of React, Phaser, and storage.
14. Add tests alongside new domain behavior.
15. Run the full mandatory verification protocol at each phase gate.
16. Fix failures introduced by the current phase before reporting
    completion.
17. Never claim tests passed unless they were actually run and passed.
18. Update development and changelog documentation.
19. Commit the completed phase if Git is available and the working tree
    is safe.
20. Stop at the phase gate and wait for user approval.

## Required phase report template

At the end of every phase, provide:

``` text
PHASE:
STATUS: Complete / Partial / Blocked

1. Implemented
- ...

2. Files created or modified
- ...

3. Verification
- TypeScript:
- ESLint:
- Unit tests:
- Integration/E2E:
- Production build:
- Manual checks:

4. Test results
- Passed:
- Failed:
- Not run (with reason):

5. Known issues and limitations
- ...

6. Git
- Commit:
- Working tree:

7. Acceptance criteria
- [x] ...
- [ ] ...

8. Next phase proposal
- ...
```

Do not proceed to the next phase until the user explicitly approves it.

------------------------------------------------------------------------

# 17. First Execution Prompt

Use the following prompt when starting Claude Code:

> Read `MASTER_IMPLEMENTATION.md`, `DEVELOPMENT_PLAN.md`, and
> `CHANGELOG.md` completely. Treat `MASTER_IMPLEMENTATION.md` as the
> master technical contract.
>
> Start with **Phase 0 only**. Inspect the repository, existing files,
> Git state, Node.js/npm versions, and project environment. Do not
> assume the project is empty and do not overwrite existing work.
>
> If Node.js is already installed at a compatible version, use it. If a
> system-level dependency is missing, explain the reason and ask for
> permission before installing it.
>
> Compare the actual repository state against the roadmap. Report
> conflicts, missing prerequisites, risks, and the exact proposed
> changes for Phase 1.
>
> Do not implement Phase 1 yet. Do not install dependencies or modify
> application code during this audit unless necessary and explicitly
> approved.
>
> Finish with the required phase report and wait for my approval.

------------------------------------------------------------------------

# 18. Definition of Done

A phase is complete only when:

-   Its acceptance criteria are satisfied.
-   Relevant automated tests pass.
-   TypeScript, lint, and production build checks pass, or any blocked
    check is clearly reported.
-   Manual verification is performed for user-visible behavior.
-   Documentation is updated.
-   Known limitations are listed.
-   Git checkpoint is created when safe and available.
-   The phase report is delivered.
-   Claude stops and waits for approval.

**The project is not complete merely because the development server
starts or the UI looks correct. The game rules, data validation,
persistence behavior, and production build must also be verified.**
