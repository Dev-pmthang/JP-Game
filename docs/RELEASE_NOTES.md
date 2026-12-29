# Release notes

## 1.6.0 — 2026-12-29

The game has sound.

- **Music**: one tune for the menus, another for battles.
- **Moves**: every tier sounds different, and the sound lands when the blow lands on the arena. Ultimates and finishers build up first. Fire, ice, lightning and the other elements each have their own sound.
- **Answers and endings**: a chime for a right answer, a buzz for a wrong one, a jingle for winning and for losing.
- **Settings → Âm thanh**: switch music and effects on or off and set how loud each is. You hear the change before you save it.
- Sound starts after your first click or key press; browsers do not allow it earlier.

### Not verified

- **How it sounds.** The assistant cannot hear. Automated tests in Microsoft Edge measured that music and effects reach the output, at the right moments and at the loudness set, and that silence is silent. Whether the tunes and effects are pleasant, well balanced, or right for the game has to be judged by ear.
- Phones themselves, in particular iPhones, whose rules for starting sound are stricter.
- Two machines: the sound of a two-player battle is covered by the same code as a solo battle, but was not listened to or measured there.

## 1.5.0 — 2026-12-29

Twenty new fighters, 22 in all.

- Five places with four fighters each: Vườn Anh Đào, Bến Trăng, Rừng Linh Thú, Thành Lôi Hỏa and Điện Tinh Tú. The last of each place is its boss, the one before it an elite; both are a little stronger.
- Every fighter has four moves of its own with its own colours and effects, and paintings that appear with the skill and before the ultimate and the finisher.
- Any fighter can be yours or your opponent's. The selection page shows the pair standing on the arena before you start.
- Try every move of every fighter under "Đấu sĩ & chiêu thức".

### Not verified

- Seen by eye: seven of the twenty new fighters on the arena, always attacking from the left. The other thirteen are covered by the automated checks of their data and files only, and a new fighter attacking from the right was not looked at.
- Phones themselves, and two machines playing with the new fighters.
- The Japanese readings of the 80 new move names were written by the assistant, not checked by a Japanese speaker.

### Good to know

- The download grew by about 7.5 MB of paintings. A fighter's paintings are fetched only when that fighter is shown.

## 1.4.0 — 2026-12-29

Momo and Yuki now move. The three still poses are replaced by full-length paintings moved by joints, on a shrine with real depth.

- Every move is acted out: Momo runs in and cuts, Yuki stays back and casts. Skills, ultimates and finishers each have their own staging.
- New fourth tier, the **finisher** (Kết liễu): the blow that knocks the opponent out. It changes how the blow looks and what it is called, not its damage.
- The battle screen has a new look: the fighters' cards and the clock sit on the arena, and damage numbers rise where a blow lands.
- You can play either fighter; both can also be picked at once.
- On a device without WebGL 2 the game falls back to the still poses of 1.3.0.
- Skills still come on every third correct answer in a row and ultimates on every fifth. Change both under Settings.

### Not verified

- Phones and tablets themselves: the arena was checked in Microsoft Edge on a PC, at a desktop size and at a phone size. Frame rate on a slow phone is not known.
- Two players on two machines with the new arena, beyond the automated test of one round.

## 1.3.0 — 2026-12-29

The fighters are now Momo and Yuki, shown from illustrations in front of a shrine at dusk, and each has an ultimate move.

- **Momo**, a swordswoman, and **Yuki**, a mage, replace the two fighters that were drawn by code.
- Every third correct answer in a row is a skill (Kỹ năng); every fifth is the ultimate (Ulti). Both are critical hits. A wrong answer starts the count again.
- Both numbers can be changed, or set to 0 to switch them off, under Settings.
- If you had chosen a fighter before this version, choose again: the old fighters no longer exist.

## 1.2.0 — 2026-12-29

### Special moves and fighters

- Every third correct answer in a row releases your fighter's **special move**: a critical hit with its own name and effect. A wrong answer or a timeout starts the count again. A meter beside the combo shows how close you are.
- The move used is named on the arena as it lands.
- New screen **Fighters & moves**: see each fighter's moves and try them on a practice stage.
- Random critical hits are now off unless you switch them on in the settings.
- Fighters can be shown from your own artwork (a sprite sheet). See `docs/CHARACTER_ART.md`. The two included fighters are still drawn by code.

### Not verified

- Real illustrations: the artwork path was checked in a browser only with a three-frame test sheet.
- Balance of the new rule in real play.

## 1.1.0 — 2026-12-29

### Two players on two machines

- New screen **Two players**: create a room and share its six-character code, or join with a code. Both players answer the same questions; correct answers strike, faster ones harder.
- The machines connect directly (WebRTC) after finding each other through the public PeerJS matchmaking server. The battle runs on the machine that created the room.
- The correct answer is withheld from the other machine until that player has answered.
- A player who closes the page or drops off the network is detected within about 8 seconds; the battle then ends without a result.

### Verified

- 590 unit and component tests, including full matches between the two ends joined in memory.
- A real match between two browser windows over the internet, run three times: room creation, a wrong code, joining, the same question on both screens, answers and HP on both sides, the next question, and one window closing.

### Not verified

- Two different physical machines, different networks, or phones. Both windows of the real test ran on one computer, where a direct connection always succeeds.
- Networks that block direct connections: the error message is tested, the situation itself was not reproduced.
- How reliable the public PeerJS server is over time.

### Known issues

- No relay server: where direct connections are blocked, two-player mode does not work.
- The joining player's answers are timed on arrival at the host, so they lose roughly the network delay.
- No rematch in the same room, and no pause.
- A tab left in the background for minutes may be slowed by the browser enough to be taken for disconnected.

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
