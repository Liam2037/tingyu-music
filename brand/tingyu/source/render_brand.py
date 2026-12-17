"""Build the Tingyu wordmark, light/dark lockups, and the brand presentation sheet."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
EXPORTS = HERE.parent / "exports"
ICON_PATH = EXPORTS / "tingyu-icon-1024.png"

FONTS = Path("C:/Windows/Fonts")
SERIF = str(FONTS / "NotoSerifSC-VF.ttf")
SANS = str(FONTS / "NotoSansSC-VF.ttf")
SEGOE_SB = str(FONTS / "seguisb.ttf")
SEGOE = str(FONTS / "segoeui.ttf")

# Palette — obsidian, groove grey, coral, warm ivory
INK = (15, 21, 27)
INK_SOFT = (57, 71, 85)
INK_MUTED = (99, 108, 119)
CORAL = (240, 91, 87)
CORAL_BRIGHT = (242, 105, 88)
PEACH = (255, 177, 128)
IVORY = (255, 243, 220)
GROOVE = (58, 67, 79)
SILVER = (176, 188, 201)
PAPER = (246, 241, 232)
PAPER_LIGHT = (251, 248, 242)


def rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def font(path: str, size: float, weight: bytes | None = None) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(path, round(size))
    if weight:
        f.set_variation_by_name(weight)
    return f


def tight_line(
    draw: ImageDraw.ImageDraw,
    x: float,
    top: float,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill,
    tracking: float = 0.0,
    align: str = "left",
):
    """Draw text by its tight top-left; optional letter-spacing (tracking)."""
    box = draw.textbbox((0, 0), text, font=fnt, anchor="ls")
    if tracking:
        widths = [draw.textlength(ch, font=fnt) for ch in text]
        width = sum(widths) + tracking * (len(text) - 1)
        if align == "right":
            x -= width
        baseline = top - box[1]
        cur = x - box[0]
        for ch, w in zip(text, widths):
            draw.text((cur, baseline), ch, font=fnt, fill=fill, anchor="ls")
            cur += w + tracking
    else:
        width = box[2] - box[0]
        if align == "right":
            x -= width
        baseline = top - box[1]
        draw.text((x - box[0], baseline), text, font=fnt, fill=fill, anchor="ls")
    return width, box[3] - box[1]


def make_lockup(dark: bool) -> Image.Image:
    """Transparent horizontal lockup, 960 x 440."""
    W, H, S = 960, 440, 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    icon = Image.open(ICON_PATH).convert("RGBA")
    icon_size = 360
    icon = icon.resize((icon_size * S, icon_size * S), Image.Resampling.LANCZOS)
    canvas.alpha_composite(icon, (26 * S, 40 * S))

    draw = ImageDraw.Draw(canvas)
    f_title = font(SERIF, 230 * S, b"SemiBold")
    f_sub = font(SEGOE_SB, 31 * S)

    title_color = IVORY if dark else INK
    sub_color = SILVER if dark else (60, 75, 89)

    title_top = 52
    title_left = 428
    tw, th = tight_line(
        draw, title_left * S, title_top * S, "听屿", f_title, title_color, tracking=26 * S
    )
    # French-style little subline, tracked wide like a record sleeve credit.
    sub_top = title_top + th / S + 29
    tight_line(
        draw,
        title_left * S + 4 * S,
        sub_top * S,
        "TINGYU MUSIC",
        f_sub,
        sub_color,
        tracking=9.5 * S,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def shadowed_icon(base: Image.Image, icon: Image.Image, x: int, y: int, size: int, S: int, blur: int, dy: int, opacity: float):
    alpha = icon.split()[3].resize((size * S, size * S), Image.Resampling.LANCZOS)
    mask = Image.new("L", base.size, 0)
    mask.paste(alpha, (x * S, y * S + dy * S))
    mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
    mask = mask.point(lambda v: int(v * opacity))
    shadow = Image.new("RGBA", base.size, (2, 4, 7, 0))
    shadow.putalpha(mask)
    base.alpha_composite(shadow)
    resized = icon.resize((size * S, size * S), Image.Resampling.LANCZOS)
    base.alpha_composite(resized, (x * S, y * S))


def make_brand_sheet() -> Image.Image:
    W, H, S = 1600, 1200, 2
    PW, PH = W * S, H * S
    xs = (np.arange(PW, dtype=np.float32) + 0.5) / S
    ys = (np.arange(PH, dtype=np.float32) + 0.5) / S
    X, Y = np.meshgrid(xs, ys)

    # Warm gallery-paper gradient.
    t = np.clip((X / W) * 0.48 + (Y / H) * 0.55, 0, 1)
    top = np.array([251, 248, 242], dtype=np.float32)
    bot = np.array([239, 230, 217], dtype=np.float32)
    arr = top[None, None, :] * (1 - t[..., None]) + bot[None, None, :] * t[..., None]

    # A soft warm light behind the wordmark; restrained vinyl ripples in the paper.
    blush = np.exp(-(((X - 1375) / 330.0) ** 2 + ((Y - 328) / 270.0) ** 2) * 1.35) * 0.17
    arr = arr * (1 - blush[..., None]) + np.array([255, 190, 146], dtype=np.float32) * blush[..., None]
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    deco = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dcx, dcy = 1350 * S, 333 * S
    for r, a in [(446, 25), (410, 19), (372, 14), (334, 10)]:
        dd.ellipse((dcx - r * S, dcy - r * S, dcx + r * S, dcy + r * S), outline=(42, 51, 62, a), width=2 * S)
    base.alpha_composite(deco)

    # Header.
    draw = ImageDraw.Draw(base)
    f_head = font(SEGOE_SB, 21 * S)
    f_head_cn = font(SANS, 21 * S, b"Medium")
    draw.ellipse((96 * S, 66 * S, 106 * S, 76 * S), fill=(*CORAL, 255))
    tight_line(draw, 120 * S, 59 * S, "TINGYU  /  MUSIC APP IDENTITY", f_head, (70, 80, 92), tracking=3.2 * S)
    tight_line(draw, 1504 * S, 59 * S, "品牌视觉提案  ·  VOL. 02", f_head_cn, (107, 113, 120), align="right")
    rule = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    ImageDraw.Draw(rule).line([(96 * S, 105 * S), (1504 * S, 105 * S)], fill=(15, 21, 27, 36), width=2 * S)
    base.alpha_composite(rule)

    # Hero icon with a grounded, warm shadow.
    icon = Image.open(ICON_PATH).convert("RGBA")
    shadowed_icon(base, icon, 96, 154, 560, S, blur=28, dy=26, opacity=0.30)
    draw = ImageDraw.Draw(base)

    # Icon caption.
    f_kicker = font(SEGOE_SB, 19 * S)
    tight_line(draw, 104 * S, 751 * S, "01  /  THE OBSIDIAN VINYL", f_kicker, CORAL, tracking=3.2 * S)
    f_caption = font(SERIF, 27 * S, b"Medium")
    tight_line(draw, 104 * S, 792 * S, "黑胶的刻纹，是无损原声留下的年轮。", f_caption, INK)

    # Wordmark block.
    col = 754
    f_label_cn = font(SANS, 25 * S, b"Medium")
    draw.line([(col * S, 170 * S), ((col + 32) * S, 170 * S)], fill=(*CORAL, 255), width=4 * S)
    tight_line(draw, (col + 48) * S, 157 * S, "声音的私人岛屿", f_label_cn, (199, 74, 65), tracking=3.4 * S)

    f_wordmark = font(SERIF, 252 * S, b"SemiBold")
    tw, th = tight_line(draw, (col - 6) * S, 199 * S, "听屿", f_wordmark, INK, tracking=24 * S)
    en_top = 199 + th / S + 35
    f_eng = font(SEGOE_SB, 29 * S)
    tight_line(draw, (col + 2) * S, en_top * S, "TINGYU MUSIC", f_eng, (57, 72, 86), tracking=10.5 * S)

    tag_top = 574
    f_tag = font(SERIF, 50 * S, b"Medium")
    tight_line(draw, (col - 2) * S, tag_top * S, "把耳朵，安放在一座岛上。", f_tag, INK, tracking=1.6 * S)

    f_body = font(SANS, 27 * S, b"Regular")
    body_top = 662
    for i, line in enumerate(
        ["黑胶收藏声音，岛屿收藏你。", "每一首无损原声，都值得一个不被打扰的归处。"]
    ):
        tight_line(draw, (col + 1) * S, (body_top + i * 47) * S, line, f_body, (64, 78, 91), tracking=0.7 * S)

    # Three restrained concept tags.
    tags = ["黑胶唱片", "无损原声", "NAS 私藏"]
    f_tagpill = font(SANS, 20 * S, b"Medium")
    label_layer = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    ld = ImageDraw.Draw(label_layer)
    tx = col
    ty = 797
    for i, label in enumerate(tags):
        w = draw.textlength(label, font=f_tagpill) / S + 38
        ld.rounded_rectangle((tx * S, ty * S, (tx + w) * S, (ty + 44) * S), radius=22 * S, fill=(22, 29, 37, 17), outline=(22, 29, 37, 36), width=1 * S)
        tx += w + 13
    base.alpha_composite(label_layer)
    draw = ImageDraw.Draw(base)
    tx = col
    for label in tags:
        text_x = tx + 19
        tight_line(draw, text_x * S, (ty + 10) * S, label, f_tagpill, (38, 51, 65), tracking=1.2 * S)
        tx += draw.textlength(label, font=f_tagpill) / S + 38 + 13

    # ------------------------------------------------ bottom dark "record sleeve" card
    cx, cy, cw, ch, cr = 64, 892, 1472, 250, 36
    CW, CH = cw * S, ch * S
    cxs = (np.arange(CW, dtype=np.float32) + 0.5) / S
    cys = (np.arange(CH, dtype=np.float32) + 0.5) / S
    CX, CY = np.meshgrid(cxs, cys)
    uc = np.clip((CX / cw) * 0.35 + (CY / ch) * 0.65, 0, 1)
    c1 = np.array([29, 35, 44], dtype=np.float32)
    c2 = np.array([7, 9, 12], dtype=np.float32)
    card = c1[None, None, :] * (1 - uc[..., None]) + c2[None, None, :] * uc[..., None]
    card_glow = np.exp(-(((CX - 115) / 360.0) ** 2 + ((CY - 30) / 170.0) ** 2)) * 0.15
    card = card * (1 - card_glow[..., None]) + np.array([105, 123, 149], dtype=np.float32) * card_glow[..., None]
    card_img = Image.fromarray(np.clip(card, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    cm = Image.new("L", (CW, CH), 0)
    ImageDraw.Draw(cm).rounded_rectangle((0, 0, CW - 1, CH - 1), radius=cr * S, fill=255)
    card_img.putalpha(cm)
    base.alpha_composite(card_img, (cx * S, cy * S))
    border = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    ImageDraw.Draw(border).rounded_rectangle((1 * S, 1 * S, (cw - 1) * S, (ch - 1) * S), radius=cr * S, outline=(164, 181, 201, 34), width=2 * S)
    base.alpha_composite(border, (cx * S, cy * S))

    # Standalone on-dark lockup inside the card.
    lock_dark = make_lockup(dark=True)
    lock_h = 180
    lock_w = round(lock_dark.width * (lock_h / lock_dark.height))
    lock_scaled = lock_dark.resize((lock_w * S, lock_h * S), Image.Resampling.LANCZOS)
    base.alpha_composite(lock_scaled, ((cx + 22) * S, (cy + 34) * S))
    draw = ImageDraw.Draw(base)

    # Palette block.
    f_card_label = font(SEGOE_SB, 17 * S)
    f_card_label_cn = font(SANS, 18 * S, b"Medium")
    tight_line(draw, 758 * S, 928 * S, "COLOR PALETTE  /", f_card_label, (129, 148, 170), tracking=2.8 * S)
    tight_line(draw, 982 * S, 924 * S, "品牌色", f_card_label_cn, (176, 191, 207), tracking=1.5 * S)
    swatches = [
        ("曜石黑", "#0A0C10", (10, 12, 16), True),
        ("唱纹灰", "#3A434F", (58, 67, 79), False),
        ("落日珊瑚", "#F05B57", (240, 91, 87), False),
        ("暖沙白", "#FFF3DC", (255, 243, 220), False),
    ]
    sx0 = 760
    f_sw_name = font(SANS, 20 * S, b"Medium")
    f_sw_hex = font(SEGOE, 17 * S)
    for i, (name, hx, colr, outline) in enumerate(swatches):
        sx = sx0 + i * 126
        yy = 998
        if outline:
            draw.ellipse((sx * S, yy * S, (sx + 58) * S, (yy + 58) * S), fill=(*colr, 255), outline=(117, 137, 161, 190), width=2 * S)
        else:
            draw.ellipse((sx * S, yy * S, (sx + 58) * S, (yy + 58) * S), fill=(*colr, 255))
        tight_line(draw, sx * S, 1070 * S, name, f_sw_name, (233, 236, 231), tracking=1.2 * S)
        tight_line(draw, sx * S, 1099 * S, hx, f_sw_hex, (137, 156, 176), tracking=1.3 * S)

    # Divider and small-size proof.
    div = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    ImageDraw.Draw(div).line([(1294 * S, 932 * S), (1294 * S, 1104 * S)], fill=(255, 255, 255, 30), width=2 * S)
    base.alpha_composite(div)
    draw = ImageDraw.Draw(base)
    tight_line(draw, 1330 * S, 926 * S, "APP ICON  /", f_card_label, (129, 148, 170), tracking=2.4 * S)
    tight_line(draw, 1464 * S, 923 * S, "小尺寸", f_card_label_cn, (176, 191, 207), tracking=1.2 * S)
    small_icon = Image.open(ICON_PATH).convert("RGBA")
    small_sizes = [(68, 1330, 1002), (48, 1419, 1012), (32, 1487, 1020)]
    for sz, sx, sy in small_sizes:
        im = small_icon.resize((sz * S, sz * S), Image.Resampling.LANCZOS)
        base.alpha_composite(im, (sx * S, sy * S))

    final = base.convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    return final


def main() -> None:
    light = make_lockup(dark=False)
    dark = make_lockup(dark=True)
    light.save(EXPORTS / "tingyu-lockup-on-light.png")
    dark.save(EXPORTS / "tingyu-lockup-on-dark.png")
    sheet = make_brand_sheet()
    sheet.save(EXPORTS / "tingyu-brand-sheet.png")
    print("Saved lockups and brand sheet to", EXPORTS)


if __name__ == "__main__":
    main()
