# Changelog

Newest first. Phase numbers follow `MASTER_IMPLEMENTATION.md`.

## Unreleased

- Fighters page: the four moves are a row of buttons right under the stage, which is sized to the height of the screen so both are seen together. What each move does is told in a panel about the fighter, and the list of fighters sits below.
- Ten more fighters are drawn frame by frame, 15 poses each for attack, skill and finisher: Amaya, Enma, Fumi, Hibiki, Hotaru, Kagura, Kai, Kasumi, Kodama and Kuri. None has a drawn pose for being hit yet.
- Akane is drawn frame by frame too: 15 drawn poses for her attack, skill and finisher (`public/characters/akane/frames.webp`). She has no drawn pose for being hit yet.
- Hana is drawn frame by frame on the arena: her attack, skill, finisher, hit, victory and defeat show drawn poses from a sheet of 17 frames (`public/characters/hana/frames.webp`) instead of her painting bent into shape. A fighter gets this by adding `frames` to its cut-out data; the others are unchanged. Her portrait and cut-in paintings still show the earlier design.

### Changed
- The twenty stage fighters move more on the jointed arena. A painting in one piece used only to lean, bend at the waist and nod; now whatever stands out to either side of the trunk (arms, weapon, fans, wings) swings from the shoulders with the same joint that turns Momo's blade, the lower half strides with the foot joints, the trunk turns in depth, the chest breathes and loose ends trail the body. No fighter is named in code and no data changed: the weights come from where each point of the painting lies relative to its feet. Momo and Yuki are untouched.

- Standing still, a stage fighter now visibly moves: it shifts its weight, bobs at the knees, turns its shoulders, sways what it holds, its hair and hems wave, and its outline glows in its own colour.

### Notes
- The painting is still one piece, so an arm cannot pass in front of the body, and a long weapon bends a little where it crosses from the swinging part to the still part.

## 1.6.0 — Background music and sound effects (2026-12-29)

### Added
- Background music: a calm tune on the menus and a faster one with drums in battles (solo and two-player). It changes with the screen and stops while the page is hidden.
- Sound effects for moves, timed to the stage: an ordinary blow swings and lands; a skill has its own launch and a heavier impact; an ultimate and a finisher build up for exactly as long as the stage takes to land them, then hit. A finisher ends on a bell. The impact is coloured by the move's element (fire, ice, lightning, slash, arcane, beam), or by the colour the move names in `sound`.
- A chime for a right answer and a buzz for a wrong one, a jingle for victory and for defeat, and a tick when a fighter is chosen. The fighters page plays each move's sounds when it is tried.
- Settings → Âm thanh: a switch and a loudness slider each for music and for effects, and a button to try the effects. A change is heard at once, before it is saved. New settings `game.musicVolume` (0.5) and `game.effectsVolume` (0.8); `game.music` and `game.soundEffects`, which were stored but did nothing, now work.
- Nothing is recorded or downloaded: music is played from notes in `src/core/audio/tracks.ts` and every effect is synthesised with Web Audio (`src/infrastructure/audio/webAudioPlayer.ts`), behind the port `AudioPlayer`.

### Notes
- Browsers allow sound only after the player has pressed something, so the first screen is silent until the first key press or click.
- A browser without Web Audio stays silent; nothing else changes.

## 1.5.0 — Twenty stage fighters (2026-12-29)

### Added
- Twenty fighters from the owner's Momo-Kana project (branch `feature/kho-nhan-vat`, commit `6c43159`), four to each of five places: Vườn Anh Đào (Hana, Ren, Tsuru, Kagura), Bến Trăng (Nami, Kai, Shizuku, Ryujin), Rừng Linh Thú (Kuri, Take, Hotaru, Kodama), Thành Lôi Hỏa (Akane, Hibiki, Raika, Enma) and Điện Tinh Tú (Sora, Fumi, Kasumi, Amaya). Each can be played and fought, on either side, against any other fighter. That makes 22 fighters.
- Each has four moves of its own (ordinary, skill, ultimate, finisher), 80 in all, with Japanese names and readings. On the jointed arena they are drawn by Momo-Kana's `power.js` from the fighter's two colours, the shape of its skill and what its air fills with. A fighter that closes in borrows the movements of the blade rig; one that throws, those of the staff rig.
- A fighter painted in one piece is described wholly in data: `visual.rig.key: "cutout"` with `visual.rig.cutout` (`way`, `foot`, `facing`, `shape`, `bit`, `colours`). No code names any of the twenty.
- Paintings of moves (`visual.cutIns`): a small one beside the name of a skill, and one that fills the arena while an ultimate or a finisher is announced. They are decoration and hidden from screen readers.
- `group` on a character: where the fighter comes from. The selection page and the fighters page list fighters under their group.
- The preview on the fighter selection page: the two fighters stand on the arena before the battle; a side not chosen yet says so.

