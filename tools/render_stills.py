"""Render the still images the site serves: assets/site/planet.webp (the hero behind the live canvas, and the whole hero
when WebGL or motion is off) and assets/site/share.jpg (the 1200x630 link-preview card).

Both come from assets/site/planet.js with ?still, so the still and the live scene are the same planet.
Needs Playwright and Pillow; on Windows it uses installed Edge:  python tools/render_stills.py
"""
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent / "stills"
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]


def grab(pg, name, w, h, scale):
    pg.set_viewport_size({"width": w, "height": h})
    pg.goto((HERE / name).as_uri() + "?still")
    pg.wait_for_function("window.__planetDone === true", timeout=30000)
    pg.evaluate("document.fonts.ready")
    return Image.open(io.BytesIO(pg.screenshot())).convert("RGB")


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", args=ARGS)
    pg = b.new_page(device_scale_factor=1)
    grab(pg, "planet.html", 1200, 1200, 1).save(ROOT / "assets/site/planet.webp", "WEBP", quality=78, method=6)
    grab(pg, "share.html", 1200, 630, 1).save(ROOT / "assets/site/share.jpg", "JPEG", quality=88, optimize=True, progressive=True)
    b.close()
for f in ("planet.webp", "share.jpg"):
    print(f, (ROOT / "assets/site" / f).stat().st_size, "bytes")
