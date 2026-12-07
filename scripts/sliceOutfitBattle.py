"""
sliceOutfitBattle.py - turns an outfit's battle sheet and win/lose scenes
(PNG on solid white) into transparent game assets:

  assets/sprites/outfits/<skin>/<variant>/battle/{breath,attack}_{0..3}.png  (320x320)
  assets/sprites/outfits/<skin>/<variant>/win.png
  assets/sprites/outfits/<skin>/<variant>/lose.png

Battle sheet: 4 columns x 2 rows of 320px cells, row 0 = breath, row 1 = attack.
Exterior white (flood-filled from the borders) becomes transparent, and every
frame is shifted down so the feet sit on the cell's bottom row, exactly like the
school-uniform battle frames.

Scenes: the wizard / bursts / swirl were copied from the original scene art, so
wherever a pixel equals the original-on-white we reuse the original RGBA (keeps
its soft, already-clean edges). Everything else gets the same white flood fill.

Usage: python scripts/sliceOutfitBattle.py <skin> <variant> <battle.png> <win.png> <lose.png>
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.getcwd()
CELL = 320


def exterior_white(rgb, thr=250):
    h, w, _ = rgb.shape
    white = (rgb >= thr).all(axis=2)
    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if white[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if white[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and white[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


def to_rgba(img):
    rgb = np.array(img.convert('RGB'))
    bg = exterior_white(rgb)
    out = np.dstack([rgb, np.where(bg, 0, 255).astype(np.uint8)])
    return out


def slice_battle(path, out_dir):
    sheet = Image.open(path).convert('RGB')
    assert sheet.size == (CELL * 4, CELL * 2), sheet.size
    os.makedirs(out_dir, exist_ok=True)
    for r, row in enumerate(['breath', 'attack']):
        for c in range(4):
            cell = sheet.crop((c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL))
            rgba = to_rgba(cell)
            ys = np.where(rgba[:, :, 3] > 0)[0]
            shift = CELL - 1 - ys.max()  # push the feet onto the bottom row
            moved = np.zeros_like(rgba)
            if shift > 0:
                moved[shift:] = rgba[: CELL - shift]
            else:
                moved = rgba
            Image.fromarray(moved, 'RGBA').save(os.path.join(out_dir, '%s_%d.png' % (row, c)))
    print('battle frames ->', out_dir)


def slice_scene(new_path, orig_path, out_path):
    new = np.array(Image.open(new_path).convert('RGB'))
    orig = Image.open(orig_path).convert('RGBA')
    o = np.array(orig)
    # original composited on white = what the generated scene was built from
    a = o[:, :, 3:4].astype(np.float32) / 255.0
    comp = (o[:, :, :3].astype(np.float32) * a + 255.0 * (1 - a)).round().astype(np.uint8)
    assert new.shape[:2] == comp.shape[:2], (new.shape, comp.shape)
    same = (np.abs(new.astype(int) - comp.astype(int)).sum(axis=2) <= 6)
    bg = exterior_white(new)
    out = np.dstack([new, np.where(bg, 0, 255).astype(np.uint8)])
    out[same] = o[same]  # untouched art (wizard, bursts, swirl) keeps original RGBA
    Image.fromarray(out, 'RGBA').save(out_path)
    print(out_path, 'reused original pixels:', int(same.sum()))


if __name__ == '__main__':
    skin, variant, battle, win, lose = sys.argv[1:6]
    base = os.path.join(ROOT, 'assets', 'sprites', 'outfits', skin, variant)
    slice_battle(battle, os.path.join(base, 'battle'))
    slice_scene(win, os.path.join(ROOT, 'assets', 'sprites', 'male_wins_clean.png'), os.path.join(base, 'win.png'))
    slice_scene(lose, os.path.join(ROOT, 'assets', 'sprites', 'wizard_wins_clean.png'), os.path.join(base, 'lose.png'))