### Changed
- The third and fourth fighters of each place are tougher: the elite has HP ×1.1 and attack ×1.05, the boss HP ×1.2 and attack ×1.1. The boss also carries the role `boss`. Everyone can still be chosen by the player.
- Momo and Yuki belong to the group Đền Hoàng Hôn.

### Fixed
- Leaving a stage while it was still compiling its effects (for example choosing another fighter at once on the fighters page) raised an error in the browser's console. The arena now lets go of its materials only after the compilation has finished.

### Not included
- Momo-Kana's quest mode and collection. Its questions for Hiragana, Katakana and the other stages are not brought over either: every fighter uses the bundled N5 pack.

## 1.4.0 — Jointed fighters on a 2.5D arena, finishers (2026-12-29)

### Added
- A new arena, used whenever both fighters have a jointed painting: Momo and Yuki are shown full length and really move. Each painting is cut into body, forearms and weapon and moved by joints, with hair and cloth that trail the body, a shadow on the floor and light from the lanterns and from spells. The shrine is laid out in depth (far view, gate, trees, lanterns), so the camera can swing, close in and cut. It is drawn with three.js, which is downloaded only when a stage opens.
- Every tier of move has its own staging: an ordinary blow, a skill, an ultimate with a cut-in and the fighter's own backdrop, and a finisher in slow motion.
- Finishers: a fourth tier of move (`trigger: "finisher"`). The blow that knocks the opponent out is the attacker's finisher, also when it is the opponent punishing a mistake. A finisher only names and stages the blow; the damage is that of the move that earned it.
- Either fighter can stand on either side, and a fighter can face herself: a painting drawn for the other side is mirrored, effects included.
- Damage numbers rise from the fighter who was struck at the moment the blow lands, and the HP on screen waits for that moment too.
- New character data: `visual.rig` (`key`, `layers`, `relief`) and `visual.arenaLayers`. New setting `battle.stagedMoveDuration` (4.5 s): the longest the battle waits for a skill, an ultimate or a finisher to be shown. It is not shortened by the battle speed.
- With reduced motion requested, the arena keeps the camera still and plays big moves as their plain clip, without cut-in or backdrop.

### Changed
- The battle screen: the arena sits in a frame with both fighters' cards (name, HP, life bar in pink and violet) and the clock over its top edge. The arena is taller, and never wider than three times its height.
- The moves are renamed after their staging. Momo — 斬 Trảm, 花嵐 Bão Hoa, 桜花満開 Anh Đào Mãn Khai, 一閃 Nhất Thiểm. Yuki — 星 Tinh Đạn, 星雨 Mưa Sao, 月蝕 Nguyệt Thực, 月落 Nguyệt Lạc. Their IDs changed with them.
- The sprite stage (Phaser) is now the fallback: it is used when a fighter has no jointed painting, when the browser has no WebGL 2, or when the paintings fail to load. It is downloaded only then.
- `src/game/createStage` chooses the renderer and returns a promise; the React host is `src/game/StageHost` (was `PhaserStage`).

### Not changed
- The rule for skills and ultimates stays at every third and every fifth correct answer in a row (`damage.specialEvery`, `damage.ultimateEvery`). Momo-Kana uses every second and third; both numbers can be set under Settings.

### Not included
- The 20 stage fighters, the quest mode and the collection of Momo-Kana's newest branch.

## 1.3.0 — Momo and Yuki, ultimate moves (2026-12-29)

### Added
- Two illustrated fighters replace the fighters drawn by code: **Momo**, the cherry blossom swordswoman, and **Yuki**, the crescent moon mage. Each has a portrait, a full-length picture and three poses (ready, striking, struck) on a shared sheet, `public/characters/poses.webp`. The artwork is the project owner's own, taken from their Momo Kana project.
- A picture of the arena (`visual.arena`), shown behind the fighters: the shrine at dusk, `public/backgrounds/shrine.webp`. Without one, or if it fails to load, the arena is drawn by code as before.
- Close-up artwork (`visual.framing: "bust"`): drawn larger, rising from the bottom edge of the arena, without a shadow; a defeated fighter is dimmed instead of toppled.
- Ultimate moves: a third tier of move (`trigger: "ultimate"`), used on every fifth correct answer in a row. It is a critical hit, and takes the place of the skill when both fall on the same answer. New setting `damage.ultimateEvery` (0 = off). A second meter on the HUD counts towards it.
- Each fighter now has three moves: Momo — Anh Đào Trảm, Sóng Kiếm Hoa Vũ, Thập Tự Anh Đào Trảm; Yuki — Tử Quang Tiễn, Tinh Tú Thuật, Nguyệt Khuyết Tinh Bạo.

