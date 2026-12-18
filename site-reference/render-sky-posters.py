"""Flatten the approved sky layers for first paint. Requires Pillow."""

import base64
from io import BytesIO
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "site" / "assets"

for width in (390, 768, 1440, 1920, 2560):
    def layer(name):
        with Image.open(ASSETS / f"sky-{width}-{name}.v2.webp") as img:
            return img.convert("RGBA")

    sky = layer("stars")
    for name in ("cloud", "ink"):
        drift = layer(name)
        pad = (drift.width - sky.width) // 2
        sky.alpha_composite(drift.crop((pad, 0, pad + sky.width, sky.height)))
    sky.alpha_composite(layer("land"))
    sky = sky.convert("RGB")
    file = ASSETS / f"sky-{width}-poster.v1.webp"
    sky.save(file, quality=88, method=6)
    print(file.name, file.stat().st_size)

    if width in (390, 1440):
        sky.thumbnail((95, 85), Image.Resampling.LANCZOS)
        preview = BytesIO()
        sky.save(preview, format="WEBP", quality=65)
        print(f"CSS preview ({width}): data:image/webp;base64,"
              + base64.b64encode(preview.getvalue()).decode("ascii"))
