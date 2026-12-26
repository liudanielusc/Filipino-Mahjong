"""Rewrite store/screenshots/**/*.png without an alpha channel: App Store Connect refuses transparency, and WebKit always
writes one. Stops if a pixel is actually transparent. Needs Pillow. Run: python scripts/flatten-screenshots.py"""
import sys
from pathlib import Path

from PIL import Image

for f in sorted(Path('store/screenshots').rglob('*.png')):
    im = Image.open(f)
    if im.mode == 'RGB':
        continue
    im = im.convert('RGBA')
    if im.getchannel('A').getextrema()[0] < 255:
        sys.exit(f'{f} has transparent pixels')
    im.convert('RGB').save(f, optimize=True)
    print('flattened', f)
