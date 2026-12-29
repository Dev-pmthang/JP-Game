# 日本語クイズバトル — Japanese Quiz Battle

A 2D anime-style fighting game for practising Japanese. You attack by answering multiple-choice questions: a correct answer strikes your opponent, and a faster answer strikes harder. A wrong answer or a timeout lets the opponent strike you.

It is a static website. There is no server, no account and no paid service; everything you do is stored in your own browser.

**Version 1.1.0.** All six phases of `MASTER_IMPLEMENTATION.md` are complete. What is and is not included is listed under [Limitations](#limitations).

## What you can do

- **Battle** a computer opponent: pick two fighters, answer against the clock, win by knockout or on remaining HP.
- **Play a friend on another machine**: one creates a room, the other enters its six-character code. See [Two players](#two-players).
- **Build a streak for a special move**: every third correct answer in a row releases your fighter's special move. The **Fighters & moves** screen shows each fighter's moves and lets you try them.
- **Practise** without a timer, on all questions or only on the ones you got wrong.
- **Review** every question you missed, with the correct answer and the explanation.
- **Follow your progress**: battles played, accuracy, and the last 20 battles.
- **Add your own questions** from JSON, CSV, Excel, Word, PDF or plain-text files, check and correct them in a preview, and export any pack again.
- **Change the rules**: time limits, HP, damage, difficulty and when explanations are shown. Settings can be saved to a file and loaded back.
- Use it in **Vietnamese** (default) or **English**, with furigana on or off, on a desktop or a phone, with the mouse, touch or the keyboard.

## Run it locally

Developed and tested with Node.js 26.15.1 and npm 11 on Windows 11. Other Node.js versions have not been tried.

```bash
npm install
npm run dev
```

Open the address Vite prints. `npm install` downloads one package (`xlsx`) from `cdn.sheetjs.com` instead of the npm registry, so that site must be reachable.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run typecheck` | TypeScript, strict, no output |
| `npm run lint` | ESLint, including the rules that keep the layers apart |
| `npm run test` | Unit and component tests (Vitest) |
| `npm run coverage` | The same tests, with coverage of `src/core` and `src/application` |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run test:e2e` | Browser tests against the production build. Run `npm run build` first. |
| `E2E_NETWORK=1 npx playwright test tests/e2e/versus.spec.ts --project=desktop` | A real two-window match over the internet. Not part of `verify`: it depends on the public PeerJS service. |
| `npm run test:e2e:pages` | The same browser tests with the build served from a subfolder, as on GitHub Pages |
| `npm run verify` | Every check above, in order |
| `npm run make:samples` | Regenerate the downloadable import templates and the PDF test files |

The browser tests use the Microsoft Edge installed on the machine, at a desktop size and at a phone size. To use another browser, change `channel` in `playwright.config.ts`.

## Testing

- **Unit tests** cover the rules: battle state machine, damage, combos, the question pool, progress, settings validation and the import readers.
- **Component tests** run each screen in jsdom against in-memory storage.
- **Browser tests** play the real build: a battle from menu to result, persistence across a reload, importing each file format, a keyboard-only round, and an automated accessibility scan (WCAG 2.1 A and AA rules of axe-core) of every screen.

The results of each phase, including what was not tested, are in `docs/reports/`.

## Deployment

The build uses relative paths and hash routing (`…/#/battle`), so the same `dist/` folder works at a domain root, in a subfolder, or on any static host. No base path has to be configured.

### GitHub Pages

1. Push the repository to GitHub, with `main` as the default branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`, or run the **Deploy to GitHub Pages** workflow by hand.

`.github/workflows/deploy.yml` then type-checks, lints, tests and builds the project and publishes `dist/`. The site appears at `https://<user>.github.io/<repository>/`.

The workflow file has not yet been run on GitHub: this project has no remote repository so far. What has been verified locally is the build itself, and that it works when served from a subfolder (`npm run test:e2e:pages`).

### Any other static host

Run `npm run build` and upload the contents of `dist/`. The host needs no rewrite rules.

## Where your data is stored

Everything stays in the browser you play in. Nothing is sent anywhere.

| Data | Where |
|---|---|
| Settings, battle history, per-question progress, imported question packs | IndexedDB, database `japanese-quiz-battle` |
| Language, furigana on/off, which packs are switched on | LocalStorage, key `jqb.preferences` |

Consequences:

- Another browser, another device, or a private window starts empty.
- Clearing the site's data in the browser deletes everything. There is no undo.
- If the browser refuses storage (some private modes), the game still works and says that nothing will be kept after the page is closed.
- Back up what matters: export your question packs (Question packs → JSON) and your settings (Settings → Save to file). Progress and history cannot be exported.

## Two players

Open **Two players** (Đấu hai người) on both machines. One player creates a room and tells the other its code; the other types the code and joins. Both get the same question at the same time. A correct answer strikes the opponent, harder the faster it is; a wrong answer or a timeout costs the penalty. Both players may land a blow in the same round.

How it works, and what follows from it:

- The two browsers find each other through the public [PeerJS](https://peerjs.com) matchmaking server, then connect directly (WebRTC). Only the room identifier goes to that server; questions, answers and results travel between the two browsers only. This is the one feature of the game that needs a service the project does not run: if that server is down, rooms cannot be created or joined.
- Some networks (company networks, some mobile carriers) block direct connections. The game then says that the two machines could not connect. There is no relay server.
- The battle runs on the machine that created the room. Its question packs and settings apply to both players, and its clock decides who was faster, so the player who joined is at a disadvantage of roughly the network delay.
- The correct answer is not sent to the other machine until that player has answered.
- A two-player battle cannot be paused. If either player closes the page or loses the connection, the battle ends without a result, within about 8 seconds.
- Each finished battle is saved in each player's own history. A new battle needs a new room.

## Fighters, moves and artwork

Fighters are defined in `public/data/characters.json`: name, HP and attack multipliers, question packs, moves and looks. Each fighter has an ordinary move, used on every correct answer, and a special move, released on every third correct answer in a row as a critical hit. The count restarts after a wrong answer or a timeout, and the number 3 is a setting (0 switches specials off). Random critical hits are off by default and can be switched on in the settings.

The 22 included fighters are shown from the project owner's own illustrations (`public/characters/`, arena in `public/backgrounds/`). In a browser with WebGL 2 they stand full length on a shrine with depth: Momo and Yuki are paintings moved by joints, the twenty stage fighters are paintings in one piece with moves drawn from their own colours. Without WebGL 2, Momo and Yuki fall back to three still poses each and the others are drawn by code. The blow that knocks the opponent out is the fighter's finisher. To show a fighter from your own artwork, add a sprite sheet or a cut-out painting and point the fighter at it. `docs/CHARACTER_ART.md` explains both.

## Question packs

The included content is in `public/question-packs/` (questions) and `public/data/` (fighters, default settings, and the manifest listing what is loaded). All of it is validated when the game starts; a malformed file stops the game with a message naming the file and the field.

To add your own questions use the **Question packs** screen, which also offers a template for each format. `docs/QUESTION_PACK_FORMAT.md` describes the formats. The game never decides which answer is correct: a question whose file states no answer is kept out of play until you add one.

## Limitations

- **Two players need two machines and the internet.** There is no two-players-on-one-device mode, no relay for networks that block direct connections, and no matchmaking with strangers.
- **Small included content**: 24 N5 questions and two fighters. More comes from importing.
- **No sound or music.**
- **Fighters are drawn by code**, not from sprite sheets.
- **Imports need text**: scanned PDFs, `.doc` and `.xls` files are refused. Free-text documents must follow the layout in `docs/QUESTION_PACK_FORMAT.md`. PDF extraction has quirks listed in `docs/reports/PHASE_5_REPORT.md`.
- **Review is a simple rule** (a missed question stays until answered correctly twice in a row), not spaced repetition.
- **Tested only in Microsoft Edge** on Windows, at desktop and emulated phone sizes. Firefox, Safari and real phones have not been tried.
- **Accessibility** was checked with automated rules and a keyboard-only run. It has not been tested with a screen reader.
- **No licence has been chosen** for this project's own code and content.

## How the code is organised

```text
src/core/            Rules and data schemas in pure TypeScript. No React, Phaser or browser APIs.
src/application/     Use cases, ports (interfaces), services, the preferences store.
src/infrastructure/  Implementations of the ports: content loading, IndexedDB, file readers.
src/game/            The arena: jointed fighters in 2.5D (three.js, src/game/arena), with a sprite
                     stage (Phaser) as fallback. It plays back what the rules decided and holds no rules.
src/pages/, src/components/, src/app/   The React interface.
src/localization/    Vietnamese and English text.
tests/               unit, integration (jsdom) and e2e (browser) tests.
```

ESLint enforces the direction of the dependencies. `DEVELOPMENT_PLAN.md` has the full structure and the decisions behind it; `CHANGELOG.md` lists what each phase added.

## Third-party software

React, three.js, Phaser, Vite, Tailwind CSS, Zod, Zustand, Dexie, Papa Parse, SheetJS, Mammoth and PDF.js, each under its own open-source licence, and the Noto Sans JP font under the SIL Open Font License. Versions are in `package.json`.
