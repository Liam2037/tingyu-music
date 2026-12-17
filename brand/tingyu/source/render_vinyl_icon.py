"""Tingyu vinyl icon — a lossless, obsidian-black record with a coral label."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
EXPORTS = HERE.parent / "exports"
EXPORTS.mkdir(parents=True, exist_ok=True)

W = 1024
S = 2
N = W * S

SERIF = "C:/Windows/Fonts/NotoSerifSC-VF.ttf"
SANS = "C:/Windows/Fonts/NotoSansSC-VF.ttf"
SEGOE_SB = "C:/Windows/Fonts/seguisb.ttf"
SEGOE = "C:/Windows/Fonts/segoeui.ttf"

IVORY = (255, 244, 223)
CORAL = (240, 91, 87)


def as_mask(mask_img: Image.Image, blur: float = 0.0) -> np.ndarray:
    if blur:
        mask_img = mask_img.filter(ImageFilter.GaussianBlur(blur * S))
    return np.asarray(mask_img, dtype=np.float32) / 255.0


def circle_mask(cx: float, cy: float, r: float) -> Image.Image:
    m = Image.new("L", (N, N), 0)
    ImageDraw.Draw(m).ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=255)
    return m


def over(img: np.ndarray, color, alpha: np.ndarray) -> np.ndarray:
    a = np.clip(alpha, 0, 1).astype(np.float32)[..., None]
    c = np.asarray(color, dtype=np.float32)
    return img * (1 - a) + c * a


def shift_angle(a: np.ndarray, center: float) -> np.ndarray:
    return (a - center + 180.0) % 360.0 - 180.0


def draw_tracked_center(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill,
    tracking: float,
) -> None:
    widths = [draw.textlength(ch, font=fnt) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = cx - total / 2
    for ch, w in zip(text, widths):
        draw.text((x, cy), ch, font=fnt, fill=fill, anchor="lm")
        x += w + tracking


def main(out_path: str | Path | None = None) -> None:
    xs = (np.arange(N, dtype=np.float32) + 0.5) / S
    ys = (np.arange(N, dtype=np.float32) + 0.5) / S
    X, Y = np.meshgrid(xs, ys)
    cx = cy = 512.0

    # ------------------------------------------------------------------ tile
    tile_img = Image.new("L", (N, N), 0)
    ImageDraw.Draw(tile_img).rounded_rectangle(
        (24 * S, 24 * S, 1000 * S, 1000 * S), radius=222 * S, fill=255
    )
    tile = as_mask(tile_img)

    # Graphite backdrop with a cool spotlight behind the record.
    p1 = np.array([70.0, 45.0], dtype=np.float32)
    p2 = np.array([950.0, 990.0], dtype=np.float32)
    t = ((X - p1[0]) * (p2[0] - p1[0]) + (Y - p1[1]) * (p2[1] - p1[1])) / float(np.sum((p2 - p1) ** 2))
    t = np.clip(t, 0, 1)
    bstops = np.array([0.0, 0.45, 1.0])
    bcols = np.array([[24, 28, 34], [12, 14, 18], [4, 5, 6]], dtype=np.float32)
    img = np.stack([np.interp(t, bstops, bcols[:, c]) for c in range(3)], axis=-1).astype(np.float32)

    # Soft pool of studio light, slightly above and to the left.
    dspot = np.sqrt(((X - 410) / 560.0) ** 2 + ((Y - 370) / 520.0) ** 2)
    spot = np.clip(1 - dspot, 0, 1) ** 1.9
    img = over(img, [86, 100, 120], spot * 0.42)

    # Faint warm bounce at the bottom right (keeps the dark from going flat).
    dbounce = np.sqrt(((X - 880) / 400.0) ** 2 + ((Y - 900) / 340.0) ** 2)
    bounce = np.clip(1 - dbounce, 0, 1) ** 2
    img = over(img, [93, 75, 69], bounce * 0.10)

    # ------------------------------------------------------------- disc shadow
    shadow = as_mask(circle_mask(cx, cy + 14, 362), blur=30)
    img = over(img, [0, 0, 0], shadow * 0.72)
    shadow2 = as_mask(circle_mask(cx, cy + 5, 362), blur=5)
    img = over(img, [0, 0, 0], shadow2 * 0.70)

    # --------------------------------------------------------------- black disc
    dx = X - cx
    dy = Y - cy
    rr = np.sqrt(dx * dx + dy * dy)
    theta = np.degrees(np.arctan2(dy, dx))
    R = 362.0
    disc = as_mask(circle_mask(cx, cy, R))
    disc_bool = rr <= R + 1.0

    # Pressing the vinyl into the tile: almost-black with a cool graphite core.
    disc_t = np.clip(rr / R, 0, 1)
    core = np.array([15, 17, 22], dtype=np.float32)
    edge = np.array([5, 6, 8], dtype=np.float32)
    disc_col = core[None, None, :] * (1 - disc_t[..., None] ** 1.8) + edge[None, None, :] * (disc_t[..., None] ** 1.8)

    # Anisotropic gloss: two soft beams across the grooves (top-left main light,
    # bottom-right secondary bounce). The slight radial modulation feels like real vinyl.
    beam1 = np.exp(-((shift_angle(theta, -127.0) / 24.0) ** 2))
    beam2 = np.exp(-((shift_angle(theta, 53.0) / 19.0) ** 2)) * 0.48
    beam3 = np.exp(-((shift_angle(theta, -177.0) / 13.0) ** 2)) * 0.18
    sheen = np.clip(0.055 + 0.95 * beam1 + beam2 + beam3, 0, 1.5)
    radial_mod = 0.88 + 0.12 * np.cos((rr - 138.0) * 0.045)
    sheen = sheen * radial_mod

    disc_col = disc_col + np.array([62, 72, 88], dtype=np.float32)[None, None, :] * (sheen * 0.34)[..., None]

    # A whisper of coral light around the label, as if sound were warming the black.
    warm = np.exp(-(((rr - 119) / 32.0) ** 2)) * 0.07
    disc_col = disc_col * (1 - warm[..., None]) + np.array([153, 68, 63], dtype=np.float32) * warm[..., None]

    # -------------------------------------------------------------- groove field
    # Song bands: several runs of close grooves separated by wider dark "track" gaps.
    sections = [
        (134.0, 167.0, 8),
        (178.0, 214.0, 9),
        (226.0, 262.0, 9),
        (274.0, 314.0, 10),
        (324.0, 348.0, 6),
    ]
    groove_r = []
    for a, b, count in sections:
        groove_r.extend(np.linspace(a, b, count).tolist())

    rp = np.arange(0.0, R + 1.0, 0.04, dtype=np.float32)
    ridge = np.zeros_like(rp)
    ridge_hi = np.zeros_like(rp)
    for gr in groove_r:
        ridge += np.exp(-((rp - gr) / 0.82) ** 2)
        ridge_hi += np.exp(-((rp - (gr - 0.62)) / 0.58) ** 2)
    idx = np.clip((rr / 0.04).astype(np.int32), 0, len(rp) - 1)
    ridge_map = ridge[idx]
    ridge_hi_map = ridge_hi[idx]

    # Tonal troughs just beside each ridge give the grooves real relief.
    trough_idx = np.clip(((rr + 1.25) / 0.04).astype(np.int32), 0, len(rp) - 1)
    trough_map = ridge[trough_idx]
    disc_col = disc_col * (1 - 0.30 * np.clip(trough_map, 0, 1)[..., None])

    disc_col = disc_col * (1 - np.clip(ridge_map, 0, 1)[..., None] * 0.25)
    groove_light = np.clip(ridge_hi_map, 0, 1) * np.clip(0.16 + sheen * 0.72, 0, 1)
    disc_col = disc_col * (1 - groove_light[..., None] * 0.62) + np.array([177, 190, 208], dtype=np.float32) * (groove_light[..., None] * 0.62)

    # Subtle silver rim of the record (beveled edge).
    rim_a = np.clip(1.0 - np.abs(rr - 360.2) / 2.1, 0, 1)
    rim_ang = np.clip(0.16 + 0.84 * (np.exp(-((shift_angle(theta, -132.0) / 55.0) ** 2)) + 0.35 * np.exp(-((shift_angle(theta, 48.0) / 36.0) ** 2))), 0, 1)
    disc_col = over(disc_col, [145, 158, 176], rim_a * rim_ang * 0.65)
    lip_a = np.clip(1.0 - np.abs(rr - 354.6) / 0.7, 0, 1)
    disc_col = over(disc_col, [71, 80, 94], lip_a * 0.40)

    # Put the disc into the tile.
    img = over(img, disc_col, disc)

    # ---------------------------------------------------------------- coral label
    LR = 100.0
    label = as_mask(circle_mask(cx, cy, LR))
    # Label drop shadow and bevel.
    lab_shadow = as_mask(circle_mask(cx, cy, LR + 5.8), blur=2.2) * (1 - as_mask(circle_mask(cx, cy, LR - 0.4)))
    img = over(img, [0, 0, 0], lab_shadow * 0.75)

    # Satin coral gradient, with highlight up-left and depth down-right.
    dl = np.sqrt((X - 468) ** 2 + (Y - 464) ** 2) / 235.0
    dl = np.clip(dl, 0, 1)
    lstops = np.array([0.0, 0.22, 0.55, 0.80, 1.0])
    lcols = np.array([[255, 179, 139], [255, 133, 108], [244, 103, 91], [223, 72, 80], [190, 48, 70]], dtype=np.float32)
    label_col = np.stack([np.interp(dl, lstops, lcols[:, c]) for c in range(3)], axis=-1).astype(np.float32)

    # Soft paper-like bloom on the label.
    bloom = np.exp(-(((X - 470) / 74.0) ** 2 + ((Y - 458) / 52.0) ** 2))
    label_col = over(label_col, [255, 226, 190], bloom * 0.20)
    # Lower-right shade.
    shade = np.exp(-(((X - 572) / 80.0) ** 2 + ((Y - 558) / 72.0) ** 2))
    label_col = over(label_col, [141, 25, 51], shade * 0.20)
    # Thin bevel light.
    lab_edge = np.clip(1 - np.abs(rr - (LR - 1.0)) / 1.3, 0, 1)
    label_col = over(label_col, [255, 229, 194], lab_edge * 0.28)
    img = over(img, label_col, label)

    # Secondary label ring details in numpy before drawing microtype.
    ring1 = np.clip(1 - np.abs(rr - 88.0) / 0.8, 0, 1)
    img = over(img, [255, 237, 205], ring1 * 0.46)
    ring2 = np.clip(1 - np.abs(rr - 65.5) / 0.55, 0, 1)
    img = over(img, [255, 224, 190], ring2 * 0.24)

    # Label microtype: tiny, crafted, almost unreadable at small sizes but rich at large.
    base = Image.fromarray(
        np.dstack([np.clip(img, 0, 255).astype(np.uint8), np.full((N, N), 255, dtype=np.uint8)]),
        "RGBA",
    )
    type_layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    td = ImageDraw.Draw(type_layer)
    f_brand = ImageFont.truetype(SEGOE_SB, 18 * S)
    f_small = ImageFont.truetype(SEGOE_SB, 11.5 * S)
    draw_tracked_center(td, cx * S, (cy - 45) * S, "TINGYU", f_brand, (255, 244, 223, 238), 4.8 * S)
    draw_tracked_center(td, cx * S, (cy + 41) * S, "LOSSLESS  ·  NAS", f_small, (255, 234, 207, 220), 1.8 * S)
    # Two tiny diamonds, like end marks on a record label.
    for px, py in [(cx - 62, cy - 45), (cx + 62, cy - 45)]:
        s = 3.0
        td.polygon(
            [((px) * S, (py - s) * S), ((px + s) * S, py * S), (px * S, (py + s) * S), ((px - s) * S, py * S)],
            fill=(255, 244, 223, 180),
        )
    base.alpha_composite(type_layer)

    # Spindle hole.
    hole_layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hole_layer)
    # A hairline rim around the hole.
    hd.ellipse(((cx - 17.0) * S, (cy - 17.0) * S, (cx + 17.0) * S, (cy + 17.0) * S), outline=(88, 24, 31, 180), width=2 * S)
    hd.ellipse(((cx - 13.5) * S, (cy - 13.5) * S, (cx + 13.5) * S, (cy + 13.5) * S), fill=(4, 5, 7, 255))
    base.alpha_composite(hole_layer)

    # A small specular crescent at the top-left of the spindle hole.
    hole_gloss = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    hg = ImageDraw.Draw(hole_gloss)
    hg.arc(((cx - 11.6) * S, (cy - 11.6) * S, (cx + 11.6) * S, (cy + 11.6) * S), start=194, end=256, fill=(170, 182, 196, 185), width=2 * S)
    base.alpha_composite(hole_gloss, (0, 0))

    # Transparent disc-only art for Android adaptive-icon foregrounds and other
    # placements where the squircle tile should not be included.
    disc_only = base.copy()
    disc_only.putalpha(Image.fromarray(np.clip(disc * 255, 0, 255).astype(np.uint8), "L"))
    disc_only = disc_only.resize((W, W), Image.Resampling.LANCZOS)
    disc_out = EXPORTS / "tingyu-disc-1024.png"
    disc_only.save(disc_out)
    print("Saved", disc_out)

    # Glass edge on the tile + fine grain.
    edge_layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    ed = ImageDraw.Draw(edge_layer)
    ed.rounded_rectangle((26 * S, 26 * S, 998 * S, 998 * S), radius=220 * S, outline=(255, 255, 255, 28), width=2 * S)
    base.alpha_composite(edge_layer)

    # Downsample, restore tile alpha, add almost imperceptible grain.
    arr = np.asarray(base).astype(np.float32)
    arr[..., 3] = tile * 255.0
    high = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    small = high.resize((W, W), Image.Resampling.LANCZOS)
    fa = np.asarray(small).astype(np.float32)
    rng = np.random.default_rng(20261217)
    grain = rng.normal(0, 1.0, (W, W, 1)).astype(np.float32)
    fa[..., :3] = np.clip(fa[..., :3] + grain, 0, 255)
    final = Image.fromarray(fa.astype(np.uint8), "RGBA")
    out = Path(out_path) if out_path else EXPORTS / "tingyu-icon-1024.png"
    final.save(out)
    print("Saved", out)


if __name__ == "__main__":
    main()
