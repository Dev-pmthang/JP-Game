# Phase 5 — Question bank import and export

Date: 2026-12-29
Status: **Complete**

Players can add their own question packs from JSON, CSV, XLSX, DOCX, text PDF and TXT files, check and correct every question before anything is saved, play with the packs, and export any pack as JSON, CSV or XLSX.

## 1. Implemented

- **Import pipeline** as the specification orders it: select file → detect format → parse to drafts → normalise → validate each record → show counts and errors → edit or remove → confirm → save through the repository → summary.
- **Readers** for six formats, and **refusals with an explanation** for scanned PDFs, `.doc`, `.xls`, protected PDFs, unknown and renamed files.
- **Preview screen**: pack details, notes on how the file was read, each record with its status and problems, an editor for every field, removal of one record or of all invalid ones, adding a question, a filter and paging.
- **No guessed answers.** A record without a stated answer is saved as `needs_review` and is never asked. Section 3 lists every case.
- **Question packs screen**: packs included and added, a switch for use in games, export in three formats, editing and deleting the player's own packs, six downloadable templates.
- **Imported packs in play**: battles, practice, the fighter summary, review of mistakes and the menu count all use them.
- **Documented format**: `docs/QUESTION_PACK_FORMAT.md`.

## 2. Format-by-format compatibility

