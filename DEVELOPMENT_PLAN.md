# Japanese Quiz Battle — Development Plan

Status: **Phase 0 complete, awaiting approval to start Phase 1**
Last updated: 2026-12-29

A 2D side-view RPG fighting game in which every attack is earned by answering a Japanese multiple-choice question. It ships as a static website with no backend.

---

## 1. Starting point

| Item | Finding |
|---|---|
| Project folder `C:\CTY_AUTONOMUS\MT\APP\JP_GAME` | Empty. Nothing to preserve or migrate. |
| Git | Installed (2.55), folder is not yet a repository. |
| Node.js / npm | **Not installed on this machine.** Required before Phase 1 (Node LTS). |
| Art, audio, question content | None supplied. See risks R1 and R2. |

---

## 2. Decisions that shape everything else

These are the choices that are expensive to change later. Each one is a recommendation; section 12 lists the ones that need your answer.

1. **Three layers, one direction of dependency.** `core` (pure TypeScript rules) knows nothing about React, Phaser or the browser. `game` (Phaser) and `ui` (React) both listen to `core`; `core` never calls them. This is what keeps damage maths out of animations.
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
| Tests | Vitest | Unit tests for `core` and the document parser. |

Exact versions are pinned by the lockfile when the project is created in Phase 1. No paid service or API key is involved anywhere.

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

```
idle → intro → presenting → awaitingAnswer → resolving → feedback → (next question | ended)
```

- `awaitingAnswer` ends on an answer or on question timeout. A timeout counts as incorrect.
- `resolving` computes the result immediately; the UI is then given time to animate it.
- `feedback` shows the correct answer and explanation according to the player's feedback setting.
- The battle ends when either HP reaches zero, the battle timer expires, or the question limit is reached. On timer or question-limit expiry the higher remaining HP percentage wins; equal is a draw.

Time is supplied to `core` through a clock interface, so battles can be tested without waiting and pausing is exact.

---

## 5. Folder structure

```
JP_GAME/
├─ public/
│  ├─ data/                      Content shipped with the game
│  │  ├─ manifest.json           Version + list of bundled files
│  │  ├─ characters.json
│  │  ├─ config.default.json
│  │  └─ question-sets/          One JSON file per set
│  └─ assets/
│     ├─ characters/  fx/  audio/
│     └─ cmaps/                  PDF.js character maps (needed for Japanese PDFs)
├─ src/
│  ├─ core/                      Pure TypeScript
│  │  ├─ schemas/                Zod schemas + inferred types
│  │  ├─ battle/                 BattleManager, DamageCalculator, modes, events
│  │  ├─ quiz/                   QuizManager
│  │  ├─ characters/             CharacterManager
│  │  ├─ config/                 ConfigManager, defaults, presets
│  │  ├─ questions/              QuestionBankManager, validation
│  │  ├─ stats/                  StatsManager, review priority
│  │  └─ util/                   Seeded RNG, clock, event emitter
│  ├─ storage/                   Repository interfaces, IndexedDB adapter, prefs, seeding
│  ├─ importers/                 pdf, docx, csv, xlsx, json, parseQuestions, ocr (extension point)
│  ├─ game/                      Phaser: scenes, actors, fx, AnimationManager, AudioManager
│  ├─ ui/                        React: screens, admin, components, hooks, i18n
│  └─ main.tsx
├─ tests/                        Vitest: core + parser fixtures
├─ docs/                         DEPLOYMENT.md, CONTENT_FORMAT.md
├─ .github/workflows/deploy.yml
├─ DEVELOPMENT_PLAN.md
├─ CHANGELOG.md
└─ README.md
```

An ESLint import rule will fail the build if anything under `src/core` imports React, Phaser or browser storage.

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
  "explanation": "Use に to indicate a destination.",   // optional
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
- `translation` accepts a plain string on import (as in the brief's example) and is stored as a language map.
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
    "delayBetweenQuestions": 1.5,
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
  "enemy": {
    "attackInterval": 0,                    // seconds; 0 = enemy only strikes on wrong answers
    "attackDamage": 0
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

### Decisions needed from you

| # | Question | Default if you have no preference |
|---|---|---|
| D1 | Interface language | Vietnamese and English, switchable; Vietnamese first |
| D2 | Character art (R1) | Procedural stylised fighters now, your art later |
| D3 | Hosting | GitHub Pages, public repository |
| D4 | How content reaches players (R3) | Bundled packs committed to the repository |
| D5 | Should the enemy also attack on a timer in normal battles, or only punish wrong answers? | Only wrong answers and timeouts; timed attacks in Boss mode |
| D6 | Install Node.js LTS on this machine with winget | Yes — Phase 1 cannot start without it |

---

## 13. Roadmap

Every phase ends with: TypeScript check, unit tests, production build, manual test of the phase's features, bug fixes, then updates to this file and `CHANGELOG.md`.

| Phase | Scope | Done when |
|---|---|---|
| **0 — Architecture** ✅ | This document. | Approved. |
| **1 — Core prototype** | Project scaffold; schemas; `DamageCalculator`, `QuizManager`, `BattleManager` with tests; config defaults; bundled starter set and three characters; main menu; character select; battle screen (HP, timer, question, four answers, combo); placeholder fighters with basic attack and hit; results screen. | A full battle can be won, lost and timed out in the browser; damage matches the table in section 7. |
| **2 — Characters and effects** | Six animation states; the six skill effects; damage numbers, screen shake, critical and combo presentation; sound effects and music; quality and intensity settings respected. | Every character shows a distinct skill; effects scale with the quality setting; no logic in the scene. |
| **3 — Question bank** | IndexedDB repositories and seeding; set and question CRUD, duplicate, search, filter, preview; assignment to characters; JSON/CSV/XLSX import and export; PDF and DOCX import with preview, correction and review flags. | Sample files of each format import correctly; a PDF without an answer key yields only `needs_review` questions. |
| **4 — Configuration** | Settings dashboard; presets; JSON import, export, template download, restore defaults; validation with readable errors. | An invalid file is rejected with reasons; the brief's example file imports cleanly. |
| **5 — Education** | Practice, Survival, Time Attack, Boss and Review modes; attempt log; statistics dashboard; review queue and priority; feedback options; pronunciation. | Each mode is playable; statistics agree with a hand-counted session. |
| **6 — Release** | Responsive and touch polish; performance pass; browser checks (Chrome, Edge, Firefox, Safari, mobile); GitHub Actions deployment; README, deployment and content-format guides; backup export. | The deployed site is fully playable as static content with no backend. |

Phase 1 starts only after approval.
