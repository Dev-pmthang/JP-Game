# Release notes

## 1.0.0 — 2026-12-29

First complete release. All six phases of `MASTER_IMPLEMENTATION.md` are done.

### What is in it

- **Solo battles** against a computer opponent. Correct answers strike; faster answers strike harder; combos and critical hits add damage. Wrong answers and timeouts let the opponent strike.
- **Practice** without a timer, and **review** of the questions you missed with explanations.
- **Progress**: totals, accuracy and the last 20 battles, kept in the browser.
- **Your own question packs** from JSON, CSV, Excel, Word, text PDF and plain text, with a preview in which every question can be corrected before it is saved. Export as JSON, CSV or Excel.
- **Settings** for time limits, HP, damage, difficulty and feedback, with save to and load from a file.
- **Vietnamese and English** interface, furigana on or off.
- **Desktop and phone** layouts; mouse, touch and keyboard.
- Included content: 24 N5 questions, two fighters.

### New since Phase 5

- A page that fails shows an explanation and a way back instead of a blank screen.
- The browser tab is named after the page, and focus moves to the page heading when you navigate.
- With "reduce motion" set in the system, the arena no longer shakes or flashes.
- Primary buttons use a deeper pink so their white text meets WCAG AA contrast.
- The question pack screens load only when opened; the first load is about 43 kB smaller.
- GitHub Pages workflow and a rewritten README.

### Known issues

- The GitHub Pages workflow has not run yet: there is no remote repository. The build is verified locally from a subfolder.
- Tested only in Microsoft Edge on Windows 11, at desktop size and an emulated phone size.
- Not tested with a screen reader.
- No sound or music. Fighters are drawn by code.
- No two-player mode.
- Scanned PDFs, `.doc` and `.xls` cannot be imported. PDF text extraction has quirks (`docs/reports/PHASE_5_REPORT.md`, section 2).
- Progress and history cannot be exported; clearing the browser's site data deletes them.
- During Phase 4 one browser run in about sixty showed a Phaser WebGL error ("Framebuffer status: Incomplete Attachment") on the emulated phone. It has not been seen again and is not explained. If the arena fails to start, the battle continues without it after 8 seconds.

### Verification

See `docs/reports/PHASE_6_REPORT.md`.
