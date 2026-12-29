# Phase 0 — Repository and environment audit

Date: 2026-12-29
Contract: `MASTER_IMPLEMENTATION.md` (read in full)
Status: **Complete — waiting for decisions before Phase 1**

## 1. Environment

| Item | Value |
|---|---|
| Project root | `C:\CTY_AUTONOMUS\MT\APP\JP_GAME` |
| OS / shell | Windows 11 Home Single Language / PowerShell 5.1 (Git Bash available) |
| Node.js | v26.15.1 (installed earlier today with winget, with approval) |
| npm | 11.21.3 — the only package manager present (no pnpm, yarn or bun) |
| Git | 2.55.0, repository initialised on branch `main` |
| Git identity | Repository-local only: `kaj8xy` |
| Browsers | Microsoft Edge and Google Chrome installed (usable by Playwright without a browser download) |

No system-level dependency is missing.

## 2. Repository state

Committed (`a57718b docs: add Phase 0 architecture plan and changelog`):
`.gitattributes`, `.gitignore`, `CHANGELOG.md`, `DEVELOPMENT_PLAN.md`.

Present but **not committed** — created during the earlier Phase 1 start that was interrupted:

| File | Content |
|---|---|
| `package.json`, `package-lock.json` | Project manifest; dependencies installed in `node_modules` |
| `tsconfig.json`, `vite.config.ts`, `index.html` | Strict TypeScript, Vite + React + Tailwind + Vitest configuration |
| `src/core/schemas/` (5 files) | Zod schemas: question, question set, character, configuration, localized text, validation helper |
| `src/core/util/` (3 files) | Seedable random source, event emitter, furigana parser |

These files type-check cleanly (`npx tsc --noEmit`, exit 0). There are no tests, no UI, no Phaser code and no question content yet. Nothing has been run in a browser.

Installed packages: react 19.3.1, react-dom 19.3.1, react-router-dom 7.18.8, phaser 3.90.0, zod 4.6.7, zustand 5.1.1, vite 8.4.6, @vitejs/plugin-react 6.4.0, tailwindcss 4.3.5, @tailwindcss/vite 4.3.5, vitest 5.1.2, typescript 7.1.2, type packages. `npm audit`: 0 vulnerabilities.

## 3. Missing project dependencies

Required by the specification and not yet installed (all are npm packages, none system-level):

| Need | Package | Phase |
|---|---|---|
| Lint | `eslint` 10, `typescript-eslint` 8, React hooks plugin | 1 |
| Component tests | `@testing-library/react`, `@testing-library/dom`, `jsdom` | 1 |
| End-to-end tests | `@playwright/test` (driving the installed Edge) | 1 (smoke), 3 (full path) |
| Persistence | `dexie` | 4 |
| Import | `pdfjs-dist`, `mammoth`, SheetJS, a CSV parser | 5 |

**Version conflict found:** `typescript-eslint` 8.79 supports TypeScript `>=4.8.4 <6.1.0`. TypeScript 7.1.2 is installed, so the mandatory ESLint check cannot run against it. TypeScript must be moved to the 6.0 line.

## 4. Conflicts between `DEVELOPMENT_PLAN.md` and `MASTER_IMPLEMENTATION.md`

| # | Topic | Development plan (approved earlier) | Master specification | Proposed resolution |
|---|---|---|---|---|
| C1 | Phase boundaries | Phase 1 = full playable battle; 2 = effects and sound; 3 = question bank; 4 = configuration; 5 = education modes; 6 = release | Phase 1 = foundation and skeleton; 2 = core domain; 3 = battle loop; 4 = persistence, settings, review; 5 = import/export; 6 = release | Adopt the master phases |
| C2 | Scope beyond the MVP | Six skill effects, sound and music, Survival, Time Attack, Boss, statistics dashboard, admin dashboard, character-to-set assignment | Not in the roadmap; Boss mode and N4/N3 libraries explicitly out | Move to a post-MVP backlog in the plan |
| C3 | Layers and folders | Three layers: `core`, `game`, `ui`, plus `storage`, `importers`; content in `public/data/` | Five layers: `core`, `application`, `infrastructure`, `game`, presentation (`components`, `pages`, `localization`); content in `public/question-packs/` | Adopt the master structure; existing files stay in `src/core` |
| C4 | Question format | `question`, `answers: [{id:"A",text}]`, `correctAnswer: "A"`, localized `translation` and `explanation`, `status` for review | `prompt`, `options: [4 strings]`, `correctOptionIndex: 0–3`, `meaning` (given as an example) | **Needs a decision** |
| C5 | Fighter stats | Global damage configuration plus per-character `hpMultiplier`, `attackMultiplier` and skills | Per-fighter `maxHp`, `baseDamage`, `speedBonus`, `criticalChance`, `criticalMultiplier` | **Needs a decision** |
| C6 | Battle states | Six states, no pause or cancel | Explicit state machine with `PAUSED`, `CANCELLED`, `ATTACK_ANIMATION`, `FEEDBACK`, rejected invalid transitions | Adopt the master state machine |
| C7 | Tooling | Vitest only; boundary check described as an ESLint rule | ESLint, React Testing Library, Playwright mandatory | Adopt the master tooling |
| C8 | Document locations | Plan and changelog at the repository root | Tree shows them under `docs/`, text refers to them by bare name; reports in `docs/TEST_REPORTS/`, while the latest instruction says `docs/reports/` | Keep both at the root; reports in `docs/reports/` |
| C9 | Main menu entries | — | Lists Practice, Question bank and Settings in the menu; the execution rules forbid non-functional buttons | Show an entry only from the phase in which it works |

No conflict: damage formula and example values, Vietnamese-first interface, procedural fighters with replaceable sprites, DOM for Japanese text, Solo with PvP-ready rules, enemy behaviour, hosting, storage limits, legacy `.doc` and OCR handling.

## 5. Stale statements in existing documents

- `DEVELOPMENT_PLAN.md`: header says "awaiting approval to start Phase 1"; section 1 says Node.js is not installed and the folder is not a repository; decision D6 (install Node.js) is done; sections 5 and 13 describe the superseded structure and phases.
- `CHANGELOG.md`: Phase 0 entry says Node.js is not installed and the folder is not a git repository.

Both will be corrected when the plan is synchronised, after C4 and C5 are decided.

## 6. Phase 1 readiness

Ready once the following are settled:

1. Decisions C4 and C5.
2. Approval to change TypeScript 7.1.2 → 6.0.x and to install the lint and test packages in section 3.
3. Approval to keep the uncommitted foundation files, relocated to the master structure where needed.

## 7. Phase 0 acceptance criteria

- [x] A concise environment report exists (this file).
- [x] Existing files and Git state are documented.
- [x] Required and missing dependencies are identified.
- [x] No application code was changed during this audit.
