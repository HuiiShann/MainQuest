"""
Slice the battle sprite sheets into foot-aligned transparent PNG frames.

- assets/sprites/battle_male_avatar_sprite_sheet.png   (2 rows x 4 cols, white bg)
- assets/sprites/battle_wizard_avatar_sprite_sheet.png (2 rows x 4 cols, white bg,
  faces RIGHT -> flipped horizontally so the wizard faces left toward the player)

Row 0 = breathing (idle), Row 1 = attack. Each frame is cropped to its content,
then centered horizontally and bottom-anchored inside a uniform square box so
frame/state switches never jitter.

Output: assets/sprites/battle/male/{breath,attack}_0..3.png
        assets/sprites/battle/wizard/{breath,attack}_0..3.png
"""

from PIL import Image
import os

BOX = 320  # uniform output box (px)

MALE = "assets/sprites/battle_male_avatar_sprite_sheet.png"
WIZARD = "assets/sprites/battle_wizard_avatar_sprite_sheet.png"
OUT = "assets/sprites/battle"


def near_white(px):
    r, g, b = px[:3]
    return r > 235 and g > 235 and b > 235


def clean_background(img):
    """Flood-fill from the borders turning near-white background transparent."""
    img = img.convert("RGBA")
    w, h = img.size
    pix = img.load()
    visited = [[False] * w for _ in range(h)]
    stack = []
    for x in range(w):
        stack.append((x, 0))
        stack.append((x, h - 1))
    for y in range(h):
        stack.append((0, y))
        stack.append((w - 1, y))
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= w or y >= h or visited[y][x]:
            continue
        visited[y][x] = True
        if not near_white(pix[x, y]):
            continue
        pix[x, y] = (255, 255, 255, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    # drop near-white halo pixels that directly touch transparency; interior
    # whites (shirt, beard, staff orb) never touch the outer background
    for y in range(h):
        for x in range(w):
            r, g, b, a = pix[x, y]
            if a == 255 and near_white((r, g, b)):
                touching = False
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and pix[nx, ny][3] == 0:
                        touching = True
                        break
                if touching:
                    pix[x, y] = (r, g, b, 0)
    return img


def content_bbox(img):
    """Bounding box of non-transparent pixels."""
    alpha = img.split()[3]
    return alpha.getbbox()


def slice_sheet(img, flip):
    """Return [[f0..f3] row0(breath), [f0..f3] row1(attack)] cropped frames."""
    img = img.transpose(Image.FLIP_LEFT_RIGHT) if flip else img
    w, h = img.size
    cols, rows = 4, 2
    out = []
    for r in range(rows):
        frames = []
        for c in range(cols):
            cell = img.crop((c * w // cols, r * h // rows, (c + 1) * w // cols, (r + 1) * h // rows))
            cell = clean_background(cell)
            bbox = content_bbox(cell)
            frames.append(cell.crop(bbox))
        out.append(frames)
    return out


def place_foot_aligned(frames):
    """Bottom-center each cropped frame in a uniform BOX square (foot anchor)."""
    placed = []
    for f in frames:
        box = Image.new("RGBA", (BOX, BOX), (0, 0, 0, 0))
        scale = min((BOX - 8) / f.width, (BOX - 8) / f.height)
        nw, nh = max(1, round(f.width * scale)), max(1, round(f.height * scale))
        f = f.resize((nw, nh), Image.NEAREST)
        x = (BOX - nw) // 2
        y = BOX - nh  # bottom-aligned feet
        box.paste(f, (x, y), f)
        placed.append(box)
    return placed


def main():
    for name, path, flip in (("male", MALE, False), ("wizard", WIZARD, True)):
        sheet = Image.open(path)
        rows = slice_sheet(sheet, flip)
        for row_idx, row_name in enumerate(("breath", "attack")):
            frames = place_foot_aligned(rows[row_idx])
            d = os.path.join(OUT, name)
            os.makedirs(d, exist_ok=True)
            for i, fr in enumerate(frames):
                assert fr.mode == "RGBA" and fr.getextrema()[3][0] == 0
                assert fr.getextrema()[3][1] == 255  # non-empty character pixels
                fr.save(os.path.join(d, f"{row_name}_{i}.png"))
        print(f"{name}: 8 frames written (breath + attack, flipped={flip})")


if __name__ == "__main__":
    main()
