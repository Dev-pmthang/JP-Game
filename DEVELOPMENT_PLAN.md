# Japanese Quiz Battle — Development Plan

Status: **All six phases complete. After the roadmap: 1.1.0 two-player battles between two machines; 1.6.0 background music and sound effects (see `docs/reports/SOUND_REPORT.md`); 1.5.0 twenty stage fighters (see `docs/reports/ROSTER_REPORT.md`); 1.4.0 the jointed arena and finishers; 1.3.0 the illustrated fighters Momo and Yuki and ultimate moves; 1.2.0 special moves, the fighters page and sprite-sheet artwork (see `docs/RELEASE_NOTES.md` and `docs/reports/SKILLS_REPORT.md`)** (all phases pre-approved by the owner on 2026-12-29)
Contract: `MASTER_IMPLEMENTATION.md`
Last updated: 2026-12-29

A 2D side-view RPG fighting game in which every attack is earned by answering a Japanese multiple-choice question. It ships as a static website with no backend.

---

## 1. Current state

| Item | State |
|---|---|
| Contract | `MASTER_IMPLEMENTATION.md` is the master specification. Where this plan and the master differ, the master wins, except for the two decisions recorded in section 12 (question format and fighter stats). |
| Project root | `C:\CTY_AUTONOMUS\MT\APP\JP_GAME`, Git repository on `main` |
| Tools | Node.js 26.15.1, npm 11.21.3, Git 2.55.0 |
| Phase reports | `docs/reports/` |
| Art, audio | None supplied; fighters are procedural (risk R1). No audio yet. |
| Questions | 24 original N5 questions bundled in `public/question-packs/n5-starter.json` |

Installed versions (pinned by `package-lock.json`): TypeScript 6.0.3, Vite 8.4, React 19.3, React Router 7.18, Phaser 3.90, Tailwind CSS 4.3, Zod 4.6, Zustand 5.1, Vitest 5.1, Testing Library 16.3, Playwright 1.66, ESLint 10.17 with typescript-eslint 8.79, Noto Sans JP (variable) 6.0.

TypeScript stays on the 6.0 line because typescript-eslint 8 does not support TypeScript 7 yet.

---

## 2. Decisions that shape everything else

These are the choices that are expensive to change later. Section 12 records the decisions taken.

1. **Five layers, one direction of dependency.** `core` (pure TypeScript rules) knows nothing about React, Phaser or the browser. `application` coordinates use cases and ports, `infrastructure` implements them, `game` (Phaser) and the React presentation layer listen to `core`; `core` never calls them. This is what keeps damage maths out of animations.
2. **Phaser draws the fight, React draws the words.** The stage, fighters and skill effects are Phaser. The question, the four answers, HP bars, timer and every menu are React DOM laid over the canvas. Japanese text, furigana (`<ruby>`), long explanations, responsive layout and accessibility are all far better in DOM than in canvas text.
3. **The battle is an event stream.** `BattleManager` resolves an answer into a result (`damage`, `critical`, `combo`, new HP) and emits it. Phaser plays the matching animation; React updates the HUD. Animations never compute anything.
4. **Game modes are data, not code branches.** Practice, Battle, Survival, Time Attack, Boss and Review are six `ModeRules` objects run by the same `BattleManager`.
5. **Characters, question sets and settings are content.** They are JSON validated at load. Adding a character or a set needs no engine change.
6. **Storage sits behind repository interfaces.** IndexedDB today; a remote database later means writing one new adapter.
7. **Hash routing and relative asset paths.** The same build then runs on GitHub Pages, Cloudflare Pages, Netlify, Vercel or from a subfolder, with no server rewrite rules.

---

## 3. Technology

| Concern | Choice | Why |
|---|---|---|
| Language / build | TypeScript (strict), Vite | Requested; fast static builds. |
| UI | React, Tailwind CSS | Requested. |
| Game rendering | Phaser 3 (latest 3.x) | Requested. Tweens, particles, scale manager and sprite animation cover all needs. |
| App state | Zustand | Small store for screen-level state; battle state lives in `core`. |
| Routing | React Router, `HashRouter` | No SPA fallback needed on any host. |
| Validation | Zod | One definition gives both the TypeScript type and the runtime validator, for questions, characters and config. |
| IndexedDB | Dexie | Indexed queries (by set, by level, by review priority) and bulk writes with little code. |
| PDF text | `pdfjs-dist` | Requested. Loaded only when a PDF is imported. |
| DOCX text | `mammoth` | Requested. Loaded on demand. |
| CSV | `papaparse` | Handles quoting, BOM and UTF-8 correctly. |
| XLSX | SheetJS Community Edition | Installed from the vendor's own tarball: the copy on the npm registry is years out of date and has known advisories. Loaded on demand. |
| Audio | Phaser sound + Web Audio; Web Speech API for pronunciation | Japanese text-to-speech is free and built into browsers; a question may also carry its own audio file. |
| Tests | Vitest, React Testing Library, Playwright | Unit tests for `core`, component tests in jsdom, browser tests against the production build using the installed Edge. |
| Lint | ESLint with typescript-eslint | Static checks and the layer-boundary rules. |
| Japanese typeface | Noto Sans JP (variable), bundled | Japanese renders identically on devices with no Japanese font installed; only the glyph ranges in use are downloaded. |

