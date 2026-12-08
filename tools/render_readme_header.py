"""Render assets/readme/header.png, the profile README header, in the same family as the repository headers
(dark card, faceted-diamond planet with green packets, mono tag, condensed heading, three measured numbers).

The template is tools/readme_header.html; it loads three.js from unpkg at render time only, the README gets a PNG.
Needs Playwright with installed Edge:  python tools/render_readme_header.py
"""
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DATA = {
    "seed": 7,
    "tag": "Cloud security · AI security · GRC",
    "name": "Cloud Security Engineer",
    "claim": "Build it. Automate it. Prove it's secure.",
    "flow": ["Terraform baseline", "least privilege", "default deny", "detection", "audit evidence"],
    # job outcomes from profile.json (practice 2025-26) and the k8s-zero-trust-platform README Results
    "stats": [["25%", "less misconfig exposure"], ["35%", "more control coverage"], ["14 / 15", "k8s attacks blocked"]],
}

out = ROOT / "assets/readme/header.png"
out.parent.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-unsafe-swiftshader"])
    ctx = b.new_context(viewport={"width": 1280, "height": 400}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.add_init_script("window.DATA=" + json.dumps(DATA))
    pg.goto((ROOT / "tools/readme_header.html").as_uri())
    pg.wait_for_function("window.__done===true", timeout=60000)
    print("overflow (flow, stats, claim):", pg.evaluate("window.__overflow"))
    pg.locator("#card").screenshot(path=str(out), omit_background=True)
    b.close()
print(out, out.stat().st_size, "bytes")
