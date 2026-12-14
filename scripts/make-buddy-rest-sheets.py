"""Builds public/assets/buddies/<id>/Rest-Anim.png: each starter curled up asleep, seen from all 8 directions.

The upstream Sleep sheet shows one view only (the buddy asleep, looking down and to the left), so it cannot turn
with its trainer. This keeps that drawing and derives only the angles it does not show:
  - looking right (right, down-right): the same drawing mirrored;
  - turned away (up, up-left, up-right): the upstream Idle drawing of the buddy from behind, crouched down to the
    height of the sleeping one (it has no face to paint out, and keeps its own back, legs and tail).
Down, left and down-left keep the original. Re-run after changing it: `python scripts/make-buddy-rest-sheets.py`.
"""
import os
from PIL import Image, ImageOps

ASSETS = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "buddies")
IDLE = {"bulbasaur": (32, 40), "charmander": (32, 40), "squirtle": (32, 32), "pikachu": (40, 56)}  # Idle sheet cells
IDS = ["bulbasaur", "charmander", "squirtle", "pikachu"]
FRAMES = 2
ALPHA = 32
# row (the order of the walk/idle sheets: down, down-right, right, up-right, up, up-left, left, down-left) -> (mirrored, or an Idle row to crouch)
ROWS = [(False, None), (True, None), (True, None), (False, 4), (False, 4), (False, 4), (False, None), (False, None)]

def luma(p): return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]

def crouched_from(idle, row, size, target):
    """the buddy from the Idle sheet's `row`, squeezed to the sleeping one's height (`target` = its bbox), in a cell of `size`"""
    fw, fh = IDLE_SIZE
    body = idle.crop((0, row * fh, fw, (row + 1) * fh))
    box = body.getbbox(); body = body.crop(box)
    th = target[3] - target[1]
    tw = min(body.width, size[0] - 2, round(target[2] - target[0] + 2))
    body = body.resize((tw, th), Image.NEAREST)
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out.alpha_composite(body, ((size[0] - tw) // 2, target[3] - th))
    return out

for pid in IDS:
    sheet = Image.open(os.path.join(ASSETS, pid, "Sleep-Anim.png")).convert("RGBA")
    idle = Image.open(os.path.join(ASSETS, pid, "Idle-Anim.png")).convert("RGBA")
    IDLE_SIZE = IDLE[pid]
    fw = sheet.width // FRAMES; fh = sheet.height
    out = Image.new("RGBA", (fw * FRAMES, fh * len(ROWS)), (0, 0, 0, 0))
    for r, (mirror, idle_row) in enumerate(ROWS):
        for c in range(FRAMES):
            f = sheet.crop((c * fw, 0, (c + 1) * fw, fh))
            if idle_row is not None: f = crouched_from(idle, idle_row, (fw, fh), f.getbbox())
            if mirror: f = ImageOps.mirror(f)
            out.alpha_composite(f, (c * fw, r * fh))
    out.save(os.path.join(ASSETS, pid, "Rest-Anim.png"))
    print(pid, out.size)