Exact versions are pinned by the lockfile; section 1 lists them. No paid service or API key is involved anywhere.

Deliberately not used: a backend, a state-machine library, an animation library besides Phaser, a UI component kit, Howler.

---

## 4. Architecture

```
┌──────────────────────── ui (React + Tailwind) ────────────────────────┐
│ Menus · Character select · Battle HUD · Results · Stats · Admin       │
└───────▲──────────────────────────┬────────────────────────────────────┘
        │ events                   │ commands (start, answer, pause)
┌───────┴──────────────────────────▼────────────────────────────────────┐
│ core (pure TypeScript — no DOM, no React, no Phaser)                  │
│ BattleManager · QuizManager · DamageCalculator · CharacterManager     │
│ ConfigManager · QuestionBankManager · StatsManager · validation       │
└───────┬──────────────────────────▲────────────────────────────────────┘
        │ events                   │ repository interfaces
┌───────▼───────────────┐  ┌───────┴───────────────┐  ┌─────────────────┐
│ game (Phaser 3)       │  │ storage               │  │ importers       │
│ BattleScene · Fighter │  │ IndexedDB adapter     │  │ PDF · DOCX · CSV│
│ AnimationManager · FX │  │ Preferences · Seeding │  │ XLSX · JSON     │
│ AudioManager          │  │                       │  │ question parser │
└───────────────────────┘  └───────────────────────┘  └─────────────────┘
```

### Module responsibilities

| Module | Layer | Responsibility |
|---|---|---|
| Game Engine | game | Creates and destroys the Phaser instance, scaling, scene lifecycle. |
| Battle Manager | core | Battle state machine, HP, combo, timers, win/loss, mode rules. Emits events. |
| Quiz Manager | core | Builds the question queue for a battle: filter, shuffle, no repeats, answer-order shuffle, grading. |
| Damage Calculator | core | One pure function. The only place damage is computed. |
| Character Manager | core | Loads and validates character definitions, resolves their question sets and skills. |
| Animation Manager | game | Maps a character's animation states and skill effects to Phaser animations, tweens and particles. |
| Question Bank Manager | core | CRUD, duplicate, search, filter, assign sets to characters, import/export. |
| Document Import Manager | importers | File → text → candidate questions → preview → validated save. |
| Configuration Manager | core | Defaults, presets, validation, import/export, restore. |
| Learning Statistics Manager | core | Records attempts, computes aggregates, maintains the review queue. |
| Local Storage Manager | storage | Repository implementations on IndexedDB; small preferences in LocalStorage. |
| Audio Manager | game | Sound effects, music, pronunciation, volume and mute. |

### Battle flow

Implemented in Phase 2 as an explicit state machine (`src/core/battle/stateMachine.ts`); any move not in its table is rejected.

```
idle → preparing → questionActive → answerResolving → attackAnimation → feedback → nextQuestion → questionActive → …
                                                                     ↘ victory | defeat | draw (knockout)
paused ⇄ preparing | questionActive | attackAnimation | feedback        cancelled ← any unfinished state
```

- `questionActive` ends on an answer or on the question timeout, each resolved exactly once. It also ends the battle directly if the battle clock runs out mid-question.
- `answerResolving` and `nextQuestion` are decision points passed through without waiting. HP, combo and the result are final at `answerResolving`, before any animation.
- `attackAnimation` waits for the renderer to report completion, or for `attackAnimationDuration`, whichever comes first. A knockout is declared when it ends.
- `feedback` lasts `feedbackDuration` after a mistake when feedback is immediate, otherwise `delayBetweenQuestions`; the player can skip it.
- `nextQuestion` applies the time limit and the question limit: the side with the larger share of its HP wins; equal shares draw.
- Victory and defeat are from the left side's point of view. A battle that ends on time has the reason `time`; there is no separate timeout state.
- When several endings coincide, knockout beats time, which beats the question limit. A question timeout is resolved before a time limit that expires in the same instant.

**Timing.** The battle clock and question clock run only while a question is active. The battle is advanced by `update(elapsedMs)` calls, so tests run without waiting and a pause freezes everything exactly.

