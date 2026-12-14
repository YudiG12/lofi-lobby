"""Builds public/assets/buddies/<id>/Rest-Anim.png: each starter resting in all 8 directions.

The upstream sleep sheet has a single view, so it cannot turn with the trainer. This derives a resting
sheet from the upstream Idle sheet (the same 8 rows, first frame of each): the body is squashed down onto
its feet like a crouched, curled-up buddy, the open eyes are shut, and a second frame breathes (a slightly
taller body). Re-run it after changing the look: `python scripts/make-buddy-rest-sheets.py` (needs Pillow).
"""
import json, os, re, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..")
ASSETS = os.path.join(ROOT, "public", "assets", "buddies")
# idle sheet cells (src/buddies.js): id -> (frame width, frame height)
IDLE = {"bulbasaur": (32, 40), "charmander": (32, 40), "squirtle": (32, 32), "pikachu": (40, 56)}
SQUASH = (0.68, 0.73)  # body height kept: rest, breathing in
ALPHA = 32

def luma(p): return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]

def shut_eyes(im):
    """open eyes are dark pixels fully inside the body (not on its outline); keep only the lowest of a vertical run"""
    px = im.load(); w, h = im.size
    def opaque(x, y): return 0 <= x < w and 0 <= y < h and px[x, y][3] >= ALPHA
    dark = lambda x, y: opaque(x, y) and luma(px[x, y]) < 90
    eyes = []
    for y in range(h):
        for x in range(w):
            if dark(x, y) and all(opaque(x + dx, y + dy) and not dark(x + dx, y + dy) or (dx, dy) == (0, 1) for dx, dy in ((1, 0), (-1, 0), (0, -1), (0, 1))):
                eyes.append((x, y))
    # an eye pixel with a dark neighbour below stays only if it is the bottom one
    for x, y in eyes:
        if dark(x, y + 1) and (x, y + 1) in eyes:
            # fill the upper one with the colour to its left/right body pixel
            for dx in (1, -1):
                if opaque(x + dx, y) and not dark(x + dx, y):
                    px[x, y] = px[x + dx, y]; break

def squash(frame, keep):
    w, h = frame.size
    box = frame.getbbox()
    if not box: return frame.copy()
    body = frame.crop(box)
    bh = max(1, round(body.height * keep))
    body = body.resize((body.width, bh), Image.NEAREST)
    out = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    out.alpha_composite(body, (box[0], box[3] - bh))  # the feet stay where they were
    return out

for pid, (fw, fh) in IDLE.items():
    sheet = Image.open(os.path.join(ASSETS, pid, "Idle-Anim.png")).convert("RGBA")
    rows = sheet.height // fh
    out = Image.new("RGBA", (fw * 2, fh * rows), (0, 0, 0, 0))
    for r in range(rows):
        base = sheet.crop((0, r * fh, fw, (r + 1) * fh))
        shut = base.copy(); shut_eyes(shut)
        for c, keep in enumerate(SQUASH):
            out.alpha_composite(squash(shut, keep), (c * fw, r * fh))
    out.save(os.path.join(ASSETS, pid, "Rest-Anim.png"))
    print(pid, out.size)
