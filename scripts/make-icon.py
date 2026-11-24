"""Draw the 1024x1024 app icon from geometry only (no fonts, no third-party art).

A jade felt background with an ivory mahjong tile showing the five-dots face and a gold
joker rim. Output: ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png (RGB, no alpha).
Run: python -I scripts/make-icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 1024
OUT = Path(__file__).resolve().parent.parent / 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'

BLUE, GREEN, RED = (31, 78, 156), (19, 122, 59), (192, 38, 45)
IVORY, EDGE, GOLD = (251, 245, 230), (217, 204, 171), (216, 180, 95)

# jade radial background
bg = Image.new('RGB', (S, S), (9, 52, 38))
glow = Image.new('L', (S, S), 0)
ImageDraw.Draw(glow).ellipse((-200, -260, S + 200, S + 140), fill=255)
glow = glow.filter(ImageFilter.GaussianBlur(160))
bg = Image.composite(Image.new('RGB', (S, S), (24, 122, 90)), bg, glow)

# tile shadow, thickness, face
tile = (262, 150, 762, 850)
shadow = Image.new('L', (S, S), 0)
ImageDraw.Draw(shadow).rounded_rectangle((tile[0] + 10, tile[1] + 36, tile[2] + 10, tile[3] + 40), 70, fill=150)
bg.paste((3, 25, 18), mask=shadow.filter(ImageFilter.GaussianBlur(28)))
d = ImageDraw.Draw(bg)
d.rounded_rectangle((tile[0], tile[1] + 26, tile[2], tile[3] + 26), 70, fill=EDGE)
d.rounded_rectangle(tile, 70, fill=GOLD)  # gold joker rim
d.rounded_rectangle((tile[0] + 16, tile[1] + 16, tile[2] - 16, tile[3] - 16), 56, fill=IVORY)


def dot(cx: int, cy: int, r: int, color: tuple[int, int, int]) -> None:
    for scale, fill in ((1.0, color), (0.74, IVORY), (0.56, color), (0.22, IVORY)):
        rr = r * scale
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=fill)


cx, cy = (tile[0] + tile[2]) // 2, (tile[1] + tile[3]) // 2
dx, dy, r = 128, 178, 92
dot(cx - dx, cy - dy, r, BLUE)
dot(cx + dx, cy - dy, r, GREEN)
dot(cx, cy, r, RED)
dot(cx - dx, cy + dy, r, GREEN)
dot(cx + dx, cy + dy, r, BLUE)

OUT.parent.mkdir(parents=True, exist_ok=True)
bg.save(OUT, 'PNG')
print(f'wrote {OUT} {bg.size} {bg.mode}')
