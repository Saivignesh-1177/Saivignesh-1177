"""Render the portfolio from profile.json (the single source of truth).

One page per focus (cloud security at /, then /iam/, /grc/, /devsecops/, /microsoft/). Every page tells the
same verified story in the same physical order — the descent through a cloud estate — but leads with the
role, summary and work that the focus calls for. Retarget by editing profile.json, never the HTML.

    python build.py          # writes every page plus assets/seal.svg, favicon.svg and lab-run.js
    python build.py --check  # exits 1 if anything committed is stale
"""
import hashlib
import html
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


def e(s):
    return html.escape(str(s), quote=True)


def chip(src_id, sources):
    s = sources[src_id]
    if s["kind"] == "repo" and s.get("released", True):
        return f'<a class="src src-repo" href="{e(s["url"])}">{e(s["label"])}</a>'
    if s["kind"] == "repo":
        return f'<span class="src src-pending" title="Repository not yet public">{e(s["label"])} · release pending</span>'
    return f'<span class="src">{e(s["label"])}</span>'


def ordered(work, lead):
    """Work the focus calls for comes first; otherwise the order in profile.json stands."""
    return sorted(work, key=lambda m: 0 if set(m["tags"]) & set(lead) else 1)


def layer(i, lay, d, focus):
    src, n = d["sources"], len(d["layers"])
    items = "".join(f'<li><p>{e(m["text"])}</p>{chip(m["src"], src)}</li>' for m in ordered(lay["work"], focus["lead"]))
    tools = "".join(f"<li>{e(t)}</li>" for t in lay["tools"])
    extra = ""
    if lay["id"] == "evidence":
        repos = "".join(
            f'<li>{chip(k, src)}<span>{sum(m["src"] == k for l in d["layers"] for m in l["work"])} statements cite it</span></li>'
            for k, s in src.items() if s["kind"] == "repo")
        poam = "".join(f'<tr><td>{e(x["id"])}</td><td>{e(x["item"])}</td><td>Open</td></tr>' for x in d["poam"])
        extra = (f'<div class="aside"><p class="fam">Repositories</p><ul class="repos">{repos}</ul>'
                 f'<p class="fam">Open items</p><p class="lede">Stated plainly — a package without open items has not been examined closely.</p>'
                 f'<table><tbody>{poam}</tbody></table></div>')
    lid = e(lay["id"])
    return f"""
<section class="layer" id="{lid}" data-scene="{lid}" data-depth="{i:02d}" data-title="{e(lay["title"])}" aria-labelledby="{lid}-h">
  <div class="stage">
    <p class="depth"><span>{i:02d}</span>/{n:02d} · {e(lay["title"])}</p>
    <h2 id="{lid}-h">{e(lay["question"])}</h2>
    <p class="scene-cap">{e(lay["scene"])} {chip(lay["scene_src"], src)}</p>
  </div>
  <div class="work">
    <header class="work-head">
      <p class="fam">{e(lay["family"])} · {e(lay["name"])}</p>
      <p class="stmt">{e(lay["statement"])}</p>
      <ul class="tools" aria-label="Tools and practices">{tools}</ul>
    </header>
    <ol class="items">{items}</ol>{extra}
  </div>
</section>"""


def spokes(n=8, allowed=0):
    """Workload membrane: a ring wall with n probes; one passes, the rest stop at the wall."""
    out = []
    for k in range(n):
        a = -math.pi / 2 + 2 * math.pi * k / n
        r2 = 96 if k == allowed else 52
        out.append(f'<line x1="{100 + 14 * math.cos(a):.1f}" y1="{100 + 14 * math.sin(a):.1f}" '
                   f'x2="{100 + r2 * math.cos(a):.1f}" y2="{100 + r2 * math.sin(a):.1f}" class="{"ok" if k == allowed else "no"}"/>')
    return (f'<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="56" class="rim"/>'
            f'<circle cx="100" cy="100" r="6" class="core"/>{"".join(out)}</svg>')


