"""Draw the iOS launch image (2732x2732) from geometry only: the app's felt background with the icon's tile.

The launch screen scales the image to fill (scaleAspectFill), so the tile sits in the central fifth, where it stays
visible on every landscape iPhone. Replaces Capacitor's default placeholder logo.
Output: ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732{,-1,-2}.png (RGB).
Run: python -I scripts/make-splash.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 2732
DIR = Path(__file__).resolve().parent.parent / 'ios/App/App/Assets.xcassets/Splash.imageset'

BLUE, GREEN, RED = (31, 78, 156), (19, 122, 59), (192, 38, 45)
IVORY, EDGE, GOLD = (251, 245, 230), (217, 204, 171), (216, 180, 95)
FELT_DARK, FELT = (9, 52, 38), (15, 90, 67)  # --felt-dark and --felt in src/ui/styles.css

bg = Image.new('RGB', (S, S), FELT_DARK)
glow = Image.new('L', (S, S), 0)
ImageDraw.Draw(glow).ellipse((S * 0.2, S * 0.3, S * 0.8, S * 0.7), fill=255)
bg = Image.composite(Image.new('RGB', (S, S), FELT), bg, glow.filter(ImageFilter.GaussianBlur(260)))

w, h = 380, 532
x0, y0 = (S - w) // 2, (S - h) // 2
tile = (x0, y0, x0 + w, y0 + h)
shadow = Image.new('L', (S, S), 0)
ImageDraw.Draw(shadow).rounded_rectangle((tile[0] + 8, tile[1] + 28, tile[2] + 8, tile[3] + 30), 54, fill=150)
bg.paste((3, 25, 18), mask=shadow.filter(ImageFilter.GaussianBlur(22)))
d = ImageDraw.Draw(bg)
d.rounded_rectangle((tile[0], tile[1] + 20, tile[2], tile[3] + 20), 54, fill=EDGE)
d.rounded_rectangle(tile, 54, fill=GOLD)
d.rounded_rectangle((tile[0] + 12, tile[1] + 12, tile[2] - 12, tile[3] - 12), 44, fill=IVORY)


def dot(cx: float, cy: float, r: float, color: tuple[int, int, int]) -> None:
    for scale, fill in ((1.0, color), (0.74, IVORY), (0.56, color), (0.22, IVORY)):
        rr = r * scale
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=fill)


cx, cy = (tile[0] + tile[2]) / 2, (tile[1] + tile[3]) / 2
dx, dy, r = 97, 135, 70
dot(cx - dx, cy - dy, r, BLUE)
dot(cx + dx, cy - dy, r, GREEN)
dot(cx, cy, r, RED)
dot(cx - dx, cy + dy, r, GREEN)
dot(cx + dx, cy + dy, r, BLUE)

for name in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
    bg.save(DIR / name, 'PNG', optimize=True)
print(f'wrote 3 launch images to {DIR}')
