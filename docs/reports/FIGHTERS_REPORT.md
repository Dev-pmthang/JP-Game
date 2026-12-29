# Momo and Yuki, and ultimate moves

Date: 2026-12-29 · Version 1.3.0 · Requested after the roadmap: "drop the current characters and take the characters from the Momo Kana source; keep the content as it was".

## What was asked, and what was decided

1. The owner first supplied two videos of two costume-drama characters with four tiers of move. An arena that played each move from those videos was built, then **dropped at the owner's request** together with those characters. None of it is in this version. The videos stay in `char/`, which git now ignores.
2. The owner then asked for the characters of their Momo Kana project. That source has no licence file and sits under a different account, so the owner was asked, and stated that the artwork is their own.
3. "Keep the content as it was" was read as: questions, rules, and the three tiers of move stay. The moves were renamed to suit the new fighters; the names are data in `public/data/characters.json` and can be changed there.

## What was built

| Part | Where |
| --- | --- |
| Momo and Yuki: names, titles, descriptions, three moves each | `public/data/characters.json` |
| Artwork: portraits, full-length pictures, a shared sheet of poses, the shrine | `public/characters/`, `public/backgrounds/` |
| Close-up fighters on the stage (`visual.framing: "bust"`) | `src/game/fighters/SpriteFighter.ts` |
| A picture of the arena (`visual.arena`), with the drawn arena as fallback | `src/game/scenes/StageScene.ts` |
| Ultimate moves: every fifth correct answer in a row, replacing the skill when both coincide | `src/core/battle/BattleManager.ts`, `damage.ultimateEvery` |
| Second streak meter, "Ulti!" banner, the ultimate on the fighters page and in Settings | `src/components/battle/`, `src/pages/` |

Only artwork was taken from the Momo Kana source. No code was copied from it. Its 3D models are not used.

## Checks

All run on the final state, 2026-12-29.

| Check | Result |
| --- | --- |
| `tsc --noEmit` | 0 errors |
| `eslint .` | 0 problems |
| `vitest run --coverage` | 624 of 624 passed; statements 93.3 %, branches 89.22 %, functions 87.27 %, lines 93.89 % |
| `vite build` | passed |
| Playwright, desktop 1366×768 and mobile Pixel 7, Edge | 51 passed, 3 skipped (the same three as in 1.2.0), including the accessibility scans |

Seen by eye in screenshots from the browser tests: both fighters in front of the shrine on desktop and on mobile, the right-hand fighter mirrored to face left, the struck pose, the dimmed loser, and the fighters page with its three tiers.

- `docs/reports/fighters/battle-desktop.png`
- `docs/reports/fighters/victory-mobile.png`
- `docs/reports/fighters/fighters-page.png`

## Not done, and not checked

- There is no separate knockout effect; the four-tier description belonged to the dropped characters.
- Each fighter has three still poses. There is no frame-by-frame animation, and the skill and the ultimate share the striking pose and differ by their stage effect.
- The stage effects are the four from 1.2.0. Momo's skill and ultimate both use the crossing slashes; Yuki's both use the star burst.
- A player who had chosen `akari` or `ren` before has to choose a fighter again. This was not migrated.
- A two-player battle on two physical machines was not played with the new fighters; the automated two-player tests pass.
- Nothing has been pushed to GitHub.
