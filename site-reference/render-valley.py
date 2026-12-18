"""Generate Ricochet's original dusk valley posters. Requires NumPy and Pillow.

This is an offline authoring tool; the deployed site only serves the WebPs.
"""
import base64
from io import BytesIO
from pathlib import Path
import math

import numpy as np
from PIL import Image, ImageDraw


ASSETS = Path(__file__).resolve().parents[1] / "site" / "assets"


def render(w, h, portrait):
    rng = np.random.default_rng(7093)
    x, y = np.meshgrid(
        np.linspace(0, 1, w, dtype=np.float32),
        np.linspace(0, 1, h, dtype=np.float32),
    )

    def noise(cols, rows):
        grid = Image.fromarray(rng.integers(0, 256, (rows, cols), dtype=np.uint8))
        return np.asarray(grid.resize((w, h), Image.Resampling.BICUBIC)) / 255 - .5

    gradient = [
        (0, (18, 32, 57)), (.20, (29, 52, 88)), (.37, (42, 67, 105)),
        (.53, (77, 92, 128)), (.65, (143, 111, 129)), (1, (27, 45, 76)),
    ]
    stop, palette = zip(*gradient)
    pixels = np.stack([np.interp(y, stop, [p[i] for p in palette]) for i in range(3)], axis=-1)
    detail = noise(33, 18) + .48 * noise(96, 80)
    sky_clouds = noise(19, 25) * 4 + noise(73, 95) * 2
    pixels += (sky_clouds + rng.uniform(-.65, .65, x.shape))[..., None]

    for _ in range(100 if not portrait else 48):
        sx = int(rng.uniform(.02, .98) * w)
        sy = int(rng.uniform(.018, .39) * h)
        value = rng.uniform(18, 74)
        pixels[sy, sx] += value
        if w >= 1000:
            pixels[sy, sx + 1] += value / 3

    def ridge(points, rock, lit, frost=None, rough=.01):
        pos = x[0]
        xs, ys = zip(*points)
        silhouette = np.interp(pos, xs, ys)
        for n, amount in [(19, 1), (52, .51), (129, .22), (376, .10)]:
            silhouette += np.interp(pos, np.linspace(0, 1, n), rng.uniform(-1, 1, n)) * rough * amount
        depth = y - silhouette[None, :]
        warp = x + (y * .17) + detail * .018
        grooves = (np.sin(warp * 165 + np.sin(y * 27 + x * 18) * 2) * .17
                   + np.sin(warp * 419) * .075 + detail * .36)
        face = np.clip((.39 + grooves) * np.exp(-np.maximum(depth, 0) * 2.9), 0, 1)
        shade = np.array(rock) + face[..., None] * (np.array(lit) - rock)
        if frost:
            snowline = .49 if portrait else .48
            snow = np.clip((snowline - y + detail * .093 + grooves * .115) * 16, 0, .95)
            snow *= np.clip((.26 - depth + grooves * .16) * 5.5, 0, 1)
            snow *= np.clip((face + .16) * 2.12, 0, 1)
            shade = shade * (1 - snow[..., None]) + np.array(frost) * snow[..., None]
        shade += detail[..., None] * 5
        mask = np.clip(depth * h + .5, 0, 1)[..., None]
        pixels[:] = pixels * (1 - mask) + shade * mask
        return silhouette

    ridge([(0,.48),(.22,.51),(.36,.65),(.49,.57),(.57,.62),(.72,.52),(1,.46)],
          (49,65,98), (101,126,153), rough=.018)
    ridge([(0,.47),(.12,.43),(.27,.50),(.40,.62),(.55,.69),(.74,.55),(.88,.48),(1,.47)],
          (42,61,94), (89,115,148), rough=.016)
    left_peak = .095 if portrait else .17
    right_peak = .92 if portrait else .84
    peak_y = .43 if portrait else .285
    ridge([(0,.46 if portrait else .42),(left_peak,peak_y),
           ((left_peak+.43)*.5,.48),(.40,.61),(.60,.71),(1,.88)],
          (30,54,89), (91,124,165), (179,206,224), rough=.021)
    ridge([(0,.90),(.43,.73),(.59,.61),(.72,.51),(right_peak,peak_y+.007),(1,.46)],
          (28,51,83), (79,111,151), (160,191,215), rough=.020)
    ridge([(0,.69),(.26,.72),(.43,.83),(.70,.74),(1,.58)],
          (22,43,73), (69,95,133), rough=.011)
    ridge([(0,.78),(.24,.78),(.51,.91),(.77,.83),(1,.74)],
          (16,35,64), (48,76,118), rough=.009)

    img = Image.fromarray(np.uint8(np.clip(pixels, 0, 255)))
    draw = ImageDraw.Draw(img)
    def line(points, fill, thick):
        draw.line([(int(a*w), int(b*h)) for a,b in points], fill=fill,
                  width=max(1, int(thick*h)), joint="curve")

    # An original relay crossing: a level guide with tilted towers and sagging
    # signal cables. Its pin lights echo the request dots in the console.
    deck = .705 if portrait else .662
    towers = (.22,.77)
    for i, tx in enumerate(towers):
        tilt = .027 if i == 0 else -.027
        line([(tx,deck-.075),(tx+tilt,deck+.195)], "#111f37", .008)
        line([(tx+.007,deck-.075),(tx+tilt+.007,deck+.191)], "#4d678a", .002)
    for k in range(2):
        cable = [(a, deck-.075 + math.sin((a-.22)/.55*math.pi)**2 * .067 + k*.008)
                 for a in np.linspace(.22,.77,145)]
        line(cable, "#172b47" if k == 0 else "#516d93", .003 if k == 0 else .0014)
    for a,b in cable[4:-4:11]:
        line([(a,b),(a,deck)], "#2b435f", .0016)
    line([(.04,deck+.009),(.96,deck+.009)], "#101e35", .016)
    line([(.04,deck),(.96,deck)], "#597a9f", .0036)
    line([(.04,deck-.004),(.96,deck-.004)], "#1c3252", .005)
    for a in np.linspace(.13,.87,51):
        px, py = int(a*w), int((deck-.005)*h)
        draw.rectangle((px,py,px+max(1,w//720),py), fill="#a9b6dc")
    for a in [.35,.43,.52,.60,.69]:
        px, py = int(a*w), int((deck-.006)*h)
        r = max(1,h//600)
        draw.ellipse((px-r,py-r,px+r,py+r), fill="#e9c9ff")

    def foreground(points, shade, lit, right=False):
        arr = np.array(img)
        pos = x[0]
        xs, ys = zip(*points)
        cliff = np.interp(pos, xs, ys) + np.interp(pos, np.linspace(0,1,78), rng.uniform(-.018,.018,78))
        depth = y - cliff[None, :]
        facet = (np.sin((x + y * (.39 if right else -.48)) * 62 + detail * 3) * .22
                 + np.sin((x + y * (.28 if right else -.36)) * 122 + detail * 4) * .13 + detail * .35)
        light = np.clip(np.round((.28 + facet + np.clip(.135-depth,0,.135))*7)/7, 0, 1)
        rock = np.array(shade) + light[...,None] * (np.array(lit)-shade)
        mask = np.clip(depth*h+.5,0,1)[...,None]
        img.paste(Image.fromarray(np.uint8(arr * (1-mask) + rock*mask)))
        return cliff

    left = foreground([(0,.51),(.073,.57),(.14,.65),(.205,.76),(.285,1.1),(1,1.4)],
                      (11,24,45), (87,117,156))
    right = foreground([(0,1.4),(.69,1.1),(.80,.77),(.90,.66),(1,.54)],
                       (10,21,39), (72,102,142), True)
    draw = ImageDraw.Draw(img)

    def pine(px, py, size, dark, light):
        lo = size * (.17 if portrait else .21)
        lean = rng.uniform(-.13,.13) * size
        tip = py-size
        draw.line((px,py,px+lean,tip), fill=dark, width=max(1, int(size*.032)))
        for k in range(11):
            j = (k+1)/12
            cy = tip + size*j
            cx = px + lean*(1-j)
            rw = lo * j * rng.uniform(.65,1.35)
            draw.polygon([(cx,cy-size*.12),(cx-rw,cy+size*.088),(cx-rw*.45,cy+size*.03),
                          (cx,cy+size*.059),(cx+rw*.64,cy+size*.052),(cx+rw,cy+size*.095)], fill=dark)
            if k % 2:
                draw.line((cx,cy,cx-rw*.63,cy+size*.061), fill=light, width=1)

    for xs, xe, outline, seed in [(0,.228,left,0),(.77,1,right,1)]:
        for _ in range(96 if not portrait else 64):
            a = rng.uniform(xs,xe)
            px = min(w-1,int(w*a))
            base = outline[px] + rng.uniform(.008,.125)
            size = (rng.uniform(.015,.095) * (1 if not portrait else .74)) * h
            if base < 1.08:
                pine(px, base*h, size, "#101e34" if not seed else "#101b31", "#263f58")

    # A tiny dither at the far end avoids obvious banding in the compressed sky.
    return img


if __name__ == "__main__":
    for name, w, h, portrait in [
        ("phone",480,1000,True), ("phone-hd",720,1500,True),
        ("tablet",960,770,False), ("wide",1440,910,False), ("wide-hd",1920,1214,False),
    ]:
        image = render(w,h,portrait)
        file = ASSETS / f"valley-{name}.v1.webp"
        image.save(file, quality=79 if portrait else 81, method=6)
        print(file.name, file.stat().st_size)
        if name in ("phone", "wide"):
            preview = image.resize((44,92) if portrait else (84,53), Image.Resampling.LANCZOS)
            encoded = BytesIO()
            preview.save(encoded, format="WEBP", quality=58, method=6)
            print(f"{name} preview for the stylesheet: data:image/webp;base64,"
                  + base64.b64encode(encoded.getvalue()).decode("ascii"))
