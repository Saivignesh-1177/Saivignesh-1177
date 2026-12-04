"""Write preview/city/index.html from profile.json: the document text lives in the page itself, so search engines,
link previews and visitors without 3D read the same facts the city shows. Never edit index.html by hand.

    python preview/city/make.py          # writes index.html
    python preview/city/make.py --check  # exits 1 if index.html is stale
"""
import html
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SITE = "https://saivignesh-1177.github.io/Saivignesh-1177/"
e = lambda s: html.escape(str(s), quote=True)

# the city's name for each layer's district; the layer's own words stay exactly as written in profile.json
DISTRICT = {"identity": "The gates", "network": "Roads and bridges", "workload": "The factories",
            "data": "The bank vault", "detection": "The watchtowers", "evidence": "The courthouse archive"}


def src(d, sid):
    s = d["sources"][sid]
    if s.get("url"):
        return f'<a class="src" href="{e(s["url"])}" data-src="{e(sid)}">{e(s["label"])}</a>'
    return f'<span class="src" data-src="{e(sid)}">{e(s["label"])}</span>'


def document(d):
    sub, out = d["subject"], []
    out.append(f'<header class="d-head"><h1>{e(sub["name"])}</h1><p class="d-role">{e(d["focus"]["cloud-security"]["role"])}</p>'
               f'<p>{e(d["focus"]["cloud-security"]["summary"])}</p>'
               '<ul class="d-stats">' + "".join(f'<li><b>{e(s["figure"])}</b> {e(s["label"])}</li>' for s in sub["stats"]) + "</ul></header>")
    for lay in d["layers"]:
        out.append(f'<section class="d-layer" id="d-{e(lay["id"])}" aria-labelledby="h-{e(lay["id"])}">'
                   f'<h2 id="h-{e(lay["id"])}">{e(lay["title"])} <small>{e(lay["question"])} · {e(DISTRICT[lay["id"]])}</small></h2>'
                   f'<p class="d-stmt">{e(lay["statement"])}</p>'
                   f'<p class="d-scene">{e(lay["scene"])} {src(d, lay["scene_src"])}</p>'
                   '<ul class="d-work">' + "".join(f'<li>{e(w["text"])} {src(d, w["src"])}</li>' for w in lay["work"]) + "</ul>"
                   f'<p class="d-tools">{e(" · ".join(lay["tools"]))}</p></section>')
    out.append('<section id="d-history" aria-labelledby="h-history"><h2 id="h-history">Experience</h2><ol class="d-time">' +
               "".join(f'<li><b>{e(t["from"])} — {e(t["to"])}</b> {e(t["title"])}. {e(t["scope"])}</li>' for t in d["timeline"]) + "</ol></section>")
    out.append('<section id="d-lead" aria-labelledby="h-lead"><h2 id="h-lead">Leadership</h2><ul>' +
               "".join(f'<li>{e(x["text"])} {src(d, x["src"])}</li>' for x in d["leadership"]) + "</ul></section>")
    out.append('<section id="d-open" aria-labelledby="h-open"><h2 id="h-open">Open items, not finished</h2><ul>' +
               "".join(f'<li><code>{e(x["id"])}</code> {e(x["item"])} {src(d, x["src"])}</li>' for x in d["poam"]) + "</ul></section>")
    ed, c = sub["education"], sub["contact"]
    out.append(f'<section id="d-school" aria-labelledby="h-school"><h2 id="h-school">Education</h2><p>{e(ed["name"])}<br>{e(ed["detail"])}</p></section>')
    out.append(f'<section id="d-post" aria-labelledby="h-post"><h2 id="h-post">Contact</h2><p>{e(sub["location"])}<br>'
               f'<a href="mailto:{e(c["email"])}">{e(c["email"])}</a><br><a href="{e(c["github"])}">{e(c["github"])}</a></p></section>')
    out.append(f'<p class="d-note">{e(d["package"]["note"])}</p>')
    return "\n".join(out)


