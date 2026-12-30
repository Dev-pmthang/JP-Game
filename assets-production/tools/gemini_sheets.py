"""Asks Gemini to draw a pose sheet for fighters, from the painting each already has in the game.

    python gemini_sheets.py                    every fighter that has no drawn frames yet, one after another
    python gemini_sheets.py akane kai          only these
    python gemini_sheets.py --dry-run akane    show the prompt and the cost, send nothing
    python gemini_sheets.py --status           what is waiting, drawn and built

Needs the environment variable GEMINI_API_KEY (a key from Google AI Studio with billing on: image output is
not in the free tier). Each fighter costs one image. The fighter's painting and a text prompt are sent to
Google; nothing else.

A finished sheet lands in assets/characters/<id>/sprites/<id>_gemini_<n>.png with a rows.json beside it, ready
for build_character.py. Progress is kept in assets/characters/queue.json, so a stopped run carries on where
it was, and a fighter is never paid for twice unless --again is given.
"""
import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
CHARACTERS = os.path.join(ROOT, "assets", "characters")
QUEUE = os.path.join(CHARACTERS, "queue.json")
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-nano-banana-3")
SIZE = os.environ.get("GEMINI_IMAGE_SIZE", "2K")
# Listed prices in US dollars per image when this was written (2026-12-30); check the pricing page before a long run.
PRICE = {"gemini-nano-banana-3": {"1K": 0.0336, "2K": 0.0504, "4K": 0.113}, "gemini-3-pro-image": {"1K": 0.134, "2K": 0.134, "4K": 0.24}}

PROMPT = """Use the attached character as the only design reference. Keep the exact face, hair, outfit, colours, accessories and weapon of this character: {name}, "{title}". Do not redesign anything.

Draw a sprite sheet on a perfectly flat dark grey background (#2D2F34). Anime game art, clean line art, full body, the same size and the same side-on three-quarter camera in every pose, the character facing right. Every pose must stand clear of its neighbours: no pose and no effect may touch or overlap another, with a wide dark gap between them. No text, no labels, no numbers, no borders, no panels, no ground line.

Exactly four rows, in this order:
Row 1, ordinary attack "{normal}", 6 poses: ready stance, wind-up, {strike}, the blow landing in front, follow-through, neutral standing pose.
Row 2, skill "{skill}", 6 poses: gathering {element} power, big wind-up, {skill_move}, release with a {element} effect, recovering, neutral standing pose.
Row 3, ultimate "{ultimate}", 5 poses: charging with a strong {element} aura, leaping or surging forward, the decisive {ultimate_move}, a large {element} burst around the character, neutral standing pose.
Row 4, taking damage, 5 poses: struck with a white impact flash, knocked backwards off balance, staggering, recovering, neutral standing pose.

The last pose of every row is the same neutral standing pose, drawn at the same size. Effects stay close to the character and inside its own space. Aspect ratio 16:9."""

MOVES = {
    "slash": {"strike": "swinging the weapon in a wide arc", "skill_move": "a powerful lunging strike", "ultimate_move": "overhead finishing strike"},
    "shot": {"strike": "throwing or firing forward", "skill_move": "casting or shooting a strong projectile", "ultimate_move": "release of a huge blast"},
}


def fighters():
    data = json.load(open(os.path.join(ROOT, "public", "data", "characters.json"), encoding="utf-8"))
    return {c["id"]: c for c in (data["characters"] if isinstance(data, dict) else data) if c.get("visual", {}).get("rig", {}).get("cutout")}


def prompt_for(fighter):
    cutout = fighter["visual"]["rig"]["cutout"]
    skills = [s["name"]["en"] for s in fighter["skills"]]
    element = fighter["skills"][0].get("element", "magic")
    element = {"slash": "wind", "beam": "light", "arcane": "arcane"}.get(element, element)
    return PROMPT.format(name=fighter["name"]["en"], title=fighter["title"]["en"], normal=skills[0], skill=skills[1], ultimate=skills[2],
                         element=element, **MOVES[cutout["way"]])


def load_queue():
    return json.load(open(QUEUE, encoding="utf-8")) if os.path.exists(QUEUE) else {}


def save_queue(queue):
    json.dump(queue, open(QUEUE, "w", encoding="utf-8"), indent=2)


