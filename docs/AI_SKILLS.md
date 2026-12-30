# AI skills for this project

Claude Code skills installed for work on Japanese Quiz Battle. They live in `.claude/skills/` in this repository and nowhere else: nothing was installed into `~/.claude/skills`.

Installed 2026-12-30. Project stack at that date: Phaser 3.90.0, three.js 0.170.0, React 19, TypeScript 6, Vite 8, Playwright 1.66 with the installed Microsoft Edge.

## Installed skills

| Skill | Folder | Source | Licence | In git |
| --- | --- | --- | --- | --- |
| `phaser-gameplay-systems` | `.claude/skills/phaser-gameplay-systems/` | LeanEntropy/threejs-phaser-game-skills, `phaser/skills/`, commit `93cd046` | MIT | yes |
| `phaser-aaa-graphics-builder` | `.claude/skills/phaser-aaa-graphics-builder/` | same | MIT | yes |
| `phaser-game-ui-designer` | `.claude/skills/phaser-game-ui-designer/` | same | MIT | yes |
| `phaser-debug-profiler` | `.claude/skills/phaser-debug-profiler/` | same | MIT | yes |
| `phaser-qa-release` | `.claude/skills/phaser-qa-release/` | same | MIT | yes |
| `game-detail-bar` | `.claude/skills/game-detail-bar/` | Xyloforge/claude-game-skills, `skills/game-detail-bar/`, commit `e5ef9c2` | MIT | yes |
| `sprite-animation` | `.claude/skills/sprite-animation/` | asaeed/sprite-animation-skill, commit `d26f3ac` | **none stated** | **no** (ignored) |

Repositories:

- https://github.com/LeanEntropy/threejs-phaser-game-skills (a fork of https://github.com/majidmanzarpour/threejs-game-skills)
- https://github.com/Xyloforge/claude-game-skills
- https://github.com/asaeed/sprite-animation-skill

## Licence and attribution

- **LeanEntropy Phaser suite.** MIT, "Copyright (c) 2026 Majid Manzarpour"; the Phaser suite is by Ohad Barzilay (Civax). The licence text is kept as `LICENSE` in each of the five skill folders.
- **Xyloforge game-detail-bar.** MIT, © Xyloforge. The licence text is kept as `.claude/skills/game-detail-bar/LICENSE`.
- **asaeed sprite-animation.** The repository has no licence file, so no right to redistribute it is granted. It is used locally, as its README invites, and is listed in `.gitignore` so it is not published with this repository. A fresh clone of this project will not have it; see "Update or remove" to add it again. If the author adds a licence, this can be revisited.
- `.claude/skills/ATTRIBUTION.md` repeats the sources and commits next to the files.

No file inside an installed skill was edited. Some files were left out; they are listed under each skill.

## What each skill does, and when to use it

### phaser-gameplay-systems
Scenes and their lifecycle, update order, entities and pooling, asset loading, tweens and timers, input, audio hooks, keeping structure maintainable.

Use when: changing `src/game/` (the Phaser stage in `createPhaserStage.ts`, `scenes/StageScene.ts`, `fighters/`, `effects/`), adding a scene, changing how assets are preloaded, or reviewing scene ownership and cleanup.

Left out: the starter game (`assets/phaser-vite-game/`) and `scripts/create_phaser_game.py`. This project is not started from a template, and Python is not installed here. The "Packaged Scaffold" section of its `SKILL.md` therefore does not apply.

### phaser-aaa-graphics-builder
Particles, hit effects, screen shake, hit-stop, flash, squash and stretch, blend modes, postFX, parallax, and a scorecard for judging screenshots.

Use when: working on attack feedback, impact and skill effects (`src/game/effects/`), fire and ice effects, or when a screen "looks basic".

### phaser-game-ui-designer
HUD and menu hierarchy, the choice between a UI scene and a DOM overlay, Scale Manager, text fit, safe areas, touch targets.

Use when: changing the battle HUD, menus or responsive layout. This project already made the surface choice: the fight is drawn in canvas and all words are React DOM over it (`DEVELOPMENT_PLAN.md` §2.2). Take the skill's readability and responsive checklists; do not move text into the canvas.