**Commands.** `start`, `submitAnswer(side, answerId)`, `update`, `completeAnimation`, `skipFeedback`, `pause`, `resume`, `cancel`. A command that does not fit the current state returns a rejection with a reason (`invalid_state`, `battle_over`, `already_answered`, `side_does_not_answer`, `unknown_answer`) and changes nothing. Commands name a side, so a second answering player needs no rule changes.

**Combo.** Consecutive correct answers by one side in one battle. A wrong answer or a timeout resets it to zero; pausing does not affect it. The first correct answer deals normal damage; each further one adds `comboStep` to the multiplier up to `comboMaxMultiplier`.

**Critical hits.** One roll per correct answer from an injected, seedable random source; critical when the roll is below `criticalChance`. Characters do not change the chance. Mistakes never consume a roll.

---

## 5. Folder structure

The five layers of the master specification. Dependencies point inward: `core` imports nothing from the other layers.

```
JP_GAME/
├─ public/
│  ├─ data/
│  │  ├─ manifest.json           Central list of bundled content files
│  │  └─ characters.json         Fighter definitions
│  ├─ question-packs/
│  │  └─ n5-starter.json
│  └─ assets/                    icons/ now; fighters/, backgrounds/, effects/, audio/ later
├─ src/
│  ├─ core/                      1. Domain: pure TypeScript, no React, Phaser, browser or storage
│  │  ├─ schemas/                Zod schemas and inferred types (question, character, config, manifest)
│  │  ├─ battle/                 State machine, BattleManager, sides, battle types and events
│  │  ├─ quiz/                   QuizManager and answer evaluation
│  │  ├─ damage/                 DamageCalculator and the critical-hit roll
│  │  ├─ combo/                  Combo rules
│  │  ├─ stats/                  Results summary
│  │  ├─ import/                 Drafts, validation, table/JSON/free-text readers, pack building and export rows
│  │  ├─ progress/               Per-question progress, review rule, battle records, overall statistics
│  │  ├─ config/                 Difficulty presets
│  │  ├─ character/              Question pool for a character, pack selection
│  │  └─ util/                   Seedable random source, event emitter, furigana parser
│  ├─ application/               2. Use cases, ports and UI/application state
│  │  ├─ ports/                  ContentRepository, Storage (settings, progress, question packs), QuestionFiles (import and export)
│  │  ├─ services/               Cross-file content checks, frame ticker, configuration file reading and writing
│  │  ├─ use-cases/              createSoloBattle, recordBattle
│  │  └─ store/                  Zustand store (language, furigana, fighter selection, last result)
│  ├─ infrastructure/            3. Implementations of ports
│  │  ├─ repositories/           StaticContentRepository (bundled JSON)
│  │  ├─ storage/                IndexedDB storage (Dexie) and the in-memory fallback
│  │  └─ importers/              CSV, XLSX, DOCX and PDF readers; text decoding; CSV and XLSX writers
│  ├─ game/                      4. Phaser: stage scene, fighter views, backdrop, impact effects
│  ├─ components/                5. Presentation: common/, menu/, quiz/ (QuizPanel, AnswerGrid, AnswerNotes), battle/ (HUD, pause overlay)
│  ├─ pages/                     Main menu, fighter selection, arena, results, practice, review, progress, question packs, import, settings, about
│  ├─ localization/              vi.ts (default, defines the dictionary type), en.ts
│  ├─ app/                       App shell, router, providers
│  ├─ styles/
│  └─ main.tsx
├─ tests/
│  ├─ unit/                      Vitest, Node
│  ├─ integration/               Vitest; component tests use jsdom and Testing Library
│  └─ e2e/                       Playwright against the production build, desktop and mobile
├─ docs/reports/                 One report per phase, with screenshots
├─ MASTER_IMPLEMENTATION.md
├─ DEVELOPMENT_PLAN.md
├─ CHANGELOG.md
└─ README.md
```

Boundaries are enforced by ESLint (`eslint.config.js`): `src/core` may not import React, Phaser, Zustand, Dexie, browser globals or any outer layer; `src/game` may not import pages, application or infrastructure.

---

## 6. Data schemas

All schemas carry `schemaVersion` so stored and imported data can be migrated.

### 6.1 Question

```jsonc
{
  "id": "N5_001",                 // required; letters, digits, _ and -; unique within its set
  "level": "N5",                  // N5 | N4 | N3 | N2 | N1 | custom label
  "category": "grammar",          // grammar | vocabulary | kanji | reading | listening | other
  "question": "私は毎日学校___行きます。",
  "furigana": "私[わたし]は毎日[まいにち]学校[がっこう]___行[い]きます。",  // optional
  "translation": { "vi": "Tôi đi học mỗi ngày.", "en": "I go to school every day." },  // optional
  "answers": [
    { "id": "A", "text": "に" },
    { "id": "B", "text": "を" },
    { "id": "C", "text": "で" },
    { "id": "D", "text": "が" }
  ],
  "correctAnswer": "A",
  "explanation": { "vi": "に chỉ điểm đến.", "en": "に marks a destination." },   // optional
  "difficulty": 1,                // 1–5
  "timeLimit": 15,                // optional; overrides the configured question timeout
  "audio": "",                    // optional URL or asset path; otherwise text-to-speech is offered
  "image": "",                    // optional
  "tags": [],                     // optional
  "status": "ready",              // ready | needs_review
  "reviewNotes": []               // reasons the importer flagged it
}
```

