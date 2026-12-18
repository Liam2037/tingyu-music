"""Build the Tingyu app icon set from the black-vinyl brand artwork.

Source artwork lives in ``brand/tingyu/exports``. Regenerate it first with
``python brand/tingyu/source/render_vinyl_icon.py`` whenever the brand master
changes, then run ``python scripts/generate-assets.py``.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BRAND_EXPORTS = ROOT / "brand" / "tingyu" / "exports"
MASTER = BRAND_EXPORTS / "tingyu-icon-1024.png"
RENDERER_ASSETS = ROOT / "src" / "renderer" / "assets"


def save_png(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG", optimize=True)


def main() -> None:
    for required in (MASTER,):
        if not required.exists():
            raise FileNotFoundError(
                f"Missing {required}. Run: python brand/tingyu/source/render_vinyl_icon.py"
            )

    master = Image.open(MASTER).convert("RGBA")
    if master.size != (1024, 1024):
        raise ValueError("Brand master must be 1024 x 1024")

    # Desktop renderer, Windows shortcuts and Windows PE resources.
    RENDERER_ASSETS.mkdir(parents=True, exist_ok=True)
    icon512 = master.resize((512, 512), Image.Resampling.LANCZOS)
    # The renderer only shows the icon at <=72 CSS px, so a 512px source keeps
    # it sharp without shipping the 1 MB 1024px master in the app payload.
    save_png(icon512, RENDERER_ASSETS / "icon.png")
    icon512.save(
        RENDERER_ASSETS / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    save_png(master, ROOT / "assets" / "icon-master.png")

    print("Generated Tingyu icons:")
    print("  renderer:", RENDERER_ASSETS / "icon.png")
    print("  Windows ICO:", RENDERER_ASSETS / "icon.ico")
    print("  store master:", ROOT / "assets" / "icon-master.png")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Asset generation failed: {exc}", file=sys.stderr)
        raise
