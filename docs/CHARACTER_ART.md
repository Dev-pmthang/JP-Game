# Character artwork

A fighter is drawn by code unless its entry in `public/data/characters.json` points at artwork. This page says what to draw and where to put it. Nothing else in the game needs to change.

## What to prepare

| File | What it is | Needed? |
|---|---|---|
| Sprite sheet | One PNG or WebP holding every pose, as a grid of frames of the same size | Yes, to replace the drawn fighter on the stage |
| Portrait | A small square picture (about 240 × 240) for lists | Optional |
| Full-length picture | One tall picture for the fighters page | Optional |

Rules for the sheet:

- Every frame has the same width and height. Frames are counted from 0, left to right, then top to bottom.
- The fighter faces **right**. The game mirrors it when the fighter stands on the right-hand side.
- The feet are at the **bottom centre** of each frame. The background is transparent.
- A frame about 400 to 600 pixels tall is plenty; the stage draws a fighter roughly 220 pixels tall on a laptop and scales with the screen.

Three frames are enough for a whole battle: standing ready, striking, and being struck. More poses are used when they are there.

## Where to put it

Put the files under `public/`, for example `public/characters/akari/sheet.webp`. Paths in the data are written from the site root, without a leading slash: `characters/akari/sheet.webp`.

## What to write in `characters.json`

Replace the fighter's `visual` block. Keep `palette` and `style`: they are used for the effects, for whether the fighter attacks from a distance (`weapon: "staff"`), and for the drawn fighter if the sheet cannot be loaded.

```json
"visual": {
  "type": "spritesheet",
  "palette": { "primary": "#e11d48", "secondary": "#1e1b4b", "glow": "#fb7185" },
  "style": { "hair": "ponytail", "weapon": "katana" },
  "sheet": "characters/akari/sheet.webp",
  "frameWidth": 512,
  "frameHeight": 512,
  "portrait": "characters/akari/portrait.webp",
  "fullBody": "characters/akari/full.webp",
  "animations": {
    "idle":    { "frames": [0, 0] },
    "attack":  { "frames": [1, 1] },
    "hit":     { "frames": [2, 2] }
  }
}
```

`frames` is the first and the last frame of a pose. A pose of several frames is played as an animation; add `"frameRate": 12` to set its speed (10 frames a second if left out).

| Pose | When it is shown | If it is left out |
|---|---|---|
| `idle` | Standing ready. **Required.** | The sheet is not used at all |
| `attack` | An ordinary move | The `skill` pose, else `idle` |
| `skill` | The special move | The `attack` pose, else `idle` |
| `hit` | Being struck | `idle`, with the usual recoil and flash |
| `victory` | Winning | `idle`, bouncing |
| `defeat` | Losing | The `hit` pose, tipped over and faded |

## If something is wrong

A sheet that is missing, cannot be read, or lacks `sheet`, `frameWidth`, `frameHeight` or the `idle` pose never stops a battle: the fighter is drawn by code instead and a warning is written to the browser console. A pose that names a frame the sheet does not have uses the last frame that exists.

## Moves and their effects

Each entry in a fighter's `skills` has a `trigger` and an `effect`:

- `"trigger": "normal"` is the move used on every correct answer.
- `"trigger": "critical"` is the special move. It is used on every third correct answer in a row (the number is `damage.specialEvery` in the settings) and on random critical hits if those are switched on.
- `effect` names the drawing added on top of the ordinary impact: `fire_slash`, `cross_slash`, `lightning_bolt` or `star_burst`. Any other name, or none, leaves the ordinary impact in the colour of the move's `element`.
- `damageMultiplier` scales the damage of that move. Moves never carry a damage number of their own.

The name of a move (`name.vi`, `name.en`, `name.ja`) is shown on the arena when it is used.
## Close-ups and the arena

The included fighters, Momo and Yuki, use two more settings.

- `"framing": "bust"` says that the frames show the fighter from the waist up instead of the whole figure. A close-up is drawn larger, rises from the bottom edge of the arena and has no shadow. When the fighter loses, it is dimmed and sinks a little instead of falling over. Leave the setting out, or write `"full"`, for whole figures.
- `"arena": "backgrounds/shrine.webp"` is a picture shown behind the fighters. It is scaled to cover the arena, so its middle should hold whatever matters. The arena of the fighter on the left is used; if that fighter has none, the other fighter's. Without a picture, or if it fails to load, the arena is drawn by code.

Several fighters may share one sheet: Momo and Yuki both use `characters/poses.webp`, three frames wide and two high, with Momo on frames 0–2 and Yuki on frames 3–5.

## Jointed paintings and the 2.5D arena

Momo and Yuki also carry a full-length painting that is moved by joints. When both fighters of a battle have one and the browser has WebGL 2, the battle is shown on the 2.5D arena instead of from the sprite sheet.

```json
"arenaLayers": "backgrounds/shrine",
"rig": {
  "key": "momo",
  "layers": "characters/momo/layers.webp",
  "relief": "characters/momo/relief.webp"
}
```

- `rig.layers` is the painting cut into body, forearms and weapon, laid out on one sheet. `rig.relief` is its relief, which the light of lanterns and spells rolls over.
- `rig.key` names the set of joints and movements made for that exact painting. Two exist: `momo` (a blade: runs up to the target) and `yuki` (a staff: stays back and casts). They live in `src/game/arena/engine/paper.js` and are listed in `src/game/arena/plan.ts`. A new painting needs its own rig there; the data alone cannot describe one.
- `arenaLayers` is a folder with the arena cut by depth: `far.webp`, `gate.webp`, `trees.webp`, `lamps.webp`. Only the shrine's layout exists.
- Each painting faces one way (Momo right, Yuki left). On the other side it is mirrored.
- Keep the sprite sheet: it is what is shown without WebGL 2, or when a painting fails to load.

The sheets were made in the owner's Momo-Kana project (`layers.py`, `depth.py`); this project only uses the results.

## Four tiers of move

`"trigger": "finisher"` is the fourth tier: the blow that knocks the opponent out is shown and named as the attacker's finisher. Its `damageMultiplier` is not used, because the damage is that of the move that earned the blow. A fighter without a finisher keeps the move that dealt the knockout.

## Three tiers of move

A fighter's `skills` hold one move for each `trigger`: `"normal"` for every correct answer, `"critical"` for the skill (every third correct answer in a row by default) and `"ultimate"` for the ultimate (every fifth). A fighter without an ultimate simply never uses one.
