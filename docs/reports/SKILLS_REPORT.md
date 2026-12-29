# Fighters and moves — report

Date: 2026-12-29 · Version 1.2.0 · Requested after the roadmap: "characters and a skill system like the reference game".

## What was asked and what was decided

The owner pointed at a reference game and asked for its kind of characters and skill system. Two decisions were put to the owner before building:

| Question | Answer |
|---|---|
| Where does character artwork come from? | The owner will supply their own artwork. The game gets the system that shows it; until artwork arrives, fighters stay drawn by code. Nothing was copied from the reference game: no names, pictures, models or code. |
| How far do the rules change? | As in the reference game: every third correct answer in a row is a guaranteed special move. Random critical hits are switched off by default. |

## Conflict with the master specification

`MASTER_IMPLEMENTATION.md` describes critical hits as random (`criticalChance`). The shipped default is now `criticalChance: 0` with `specialEvery: 3`. The formula itself is unchanged: a special move is a critical hit (× `criticalMultiplier`) with the special skill's own multiplier. Both numbers remain settings, so the master's behaviour is restored by setting `specialEvery` to 0 and `criticalChance` to 0.1. Recorded as decision D11 in `DEVELOPMENT_PLAN.md`.

A player who saved their own settings before this version keeps their saved `criticalChance` (0.1 if never changed) and gains `specialEvery: 3`, so they have both until they reset the settings.

## What was built

| Area | Change |
|---|---|
| Rules (`src/core`) | `damage.specialEvery` in the configuration. In `BattleManager`, a correct answer is critical when the roll succeeds **or** the streak is a multiple of `specialEvery`. The roll is still taken on every correct answer, so a seed gives the same battle as before for everything else. The snapshot carries `specialEvery`. |
| Fighters (`public/data/characters.json`) | Each fighter has an ordinary move and a special move: Akari — Hỏa trảm / Hồng liên thập tự trảm; Ren — Lôi tiễn / Vương miện lôi thần. Special moves have a damage multiplier of 1.15. |
| Stage effects | Four drawings chosen by the move's `effect` name: `fire_slash`, `cross_slash`, `lightning_bolt`, `star_burst`. A special move also has a longer wind-up. |
| Battle screens (Solo and two-player) | The name of the move appears on the attacker's side of the arena, larger and marked "Chiêu đặc biệt!" for a special. A meter of pips next to the combo shows how close the next special is. |
| Fighters page (`/fighters`, in the main menu) | Every fighter with their moves, when each is used, and a "Thử chiêu" button that plays the move on a stage with no damage. |
| Artwork | Fighters with `visual.type: "spritesheet"` are shown from a sheet of frames (`SpriteFighter`). Missing poses fall back to others; a missing or broken sheet falls back to the drawn fighter. Guide: `docs/CHARACTER_ART.md`. |

## Verification

All run on 2026-12-29 on the development machine (Windows 11, Node 26, Microsoft Edge through Playwright).

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `eslint .` | 0 problems |
| `vitest run --coverage` | 615 passed in 28 files (590 before). All files 93.3 % statements; `src/core/battle` 100 % statements, 98.4 % branches |
| `npm run build` | Passed. App chunk 600 kB (188 kB gzip); fighters page chunk 4 kB |
| Playwright, build at the site root | 51 passed, 3 skipped (the opt-in real-network two-player test, and one desktop-only test) |
| Playwright, build in a subfolder (`npm run test:e2e:pages`) | 51 passed, 3 skipped |
| Accessibility scan (axe) | Clean, now including the fighters page |

New tests:

- `tests/unit/specialMoves.test.ts` (14): the special on the 3rd, 6th and 9th answer; exact damage against the formula; reset on a wrong answer and on a timeout; separate streaks for two answering fighters; a fighter without a special skill; specials switched off; configuration defaults and limits; artwork planning and fallbacks.
- `tests/unit/bundledContent.test.ts` (+2): every included fighter has an ordinary and a special move with a known effect and a Japanese name; the shipped settings.
- `tests/integration/specialMoves.test.tsx` (9): the move name and the meter during a battle; no announcement for a penalty blow; the name disappears; no meter when specials are off; the fighters page (menu entry, move list, trying a move, stage failure, following the settings).
- `tests/e2e/fighters.spec.ts` (3, on desktop and mobile sizes): every move of both fighters played in a real browser with no console errors; a fighter shown from a sprite sheet; a sheet that fails to load.

Changed tests: the two menu tests list the new entry; the settings test expects the new defaults; the shared battle fixture keeps the older tests on random critical hits only; three component tests wait for the page instead of assuming an effect has run (they failed once each under load during this work, with the feature code unchanged).

Seen by eye in screenshots from the browser tests: the crossing slashes of Akari's special, the bolt and star burst of Ren's, the move name on the arena, and the test sprite sheet changing to its striking frame while lunging.

## Not done, not verified

- No real artwork exists in the project yet. The artwork path was checked in a browser with a three-frame test sheet generated by the test itself (`docs/reports/skills/artwork-striking.png`), not with illustrations.
- Only the three-frame case was seen in a browser. Sheets with multi-frame animations, `victory` and `defeat` poses are covered by unit tests of the planning code only.
- Atlas artwork (`visual.type: "atlas"`) is still not supported and falls back to the drawn fighter.
- The reference game's optional 3D view and its ranking points were not part of the request as answered and were not built.
- Game balance with a guaranteed special every third answer was not play-tested by people.

## Screenshots

- `docs/reports/skills/akari-special.png` — Akari's special move on the fighters page.
- `docs/reports/skills/ren-special.png` — Ren's special move.
- `docs/reports/skills/artwork-striking.png` — a fighter shown from a (test) sprite sheet, striking.