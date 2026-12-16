"""Regenerate public/favicon/android-chrome-512x512.png from the 256px icon.

Run from the repo root:  python scripts/make-512-icon.py
(Pillow is in the user site-packages, so don't run Python with -I.)
"""
from pathlib import Path
from PIL import Image

favicon = Path(__file__).resolve().parent.parent / "public" / "favicon"
src = Image.open(favicon / "android-chrome-256x256.png").convert("RGBA")
src.resize((512, 512), Image.Resampling.LANCZOS).save(
    favicon / "android-chrome-512x512.png", optimize=True
)
print("wrote", favicon / "android-chrome-512x512.png")
