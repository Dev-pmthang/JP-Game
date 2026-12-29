# 日本語クイズバトル — Japanese Quiz Battle

A 2D anime-style fighting game for practising Japanese: every strike comes from a correct answer to a multiple-choice question. It is a static website with no backend.

**Status:** Phase 1 of 6 complete. The menu, fighter selection and arena work; the battle itself (answering, damage, HP, results) arrives in Phases 2 and 3. See `DEVELOPMENT_PLAN.md` for the roadmap and `docs/reports/` for the report of each phase.

## Run it locally

Developed and tested on Node.js 26.15.1 with npm 11. Older Node.js versions have not been tried.

```bash
npm install
npm run dev
```

Open the address Vite prints (normally http://localhost:5173).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run typecheck` | TypeScript, strict, no output |
| `npm run lint` | ESLint, including the layer-boundary rules |
| `npm run test` | Unit and component tests (Vitest) |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run preview` | Serve the production build on http://localhost:4173 |
| `npm run test:e2e` | Browser tests against the production build. Run `npm run build` first. Uses the installed Microsoft Edge. |
| `npm run verify` | All of the above checks in order |

## Where things are

- `public/question-packs/` — question packs (JSON). `public/data/characters.json` — fighters. `public/data/manifest.json` lists what is loaded.
- `src/core/` — rules and data schemas in pure TypeScript.
- `src/application/`, `src/infrastructure/` — use cases, ports and their implementations.
- `src/game/` — Phaser stage and fighters. `src/pages/`, `src/components/` — React interface.
- `src/localization/` — Vietnamese (default) and English text.

All content is validated when the game starts. A malformed question pack stops the game with a message naming the file and field, rather than being partly loaded.

## Data and privacy

Everything runs in the browser. The only thing stored so far is the interface language, in the browser's local storage on that device. Nothing is sent to a server and nothing is shared between devices.

## Content

The bundled N5 questions were written for this project. They are not taken from JLPT papers or copyrighted textbooks. Japanese text is set in Noto Sans JP (SIL Open Font License), bundled with the build.
