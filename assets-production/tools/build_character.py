"""Builds a fighter's frame-by-frame art from sheets of drawn poses, and puts it into the game.

    python build_character.py <id>              build from assets/characters/<id>/sprites/rows.json
    python build_character.py <id> --look       only show what is on the sheets (no rows.json needed)
    python build_character.py <id> --no-game    build the files but leave the game alone

A sheet is a picture of poses on a flat dark ground, in rows; the figures must not touch each other.
`rows.json` names the rows of every sheet, top to bottom, and null skips a row ("darkClothes": true is for a
fighter whose clothes are as dark as the ground, and with it "flatBelow": 14 clears faintly lit ground
shut in by rings of light and "thinGaps": true clears slivers of ground shut in by cords; "shift": {"attack": [0, -40, ...]} moves single frames sideways;
"cut": [757] on a sheet names heights where a figure above must not join one below):

    { "sheets": [ { "file": "a.png", "rows": ["attack", "skill", "hit"] },
                  { "file": "b.png", "rows": [null, null, "ultimate", null] } ] }

Rows may be named attack, skill, ultimate and hit; attack is required. The last figure of a row is taken as the
fighter standing, which gives the ground line of that row and the size of that sheet, so sheets drawn at
different sizes end up matching. Nothing is redrawn: figures are cut out, the ground is removed, and a sheet
is only resized as a whole.

Written under assets/characters/<id>/: frames/<row>/NN.png, export/<id>.png + <id>.json (Phaser 3 JSON hash) +
character.json + validation.json, previews/<id>_frames.png and animations/<id>_<row>.gif.
Into the game: public/characters/<id>/frames.webp and the `frames` entry of the fighter in
public/data/characters.json (only for a fighter that is already there as a painting in one piece).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ni

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ROWS = ("attack", "skill", "ultimate", "hit")
LOW, HIGH = 10.0, 48.0
MIN_AREA = 20000
COLUMNS = 6


def find(sheet_path, cuts=()):
    """The figures of a sheet, grouped into rows from the top, each row from the left."""
    pixels = np.asarray(Image.open(sheet_path).convert("RGB")).astype(np.float32)
    # The ground is read line by line from the sheet's two side edges, because some sheets give every row of
    # poses a band of its own shade.
    ground = np.median(np.concatenate([pixels[:, :6], pixels[:, -6:]], axis=1), axis=1)[:, None, :]
    diff = np.abs(pixels - ground).max(axis=2)
    strong = ni.binary_dilation(diff > 40, iterations=6)
    # Where one band ends and the next begins, nothing may join a figure above to one below.
    for y in np.nonzero(np.abs(np.diff(ground[:, 0], axis=0)).max(axis=1) > 6)[0]:
        strong[max(0, y - 7):y + 9] = False
        diff[max(0, y - 1):y + 3] = 0
    for y in cuts:
        strong[max(0, y - 7):y + 8] = False
    labels, _ = ni.label(strong)
    found = ni.find_objects(labels)
    areas = [int((labels[box] == index + 1).sum()) for index, box in enumerate(found)]
    boxes = [[box[0].start, box[0].stop, box[1].start, box[1].stop, index + 1]
             for index, box in enumerate(found) if areas[index] >= MIN_AREA]
    # Small things floating beside a figure (blades, sparks) belong to it, as the figure was first found.
    first = [tuple(box) for box in boxes]
    for index, box in enumerate(found):
        if 60 <= areas[index] < MIN_AREA:
            cy, cx = (box[0].start + box[0].stop) / 2, (box[1].start + box[1].stop) / 2
            for big, was in zip(boxes, first):
                if was[0] - 30 <= cy <= was[1] + 30 and was[2] - 30 <= cx <= was[3] + 30:
                    labels[box][labels[box] == index + 1] = big[4]
                    big[0], big[1] = min(big[0], box[0].start), max(big[1], box[0].stop)
                    big[2], big[3] = min(big[2], box[1].start), max(big[3], box[1].stop)
                    break
    boxes = [tuple(box) for box in boxes]
    boxes.sort(key=lambda b: (b[0] + b[1]) / 2)
    tall = float(np.median([b[1] - b[0] for b in boxes])) if boxes else 0
    rows = []
    for box in boxes:
        middle = (box[0] + box[1]) / 2
        if rows and middle - rows[-1]["middle"] < tall * 0.5:
            rows[-1]["boxes"].append(box)
            rows[-1]["middle"] = float(np.mean([(b[0] + b[1]) / 2 for b in rows[-1]["boxes"]]))
        else:
            rows.append({"middle": middle, "boxes": [box]})
    return pixels, ground, diff, labels, [sorted(row["boxes"], key=lambda b: b[2]) for row in rows]


def cut(pixels, ground, diff, labels, box, dark_clothes=False, flat_below=5, thin=False):
    """One figure with a real alpha channel, where its body stands and where its feet are."""
    y0, y1, x0, x1, label = box
    pad = 10
    y0, y1, x0, x1 = max(0, y0 - pad), min(pixels.shape[0], y1 + pad), max(0, x0 - pad), min(pixels.shape[1], x1 + pad)
    rgb, d, ground = pixels[y0:y1, x0:x1], diff[y0:y1, x0:x1], ground[y0:y1]
    own = ni.binary_dilation(labels[y0:y1, x0:x1] == label, iterations=4)
    # Only what can be reached from outside without crossing something solid may turn transparent: the
    # ground, the glows that fade into it, and pockets of ground shut in by a sleeve or a weapon.
    if dark_clothes:
        # Clothes as dark as the ground: the drawn outline, darker than the ground, also shuts the body in,
        # and inside it only a flat patch is taken for ground.
        outline = (ground - rgb).max(axis=2) > 10
        reach, _ = ni.label(~ni.binary_closing((d >= HIGH) | outline, iterations=2) & (d < HIGH))
    else:
        reach, _ = ni.label(d < HIGH)
    edge = np.unique(np.concatenate([reach[0], reach[-1], reach[:, 0], reach[:, -1]]))
    keep = set(edge[edge > 0].tolist())
    pockets, n = ni.label(d < 14)
    sizes = ni.sum(np.ones_like(pockets), pockets, range(1, n + 1))
    for index in np.nonzero(sizes >= 150)[0] if not dark_clothes else []:
        keep.update(np.unique(reach[pockets == index + 1]).tolist())
    if dark_clothes:
        # Shut-in ground is flat through and through; cloth, however dark, is not.
        flat, n = ni.label(ni.binary_erosion(d < flat_below, iterations=1 if thin else 3))
        sizes = ni.sum(np.ones_like(flat), flat, range(1, n + 1))
        for index in np.nonzero(sizes >= (50 if thin else 120))[0]:
            keep.update(np.unique(reach[flat == index + 1]).tolist())
    keep.discard(0)
    soft = np.isin(reach, list(keep))
    alpha = np.ones(d.shape, np.float32)
    alpha[soft] = np.clip((d[soft] - LOW) / (HIGH - LOW), 0, 1)
    alpha[~own] = 0
    # A painted backdrop that the sheet cuts off in a straight line across the top fades out instead.
    # The same for a straight cut down either side.
    for turn in range(3):
        side = alpha if turn == 0 else alpha.T if turn == 1 else alpha.T[::-1]
        filled = np.nonzero((side > 0.5).sum(axis=1) > 0)[0]
        if len(filled) and (side[filled[0]:filled[0] + 4] > 0.5).sum(axis=1).max() > 0.25 * side.shape[1]:
            fade = np.clip((np.arange(side.shape[0]) - filled[0]) / 56.0, 0, 1)
            side *= (fade * fade * (3 - 2 * fade))[:, None]
    a = np.clip(alpha, 1e-3, 1)[..., None]
    colour = np.clip((rgb - (1 - a) * ground) / a, 0, 255)
    image = Image.fromarray(np.dstack([colour, alpha[..., None] * 255]).round().astype(np.uint8), "RGBA")
    solid = alpha > 0.95
    ys = np.nonzero(solid.any(axis=1))[0]
    top, feet = int(ys.min()), int(ys.max()) + 1
    # The body's middle: the legs and hem, which stay under the trunk whatever the arms and weapon do.
    low = solid[top + int((feet - top) * 0.7):feet]
    centre = float(np.median(np.nonzero(low)[1]))
    # Places are given on the sheet, not in the cut, so figures of a row keep their heights against each other.
    return {"image": image, "x0": x0, "y0": y0, "centre": x0 + centre, "feet": y0 + feet, "top": y0 + top}


def spread(count):
    """When each frame of a move begins, as a share of the move: start, the blow at about a third, home."""
    if count == 1:
        return [0.03]
    peak = max(1, round(0.6 * (count - 1)))
    times = []
    for i in range(count):
        if i <= peak:
            times.append(0.03 + (0.36 - 0.03) * i / peak)
        else:
            times.append(0.36 + (0.78 - 0.36) * (i - peak) / (count - 1 - peak))
    return [round(t, 3) for t in times]


def durations(name, count):
    whole = {"attack": 650, "skill": 980, "ultimate": 1500, "hit": 600}[name]
    return [int(round(whole / count / 10) * 10)] * count


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    if len(args) != 1:
        raise SystemExit(__doc__)
    cid = args[0]
    home = os.path.join(ROOT, "assets", "characters", cid)
    sprites = os.path.join(home, "sprites")
    config_path = os.path.join(sprites, "rows.json")

    if "--look" in flags or not os.path.exists(config_path):
        for name in sorted(os.listdir(sprites)):
            if name.lower().endswith((".png", ".webp", ".jpg")):
                rows = find(os.path.join(sprites, name))[4]
                print(f"{name}: {len(rows)} rows, figures per row {[len(r) for r in rows]}")
        if not os.path.exists(config_path):
            print(f"Name the rows in {config_path} and run again.")
        return 2 if "--look" not in flags else 0

    config = json.load(open(config_path, encoding="utf-8"))
    runs = {}
    reference = None
    for sheet in config["sheets"]:
        pixels, ground, diff, labels, rows = find(os.path.join(sprites, sheet["file"]), sheet.get("cut", ()))
        if len(rows) != len(sheet["rows"]):
            raise SystemExit(f"{sheet['file']}: {len(rows)} rows found, {len(sheet['rows'])} named")
        kept = [(name, [cut(pixels, ground, diff, labels, box, config.get("darkClothes", False), config.get("flatBelow", 5), config.get("thinGaps", False)) for box in row]) for name, row in zip(sheet["rows"], rows) if name]
        for name, figures in kept:
            # "shift": how far right of the found middle the body really stands, per frame, in sheet pixels.
            for figure, shift in zip(figures, config.get("shift", {}).get(name, [])):
                figure["centre"] += shift
        if not kept:
            continue
        # The standing figure at the end of this sheet's first row sets the sheet's size against the first sheet.
        stand = kept[0][1][-1]
        height = stand["feet"] - stand["top"]
        reference = reference or height
        scale = reference / height
        for name, figures in kept:
            if name not in ROWS:
                raise SystemExit(f"{sheet['file']}: unknown row name {name}")
            if name in runs:
                raise SystemExit(f"row {name} is named twice")
            base = figures[-1]["feet"]
            run = []
            for figure in figures:
                image = figure["image"]
                if abs(scale - 1) > 0.02:
                    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
                run.append({"image": image, "left": (figure["centre"] - figure["x0"]) * scale, "up": (base - figure["y0"]) * scale})
            runs[name] = {"figures": run, "scale": round(scale, 3), "sheet": sheet["file"]}
    if "attack" not in runs:
        raise SystemExit("an attack row is required")

    # One canvas for every frame: the room needed around the feet, plus a margin.
    left = right = up = down = 0.0
    for run in runs.values():
        for f in run["figures"]:
            left, right = max(left, f["left"]), max(right, f["image"].width - f["left"])
            up, down = max(up, f["up"]), max(down, f["image"].height - f["up"])
    margin = 8
    width = int(np.ceil((left + right + 2 * margin) / 8) * 8)
    height = int(np.ceil((up + down + 2 * margin) / 8) * 8)
    ox, oy = int(round(left + margin)), int(round(up + margin))

    frames, animations, index_of = [], {}, {}
    for name in ROWS:
        if name not in runs:
            continue
        figures = runs[name]["figures"]
        times = config.get("durationsMs", {}).get(name) or durations(name, len(figures))
        os.makedirs(os.path.join(home, "frames", name), exist_ok=True)
        names = []
        for i, f in enumerate(figures):
            canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
            canvas.alpha_composite(f["image"], (int(round(ox - f["left"])), int(round(oy - f["up"]))))
            canvas.save(os.path.join(home, "frames", name, f"{i:02d}.png"))
            frame_name = f"{name}_{i:02d}"
            index_of[frame_name] = len(frames)
            frames.append((frame_name, canvas, times[i]))
            names.append(frame_name)
        animations[name] = {"frames": names, "durationsMs": times, "repeat": 0, "sheet": runs[name]["sheet"], "scale": runs[name]["scale"]}

    for folder in ("export", "previews", "animations"):
        os.makedirs(os.path.join(home, folder), exist_ok=True)
    atlas = Image.new("RGBA", (COLUMNS * width, -(-len(frames) // COLUMNS) * height), (0, 0, 0, 0))
    entries = {}
    for i, (name, canvas, ms) in enumerate(frames):
        x, y = (i % COLUMNS) * width, (i // COLUMNS) * height
        atlas.paste(canvas, (x, y))
        entries[name] = {"frame": {"x": x, "y": y, "w": width, "h": height}, "rotated": False, "trimmed": False,
                         "spriteSourceSize": {"x": 0, "y": 0, "w": width, "h": height},
                         "sourceSize": {"w": width, "h": height}, "duration": ms}
    atlas.save(os.path.join(home, "export", f"{cid}.png"))
    json.dump({"frames": entries, "meta": {"app": "assets-production/tools/build_character.py", "image": f"{cid}.png",
                                           "format": "RGBA8888", "size": {"w": atlas.width, "h": atlas.height}, "scale": "1"}},
              open(os.path.join(home, "export", f"{cid}.json"), "w", encoding="utf-8"), indent=2)
    json.dump({"id": cid, "assetType": "atlas", "texture": f"{cid}.png", "atlas": f"{cid}.json", "frameWidth": width,
               "frameHeight": height, "origin": {"x": round(ox / width, 4), "y": round(oy / height, 4)}, "facing": "right",
               "source": {"method": "figures cut from supplied sheets of drawn poses; ground removed", "sheets": [s["file"] for s in config["sheets"]]},
               "animations": animations},
              open(os.path.join(home, "export", "character.json"), "w", encoding="utf-8"), indent=2)

    # Previews on a neutral ground; the ground is never part of the assets.
    scale = 0.5
    cw, ch = int(width * scale), int(height * scale)
    longest = max(len(a["frames"]) for a in animations.values())
    contact = Image.new("RGB", (longest * cw, len(animations) * (ch + 22)), (91, 96, 104))
    pen = ImageDraw.Draw(contact)
    for r, (aname, animation) in enumerate(animations.items()):
        pen.rectangle((0, r * (ch + 22), contact.width, r * (ch + 22) + 21), fill=(43, 46, 51))
        stills = []
        for c, name in enumerate(animation["frames"]):
            _, canvas, ms = frames[index_of[name]]
            small = canvas.resize((cw, ch), Image.LANCZOS)
            contact.paste(small, (c * cw, r * (ch + 22) + 22), small)
            pen.text((c * cw + 5, r * (ch + 22) + 5), f"{name}  {ms} ms", fill=(255, 255, 255))
            gy = r * (ch + 22) + 22 + int(oy * scale)
            pen.line((c * cw, gy, (c + 1) * cw, gy), fill=(0, 220, 110))
            pen.line((c * cw + int(ox * scale), gy - 6, c * cw + int(ox * scale), gy + 6), fill=(0, 220, 110))
            backed = Image.new("RGBA", canvas.size, (91, 96, 104, 255))
            backed.alpha_composite(canvas)
            stills.append(backed.convert("RGB").resize((cw, ch), Image.LANCZOS))
        stills[0].save(os.path.join(home, "animations", f"{cid}_{aname}.gif"), save_all=True, append_images=stills[1:],
                       duration=animation["durationsMs"], loop=0, disposal=2)
    contact.save(os.path.join(home, "previews", f"{cid}_frames.png"))

    # Checks.
    problems, seen = [], {}
    for name, canvas, _ in frames:
        alpha = np.asarray(canvas)[..., 3]
        if alpha.max() == 0:
            problems.append(f"{name}: empty")
        if alpha[0].any() or alpha[-1].any() or alpha[:, 0].any() or alpha[:, -1].any():
            problems.append(f"{name}: touches the edge")
        key = canvas.tobytes()
        if key in seen:
            problems.append(f"{name}: identical to {seen[key]}")
        seen[key] = name
    again = np.asarray(Image.open(os.path.join(home, "export", f"{cid}.png")))
    report = {"frame": [width, height], "origin": [ox, oy], "atlas": [atlas.width, atlas.height], "frames": len(frames),
              "rows": {k: len(v["frames"]) for k, v in animations.items()}, "scales": {k: v["scale"] for k, v in animations.items()},
              "mode": "RGBA" if again.shape[2] == 4 else "?", "transparentShare": round(float((again[..., 3] == 0).mean()), 3),
              "problems": problems}
    json.dump(report, open(os.path.join(home, "export", "validation.json"), "w", encoding="utf-8"), indent=2)
    print(json.dumps(report))
    if problems or "--no-game" in flags:
        return 1 if problems else 0

    # Into the game.
    data_path = os.path.join(ROOT, "public", "data", "characters.json")
    raw = open(data_path, encoding="utf-8", newline="").read()
    newline = "\r\n" if "\r\n" in raw else "\n"
    text = raw.replace("\r\n", "\n")
    data = json.loads(text)
    if json.dumps(data, indent=2, ensure_ascii=False) + "\n" != text:
        raise SystemExit("characters.json is not in its usual format; not touched. Frames are built, add them by hand.")
    fighter = next((c for c in (data["characters"] if isinstance(data, dict) else data) if c["id"] == cid), None)
    cutout = fighter and fighter.get("visual", {}).get("rig", {}).get("cutout")
    if not cutout:
        print(f"{cid} is not in the game as a painting in one piece: frames are built, the game is unchanged.")
        return 0
    stand_frame = frames[index_of[animations["attack"]["frames"][-1]]][1]
    ys = np.nonzero((np.asarray(stand_frame)[..., 3] > 200).any(axis=1))[0]

    def run_of(name):
        indices = [index_of[n] for n in animations[name]["frames"]]
        at = config.get("at", {}).get(name) or ([round(i / len(indices) * 0.9, 3) for i in range(len(indices))] if name == "hit" else spread(len(indices)))
        return {"frames": indices, "at": at}

    best = "ultimate" if "ultimate" in animations else "skill" if "skill" in animations else "attack"
    cheer = animations[best]["frames"][max(1, round(0.6 * (len(animations[best]["frames"]) - 1)))]
    sheet = {"sheet": f"characters/{cid}/frames.webp", "size": [width, height], "columns": COLUMNS, "count": len(frames),
             "origin": [ox, oy], "height": int(ys.max() - ys.min() + 1), "stand": index_of[animations["attack"]["frames"][-1]],
             "cheer": config.get("cheer", index_of[cheer]),
             "down": config.get("down", index_of[animations["hit"]["frames"][min(1, len(animations["hit"]["frames"]) - 1)]] if "hit" in animations else index_of[animations["attack"]["frames"][-1]])}
    for name in ROWS:
        if name in animations:
            sheet[name] = run_of(name)
    cutout["frames"] = sheet
    cutout["facing"] = "right"
    os.makedirs(os.path.join(ROOT, "public", "characters", cid), exist_ok=True)
    Image.open(os.path.join(home, "export", f"{cid}.png")).save(os.path.join(ROOT, "public", "characters", cid, "frames.webp"), "WEBP", quality=86, method=6)
    open(data_path, "w", encoding="utf-8", newline="").write((json.dumps(data, indent=2, ensure_ascii=False) + "\n").replace("\n", newline))
    print(f"game updated: public/characters/{cid}/frames.webp, {len(frames)} frames, runs {[n for n in ROWS if n in animations]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
