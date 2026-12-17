"""Render the Tingyu app icon as a crisp 1024 x 1024 PNG with Pillow + NumPy.

The SVG in this folder is the editable vector master; this script is a
deterministic raster build for previews and for the brand presentation sheet.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
EXPORTS = HERE.parent / "exports"
EXPORTS.mkdir(parents=True, exist_ok=True)

W = 1024
S = 2
N = W * S


def blank() -> Image.Image:
    return Image.new("L", (N, N), 0)


def circle_mask(cx: float, cy: float, r: float) -> Image.Image:
    m = blank()
    d = ImageDraw.Draw(m)
    d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=255)
    return m


def ring_mask(cx: float, cy: float, r: float, width: float) -> Image.Image:
    m = blank()
    d = ImageDraw.Draw(m)
    d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=255)
    inner = r - width
    d.ellipse(((cx - inner) * S, (cy - inner) * S, (cx + inner) * S, (cy + inner) * S), fill=0)
    return m


def arc_mask(cx: float, cy: float, r: float, start: float, end: float, width: float) -> Image.Image:
    m = blank()
    d = ImageDraw.Draw(m)
    box = ((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S)
    d.arc(box, start=start, end=end, fill=255, width=max(1, round(width * S)))
    for a in (start, end):
        px = cx + r * np.cos(np.deg2rad(a))
        py = cy + r * np.sin(np.deg2rad(a))
        rr = (width / 2) * S
        d.ellipse((px * S - rr, py * S - rr, px * S + rr, py * S + rr), fill=255)
    return m


def as_alpha(mask: Image.Image | np.ndarray, blur: float = 0.0) -> np.ndarray:
    if isinstance(mask, np.ndarray):
        m = mask.astype(np.float32)
    else:
        if blur:
            mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
        m = np.asarray(mask, dtype=np.float32) / 255.0
    return m


def over(img: np.ndarray, color, a: np.ndarray) -> np.ndarray:
    a = np.clip(a, 0, 1).astype(np.float32)[..., None]
    c = np.asarray(color, dtype=np.float32)
    return img * (1 - a) + c * a


def rgba_to_img(rgba: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), "RGBA")


def bezier_curve(p0, p1, p2, p3, n=40):
    t = np.linspace(0, 1, n)[:, None]
    pts = ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t * t * p2 + (t**3) * p3
    return pts


def main() -> None:
    # Coordinates are in the final 1024 space; every rendered pixel is at 2x.
    xs = (np.arange(N, dtype=np.float32) + 0.5) / S
    ys = (np.arange(N, dtype=np.float32) + 0.5) / S
    X, Y = np.meshgrid(xs, ys)
    img = np.zeros((N, N, 3), dtype=np.float32)

    # ------------------------------------------------------------------ tile
    tile_img = blank()
    ImageDraw.Draw(tile_img).rounded_rectangle(
        (24 * S, 24 * S, 1000 * S, 1000 * S), radius=222 * S, fill=255
    )
    tile = as_alpha(tile_img)
    tile_bool = tile > 0.01

    # Deep-sea linear gradient.
    p1 = np.array([88.0, 44.0], dtype=np.float32)
    p2 = np.array([930.0, 990.0], dtype=np.float32)
    t = ((X - p1[0]) * (p2[0] - p1[0]) + (Y - p1[1]) * (p2[1] - p1[1])) / float(np.sum((p2 - p1) ** 2))
    t = np.clip(t, 0, 1)
    stops = np.array([0.0, 0.5, 1.0])
    cols = np.array([[22, 67, 63], [10, 42, 43], [4, 23, 25]], dtype=np.float32)
    bg = np.stack([np.interp(t, stops, cols[:, c]) for c in range(3)], axis=-1).astype(np.float32)
    img[:] = bg

    # Cool top-left atmosphere.
    dx = (X - 306) / 690.0
    dy = (Y - 190) / 560.0
    dglow = np.sqrt(dx * dx + dy * dy)
    glow_a = np.clip(1 - dglow, 0, 1) ** 1.65 * 0.38
    img = over(img, [111, 208, 184], glow_a)

    # Warm halo behind the record.
    dr = np.sqrt((X - 512) ** 2 + (Y - 466) ** 2) / 328.0
    warm_a = np.clip(1 - dr, 0, 1) ** 1.8 * 0.44
    img = over(img, [255, 227, 179], warm_a)

    # ----------------------------------------------------------- record shadow
    shadow_big = as_alpha(circle_mask(512, 492, 260), blur=30)
    img = over(img, [0, 11, 13], shadow_big * 0.56)
    shadow_tight = as_alpha(circle_mask(512, 470, 260), blur=5)
    img = over(img, [0, 11, 13], shadow_tight * 0.30)

    # ------------------------------------------------------------- coral disc
    dd = np.sqrt((X - 400) ** 2 + (Y - 310) ** 2) / 575.0
    dd = np.clip(dd, 0, 1)
    cstops = np.array([0.0, 0.24, 0.54, 0.82, 1.0])
    ccols = np.array(
        [[255, 217, 172], [255, 177, 127], [252, 123, 96], [240, 82, 83], [212, 58, 78]],
        dtype=np.float32,
    )
    disc_col = np.stack([np.interp(dd, cstops, ccols[:, c]) for c in range(3)], axis=-1).astype(np.float32)
    disc = as_alpha(circle_mask(512, 466, 260))
    img = over(img, disc_col, disc)

    # Glassy bloom toward the light.
    bloom = np.sqrt(((X - 398) / 208.0) ** 2 + ((Y - 318) / 120.0) ** 2)
    bloom_a = np.clip(1 - bloom, 0, 1) ** 1.4 * 0.13 * disc
    img = over(img, [255, 242, 212], bloom_a)

    # Quiet lower-right shade for volume.
    shade = np.sqrt(((X - 650) / 230.0) ** 2 + ((Y - 588) / 116.0) ** 2)
    shade_a = np.clip(1 - shade, 0, 1) ** 1.3 * 0.13 * disc
    img = over(img, [169, 31, 60], shade_a)

    # Vinyl grooves.
    for r, w, a in [(230, 4, 0.28), (198, 6, 0.32), (159, 7, 0.30), (121, 6, 0.26)]:
        img = over(img, [132, 29, 49], as_alpha(ring_mask(512, 466, r, w)) * disc * a)
    for r, st, en, w in [(230, 206, 253, 3), (198, 212, 250, 3), (159, 216, 247, 3)]:
        img = over(img, [255, 231, 193], as_alpha(arc_mask(512, 466, r, st, en, w)) * disc * 0.18)

    # Center label.
    img = over(img, [255, 240, 216], disc * as_alpha(circle_mask(512, 466, 72)) * 0.16)
    img = over(img, [9, 40, 42], disc * as_alpha(circle_mask(512, 466, 59)))
    img = over(img, [255, 229, 193], disc * as_alpha(ring_mask(512, 466, 59, 3)) * 0.30)
    img = over(img, [255, 243, 220], disc * as_alpha(circle_mask(512, 466, 18)))
    img = over(img, [255, 140, 109], disc * as_alpha(circle_mask(512, 466, 8)))
    img = over(img, [255, 243, 220], disc * as_alpha(arc_mask(512, 466, 49, 236, 293, 4)) * 0.38)

    # ------------------------------------------------------------------- tide
    cubic_segments = [
        ((-80, 638), (40, 588), (150, 586), (256, 632)),
        ((256, 632), (366, 680), (456, 690), (552, 632)),
        ((552, 632), (654, 570), (744, 588), (842, 630)),
        ((842, 630), (932, 668), (1020, 650), (1104, 600)),
    ]
    curx, cury = [], []
    for p0, p1, p2, p3 in cubic_segments:
        pts = bezier_curve(
            np.array(p0, float), np.array(p1, float), np.array(p2, float), np.array(p3, float), 240
        )
        curx.append(pts[:, 0])
        cury.append(pts[:, 1])
    curx = np.concatenate(curx)
    cury = np.concatenate(cury)
    order = np.argsort(curx)
    wave_y = np.interp(xs, curx[order], cury[order])
    sea_np = (Y >= wave_y[None, :]).astype(np.float32)
    # No hard vertical seam where the wave is clipped by the canvas.
    sea_np[:, xs < -80] = 0
    sea_np[:, xs > 1104] = 0

    # Sea fill.
    st = np.clip((Y - 602) / (1024 - 602), 0, 1)
    sstops = np.array([0.0, 0.45, 1.0])
    scols = np.array([[12, 53, 52], [8, 36, 37], [3, 19, 21]], dtype=np.float32)
    sea_col = np.stack([np.interp(st, sstops, scols[:, c]) for c in range(3)], axis=-1).astype(np.float32)
    img = over(img, sea_col, sea_np)

    # The sun's reflection: broken concentric arcs below the horizon.
    for r, w, a in [(222, 10, 0.13), (176, 8, 0.10), (128, 6, 0.075), (78, 5, 0.055)]:
        soft_ring = as_alpha(ring_mask(512, 466, r, w), blur=2.5)
        img = over(img, [255, 146, 114], soft_ring * sea_np * a)
    # Warm shimmer just below the surface line.
    shimmer = np.exp(-(((X - 512) / 185.0) ** 2 + ((Y - 692) / 22.0) ** 2) * 1.7) * sea_np * 0.16
    img = over(img, [255, 139, 107], shimmer)

    def curve_line_mask(offset: float, width: float) -> Image.Image:
        m = blank()
        d = ImageDraw.Draw(m)
        pts = [((x + 80) * S, (float(np.interp(x + 80, curx[order], cury[order])) + offset) * S) for x in np.linspace(-80, 1104, 520)]
        d.line(pts, fill=255, width=max(1, round(width * S)), joint="curve")
        for px, py in (pts[0], pts[-1]):
            rr = width * S / 2
            d.ellipse((px - rr, py - rr, px + rr, py + rr), fill=255)
        return m

    # Reflection strokes.
    img = over(img, [255, 182, 144], as_alpha(arc_mask(512, 756, 192, 236, 304, 7)) * sea_np * 0.16)
    img = over(img, [255, 210, 170], as_alpha(arc_mask(512, 807, 126, 240, 300, 5)) * sea_np * 0.11)
    img = over(img, [255, 150, 120], as_alpha(arc_mask(512, 706, 120, 224, 316, 6), blur=8) * sea_np * 0.10)

    # A quieter ripple beneath the main crest.
    ripple = as_alpha(curve_line_mask(108, 4))
    img = over(img, [116, 203, 184], ripple * 0.13)

    # Luminous crest line (wide glow + crisp liquid-glass rim).
    crest_glow = as_alpha(curve_line_mask(0, 15), blur=8)
    img = over(img, [119, 220, 194], crest_glow * 0.36)
    crest = as_alpha(curve_line_mask(0, 5.5))
    rim_grad = np.clip((X - 140) / 760.0, 0, 1)
    rim_a = 0.30 + 0.40 * np.exp(-((rim_grad - 0.45) / 0.23) ** 2)
    img = over(img, [124, 219, 192], crest * rim_a)

    # ---------------------------------------------------------------- glint
    glint = np.sqrt(((X - 766) / 78.0) ** 2 + ((Y - 278) / 78.0) ** 2)
    ga = np.clip(1 - glint, 0, 1) ** 1.6 * 0.55
    img = over(img, [255, 248, 232], ga)

    star_p = np.array([766.0, 238.0])
    star = [
        bezier_curve(star_p, np.array([769, 263]), np.array([779, 273]), np.array([804, 278]), 20),
        bezier_curve(np.array([804, 278]), np.array([779, 282]), np.array([769, 292]), np.array([766, 318]), 20),
        bezier_curve(np.array([766, 318]), np.array([763, 292]), np.array([753, 282]), np.array([728, 278]), 20),
        bezier_curve(np.array([728, 278]), np.array([753, 273]), np.array([763, 263]), np.array([766, 238]), 20),
    ]
    star_pts = np.concatenate(star)
    sm = blank()
    ImageDraw.Draw(sm).polygon([(float(px) * S, float(py) * S) for px, py in star_pts], fill=255)
    img = over(img, [255, 245, 226], as_alpha(sm))
    img = over(img, [255, 245, 226], as_alpha(circle_mask(818, 335, 6)) * 0.65)

    # Soft inner top-left light spill.
    top_glow = np.exp(-(((X - 180) / 280.0) ** 2 + ((Y - 140) / 210.0) ** 2)) * 0.06
    img = over(img, [255, 255, 255], top_glow)

    # Glass edge.
    edge = blank()
    ImageDraw.Draw(edge).rounded_rectangle(
        (26 * S, 26 * S, 998 * S, 998 * S), radius=220 * S, outline=255, width=3 * S
    )
    img = over(img, [255, 255, 255], as_alpha(edge) * 0.12)

    # 2x -> 1024 Lanczos downsample, then add very fine deterministic grain.
    rgb8 = np.clip(img, 0, 255).astype(np.uint8)
    rgba = np.dstack([rgb8, (tile * 255).astype(np.uint8)])
    small = rgba_to_img(rgba).resize((W, W), Image.Resampling.LANCZOS)
    arr = np.asarray(small).astype(np.float32)
    rng = np.random.default_rng(20261217)
    grain = rng.normal(0, 1.35, (W, W, 1)).astype(np.float32)
    arr[..., :3] = np.clip(arr[..., :3] + grain, 0, 255)
    final = Image.fromarray(arr.astype(np.uint8), "RGBA")
    out = EXPORTS / "tingyu-icon-1024.png"
    final.save(out)
    print("Saved", out)


if __name__ == "__main__":
    main()