### Changed
- Fighter IDs are now `momo` and `yuki` (were `akari` and `ren`). Statistics are unchanged. A saved choice of fighter that names an old ID is no longer offered and has to be made again.
- Vietnamese wording: "Chiêu đặc biệt" is now "Kỹ năng".
- The pages mount the arena through `src/game/BattleStage`, and end the wait for an animation at once when the arena failed to start.

### Fixed
- The pips of the streak meter never lit up (since 1.2.0).
- A test of the question packs page clicked before the page had finished counting questions, and failed now and then.

### Not included
- An arena that played each move from a film of the fighter was built for two earlier characters and then dropped at the owner's request, together with those characters. None of it is in this version.

## 1.2.0 — Special moves, fighters page and artwork (2026-12-29)

### Added
- Special moves: every third correct answer in a row is a guaranteed critical hit with the fighter's special skill. New setting `damage.specialEvery` (0 = off).
- A second, special skill for each fighter, with its own name, damage multiplier and effect.
- Stage effects chosen by a skill's `effect` name: `fire_slash`, `cross_slash`, `lightning_bolt`, `star_burst`.
- The name of the move used appears on the arena, in Solo and two-player battles. A meter shows the streak towards the next special move.
- Fighters & moves screen (`/fighters`): each fighter's moves, when they are used, and a button to try each one.
- Fighters can be shown from a sprite sheet (`visual.type: "spritesheet"`), with fallbacks for missing poses and for a sheet that fails to load. Guide in `docs/CHARACTER_ART.md`. No artwork is included.

### Changed
- Random critical hits are off by default (`criticalChance: 0`). Departs from the master specification; see decision D11 in `DEVELOPMENT_PLAN.md`.
- The fighter card on the selection screen also names the special move.

### Engineering
- 25 new tests (615 in total) and three browser tests of the fighters page and of artwork loading.
- Two timing-sensitive component tests now wait for the page instead of assuming an effect has already run.

## 1.1.0 — Two players on two machines (2026-12-29)

### Added
- Two-player battles between two machines, joined by a room code (`/versus`). Direct connection over WebRTC; the public PeerJS server is used only to find the other machine.
- The host's machine runs the rules; the guest sees the same battle mirrored, so each player is on the left of their own screen.
- The answer to a question is not sent to a player who has not answered it yet.
- Heartbeat between the two machines: a silent opponent is declared gone after 8 seconds.
- A clock that keeps running in a background tab, used for two-player battles.

### Engineering
- New dependency `peerjs` (85 kB chunk, loaded only on the two-player screen).
- New port `PeerLink` with a PeerJS implementation and an in-memory one for tests; sessions in `src/application/versus`; mirroring, room codes and the message protocol in `src/core/versus`.
- 52 new tests (590 in total) and an opt-in browser test over the real network.

## 1.0.0 — Phase 6: polish and release (2026-12-29)

### Added
- A crash screen with a way back when a page fails to render.
- Page titles in the browser tab; focus moves to the page heading on navigation.
- The arena does not shake or flash when the system asks for reduced motion.
- GitHub Pages workflow (`.github/workflows/deploy.yml`), not yet run on GitHub.
- Browser tests: accessibility scan of every screen, a keyboard-only round, and the whole suite against the build served from a subfolder (`npm run test:e2e:pages`).
- `docs/RELEASE_NOTES.md`.

### Changed
- Primary buttons use a deeper pink so that their text meets WCAG AA contrast.
- The question pack screens and the CSV reader load on demand; the app chunk went from 629 kB to 586 kB.
- README rewritten for the finished project.

## Phase 5 — Question bank import and export (2026-12-29)