def find_image(node):
    """The first generated picture anywhere in the answer, as base64."""
    if isinstance(node, dict):
        if node.get("type") == "image" and isinstance(node.get("data"), str):
            return node["data"]
        if isinstance(node.get("output_image"), dict) and isinstance(node["output_image"].get("data"), str):
            return node["output_image"]["data"]
        for value in node.values():
            found = find_image(value)
            if found:
                return found
    elif isinstance(node, list):
        for value in node:
            found = find_image(value)
            if found:
                return found
    return None


def draw(key, fighter, prompt):
    painting = Image.open(os.path.join(ROOT, "public", fighter["visual"]["rig"]["layers"])).convert("RGBA")
    ground = Image.new("RGBA", painting.size, (255, 255, 255, 255))
    ground.alpha_composite(painting)
    buffer = io.BytesIO()
    ground.convert("RGB").save(buffer, "PNG")
    body = {"model": MODEL,
            "input": [{"type": "image", "mime_type": "image/png", "data": base64.b64encode(buffer.getvalue()).decode()},
                      {"type": "text", "text": prompt}],
            "response_format": {"type": "image", "mime_type": "image/png", "aspect_ratio": "16:9", "image_size": SIZE}}
    request = urllib.request.Request(ENDPOINT, json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json", "x-goog-api-key": key, "Api-Revision": "2026-05-20"})
    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            answer = json.load(response)
    except urllib.error.HTTPError as error:
        # The key is in a header and never in this text.
        raise RuntimeError(f"HTTP {error.code}: {error.read().decode(errors='replace')[:600]}") from None
    data = find_image(answer)
    if not data:
        raise RuntimeError(f"no picture in the answer: {json.dumps(answer)[:600]}")
    return base64.b64decode(data)


def main():
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    wanted = [a for a in sys.argv[1:] if not a.startswith("--")]
    everyone = fighters()
    queue = load_queue()
    if "--status" in flags:
        for cid, fighter in everyone.items():
            state = "built" if fighter["visual"]["rig"]["cutout"].get("frames") else queue.get(cid, {}).get("state", "waiting")
            print(f"{cid:10s} {state}  {queue.get(cid, {}).get('file', '')}")
        return 0
    for cid in wanted:
        if cid not in everyone:
            raise SystemExit(f"{cid} is not a one-piece fighter in the game")
    todo = wanted or [cid for cid, f in everyone.items() if not f["visual"]["rig"]["cutout"].get("frames")]
    if "--again" not in flags:
        todo = [cid for cid in todo if queue.get(cid, {}).get("state") not in ("drawn", "built") or "--dry-run" in flags]
    each = PRICE.get(MODEL, {}).get(SIZE)
    print(f"{len(todo)} fighter(s): {' '.join(todo)}; model {MODEL} at {SIZE}" + (f"; about ${each * len(todo):.2f} at ${each} an image" if each else "; price unknown for this model"))
    if "--dry-run" in flags:
        for cid in todo[:1]:
            print("---", cid, "---\n" + prompt_for(everyone[cid]))
        return 0
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise SystemExit("GEMINI_API_KEY is not set")
    failed = 0
    for cid in todo:
        prompt = prompt_for(everyone[cid])
        sprites = os.path.join(CHARACTERS, cid, "sprites")
        os.makedirs(sprites, exist_ok=True)
        number = 1 + len([n for n in os.listdir(sprites) if n.startswith(f"{cid}_gemini_")])
        started = time.time()
        try:
            picture = draw(key, everyone[cid], prompt)
        except RuntimeError as error:
            failed += 1
            queue[cid] = {"state": "failed", "error": str(error)[:300], "at": time.strftime("%Y-%m-%d %H:%M:%S")}
            save_queue(queue)
            print(f"{cid}: FAILED {error}", flush=True)
            if failed >= 2:
                print("two failures: stopping, so nothing more is spent on a request that does not work")
                return 1
            continue
        name = f"{cid}_gemini_{number}.png"
        open(os.path.join(sprites, name), "wb").write(picture)
        rows = os.path.join(sprites, "rows.json")
        if not os.path.exists(rows):
            json.dump({"sheets": [{"file": name, "rows": ["attack", "skill", "ultimate", "hit"]}]}, open(rows, "w", encoding="utf-8"), indent=2)
        open(os.path.join(sprites, name.replace(".png", ".prompt.txt")), "w", encoding="utf-8").write(prompt)
        queue[cid] = {"state": "drawn", "file": name, "model": MODEL, "size": SIZE, "at": time.strftime("%Y-%m-%d %H:%M:%S")}
        save_queue(queue)
        print(f"{cid}: drawn in {time.time() - started:.0f} s -> {name}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