# One physical object per layer, keyed by layer id. Labels restate the layer's own scene caption.
MEMBRANES = {
    "identity": '<div class="art iris" aria-hidden="true"><i class="blades"></i><i class="slit"></i><span class="tag">VERIFY EXPLICITLY</span></div>',
    "network": ('<div class="art subnets" aria-hidden="true"><span>MANAGEMENT</span><span>SENSOR</span><span>LAB</span>'
                '<span class="q">QUARANTINE</span><b class="tag">NO ROUTE OUT</b></div>'),
    "workload": lambda: f'<div class="art ring" aria-hidden="true">{spokes()}<span class="tag">1 ALLOWED · 7 DENIED</span></div>',
    "data": ('<div class="art vault" aria-hidden="true"><div class="cube">' + "<i></i>" * 6 +
             '</div><span class="key"></span><span class="tag">ONE SECRET</span></div>'),
    "detection": '<div class="art radar" aria-hidden="true"><i class="sweep"></i><i class="blip"></i></div>',
}


def bore(d, digest, focus, base):
    """The descent as a place: one 3D bore, rendered from the same data as the document. bore.js lays it out."""
    who, src, n = d["subject"], d["sources"], len(d["layers"])
    stats = "".join(f'<li><b>{e(s["figure"])}</b>{e(s["label"])}</li>' for s in who["stats"])
    items = [f"""<header class="it hero-plate" data-layer="surface" data-title="Surface · the internet" data-n="00">
  <p class="k">GET / · {e(focus["label"])}</p>
  <h1>{e(who["name"])}</h1>
  <p class="role">{e(focus["role"])}</p>
  <p class="summary">{e(focus["summary"])}</p>
  <ul class="b-stats">{stats}</ul>
  <p class="k b-cue">You are a request. Six layers decide what you may reach. Scroll to descend.</p>
</header>"""]
    for i, lay in enumerate(d["layers"], 1):
        lid, ttl = e(lay["id"]), e(lay["title"])
        attrs = f'data-layer="{lid}" data-title="{ttl}" data-n="{i:02d}"'
        tools = "".join(f"<li>{e(t)}</li>" for t in lay["tools"])
        items.append(f"""<header class="it head" {attrs}>
  <p class="k">{i:02d} / {n:02d} · {ttl} · {e(lay["family"])}</p>
  <h2>{e(lay["question"])}</h2>
  <p class="stmt">{e(lay["statement"])}</p>
  <ul class="b-tools">{tools}</ul>
</header>""")
        items += [f'<article class="it plate" {attrs}><p>{e(m["text"])}</p><p class="stamp">{chip(m["src"], src)}</p></article>'
                  for m in ordered(lay["work"], focus["lead"])]
        art = MEMBRANES.get(lay["id"])
        if lay["id"] == "evidence":
            art = (f'<div class="art ledger" aria-hidden="true"><span class="tag">CONTROL → TEST → EVIDENCE → SHA-256</span>'
                   + "".join(f"<code>{digest[k:k + 16]}</code>" for k in range(0, 64, 16)) + "</div>")
        elif callable(art):
            art = art()
        verb = "Tamper with the record" if lay["id"] == "evidence" else "Attack this layer"
        items.append(f"""<section class="it mem" {attrs} aria-label="{ttl} membrane">
  {art}
  <div class="mem-cap"><p>{e(lay["scene"])}</p><p class="stamp">{chip(lay["scene_src"], src)}</p>
  <button type="button" class="hit" data-layer="{lid}">{verb} <span aria-hidden="true">→</span></button></div>
</section>""")
    timeline = "".join(f'<li><b>{e(t["from"])} — {e(t["to"])}</b> {e(t["title"])}<span>{e(t["scope"])}</span></li>' for t in d["timeline"])
    lead = "".join(f'<li>{e(x["text"])} {chip(x["src"], src)}</li>' for x in d["leadership"])
    total = sum(len(l["work"]) for l in d["layers"])
    others = " · ".join(f'<a href="{base}{v["path"] + "/" if v["path"] else ""}">{e(v["label"])}</a>' for v in d["focus"].values())
    rec = 'data-layer="record" data-title="Back at the surface · the record" data-n="—"'
    items.append(f"""<section class="it plate wide" {rec}><p class="k">The record · {total} statements, each traced to its source</p>
  <ol class="b-time">{timeline}</ol></section>""")
    items.append(f"""<section class="it plate wide" {rec}><p class="k">Leadership</p><ul class="b-lead">{lead}</ul>
  <p class="k">Education</p><p>{e(who["education"]["name"])}</p></section>""")
    items.append(f"""<footer class="it exit" {rec}>
  <p class="k">You reached the bottom. Everything above was rendered from one file, sealed with SHA-256.</p>
  <p class="b-contact"><a href="mailto:{e(who["contact"]["email"])}">{e(who["contact"]["email"])}</a>
  <a href="{e(who["contact"]["github"])}">github.com/Saivignesh-1177</a></p>
  <p>{e(who["location"])}</p>
  <p class="k">Read by focus: {others}</p>
  <p class="k"><a href="{base}breach/">Try to breach me</a> · <a href="{base}journal/">The Boundary</a> · <a href="{base}profile.json">profile.json</a></p>
</footer>""")
    gauge = "".join(f'<li data-for="{e(l["id"])}">{i:02d}</li>' for i, l in enumerate(d["layers"], 1))
    return f"""
<div id="bore" class="bore" hidden>
  <div class="view"><div class="reticle" aria-hidden="true"><i></i><span id="h-req">GET /</span></div><div class="space">
    <i class="wall wl"></i><i class="wall wr"></i><i class="wall wt"></i><i class="wall wb"></i>
    {"".join(items)}
  </div></div>
  <div class="hud">
    <p class="hud-depth" aria-live="polite"><b id="h-n">00</b> <span id="h-name">Surface · the internet</span></p>
    <ol class="hud-gauge" aria-hidden="true">{gauge}</ol>
    <button type="button" id="sound" aria-pressed="false">Sound off</button>
  </div>
  <aside id="attack" class="attack" hidden aria-labelledby="atk-h">
    <header><p class="k" id="atk-h"></p><button type="button" id="atk-close">Stand down</button></header>
    <div id="atk-moves" class="atk-moves"></div>
    <div id="atk-out" class="atk-out" aria-live="polite"></div>
  </aside>
  <div id="spacer" class="spacer"></div>
</div>
<button type="button" id="view" class="view-switch" hidden>Read as a document</button>"""


