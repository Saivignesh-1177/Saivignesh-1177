"""Render the portfolio from profile.json (the single source of truth).

The home page (/) is written from src/home.json by src/home.py. The interactive city, "The city I guard", has one page
per focus (cloud security at /city/, then /iam/, /grc/, /devsecops/, /microsoft/), with the document text inside it;
a role page lights that role's work and lists it first. Retarget by editing profile.json or src/home.json, never the HTML.

    python build.py          # writes every page, assets/favicon.svg and play/profile.json
    python build.py --check  # exits 1 if anything committed is stale, if the city's coverage check fails,
                             # or if the home page uses a banned word, an em dash or a phone link
"""
import importlib.util
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "profile.json"
SITE = "https://saivignesh-1177.github.io/Saivignesh-1177/"

# Monogram strokes on a 40x40 grid: S, V, R, each 8 units tall.
LETTERS = ("M14.5 16H11.5A2 2 0 0 0 11.5 20H12.5A2 2 0 0 1 12.5 24H9.5"
           "M16.5 16L20 24L23.5 16"
           "M25.5 24V16H28.5A2 2 0 0 1 28.5 20H25.5M28 20L30.5 24")


def seal(ticks, stroke="currentColor"):
    """Ring with one tick per layer, starting at 12 o'clock."""
    marks = []
    for i in range(ticks):
        a = -math.pi / 2 + 2 * math.pi * i / ticks
        x1, y1 = 20 + 15.2 * math.cos(a), 20 + 15.2 * math.sin(a)
        x2, y2 = 20 + 18.2 * math.cos(a), 20 + 18.2 * math.sin(a)
        marks.append(f"M{x1:.2f} {y1:.2f}L{x2:.2f} {y2:.2f}")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" stroke="{stroke}" '
            f'stroke-linecap="square" role="img" aria-label="SVR seal">'
            f'<circle cx="20" cy="20" r="13" stroke-width=".6"/>'
            f'<path d="{"".join(marks)}" stroke-width="1.2"/>'
            f'<path d="{LETTERS}" stroke-width="1.15"/></svg>')


# the city's page writer and coverage check live beside the city
_spec = importlib.util.spec_from_file_location("citymake", ROOT / "play/city/make.py")
city = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(city)
_spec = importlib.util.spec_from_file_location("home", ROOT / "src/home.py")
home = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(home)
HOME = ROOT / "index.html"


def outputs():
    raw = DATA.read_bytes()
    d = json.loads(raw.decode("utf-8"))
    P = json.loads((ROOT / "play/city/places.json").read_text(encoding="utf-8"))
    S = json.loads((ROOT / "play/city/showme.json").read_text(encoding="utf-8"))
    mark = seal(len(d["layers"])).replace(' role="img" aria-label="SVR seal"', ' aria-hidden="true" focusable="false"')
    files = {ROOT / "assets/favicon.svg": seal(len(d["layers"]), "#3DDC97"),
             # the pages under play/ read their own copy; it is generated from this one and never edited by hand
             ROOT / "play/profile.json": raw.decode("utf-8")}
    for key, f in d["focus"].items():
        files[ROOT / f["path"] / "index.html"] = city.page(d, P, S, key)
    files[HOME] = home.page(d, mark)
    return d, P, S, files


def main():
    d, P, S, files = outputs()
    if "--check" in sys.argv:
        bad = [f"{l['id']}: {len(l['work'])} statements but {len(P['items'][l['id']])} buildings" for l in d["layers"] if len(P["items"][l["id"]]) != len(l["work"])]
        bad += [f"index.html: {x}" for x in home.lint(files[HOME])]
        for path, text in files.items():
            if path.suffix == ".html" and path != HOME:
                n, err = city.coverage(d, P, S, text)
                bad += [f"{path.relative_to(ROOT)}: {x}" for x in err]
        if bad:
            sys.exit("coverage:\n  " + "\n  ".join(bad))
        print(f"city coverage: {n} facts placed on each of {sum(p.suffix == '.html' and p != HOME for p in files)} city pages, each within two taps and in the document; every counted figure matches; home page lint clean")
        stale = [str(p.relative_to(ROOT)) for p, t in files.items() if not p.exists() or p.read_text(encoding="utf-8") != t]
        if stale:
            sys.exit("stale: " + ", ".join(stale) + " — run python build.py")
        return
    for path, text in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