Notes:
- `furigana` uses `漢字[かんじ]` notation and is rendered with `<ruby>`. A plain kana reading is also accepted and shown as a line under the question.
- `translation` and `explanation` accept either a plain string (as in the brief's example) or a language map. Character names, titles, descriptions and skill names work the same way; a `ja` entry may carry furigana.
- Questions with `status: "needs_review"` are stored but never served in a battle.
- Answer order is shuffled at display time by default; the stored `A`–`D` ids do not change.

Validation rules (errors block saving; they are reported per question with the field name):

| Rule | Error |
|---|---|
| `id` missing, malformed, or duplicated within the set | Invalid question ID |
| `question` empty | Missing question text |
| Not exactly four answers | Wrong number of choices |
| Answer ids not exactly A, B, C, D, each once | Duplicate or invalid answer ID |
| Any answer text empty | Missing answer |
| Two answers with identical text | Duplicate answer text (warning) |
| `correctAnswer` missing or not one of the answer ids | Missing or invalid correct answer |
| `difficulty` outside 1–5, `timeLimit` not positive | Out of range |

### 6.2 Question set

```jsonc
{
  "schemaVersion": 1,
  "id": "set_n5_starter",
  "name": "JLPT N5 Starter",
  "description": "",
  "level": "N5",
  "tags": ["grammar", "vocabulary"],
  "source": "bundled",            // bundled | user | imported:<filename>
  "createdAt": "2026-12-29T00:00:00Z",
  "updatedAt": "2026-12-29T00:00:00Z",
  "questions": [ /* Question[] */ ]
}
```

In IndexedDB, sets and questions are stored in separate tables (questions indexed by `setId`, `level`, `category`, `status`). The nested form above is the import/export file format.

### 6.3 Character

```jsonc
{
  "schemaVersion": 1,
  "id": "char_akari",
  "name": "Akari",
  "title": "N5 Challenger",
  "level": "N5",
  "description": "A beginner swordswoman who fights with basic grammar.",
  "questionSetIds": ["set_n5_starter"],     // one or more; merged for battle
  "questionFilter": { "categories": [], "minDifficulty": 1, "maxDifficulty": 5 },  // optional
  "stats": { "hpMultiplier": 1.0, "attackMultiplier": 1.0 },
  "roles": ["player", "enemy"],             // may also include "boss"
  "skills": [
    {
      "id": "flame_slash",
      "name": "炎斬り",
      "element": "fire",                    // fire | ice | lightning | slash | arcane | beam
      "effect": "fire_slash",               // key of a registered visual effect
      "damageMultiplier": 1.0,
      "sound": "sfx_fire",
      "trigger": "normal"                   // normal | critical | combo
    }
  ],
  "visual": {
    "type": "procedural",                   // procedural | spritesheet | atlas
    "palette": { "primary": "#ff3b6b", "secondary": "#22d3ee", "glow": "#f0abfc" },
    "portrait": "assets/characters/akari/portrait.png",
    "sheet": "",                            // for spritesheet/atlas types
    "frameWidth": 0, "frameHeight": 0,
    "animations": {                         // idle, attack, skill, hit, victory, defeat
      "idle":   { "frames": [0, 5],  "frameRate": 8,  "repeat": -1 }
    }
  }
}
```

A skill carries a multiplier and a visual key, never a damage number. The six effect types in the brief are registered effects in `game/fx`; a new effect is one new file plus a registry entry. The `spritesheet` and `atlas` visual types are the route for custom art later.

### 6.4 Battle configuration

```jsonc
{
  "schemaVersion": 1,
  "difficulty": "normal",                   // easy | normal | hard | custom
  "battle": {
    "duration": 180,                        // seconds; 0 = no battle timer
    "playerHP": 1000,
    "enemyHP": 1000,
    "maxQuestions": 0,                      // 0 = unlimited
    "questionTimeout": 15,
    "attackAnimationDuration": 0.9,         // longest wait for the attack animation
    "delayBetweenQuestions": 1.5,
    "feedbackDuration": 6,                  // after a mistake, with immediate feedback
    "introDuration": 1.5,
    "shuffleAnswers": true
  },
  "damage": {
    "baseDamage": 50,
    "minDamage": 20,
    "maxDamage": 150,
    "speedBonus": 100,
    "wrongAnswerPenalty": 30,
    "timeoutPenalty": 30,
    "criticalChance": 0.1,
    "criticalMultiplier": 1.5,
    "comboStep": 0.1,                       // added per consecutive correct answer after the first
    "comboMaxMultiplier": 2.0
  },
  "learning": {
    "feedback": "immediate"                 // immediate | afterBattle | none
  },
  "game": {
    "soundEffects": true,
    "music": true,
    "animationQuality": "high",             // low | medium | high
    "effectsIntensity": 1.0,                // 0–1
    "battleSpeed": 1.0                      // 0.5–2
  }
}
```

- The brief's example file is valid against this schema: missing fields take defaults.
- `easy`, `normal` and `hard` are sets of overrides applied on top of the defaults. Editing any overridden value switches `difficulty` to `custom`.
- Validation checks types, ranges, and cross-field rules (`minDamage ≤ maxDamage`, HP > 0, timeout > 0, chance within 0–1). An invalid file is rejected whole, with a list of the problems; nothing is partially applied.
- Device preferences (sound, music, quality, language) are also mirrored in LocalStorage so they apply before IndexedDB opens.

---

## 7. Damage formula

One pure function in `core/battle/DamageCalculator.ts`:

```
timeRatio  = clamp(remainingTime / questionTimeLimit, 0, 1)
speedHit   = clamp(baseDamage + speedBonus × timeRatio, minDamage, maxDamage)
comboMult  = min(1 + comboStep × (combo − 1), comboMaxMultiplier)
critMult   = criticalMultiplier if random() < criticalChance else 1
damage     = round(speedHit × comboMult × critMult × skill.damageMultiplier × attacker.attackMultiplier)
```

- `minDamage` and `maxDamage` bound the speed-based hit. Combo, critical and skill multipliers apply afterwards, so a critical or a combo is always visible in the number. (Clamping after the multipliers would erase them on fast answers.)
- Incorrect answer or timeout: no attack, combo resets to 0, the player takes `wrongAnswerPenalty` (or `timeoutPenalty`).
- The random source is injected, so results are reproducible in tests.
- Rounding happens once, after all multipliers (half rounds up). The result is always a non-negative integer.
- HP never goes below zero. The battle records both the calculated damage and the HP actually removed.
- Timed enemy attacks are not part of the configuration; they belong to the Boss mode in the backlog.
- The `difficulty` field and the `game` sound and quality settings are stored but not yet acted on, except `battleSpeed`, which shortens the waits between questions (not the question time).

Worked example with the default configuration (15-second question, no combo, no critical):

| Answered after | timeRatio | Damage |
|---|---|---|
| 1 s | 0.933 | 143 |
| 5 s | 0.667 | 117 |
| 10 s | 0.333 | 83 |
| 14 s | 0.067 | 57 |
| 1 s, third correct in a row (×1.2) | 0.933 | 172 |
| 1 s, third in a row, critical (×1.2 × 1.5) | 0.933 | 258 |

---

## 8. Game modes

| Mode | Combat | Timers | Ends when | Question source |
|---|---|---|---|---|
| Practice | None | No question or battle timer | Player stops or set is finished | Chosen set |
| Battle | Yes | Both | HP zero or battle timer | Character's sets |
| Survival | Yes, successive enemies; player HP carries over | Question timer only | Player HP zero | Character's sets, difficulty rising |
| Time Attack | Score only | Fixed total time | Time runs out | Character's sets; explanations off |
| Boss | Yes; boss has more HP and timed attacks | Both | HP zero or battle timer | Higher-difficulty questions |
| Review | Optional | Relaxed | Review queue cleared | Review queue |

---

## 9. Learning data

**Attempt log** (IndexedDB, one row per answered question): `questionId`, `setId`, `level`, `category`, `difficulty`, `correct`, `responseMs`, `mode`, `timestamp`.

All statistics in the brief are derived from this log: totals, accuracy, average response time, accuracy by level and by category, most-missed questions, and progress over time (daily buckets).

**Review queue** (one row per question that has been answered incorrectly): `wrongCount`, `correctStreak`, `lastWrongAt`, `lastSeenAt`.

```
priority = 3 × wrongCount
         + 2 × recency(lastWrongAt)        // 1.0 today, decaying to 0 over 14 days
         + 0.5 × difficulty
         + 1 × staleness(lastSeenAt)       // grows the longer it has not been seen
         − 2 × correctStreak
```

A question leaves the queue after three consecutive correct answers and returns on the next mistake. The weights live in the configuration defaults, not in code.

---

## 10. Document import

```
file → extract text → normalise → split into question blocks → detect choices
     → detect answer key → detect explanation → preview table → manual correction
     → validate → administrator confirms → save
```

| Format | Extraction |
|---|---|
| JSON | Parsed and validated against the schema directly. |
| CSV, XLSX | Column mapping step (auto-detected from headers, adjustable), then validation. |
| DOCX | Mammoth → text with paragraph breaks; bold/underline/highlight kept as hints for the answer key. |
| PDF | PDF.js text items rebuilt into lines by position, page by page. |
| DOC (legacy binary) | See risk R4. |

Detection is rule-based (no AI service):

- Question start: `問1`, `第1問`, `Q1`, `1.`, `1)`, `（1）` and full-width equivalents.
- Choices: `A–D`, `a–d`, `1–4`, `①–④`, `ア–エ`, with `.` `)` `．` `、` or spacing; inline or one per line. All are mapped to `A`–`D`.
- Answer key: `正解`, `答え`, `解答`, `Answer`, `Đáp án` after a question, or a key table at the end of the document (`1-A 2-C …`, `問1 3`).
- Explanation: `解説`, `説明`, `Explanation`, `Giải thích`.
- Matching runs on a width-normalised copy of the text; the stored text keeps the original characters.

Rules that are never broken:

- **No answer key in the source means no correct answer is set.** The question is saved as `needs_review` and cannot appear in a battle until an administrator picks the answer.
- A block with other than four choices, conflicting answer keys, or an unclear boundary is flagged with the reason.
- Nothing is written to the question bank before the administrator confirms the preview.
- A PDF page that yields no text is reported as "likely scanned". `importers/ocr.ts` defines an `OcrProvider` interface; no provider ships in the MVP. One built on Tesseract.js with Japanese data could be added later: it is free but needs a large download and gives noticeably imperfect results on Japanese, so every OCR question would arrive as `needs_review`.

---

## 11. Deployment

| Platform | Free tier fit | SPA routing | Notes |
|---|---|---|---|
| **GitHub Pages** | Yes | Needs a workaround, avoided here by hash routing | Code, CI and hosting in one place. Free plan requires a public repository. Served from `/<repo>/`. |
| **Cloudflare Pages** | Yes, generous bandwidth | Native | Works with private repositories. Fastest in Asia. |
| Netlify | Yes, with monthly limits | Native via `_redirects` | Fine, no advantage here. |
| Vercel | Yes; hobby plan is non-commercial only | Native | Fine, no advantage here. |

**Recommendation: GitHub Pages, deployed by a GitHub Actions workflow** (type-check → tests → build → publish). If the repository must stay private, use Cloudflare Pages with the same build. Because the build uses hash routes and relative paths, switching host later is a settings change, not a code change.

No secrets, environment keys or localhost URLs are needed. The only environment value is the optional Vite `base` path.

---

## 12. Risks and open decisions

### Risks

| # | Risk | Handling |
|---|---|---|
| R1 | **No character art exists.** "High-quality anime fighter" visuals depend on illustrated sprites, which code cannot produce. | Phases 1–2 use procedurally drawn stylised fighters (layered shapes, glow, tweened poses) plus particle skill effects, in a neon cyberpunk style. The character schema already accepts sprite sheets, so real art replaces them without code changes. |
| R2 | **No question content exists.** Published JLPT papers and textbooks are copyrighted. | A small original starter set (N5) is written for the bundle. Importing other material is the administrator's responsibility. |
| R3 | **No backend means no shared content.** A question bank edited in the admin screens lives only in that browser. Players on other devices do not receive it. | Bundled content in `public/data` is what everyone gets. The admin "Export content pack" button produces the JSON files to commit there. Players can also import a pack file themselves. |
| R4 | **Legacy `.doc` cannot be parsed reliably in a browser.** Mammoth reads `.docx` only. | `.doc` files are detected and the administrator is asked to re-save as `.docx`. No pretend support. |
| R5 | PDF layouts vary: columns, vertical text, furigana printed as separate small text, tables. | Position-based line rebuilding, confidence flags, and the manual-correction preview. Expect some documents to need heavy correction. |
| R6 | "Admin" has no real access control on a static site. | The admin area can be hidden behind a local PIN, which is a convenience, not security. |
| R7 | Bundle size (Phaser, PDF.js, SheetJS). | Importers and admin screens are separate chunks loaded on demand; Phaser loads when a battle starts. |
| R8 | Browser storage can be cleared by the user or the browser. | Full backup export/import of banks, settings and progress. |
| R9 | Japanese text-to-speech voices differ by device; some have none. | Pronunciation button appears only when a `ja-JP` voice exists or the question has an audio file. |
| R10 | Mobile portrait layout: stage and question panel compete for height. | Stage takes the top third, question and answers the rest; Phaser scales to fit. Designed in Phase 1, polished in Phase 6. |

### Decisions made

| # | Question | Decision |
|---|---|---|
| D1 | Interface language | Vietnamese by default, English switchable |
| D2 | Character art | Procedural fighters now; sprite sheets later through the same `FighterView` interface |
| D3 | Hosting | GitHub Pages for a public repository; Cloudflare Pages otherwise |
| D4 | How content reaches players | Bundled packs committed to the repository |
| D5 | Enemy behaviour | Strikes only on wrong answers and timeouts; timed attacks are reserved for a later Boss mode |
| D6 | Node.js | Installed (26.15.1) |
| D7 | Question format | Keep `answers: [{id, text}]` with `correctAnswer: "A"`, localized translation and explanation, and a review status. The master's `options` / `correctOptionIndex` shape will be accepted as import input in Phase 5. |
| D8 | Fighter stats | Keep one global damage configuration plus per-character `hpMultiplier` and `attackMultiplier`. |
| D9 | Menu entries | An entry appears only from the phase in which it works. |
| D10 | Document locations | Plan and changelog at the repository root; phase reports in `docs/reports/`. |
| D11 | Special moves (2026-12-29, after the roadmap) | Every third correct answer in a row is a guaranteed critical hit using the fighter's special skill (`damage.specialEvery: 3`). Random critical hits are off by default (`criticalChance: 0`). This departs from the master specification's random critical hits; both values stay configurable, so the master's behaviour is `specialEvery: 0` with `criticalChance: 0.1`. Character artwork is supplied by the owner as sprite sheets; nothing is taken from the reference game. |
| D12 | Fighters and ultimate moves (2026-12-29, after the roadmap) | The fighters drawn by code are replaced by Momo and Yuki, using artwork the owner states is their own (from their Momo Kana project): portraits, full-length pictures, a shared sheet of three close-up poses each, and a picture of the arena. A third tier of move, the ultimate, comes on every fifth correct answer in a row (`damage.ultimateEvery`, 0 = off) and replaces the skill when both coincide. A film-based arena built for two earlier characters was dropped at the owner's request. | Approved by the owner |
| D15 | Sound made in the browser (2026-12-29, after the roadmap) | The owner asked for background music and sound effects for moves. The project owns no recordings and Momo-Kana has none, so nothing is downloaded: music is written as notes in `src/core/audio` and played, with every effect, by Web Audio in `src/infrastructure/audio`, behind a new port `AudioPlayer`. Which sounds a blow makes and when is decided in the core from the battle's own events; the pages only pass them on. Recordings could replace the synthesis later behind the same port. | Decided by the assistant under the owner's standing instruction to proceed without asking; reported to the owner |
| D14 | Twenty stage fighters (2026-12-29, after the roadmap) | The owner asked for the 20 fighters of Momo-Kana's newest branch. They are paintings in one piece, so their rig is described in data (`visual.rig.cutout`) instead of being registered in code, and Momo-Kana's `power.js` is added unchanged to draw their moves. Elites and bosses get slightly higher multipliers and all 20 are playable. Quest mode, collection and the per-stage question decks are left out. Move-name readings and the English names were written by the assistant. | Decided by the assistant under the owner's standing instruction to proceed without asking; reported to the owner |
| D13 | Jointed arena and finishers (2026-12-29, after the roadmap) | The owner asked for the character system to be redone after the newer branches of their Momo-Kana project, where the fighters move. A second renderer is added beside Phaser: the 2.5D arena of Momo-Kana (three.js), with its modules kept in their original JavaScript under `src/game/arena/engine` and driven by a TypeScript controller. `StageHandle` and `BattleStage` stay the contract, so pages and core do not know which renderer runs. A fighter says it can be shown there with `visual.rig`; Phaser is the fallback. A fourth tier, the finisher, names the knockout blow without changing its damage. The streak rule stays at 3 and 5. Only Momo and Yuki are included; the 20 stage fighters are a later step. | Decided by the assistant under the owner's standing instruction to proceed without asking; reported to the owner |

---

## 13. Roadmap

The phases are those of `MASTER_IMPLEMENTATION.md` section 14. One phase at a time; each ends with type check, lint, unit and component tests, production build, browser tests, a report in `docs/reports/`, updates to this file and `CHANGELOG.md`, a commit, and a stop for approval.

| Phase | Scope | Status |
|---|---|---|
| **0 — Audit** | Environment, repository state, conflicts between plan and master. Report: `docs/reports/PHASE_0_AUDIT.md`. | ✅ Complete |
| **1 — Foundation and skeleton** | Tooling, five-layer structure, routing, Vietnamese and English dictionaries, main menu, fighter selection with two procedural fighters, Phaser stage, responsive styling, 24 validated N5 questions. Report: `docs/reports/PHASE_1_REPORT.md`. | ✅ Complete |
| **2 — Core quiz and battle domain** | Explicit battle state machine with rejected invalid transitions, answer evaluation, timers, damage formula and configuration, HP and end conditions, combo and critical rules, injected randomness. Pure TypeScript with unit tests. Report: `docs/reports/PHASE_2_REPORT.md`. | ✅ Complete |
| **3 — Playable battle loop** | Quiz UI wired to use cases, battle events driving Phaser animations (attack, hit, idle, victory, defeat), HP bars, countdown, feedback, pause, results screen. Full Playwright path from menu to result. Report: `docs/reports/PHASE_3_REPORT.md`. | ✅ Complete |
| **4 — Persistence, settings, learning feedback** | Repository interfaces on IndexedDB (Dexie), settings screen with validated JSON import and export, saved progress and statistics, incorrect-question review, practice mode. Report: `docs/reports/PHASE_4_REPORT.md`. | ✅ Complete |
| **5 — Question bank import and export** | JSON, CSV, XLSX, DOCX and text-PDF import with preview, validation, correction and confirmation; templates; JSON export. Report: `docs/reports/PHASE_5_REPORT.md`. | ✅ Complete |
| **6 — Polish and release** | Accessibility and responsive polish, loading and error states, GitHub Pages base path and Actions workflow, README, clean-clone verification, release notes. Report: `docs/reports/PHASE_6_REPORT.md`. | ✅ Complete (workflow not yet run on GitHub) |

### Post-MVP backlog

Planned in the first version of this document and not part of the master roadmap. Each needs separate approval.

- Sprite-sheet and atlas fighters (the schema and the `FighterView` interface already allow them).
- The six element-specific skill effects, sound effects, music and pronunciation audio.
- Survival, Time Attack and Boss modes.
- Statistics dashboard with progress over time; weighted review priority (section 9).
- Admin dashboard with character-to-pack assignment.
- Local two-player and online PvP. The battle rules will take commands per side so either can be added without changing them.
- OCR for scanned PDFs.

### Phase 1 notes for later phases

- Sections 4, 8, 9 and 10 describe designs that are still intended but not yet built; the phase in which each lands is given in the roadmap above or in the backlog.
- A Solo battle is playable from the menu to the results screen. The results screen itself is kept in memory only (a reload returns to "no result yet"); the battle is in the saved history.
- **Storage (Phase 4).** IndexedDB database `japanese-quiz-battle`, version 1, through Dexie: `settings` (the player's configuration), `battles` (history), `questionProgress` (per-question counts and streak), `questionPacks` (player-added packs; nothing writes to it until Phase 5). Everything read back is validated; damaged rows are skipped. If the browser refuses IndexedDB the game runs on in-memory storage and says so on every page. Language and the furigana switch stay in LocalStorage.
- **Effective configuration** = the player's saved configuration if there is one, otherwise the shipped defaults. It is read before any page renders.
- **Difficulty presets** scale three defaults: time per question, the cost of a mistake, and opponent HP (easy 20 s / 20 / 800; hard 10 s / 45 / 1250). Editing any value makes the configuration `custom`.
- **Review list.** A question is listed after a wrong answer or a timeout, and leaves after 2 correct answers in a row, in battle or in practice. The weighted priority of section 9 remains in the backlog.
- **Practice** is untimed, up to 10 questions per session, and counts towards per-question progress but not towards battle history.
- **Feedback setting.** `immediate`: explanation after each question and on the results screen. `afterBattle`: results screen only. `none`: never (the correct answer is still shown).
- **Imported configuration files** are checked more strictly than bundled ones: unknown names are errors, so a file of another kind is not silently accepted as "all defaults".
- **Question packs (Phase 5).** Formats and rules are in `docs/QUESTION_PACK_FORMAT.md`. Imported packs belong to every fighter. Which packs are switched on is a LocalStorage preference; if they hold no usable question the bundled packs are used. A question ID is asked once, from the first pack that has it. An answer is never inferred: a record without one is stored as `needs_review`.
- The document libraries (SheetJS, Mammoth, PDF.js) are separate chunks loaded on demand. `vite.config.ts` copies the PDF.js character maps into `dist/pdfjs/cmaps`. `npm run make:samples` regenerates the templates and PDF fixtures.
- A stage that has not reported ready within 8 seconds is treated as failed and the battle starts without it.
- The stage plays back battle events and never decides anything. If an animation fails or never reports back, the battle continues after `attackAnimationDuration`; an error thrown by any event listener is logged and cannot interrupt the rules.
- Battle time comes from a replaceable ticker (`BattleEnvironment`), so component tests run a whole battle without waiting.
- Leaving the arena with the back link abandons the battle without a result. Hiding the browser tab pauses it.
- The default configuration is loaded from `public/data/config.default.json` with the rest of the content. The settings screen edits, imports and exports the player's own copy.