### phaser-debug-profiler
Blank canvas, loader, scale and resize bugs; measuring frame rate, draw calls, object counts, texture memory; mobile touch issues.

Use when: something does not render, an asset fails to load, a resize breaks the stage, or before any performance work (measure first).

### phaser-qa-release
Playtest checklist, production build and preview checks, static-hosting base path, debug gating, release report.

Use when: before a release or a GitHub Pages deployment, alongside this project's own `npm run verify`.

### game-detail-bar
A quality bar for any game: feedback on every action, sound, animation, balance and bot tests, UI layout and motion, accessibility, input, mobile, simulation timing, saves, performance. `genres/action-combat.md` covers hit feel and telegraphs.

Use when: specifying, building or reviewing any game feature, and before saying a feature is done (its checklist is at the end of `SKILL.md`). Read `genres/action-combat.md` for battle feel. The other genre guides (platformer, roguelite, sim, multiplayer, open world, 3D, voxel) are kept because `SKILL.md` links to them; `genres/3d-scenes.md` is relevant to the three.js arena, `genres/multiplayer-realtime.md` to the two-machine battles.

### sprite-animation
Method for producing and checking sprite animation: registering frames to a pivot, consistent frame size, loop seams, separate visual, technical and integration gates. `scripts/inspect-sheet.mjs` audits a sheet for transparency, blank and duplicate frames, bounds and clipping, and writes a playback page.

Use when: adding or changing a sprite sheet (`visual.type: "spritesheet"`, `public/characters/poses.webp`), or checking idle, attack, hit, skill, victory and defeat frames.

