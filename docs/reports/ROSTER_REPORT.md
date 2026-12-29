# Twenty stage fighters — report (1.5.0)

Date: 2026-12-29. Decision: `DEVELOPMENT_PLAN.md` §12, D14.

## What was asked

"Tiếp tục tạo 20 nhân vật": bring in the 20 fighters of the owner's Momo-Kana project.

## Source

Branch `feature/kho-nhan-vat`, commit `6c43159`, from a copy made earlier the same day. While this work was under way the repository stopped answering without a login (HTTP 404), so anything pushed there after `6c43159` is not in this release.

## What was done

| Area | Result |
| --- | --- |
| Fighters | 20 added to `public/data/characters.json`: name, title, group, description (vi, en), four moves with Japanese names and readings, stats, artwork. 22 in all. |
| Artwork | Per fighter: the cut-out (`full.webp`), its relief, a painting of the skill and of the ultimate, copied as they are; and a 256 px portrait cut from the cut-out. 100 files, about 7.5 MB. |
| Arena | A fighter painted in one piece stands, moves and fights on the jointed arena, on either side, against anyone. `power.js` of Momo-Kana is added unchanged; `paper.js` already knew such paintings. |
| Data, not code | `visual.rig.cutout` says where the feet are, which way the figure looks, whether it closes in or throws, the shape of its skill, what its air fills with and its two colours. |
| Screens | Fighters are listed by group on both pages. Paintings of moves appear with the skill and before the ultimate and the finisher. The selection page shows the pair on the arena. |
| Without WebGL 2 | The new fighters have no sprite sheet; the sprite stage draws them by code from their colours. |

## Checks, all at the final state

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint .` | 0 problems |
| `npx vitest run --coverage` | 665 of 665 passed, 33 files (652 before). Statements 93.23%, branches 89.24%, functions 87.34%, lines 93.96% |
| `npm run build` | passed |
| `npx playwright test` | 59 passed, 3 skipped, desktop and phone size, including the accessibility scans |

The 3 skipped tests are the same as before: the keyboard test and the two-window test on the phone project.

Seen in screenshots: Hana (idle, ordinary blow, skill, ultimate), Tsuru (skill), Kagura (ultimate), Amaya (finisher), Enma (ordinary blow, mirrored to face right), Kasumi (all four), Raika against Enma in a battle; the fighters page and the selection page.

![Fighters page](roster/fighters-page.png)
![Battle](roster/battle.png)
![Skill](roster/kasumi-special.png)
![Ultimate: the painting](roster/kasumi-ultimate.png)
![Ultimate: the move](roster/kasumi-ultimate-world.png)
![Finisher](roster/kasumi-finisher.png)

## Tests changed, and why

- Five tests counted two fighters (lists of radio buttons, "2 đấu sĩ" on the menu, the list of IDs). They now expect 22.
- The test of sprite sheets and poses in `bundledContent.test.ts` covered "every fighter"; it now covers the two that have a sheet, and a new test covers the twenty.

No test was removed. New: `tests/unit/cutoutFighters.test.ts`, `tests/e2e/roster.spec.ts`, two cases in `specialMoves.test.tsx`, two in `bundledContent.test.ts`, and the preview's cases.

## Decided without asking, for the owner to confirm or change

1. All 20 are playable, not only opponents.
2. Elite: HP ×1.1, attack ×1.05. Boss: HP ×1.2, attack ×1.1. Momo-Kana's own numbers were not read.
3. The readings of the 80 move names and all English names and descriptions were written by the assistant.
4. Elements were mapped to the six the game has; water fighters are listed as ice.
5. Group names for Momo and Yuki ("Đền Hoàng Hôn") are new.

## Known limits

- Thirteen of the twenty were not looked at on the arena; their data and files are checked by tests.
- A new fighter attacking from the right (a penalty blow, or as the opponent's finisher) was not looked at.
- With reduced motion, a new fighter's blow shows the body's movement and the damage number, but none of its effects.
- No quest mode, no collection, no per-stage question decks.
- Not run on a real phone.