def render(d, digest, key):
    who, src, p = d["subject"], d["sources"], d["package"]
    focus = d["focus"][key]
    base = "../" if focus["path"] else ""
    url = SITE + (focus["path"] + "/" if focus["path"] else "")
    layers = "".join(layer(i + 1, lay, d, focus) for i, lay in enumerate(d["layers"]))
    gauge = "".join(f'<li data-for="{e(l["id"])}"><span>{i + 1:02d}</span>{e(l["title"])}</li>' for i, l in enumerate(d["layers"]))
    stats = "".join(f'<li><span class="fig">{e(s["figure"])}</span><span class="lab">{e(s["label"])}</span></li>' for s in who["stats"])
    timeline = "".join(
        f'<li><p class="when">{e(t["from"])} — {e(t["to"])}</p><div><h3>{e(t["title"])}</h3><p>{e(t["scope"])}</p></div></li>'
        for t in d["timeline"])
    leadership = "".join(f'<li><p>{e(x["text"])}</p>{chip(x["src"], src)}</li>' for x in d["leadership"])
    others = " · ".join(
        f'<a href="{base}{v["path"] + "/" if v["path"] else ""}"{" aria-current=\"page\"" if k == key else ""}>{e(v["label"])}</a>'
        for k, v in d["focus"].items())
    total = sum(len(l["work"]) for l in d["layers"])
    edu = who["education"]
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>{e(who["name"])} — {e(focus["role"])}</title>
<meta name="description" content="{e(focus["summary"])}">
<link rel="canonical" href="{e(url)}">
<link rel="icon" href="{base}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="{base}assets/fonts/instrument-serif-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{base}styles.css">
<link rel="stylesheet" href="{base}bore.css">
<script src="{base}app.js" defer></script>
<script src="{base}assets/lab-run.js" defer></script>
<script src="{base}bore.js" defer></script>
</head>
<body>
<a class="skip" href="#identity">Skip to content</a>
<canvas id="field" aria-hidden="true"></canvas>
{bore(d, digest, focus, base)}