Left out: `examples/` (13 MB of another game's sheets), `tests/`, `install.sh` (it links into `~/.claude` and `~/.codex`), `README.md`, `package.json`, `agents/`.

How to run the inspector here (it needs a browser path on Windows):

```sh
node .claude/skills/sprite-animation/scripts/inspect-sheet.mjs public/characters/poses.webp \
  --columns 3 --rows 2 --module-root . \
  --chrome "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  --report sheet-audit.json --preview sheet-review.html
```

Tried on 2026-12-30 on `poses.webp`: it ran and reported three frames touching a cell edge. Write the report and preview outside the repository or delete them afterwards.

## Task map

| Task | Read first |
| --- | --- |
| Phaser scenes, lifecycle, React and Phaser integration, asset loading | `phaser-gameplay-systems`, then `DEVELOPMENT_PLAN.md` §2 and §4 |
| Sprite sheets, frames, anchors, animation states | `sprite-animation` |
| Attack feedback, hit effects, particles, screen shake, timing | `phaser-aaa-graphics-builder`, `game-detail-bar` §2 and §4, `genres/action-combat.md` |
| Sound effects, combat balance | `game-detail-bar` §3 and §6 |
| Responsive game UI | `phaser-game-ui-designer`, `game-detail-bar` §9 and §10 |
| Performance, memory, mobile browsers | `phaser-debug-profiler`, `game-detail-bar` §13 |
| Browser tests, battle flow, release | `phaser-qa-release`, `game-detail-bar` §7, and the existing `tests/e2e/` |

## Phaser version compatibility

- The project uses Phaser **3.90.0** (`package.json` `^3.90.0`, lockfile `3.90.0`).
- The five `phaser-*` skills are written for Phaser 3 only; the suite's design note says "No Phaser 2 / CE or Phaser 4 support". No installed file contains Phaser 4 instructions (searched for Phaser 4, render nodes and the Phaser 4 filter API).
- Features they mention that need a recent Phaser 3 (postFX and preFX, nine-slice: 3.60 or later) are available in 3.90.
- `game-detail-bar` and `sprite-animation` are engine-neutral.

## Known limitations

- **The project is not Phaser only.** The fighters are normally shown on the jointed arena, which is three.js (`src/game/arena/`); Phaser is the fallback stage. The `phaser-*` skills do not apply to the arena. The repository's three.js skills were not installed; see "Rejected".
- **Skills name skills that are not installed.** `phaser-aaa-graphics-builder`, `phaser-game-ui-designer` and `phaser-gameplay-systems` mention `phaser-sprite-generator`, `phaser-image-generator` and `phaser-audio-generator` as optional; `game-detail-bar` mentions `game-asset-pipeline`. Those are absent on purpose. Treat such steps as "not available", and use procedural or the owner's own assets, which the skills accept as a complete answer.
- **Project decisions win over a skill.** Examples: `game-detail-bar` asks for recorded sound effects, while this project synthesises all sound (`DEVELOPMENT_PLAN.md` D15); skills propose Arcade physics and in-canvas HUDs, which this game does not use; battle rules stay in `src/core`.
- **Scripts that do not run as installed:**
  - `phaser-qa-release/scripts/inspect-phaser-canvas.mjs` needs the package `pngjs` and Playwright's own Chromium. Neither is installed. The project's Playwright tests already check for console errors and a ready stage.
  - `game-detail-bar/scripts/phone_perf.mjs` launches Playwright's own Chromium, which is not downloaded here (the project uses Edge). It failed for that reason when tried. `npx playwright install chromium` would enable it. It also counts 2D canvas calls only, and both stages here are WebGL, so only its frame times would be meaningful.
- **No Python and no ffmpeg on this machine**, which is one reason the Python-based tools were not installed.
- `sprite-animation/references/dead-zone.md` describes another game and points at example files that were left out.
- `phaser-gameplay-systems` points at its starter game, which was left out.
- No frame-cutting tool is installed. `sprite-animation` checks a sheet; it does not cut one.

## Rejected, and why

| Skill or repository | Reason |
| --- | --- |
| `phaser-game-director` (LeanEntropy) | An orchestrator for building a whole game from nothing. It requires loading every sibling skill, looks for them under `~/.claude`, and runs a credential probe. It would compete with `MASTER_IMPLEMENTATION.md` and the existing architecture. |
| `phaser-sprite-generator`, `phaser-image-generator`, `phaser-audio-generator` (LeanEntropy) | They call paid services (OpenAI, Gemini, ElevenLabs) with API keys, and need Python. The artwork here is the owner's own and sound is synthesised. |
| All `threejs-*` skills (LeanEntropy, from majidmanzarpour) | Written for building 3D games. Not requested. `threejs-debug-profiler` could be worth adding later for the arena. |
| `game-asset-pipeline` (Xyloforge) | Its tools need Python (Pillow, NumPy, SciPy) and ffmpeg, which are not installed; it downloads sound effects from websites and writes prompts for image models, both against this project's decisions; it writes to `~/Downloads`. Its sheet cutter is the one useful part: add it if Python is installed. |
| mylesdebastion/playwright-skill-gamedev | Written for platformers (move, jump, collide), none of which exists in a quiz battle. Its runner installs its own Playwright and downloads Chromium without asking, runs with a visible browser, and writes tests to `/tmp`, which does not exist on Windows. Its skill name is not a valid identifier. The project already has Playwright tests in `tests/e2e/` using the installed Edge. |
| The install scripts of all four repositories | All install into `~/.claude/skills` (global), or as a plugin. They were read and not run; files were copied by hand. |

## Update or remove

Update one skill (example: the Phaser suite). Read the diff before copying, and do not run the repository's `install.sh`, which installs globally.

```sh
git clone --depth 1 https://github.com/LeanEntropy/threejs-phaser-game-skills.git /path/outside/the/project/tmp-skills
# compare, then copy SKILL.md, references/ (and scripts/ for phaser-qa-release) of the skill over the installed folder
```

- Xyloforge: copy `skills/game-detail-bar/` whole.
- asaeed: copy `SKILL.md`, `references/` and `scripts/inspect-sheet.mjs` into `.claude/skills/sprite-animation/`. This is also how to add it to a fresh clone.
- After an update: change the commit in this file and in `.claude/skills/ATTRIBUTION.md`, and check that no Phaser 4 instructions arrived.

Remove a skill: delete its folder under `.claude/skills/` and its rows in this file and in `ATTRIBUTION.md`. Nothing else in the project depends on a skill. `eslint.config.js` ignores `.claude` because the skills carry Node scripts that are not project code.