| Format | Import | Export | Tested with | Result |
|---|---|---|---|---|
| JSON (game format) | Yes | Yes | The bundled pack exported and re-imported; the template | Lossless round trip |
| JSON (specification format: `prompt`, `options`, `correctOptionIndex`) | Yes | No (export is always the game format) | Hand-written records | Read correctly |
| CSV | Yes | Yes | UTF-8 with and without mark, UTF-16, Shift_JIS, semicolons, quoted commas and line breaks, malformed quotes | Round trip equal for Vietnamese and English fields |
| XLSX | Yes | Yes | Files written by SheetJS: several sheets, numeric cells, formula cells, empty workbook | Round trip equal for Vietnamese and English fields |
| DOCX | Yes | No | Generated documents: typed numbering, Word's automatic numbering (nested and separate lists), bold text, tables | Read correctly; see limits |
| PDF with selectable text | Yes | No | Three PDFs printed by Microsoft Edge: one page, answer key on a second page, a picture-only page | Read correctly; see limits |
| TXT | Yes | No | Same layout as DOCX | Read correctly |
| Scanned PDF | **No** | — | A picture-only PDF | Refused: "no selectable text … OCR" |
| `.doc`, `.xls` | **No** | — | Files with the old binary signature, also renamed to `.docx`/`.xlsx` | Refused, with how to convert |
| Password-protected PDF | **No** | — | Not tested with a real file (the error path is mapped from PDF.js's `PasswordException`) | — |

TXT was not in the specification; it is the same reader as DOCX and PDF and cost nothing extra.

### Limits found while testing

**All tables (CSV, XLSX)**
- Only Vietnamese and English texts fit. Other languages, `audio`, `image` and review notes are kept only by JSON.
- Only the first sheet with content is read; the others are named in the preview.
- A text that is not Shift_JIS but happens to decode as it (for example Windows-1258 Vietnamese) would be shown garbled, with a notice naming the encoding. UTF-8 avoids this.

**DOCX**
- Numbers and letters that Word generates are not in a document's text. They are rebuilt from the list structure, and the preview says so. The rebuild covers nested lists and a list directly after a typed question; other arrangements come out as visibly wrong records.
- Formatting is ignored on purpose, so an answer marked only in bold or colour is imported without an answer.
- Text boxes, headers, footers, footnotes and images are not read.
- Tested only with generated documents, not with files saved by Microsoft Word or Google Docs.

**PDF**
- Many PDF fonts label common kanji as look-alike radicals (水 arrived as U+2F54). The importer restores the ordinary kanji; this was found with the test files and is covered by a test.
- A full-width space arrives as an ordinary space: `（　）` becomes `（ ）`.
- In one test file a Vietnamese letter with two marks (`ẫ`) arrived split (`â˜`), because the printing font lacked it. Not corrected; visible and editable in the preview.
- Text is ordered by position. Two-column pages, and furigana printed above the kanji, will mix lines.
- Tested only with PDFs printed by Edge, not with files from Word, LaTeX or InDesign.

**Free-text layout (DOCX, PDF, TXT)**
- Questions must be numbered. Choices numbered `1.`–`4.` are read as questions (invalid ones, visibly).
- A dialogue line starting `A:` or `B:` is read as a choice; the record then has too many choices and is invalid.
- A wrapped line consisting only of `答え`, `Đáp án` or `Answers` is taken for an answer-key heading.

## 3. How "never guess the answer" is enforced

| Case | Behaviour | Test |
|---|---|---|
| No answer in the source | `needs_review`, no `correctAnswer`, never asked | unit, component, browser |
| Bold, asterisk, tick, "(đúng)" | Not an answer | unit, DOCX |
| Two different answers | No answer, note on the record | unit |
| `2` for lettered choices, index outside 0–3, a word | Kept as written, record invalid | unit (text, table, JSON) |
| Letter and index that disagree | No answer, note | unit (table, JSON) |
| Choice labels irregular | Answer dropped, note | unit (text, JSON) |
| Duplicate question numbers with an answer key | Key not applied, note | unit |
| An exported pack marked for review but holding an answer | Becomes playable; the preview says so | unit |

The only way an unanswered question becomes playable is a person choosing A–D in the editor.

## 4. Files created or modified

Created:
- `src/core/import/`: `types.ts`, `format.ts`, `validate.ts`, `table.ts`, `jsonPack.ts`, `textGrammar.ts`
- `src/application/ports/QuestionFiles.ts`
- `src/infrastructure/importers/`: `questionFiles.ts`, `decodeText.ts`, `csv.ts`, `xlsx.ts`, `docx.ts`, `pdf.ts`, `pdfjsBrowser.ts`, `mammoth.d.ts`
- `src/app/providers/QuestionFilesProvider.tsx`, `src/pages/PacksPage.tsx`, `src/pages/ImportPage.tsx`, `src/pages/shared/usePackLibrary.ts`, `src/components/import/DraftCard.tsx`
- `public/templates/` (6 files), `scripts/make-import-samples.mjs`, `docs/QUESTION_PACK_FORMAT.md`
- Tests: `tests/unit/importText.test.ts`, `importRecords.test.ts`, `packSelection.test.ts`; `tests/integration/questionFiles.test.ts`, `questionPacks.test.tsx`; `tests/e2e/importPacks.spec.ts`; `tests/helpers/docx.ts`, `questionFiles.ts`; `tests/fixtures/import/` (2 PDFs)
- `docs/reports/phase-5/` (8 screenshots)

Modified:
- `src/core/character/questionPool.ts` (pack selection, one question per ID), `src/application/use-cases/createSoloBattle.ts`, `src/application/store/appStore.ts`
- `src/app/App.tsx`, `src/main.tsx`, `src/app/router/AppRoutes.tsx`, `src/app/providers/PlayerDataProvider.tsx`
- `src/pages/BattlePage.tsx`, `FighterSelectPage.tsx`, `PracticePage.tsx`, `ReviewPage.tsx`, `MainMenuPage.tsx`, `battle/useBattle.ts`
- `src/components/common/download.ts`, `src/localization/vi.ts`, `en.ts`
- `vite.config.ts` (copies PDF.js character maps into the build), `eslint.config.js`, `package.json`, `package-lock.json`
- `tests/integration/helpers/app.tsx`, `pages.test.tsx`, `playerData.test.tsx`

New dependencies: `papaparse` 5.7.2, `xlsx` 0.20.3, `mammoth` 1.13.1, `pdfjs-dist` 6.5.438; for tests `jszip`, `@types/papaparse`, `@types/jsdom`. `npm audit` reports 0 vulnerabilities.

`xlsx` is installed from the SheetJS site (`cdn.sheetjs.com`) and not from the npm registry: the registry copy stopped at 0.18.5, which has published vulnerabilities. A clean install therefore needs that site to be reachable.

## 5. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npx eslint .` | Pass, 0 errors, 0 warnings |
| Unit and integration tests | `npm run coverage` | 532 passed, 0 failed (23 files) |
| Production build | `npm run build` | Pass |
| Browser tests, Edge, desktop and mobile | `npx playwright test --repeat-each=2` | 28 passed, 0 failed (7 tests × 2 sizes × 2) |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Visual check | `docs/reports/phase-5/` | Looked at by me: preview with problems (desktop), editing (mobile) |

Coverage of core and application: 98.44% of statements, 92.38% of branches (`core/import`: 98.99% / 89.95%).

Build size: the app chunk is 629 kB (196 kB gzip), up from 544 kB. The document libraries are separate chunks loaded only on import or export: spreadsheet 484 kB, PDF 444 kB plus a 1,272 kB worker, Word 297 kB, and 1.1 MB of character maps.

## 6. Test results

Passed, by the specification's verification list:
- **Valid, malformed, empty and partially invalid files**: every format; broken CSV quoting, broken JSON, corrupt DOCX/XLSX/PDF, empty files, header-only tables, tables without the needed columns, a mixed file whose valid rows are kept and invalid rows identified by row number.
- **Duplicate question IDs**: every duplicate flagged; an ID used by another pack pointed out; generated IDs never collide.
- **Japanese text and encoding**: UTF-8, UTF-16, Shift_JIS; kana, kanji and full-width punctuation through every format; undecodable bytes refused.
- **PDF and DOCX extraction limits**: scanned PDF, answer key on another page, automatic numbering, bold answers, tables.
- **Preview before saving, correction, removal, confirmation**: component tests and a browser test from file to battle.
- **Exported JSON matches the documented schema**: validated against the schema and equal to the source pack.
- **Unsupported formats explained**: eight kinds of file, each with its message.

Failed: none.

Not run: files produced by Microsoft Word, Excel, Google Docs or LibreOffice; a real password-protected PDF; Firefox and Safari; files near the 10 MB limit; a 2,000-question pack in the browser (the limit itself is tested).

## 7. Known issues and limitations

- Those of section 2.
- The pack details form edits the name only in the languages it already has; description and tags are kept but not editable.
- Which packs are switched on is stored in LocalStorage, separately from the packs.
- If the packs switched on hold no usable question, the game uses the included packs and says so on the packs page.
- Deleting a pack keeps the progress recorded for its questions; the review page hides questions whose pack is gone.
- The app chunk grew by 85 kB, mostly the CSV library and the two new screens.

## 8. Git

- Commit: `feat: add question bank import and export` (see `git log`)
- Working tree: clean after the commit.

## 9. Acceptance criteria

- [x] Supported formats produce a preview before saving.
- [x] Invalid rows/records are identified.
- [x] Correct answer is never guessed silently.
- [x] User can correct or remove invalid records.
- [x] Exported JSON matches the documented schema.
- [x] Unsupported formats produce clear explanations.

## 10. Next phase

Phase 6 — polish and release: accessibility and responsive checks, loading and error states, GitHub Pages workflow, README, clean-clone verification, release notes.
