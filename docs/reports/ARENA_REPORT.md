# Jointed arena and finishers — report (1.4.0)

Date: 2026-12-29. Decision: `DEVELOPMENT_PLAN.md` §12, D13.

## What was asked

Redo the character system and the battle screen after the newer branches of the owner's Momo-Kana project, where the fighters are not still pictures.

## What was done

| Area | Result |
| --- | --- |
| Renderer | The 2.5D arena of Momo-Kana (branch `feature/kho-nhan-vat`, commit `6c43159`) runs inside this game. Its drawing modules (`paper.js`, `stage.js`, `fx.js`, `cine.js`) are kept in JavaScript in `src/game/arena/engine`, with typed declarations. They were not rewritten. |
| Controller | `src/game/arena/createArenaStage.ts` is new TypeScript. It replaces Momo-Kana's `scene.js`: camera, frame loop, lighting, and the link to this game's battle events. |
| Either side | Momo-Kana always has Momo on the left and Yuki on the right. Here a fighter can stand on either side or face herself: the painting and the plane the effects are drawn on are mirrored. |
| Choice of renderer | `src/game/createStage.ts`: jointed arena when both fighters have a rig and WebGL 2 works, the Phaser sprite stage otherwise. Each is downloaded only when used (three.js chunk 546 kB, 146 kB gzipped). |
| Rules | A fourth tier, the finisher, in `src/core`. It names the knockout blow and never changes damage. `battle.stagedMoveDuration` sets the longest wait for a staged move. |
| Data | `visual.rig`, `visual.arenaLayers`, four moves per fighter with Momo-Kana's names. |
| Battle screen | Arena in a frame, fighters' cards and clock on it, damage numbers, HP that changes when the blow lands. |
| Artwork added | 1.7 MB: two layered paintings, two reliefs, four arena layers. |

## Checks, all at the final state

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint .` | 0 problems (the engine's `.js` files are excluded) |
| `npx vitest run` | 651 of 651 passed, 32 files (624 before) |
| Coverage of `src/core` and `src/application` | 97.99% statements, 93.46% branches |
| `npm run build` | passed |
| `npx playwright test` | 55 passed, 3 skipped, desktop and phone size |
| Same tests from a subfolder (`playwright.pages.config.ts`) | 55 passed, 3 skipped |

The 3 skipped tests are the same as in 1.3.0: the keyboard test and the two-window test on the phone project.

Seen in screenshots: both fighters idle, every tier of both fighters from the left side, a full battle ending in a finisher on desktop and phone size.

![Battle](arena/desktop-battle.png)
![Skill](arena/desktop-skill.png)
![Finisher](arena/desktop-finisher.png)
![Yuki on the left](arena/yuki-left-ultimate.png)
![Phone size](arena/mobile-battle.png)

## Tests changed, and why

- Move names and IDs in three test files follow the renamed moves.
- One test of the ultimate now gives the opponent more HP: its fifth blow used to end the battle, and a knockout is now named as the finisher.
- The smoke test waits for the opponent's HP instead of reading it at once: the HP on screen now changes when the blow lands.
- The accessibility scan of the fighters page waits for the stage. It used to run while the buttons were changing from disabled to enabled and caught a colour halfway.
- The two sprite-sheet tests remove Momo's rig, so that they still exercise the sprite stage.

No test was removed.

## Decided without asking, for the owner to confirm or change

1. Momo-Kana's drawing code is used as it is. The owner said the artwork is theirs; the code was not discussed. The repository has no licence file.
2. Skills and ultimates stay at every 3rd and 5th correct answer. Momo-Kana uses every 2nd and 3rd.
3. Only Momo and Yuki. The 20 stage fighters, quest mode and collection are not included.
4. The finisher also applies when the opponent's penalty blow knocks the player out.

## Known limits

- Not run on a real phone or tablet. Frame rate on slow devices is unknown; the arena lowers its resolution when frames are slow.
- With the battle speed above 1, an ordinary blow's animation is still walking home when the next question appears. Staged moves are always shown in full.
- A rig cannot be described in data: a new jointed fighter needs joint positions written in `paper.js`.
- Phone tilt parallax of Momo-Kana was left out; the mouse moves the view on a PC.
- Pausing does not freeze the arena's idle motion.