<header class="masthead">
  <a class="mark" href="#top" aria-label="Back to the surface">{seal(len(d["layers"]))}</a>
  <p class="altimeter" aria-hidden="true"><span id="alt-depth">00</span> <span id="alt-name">Surface · the internet</span></p>
</header>

<nav class="gauge" aria-label="Layers"><ol>{gauge}</ol></nav>

<main>
<section class="layer hero" id="top" data-scene="internet" data-depth="00" data-title="Surface · the internet">
  <div class="stage">
    <p class="depth"><span>00</span> · {e(focus["label"])}</p>
    <h1>{e(who["name"])}</h1>
    <p class="role">{e(focus["role"])}</p>
    <p class="summary">{e(focus["summary"])}</p>
    <ul class="stats">{stats}</ul>
    <p class="cta"><a href="{base}breach/">Try to breach my lab <span aria-hidden="true">→</span></a><span>Play the attacker against a real zero-trust lab. Every result is replayed from recorded evidence.</span></p>
    <p class="cue"><span class="cue-text">A cloud estate is a stack of decisions about trust. Descend through one — each layer holds the work I have done there.</span> <span class="cue-arrow" aria-hidden="true">↓</span></p>
  </div>
</section>
{layers}
<section class="layer record" id="record" data-scene="surface" data-depth="—" data-title="The record" aria-labelledby="record-h">
  <div class="stage">
    <p class="depth"><span>—</span> · Back at the surface</p>
    <h2 id="record-h">The record.</h2>
    <p class="scene-cap">{total} statements, each traced to a period of practice or a public repository.</p>
  </div>
  <div class="work record-work">
    <div><p class="fam">Experience</p><ol class="timeline">{timeline}</ol></div>
    <div>
      <p class="fam">Leadership</p><ol class="items">{leadership}</ol>
      <p class="fam">Education</p><p class="edu">{e(edu["name"])}</p><p class="edu-detail">{e(edu["detail"])}</p>
    </div>
    <div class="contact">
      <a href="mailto:{e(who["contact"]["email"])}">{e(who["contact"]["email"])}</a>
      <a href="{e(who["contact"]["github"])}">github.com/Saivignesh-1177</a>
      <span>{e(who["location"])}</span>
    </div>
  </div>
</section>
</main>

<footer class="integrity">
  <p class="focus-nav">Read this record by focus: {others}</p>
  <p class="focus-nav">Field notes: <a href="{base}journal/">The Boundary — articles and drawings from the labs</a></p>
  <p class="focus-nav">Challenge: <a href="{base}breach/">Try to breach me — play the attacker against recorded evidence</a></p>
  <p>{e(p["note"])}</p>
  <p>Integrity seal · SHA-256 of <a href="{base}profile.json">profile.json</a> <code id="seal" data-src="{base}profile.json" data-digest="{digest}">{digest}</code></p>
  <p id="verify" aria-live="polite">Verification runs in your browser when scripts are enabled.</p>
  <p>Set in Instrument Serif and IBM Plex, self-hosted under the SIL Open Font License. The bore and the particle field are written by hand in CSS and JavaScript — no libraries, no trackers, no third-party requests. <button type="button" id="motion">Pause motion</button></p>
</footer>
</body>
</html>
"""


def outputs():
    raw = DATA.read_bytes()
    d = json.loads(raw.decode("utf-8"))
    digest = hashlib.sha256(raw).hexdigest()
    files = {ROOT / "assets/seal.svg": seal(len(d["layers"]), "#E9E1D3"),
             ROOT / "assets/favicon.svg": seal(len(d["layers"]), "#9E2B2B"),
             ROOT / "assets/lab-run.js": "// Generated by build.py from profile.json (lab_run). Do not edit.\n"
                                         f"const LAB_RUN = {json.dumps(d['lab_run'], ensure_ascii=False)};\n"}
    for key, f in d["focus"].items():
        files[ROOT / f["path"] / "index.html" if f["path"] else ROOT / "index.html"] = render(d, digest, key)
    return files


def main():
    stale = []
    for path, text in outputs().items():
        if "--check" in sys.argv:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                stale.append(str(path.relative_to(ROOT)))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8", newline="\n")
    if stale:
        sys.exit("stale: " + ", ".join(stale) + " — run python build.py")


if __name__ == "__main__":
    main()
