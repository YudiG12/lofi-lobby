"""Builds public/assets/buddies/<id>/Rest-Anim.png: each starter curled up asleep, seen from all 8 directions.

The upstream Sleep sheet shows one view only (the buddy asleep, looking down and to the left), so it cannot turn
with its trainer. This keeps that drawing and derives only the angles it does not show:
  - looking right: the same drawing mirrored (right, down-right);
  - looking away (up, up-left, up-right): the same drawing with the face taken out (eyes, mouth, cheeks painted
    over with the body colour), as if it had its back to us.
Down, left and down-left keep the original. Re-run after changing it: `python scripts/make-buddy-rest-sheets.py`.
"""
import os
from collections import Counter
from PIL import Image, ImageOps

ASSETS = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "buddies")
IDS = ["bulbasaur", "charmander", "squirtle", "pikachu"]
FRAMES = 2
ALPHA = 32
# row (the order of the walk/idle sheets: down, down-right, right, up-right, up, up-left, left, down-left) -> (mirrored, face removed)
ROWS = [(False, False), (True, False), (True, False), (True, True), (False, True), (False, True), (False, False), (False, False)]

def luma(p): return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]

def remove_face(frame):
    px = frame.load(); w, h = frame.size
    op = lambda x, y: 0 <= x < w and 0 <= y < h and px[x, y][3] >= ALPHA
    dk = lambda x, y: op(x, y) and luma(px[x, y]) < 75
    body = Counter(px[x, y][:3] for y in range(h) for x in range(w) if op(x, y) and luma(px[x, y]) >= 110).most_common(1)[0][0]
    fixes = []
    for y in range(h):
        for x in range(w):
            if not op(x, y): continue
            p = px[x, y]
            if dk(x, y) and all(op(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) and not all(dk(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                fixes.append((x, y))  # an eye or the mouth: dark, inside the body
            elif p[0] > 200 and p[1] < 140 and p[2] < 140 and body[0] > 200 and body[1] > 180:
                fixes.append((x, y))  # a red cheek on a yellow body
    for x, y in fixes: px[x, y] = body + (255,)

for pid in IDS:
    sheet = Image.open(os.path.join(ASSETS, pid, "Sleep-Anim.png")).convert("RGBA")
    fw = sheet.width // FRAMES; fh = sheet.height
    out = Image.new("RGBA", (fw * FRAMES, fh * len(ROWS)), (0, 0, 0, 0))
    for r, (mirror, faceless) in enumerate(ROWS):
        for c in range(FRAMES):
            f = sheet.crop((c * fw, 0, (c + 1) * fw, fh))
            if faceless: remove_face(f)
            if mirror: f = ImageOps.mirror(f)
            out.alpha_composite(f, (c * fw, r * fh))
    out.save(os.path.join(ASSETS, pid, "Rest-Anim.png"))
    print(pid, out.size)