def page(d):
    name, role = d["subject"]["name"], d["focus"]["cloud-security"]["role"]
    desc = d["focus"]["cloud-security"]["summary"]
    url = SITE + "preview/city/"
    first = desc.split(". ")[0].rstrip(".") + "."   # the summary's first sentence, word for word
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>{e(name)} · {e(role)} · The city I guard</title>
<meta name="description" content="{e(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(name)} · {e(role)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:image" content="{e(url)}share.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="still.jpg" as="image" fetchpriority="high" media="(min-aspect-ratio: 4/5)">
<link rel="preload" href="still-tall.jpg" as="image" fetchpriority="high" media="(max-aspect-ratio: 4/5)">
<link rel="stylesheet" href="city.css">
<noscript><link rel="stylesheet" href="nojs.css"></noscript>
<link rel="modulepreload" href="../vendor/three-0.187.0/three.module.js">
<link rel="modulepreload" href="../vendor/three-0.187.0/three.core.js">
<link rel="modulepreload" href="town.js">
<link rel="modulepreload" href="director.js">
<link rel="modulepreload" href="people.js">
<script type="module" src="city.js"></script>
<script nomodule src="nomodule.js"></script>
<script defer src="early.js"></script>
</head>
<body class="city boot">
<a class="doc-link" id="doclink" href="#doc">Read as a document</a>
<div class="still" id="still" aria-hidden="true"></div>
<canvas id="view" aria-label="A small 3D city at night. Each district is one layer of cloud security. The same content is in the document below." tabindex="-1"></canvas>
<div class="hud" id="hud">
  <p class="who"><span>{e(name)}</span><span>{e(role)}</span></p>
  <p class="clock" id="clock" aria-hidden="true">03:14</p>
  <div class="cap" id="cap" aria-live="polite"><p class="cap-k" id="capk">03:14</p><p class="cap-t" id="capt">Someone is trying to break in.</p><p class="cap-s" id="caps">Watch each layer of the defence stop him.</p><p class="cap-snd" id="capsnd"></p></div>
  <div class="bar">
    <button type="button" class="chip" id="places-b" aria-haspopup="dialog" aria-controls="places">Places</button>
    <button type="button" class="chip" id="sound-b" aria-pressed="false">Sound off</button>
    <button type="button" class="chip" id="replay-b" hidden>Replay the night</button>
    <button type="button" class="chip skip" id="skip-b">Skip</button>
  </div>
  <p class="hint" id="hint" hidden><b>{e(first)}</b> Tap a building, or open Places. Drag to look around, pinch to zoom.</p>
</div>
<section class="panel" id="panel" hidden aria-labelledby="p-h" tabindex="-1">
  <button type="button" class="x" id="panel-x" aria-label="Close">Close</button>
  <p class="p-k" id="p-k"></p><h2 id="p-h"></h2><div id="p-body"></div>
</section>
<section class="places" id="places" hidden role="dialog" aria-modal="false" aria-labelledby="pl-h">
  <h2 id="pl-h">Places in the city</h2>
  <p class="pl-lost">Lost? Pick a place and the camera takes you there. Each one shows the work behind it, with its source.</p>
  <ul id="pl-list"></ul>
  <button type="button" class="chip" id="places-x">Close</button>
</section>
<main class="doc" id="doc" tabindex="-1">
<p class="d-back"><a href="#" class="back-city">Back to the city</a></p>
{document(d)}
<p class="d-back"><a href="#" class="back-city">Back to the city</a></p>
</main>
</body>
</html>
"""


def main():
    d = json.loads((HERE.parent / "profile.json").read_text(encoding="utf-8"))  # generated from the top-level profile.json
    out, text = HERE / "index.html", page(d)
    if "--check" in sys.argv:
        if not out.exists() or out.read_text(encoding="utf-8") != text:
            sys.exit("stale: preview/city/index.html — run python preview/city/make.py")
        return
    out.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