### Added
- Import your own question packs from JSON, CSV, Excel (.xlsx), Word (.docx), PDF with selectable text, and plain text.
- A preview before anything is saved: every question with its status and problems, a form to correct it, removal of single or of all invalid questions, and adding a question by hand.
- The game never guesses an answer. A question whose file states none is saved as "no answer yet" and stays out of battles until you add the answer.
- Question packs screen: switch packs on and off for battles and practice, export any pack as JSON, CSV or XLSX, edit and delete your own packs.
- Six downloadable templates and examples, one per format.
- Clear refusals for scanned PDFs, old `.doc` and `.xls` files, protected PDFs and renamed files.
- `docs/QUESTION_PACK_FORMAT.md` describes every format.

### Changed
- Battles, practice, the fighter summary and the review list use imported packs.
- A question ID is asked once even if two packs contain it.
- The menu footer counts all questions, not only N5.

### Engineering
- New dependencies: `papaparse`, `xlsx` (from the SheetJS site), `mammoth`, `pdfjs-dist`; each document library loads only when a file is imported or exported.
- 168 new tests (532 in total) and three new browser tests.

## Phase 4 — Persistence, settings and learning feedback (2026-12-29)

### Added
- Data is kept in the browser (IndexedDB): settings, battle history and per-question progress survive a reload. Every screen that shows stored data says it stays on this device.
- Settings screen: difficulty presets (easy, normal, hard), battle and damage values, answer shuffling, when explanations are shown, battle speed. Restore defaults at any time.
- Export the settings as a JSON file and import one. An invalid file is rejected with each problem named, and the current settings are left alone.
- Progress screen: totals, recent battles, and deleting all progress after a second confirmation.
- Review of mistakes: every question missed in battle or practice, with the correct answer and explanation. A question leaves the list after two correct answers in a row.
- Practice mode: untimed questions, from the whole bank or only from the review list.
- If the browser refuses storage the game still works, and a notice says the data will not be kept.

### Changed
- The explanation setting now has three working modes: after each question, only on the results screen, or never.
- A stage that does not start within 8 seconds no longer holds up the battle.

### Engineering
- New dependencies: `dexie` (storage) and, for tests, `fake-indexeddb`.
- 89 new tests (364 in total) and two new browser tests covering reloads, file import and export.

## Phase 3 — Complete playable battle loop (2026-12-29)

### Added
- A full Solo battle: questions with four answers and a countdown, HP bars, battle clock, combo counter.
- Feedback after every answer: correct or wrong, damage, the correct answer, explanation and meaning, with a Continue button.
- Stage animations driven by battle events: melee lunge, ranged projectile, hit reaction, knockout, victory pose, impact sparks, damage numbers and camera shake.
- Pause and resume (button or Esc), automatic pause when the tab is hidden, and quitting a battle.
- Keyboard play: 1–4 or A–D to answer, Enter to continue.
- Results screen with outcome, figures and a review of missed questions; rematch, change fighters, back to menu.
- The furigana switch is now remembered.

### Changed
- The arena's read-only question preview from Phase 1 is replaced by the real quiz panel.

### Fixed
- An error thrown by an event listener (for example an animation) could leave a battle half-updated. Listener errors are now logged and isolated.
- Keyboard focus no longer stays on a locked answer, where a late Enter could answer the next question.

### Engineering
- 26 new tests (275 in total), including whole battles played through the interface, and a browser test of the full path at desktop and mobile sizes.

## Phase 2 — Core quiz and battle domain (2026-12-29)

Nothing changes on screen in this phase: the rules are built and tested, and Phase 3 connects them to the arena.

### Added
- Battle rules in pure TypeScript: an explicit state machine that rejects any move not in its table, with pause, resume and cancel.
- Answer evaluation, one answer per question, and a question timeout that resolves exactly once.
- Damage formula with speed bonus, clamping, combo, critical, skill and attacker multipliers; HP never goes below zero.
- Combo and critical-hit rules, with a seedable random source so a battle can be replayed exactly.
- End of battle by knockout, time limit or question limit, with a fixed order when several happen at once.
- Question order without repeats, and answer shuffling that keeps each answer tied to its id.
- Default battle configuration in `public/data/config.default.json`, validated and loaded with the other content.
- Results summary: accuracy, average response time, highest combo, damage dealt and taken.

### Changed
- The configuration no longer has an `enemy` section (timed enemy attacks belong to the later Boss mode) and gains `attackAnimationDuration`.

### Engineering
- 120 new tests (249 in total), including 300 seeded battles of random commands checked against the battle invariants.
- Coverage of the core and application layers: 99.7% of statements, 97.5% of branches.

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
