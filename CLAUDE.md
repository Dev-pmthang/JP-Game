# Japanese Quiz Battle

A 2D fighting game in which every attack is earned by answering a Japanese multiple-choice question. Static website, no backend, deployed to GitHub Pages.

- Contract: `MASTER_IMPLEMENTATION.md`. Plan, decisions and architecture: `DEVELOPMENT_PLAN.md`. History: `CHANGELOG.md`.
- Stack: React, TypeScript, Vite, Phaser 3.90, three.js (the jointed arena), Vitest, Playwright with the installed Edge.
- Layers, inward dependencies only: `src/core` (pure rules) ← `src/application` ← `src/infrastructure`; `src/game` (Phaser stage and three.js arena) and the React pages listen to `core`.

## Commands

```sh
npm run typecheck
npm run lint
npm run test        # Vitest: unit and component tests
npm run build
npm run test:e2e    # Playwright against the production build (npm run preview)
npm run verify      # all of the above, plus the GitHub Pages base-path tests
```

## Skills

Project skills are in `.claude/skills/`; `docs/AI_SKILLS.md` says what each is for, what was left out and where a skill does not fit this project.

| Work | Skill |
| --- | --- |
| Phaser scenes, lifecycle, asset loading | `phaser-gameplay-systems` |
| Sprite sheets, frames, animation states | `sprite-animation` |
| Hit effects, particles, screen shake, visual polish | `phaser-aaa-graphics-builder` |
| HUD, menus, responsive layout | `phaser-game-ui-designer` |
| Rendering bugs, profiling | `phaser-debug-profiler` |
| Playtest and release checks | `phaser-qa-release` |
| Game feel, sound, balance, the "done" checklist | `game-detail-bar` |

## Rules

- Read the relevant skills before implementing a game feature.
- Use Phaser 3-compatible APIs only. The project is on Phaser 3.90; do not follow Phaser 4 instructions.
- Never calculate battle logic inside rendering code. Damage, HP, combo, timers and results are decided in `src/core`; the stage only plays back battle events.
- Never assume a sprite sheet is a valid regular atlas. Measure its frames (for example with `sprite-animation/scripts/inspect-sheet.mjs`) before using it.
- Validate every animation in the browser, on the production build, not only in tests.
- Profile before attempting performance optimizations, and measure again afterwards.
- Run tests after every significant change: at least `npm run typecheck`, `npm run lint` and `npm run test`; `npm run verify` before a release.
- Preserve the existing project architecture: the five layers, the ESLint boundary rules, and `StageHandle` as the only contract between pages and a stage.
- Where a skill disagrees with `MASTER_IMPLEMENTATION.md` or a decision in `DEVELOPMENT_PLAN.md` §12, the project wins. Skills that are named by an installed skill but are not installed are not available; do not install them without the owner's approval.
- `src/game/arena/engine/` is the owner's Momo-Kana renderer in its original JavaScript; changes there are listed in its `README.md`.
