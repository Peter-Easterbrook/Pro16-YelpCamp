"""Make the small, darkened OneStepWeb logo for the sky blue footer.

Source: public/favicon/osw-logo-25.png (900px silver master, kept out of git)
Output: public/images/osw-logo-80.png (80px = sharp at 40 CSS px on 2x screens)

Run from the repo root:  python scripts/make-footer-logo.py
"""
from pathlib import Path
from PIL import Image, ImageEnhance

root = Path(__file__).resolve().parent.parent
src = Image.open(root / "public" / "favicon" / "osw-logo-25.png").convert("RGBA")

# Silver washes out on the sky blue (#6acae4): darken the colour, keep the transparency
dark = ImageEnhance.Brightness(src.convert("RGB")).enhance(0.35).convert("RGBA")
dark.putalpha(src.getchannel("A"))

out = root / "public" / "images" / "osw-logo-80.png"
out.parent.mkdir(exist_ok=True)
# Two-step downscale keeps the fine lines from aliasing
dark.resize((160, 160), Image.Resampling.LANCZOS).resize(
    (80, 80), Image.Resampling.LANCZOS
).save(out, optimize=True)
print("wrote", out, out.stat().st_size, "bytes")
