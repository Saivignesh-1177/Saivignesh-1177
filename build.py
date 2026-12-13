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

# The mark: an eclipse. A disc almost fully covered, leaving a thin lit crescent: what is sealed stays sealed. No initials.
ECLIPSE = ("M20 9.5A10.5 10.5 0 1 0 20 30.5A10.5 10.5 0 1 0 20 9.5Z"
           "M21.9 10.6A9.3 9.3 0 1 1 21.9 29.2A9.3 9.3 0 1 1 21.9 10.6Z")


def seal(ticks=0, stroke="currentColor"):
    """The eclipse mark (ticks is kept for callers; the mark no longer counts layers)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="Eclipse mark">'
            f'<path d="{ECLIPSE}" fill="{stroke}" fill-rule="evenodd"/></svg>')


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
    mark = seal(len(d["layers"])).replace(' role="img" aria-label="Eclipse mark"', ' aria-hidden="true" focusable="false"')
    files = {ROOT / "assets/favicon.svg": seal(len(d["layers"]), "#FFB547"),
             # the pages under play/ read their own copy; it is generated from this one and never edited by hand
             ROOT / "play/profile.json": raw.decode("utf-8")}
    for key, f in d["focus"].items():
        files[ROOT / f["path"] / "index.html"] = city.page(d, P, S, key, mark)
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
