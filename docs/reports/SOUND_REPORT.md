# Background music and sound effects — report (1.6.0)

Date: 2026-12-29. Decision: `DEVELOPMENT_PLAN.md` §12, D15.

## What was asked

"Tôi muốn thêm mục nhạc nền và hiệu ứng khi tung skill": background music, and sound effects when a move is used.

## What was done

| Area | Result |
| --- | --- |
| Music | Two tunes written as notes (`src/core/audio/tracks.ts`): menus (76 bpm, plucked arpeggios) and battles (138 bpm, lead, bass and drums). The battle tune plays in solo and two-player battles, the menu tune everywhere else. |
| Effects | Thirteen: launch and impact for each of the four tiers of move, a chime and a buzz for answers, victory, defeat, and a tick for choosing. Impacts are coloured by the move's element. |
| Timing | `soundsForHit` (`src/core/audio/cues.ts`) plans a blow's sounds from the battle's own event and from when the stage says the blow lands. The build-up of an ultimate or a finisher lasts exactly that long. |
| Player | `src/infrastructure/audio/webAudioPlayer.ts` synthesises everything with Web Audio behind the port `AudioPlayer`. No audio file exists in the project. |
| Settings | Settings → Âm thanh: two switches, two sliders, a button to try the effects. `game.music` and `game.soundEffects` existed but did nothing; they now work, with `game.musicVolume` and `game.effectsVolume`. |
| Browser rules | Sound waits for the first key press or click, and stops while the page is hidden. |

![Settings](sound/settings.png)

## Checks, all at the final state

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint .` | 0 problems |
| `npx vitest run --coverage` | 697 of 697 passed, 36 files (665 before). Statements 93.53%, branches 89.43%, functions 87.24%, lines 94.37% |
| `npm run build` | passed |
| `npx playwright test` | 63 passed, 3 skipped (the same three as before), desktop and phone size, including the accessibility scans |

What the browser tests measured, on the signal sent to the loudspeakers in Microsoft Edge (`tests/e2e/sound.spec.ts`):

- no audio is opened before the first press;
- with music off and no move, the output is silent (peak below 0.001);
- the "try the effects" button produces a signal (peak above 0.05) that dies away;
- the music alone produces a signal, and at 10% it is less than 0.6 of what it is at 50%;
- an ultimate on the arena is heard building up and is loudest when it lands;
- the settings survive a reload.

## Not verified

- **How it sounds.** The assistant cannot hear. Everything above is a measurement of loudness and timing. Whether the tunes are pleasant, the effects fit the moves and the balance is right must be judged by ear by the owner.
- Real phones, and iPhones in particular.
- A two-player battle on two machines.

## Decided without asking, for the owner to confirm or change

1. Sound is synthesised rather than recorded, because the project has no recordings. Recordings can replace it behind the same port.
2. The tunes were composed by the assistant in Japanese pentatonic scales.
3. Default loudness: music 50%, effects 80%, both on. A new player hears music after their first click.
4. Each fighter does not have a theme of its own; there is one battle tune.
