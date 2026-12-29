# Changelog

Newest first. Phase numbers follow `MASTER_IMPLEMENTATION.md`.

## Phase 1 — Project foundation and playable skeleton (2026-12-29)

### Added
- Main menu in Vietnamese with an English switch; the choice is remembered on the device.
- Fighter selection with two procedural fighters, Akari and Ren, showing name, level, stats, skill and question pack. The arena cannot be entered until both your fighter and an opponent are chosen.
- Arena page: a Phaser stage with a neon city backdrop and both fighters in an idle animation, sized to the screen.
- Read-only question preview on the arena page, with furigana that can be switched off and a Vietnamese or English meaning.
- About page describing content origin, local data and technology.
- 24 original N5 questions (10 grammar, 8 vocabulary, 6 kanji) with furigana, translations and explanations in Vietnamese and English.
- Bundled Noto Sans JP typeface so Japanese renders the same on every device.
- Validation of all bundled content at start-up, with a readable error screen and a retry button.

### Engineering
- Vite, React and strict TypeScript project in the five-layer structure of the master specification.
- ESLint with rules that keep the core domain free of UI, rendering and storage code.
- 129 unit and component tests (Vitest, Testing Library) and 4 browser tests (Playwright, desktop and mobile).
- `DEVELOPMENT_PLAN.md` synchronised with the master specification: phases, structure, tooling, decisions and a post-MVP backlog.

### Fixed
- Furigana: the first reading of a sentence was dropped when the text had just been checked for annotations.

### Not yet included
- Battle rules, answering questions, HP, damage, timers and results (Phases 2 and 3).

## Phase 0 — Audit against the master specification (2026-12-29)

- Adopted `MASTER_IMPLEMENTATION.md` as the contract and recorded the differences from the original plan in `docs/reports/PHASE_0_AUDIT.md`.
- Installed Node.js 26.15.1 LTS and initialised the Git repository.
- Changed TypeScript from 7.1 to 6.0 because the lint tooling does not support 7 yet.

## Planning (2026-12-29)

- Added the first `DEVELOPMENT_PLAN.md`: architecture, schemas, damage formula, import workflow, deployment recommendation, risks and roadmap.
