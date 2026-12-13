"""The record pages, written from profile.json for each focus: /city/ (cloud security) and the role pages (iam, grc,
devsecops, microsoft). Plain HTML and CSS in the home page's style: every statement with where it happened, its source,
and a "Show me" that opens the problem, result, evidence and limits. No script, no 3D. build.py calls page() and
coverage(); never edit the pages by hand. (places.json still holds the counted figures the coverage check uses.)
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
    if s.get("url") and s.get("released") is not False:   # an unreleased repo has no page yet: name it, do not link it
        return f'<a class="src" href="{e(s["url"])}" data-src="{e(sid)}">{e(s["label"])}</a>'
    return f'<span class="src" data-src="{e(sid)}">{e(s["label"])}</span>'


def where(d, sid):
    """Where it happened, from the kind of its source: practice is a real job, a repository is a lab, anything else is not stated."""
    s = d["sources"][sid]
    w = {"practice": "real job", "repo": "lab"}.get(s.get("kind"), "not stated")
    return w + (" · not yet published" if s.get("released") is False else "")


PLAIN = {
    "identity": "Only people and programs that prove who they are get in, they get only what they need, and no password is left lying around.",
    "network": "Nothing gets through unless it is allowed, and every setting is checked against a written standard.",
    "workload": "Servers and apps are built from written recipes, and the delivery line itself refuses unsafe changes.",
    "data": "Sensitive information is labelled and kept in, on computers that are up to date and follow the rules.",
    "detection": "Look for the weak spots before an attacker does, and notice when someone tries.",
    "evidence": "Each safeguard is matched to a rule and tested, systems can be restored, and the records let an auditor follow it all.",
}


def counted(d, P, i):
    s = d["subject"]["stats"][i]
    n = next(x["count"]["n"] for x in P["civic"] + P["items"]["workload"] + P["items"]["data"] if x.get("count", {}).get("stat") == i)
    return n, f'<p class="d-count" data-stat="{i}"><b>{e(s["figure"])}</b> {e(s["label"])}.</p>'


def document(d, P, S, key, B):
    sub, out = d["subject"], []
    cs = d["focus"][key]
    lead = set(cs["lead"]) if cs["path"] else set()
    first = lambda lay: sorted(range(len(lay["work"])), key=lambda i: 0 if lead & set(lay["work"][i]["tags"]) else 1)   # the role's own work first
    others = " · ".join(f'<a href="{B}{e(f["path"] + "/" if f["path"] else "")}">{e(f["label"])}</a>' for k, f in d["focus"].items() if k != key)
    out.append(f'<header class="d-head"><h1>{e(sub["name"])}</h1><p class="d-role">{e(cs["role"])}</p>'
               f'<p>{e(cs["summary"])}</p>'
               '<ul class="d-stats">' + "".join(f'<li data-stat="{i}"><b>{e(s["figure"])}</b> {e(s["label"])}</li>' for i, s in enumerate(sub["stats"])) + "</ul>"
               '<p class="d-key">Each statement says where it happened: <b>real job</b> when its source is a period of professional practice, <b>lab</b> when it is a public repository.</p>'
               f'<p class="d-key">The same record, read for another role: {others}.</p>'
               "</header>")
    for lay in d["layers"]:
        lid = lay["id"]
        rows = "".join(
            f'<tr id="w-{e(lid)}-{i}" data-ref="{e(lid)}:{i}"><th scope="row">{e(P["items"][lid][i]["label"])}</th><td>{e(w["text"])}</td><td>{e(where(d, w["src"]))}</td><td>{src(d, w["src"])}</td></tr>'
            for i, w in ((i, lay["work"][i]) for i in first(lay)))
        shows = []
        for i, w in ((i, lay["work"][i]) for i in first(lay)):
            sm = S["show"][f"{lid}:{i}"]
            ev = "".join(f'<li><a href="{e(x["url"])}">{e(x["text"])}</a></li>' for x in sm["evidence"]) or "<li>No public artifact.</li>"
            shows.append(f'<details class="d-show" id="s-{e(lid)}-{i}" data-show="{e(lid)}:{i}"><summary>{e(P["items"][lid][i]["label"])}</summary><dl>'
                         + (f'<dt>The problem</dt><dd>{e(sm["problem"])}</dd>' if sm.get("problem") else "")
                         + f'<dt>What I did</dt><dd>{e(w["text"])}</dd><dt>The result</dt><dd>{e(sm["result"])}</dd>'
                         f'<dt>The evidence</dt><dd><ul>{ev}</ul></dd><dt>The limits</dt><dd>{e(sm["limits"])}</dd></dl></details>')
        extra = ""
        if lid == "workload":
            extra = counted(d, P, 2)[1]
        if lid == "data":
            extra = counted(d, P, 3)[1]
        out.append(f'<section class="d-layer" id="d-{e(lid)}" aria-labelledby="h-{e(lid)}">'
                   f'<h2 id="h-{e(lid)}">{e(lay["title"])} <small>{e(lay["question"])}</small></h2>'
                   f'<p class="d-stmt">{e(lay["statement"])}</p><p class="d-plain">In plain words: {e(PLAIN[lid])}</p>'
                   f'<p class="d-scene">{e(lay["scene"])} ({e(where(d, lay["scene_src"]))}) {src(d, lay["scene_src"])}</p>'
                   f'<table class="d-work"><thead><tr><th scope="col">Area</th><th scope="col">What I did</th><th scope="col">Where</th><th scope="col">Source</th></tr></thead><tbody>{rows}</tbody></table>'
                   f'<p class="d-tools">{e(" · ".join(lay["tools"]))}</p>{extra}'
                   f'<h3>Show me: open any one for the problem, result, evidence and limits</h3>{"".join(shows)}</section>')
    nums = "".join(f'<tr><th scope="row">{e(x["what"])}</th><td><a href="{e(x["link"])}">{e(x["value"])}</a></td><td>{e(x["how"])}</td><td>{src(d, x["src"])}</td></tr>' for x in S["numbers"])
    tests = "".join(f'<tr><th scope="row">{src(d, t["src"])}</th><td>{e(t["result"])}</td><td><code>{e(t["command"])}</code></td><td><a href="{e(t["url"])}">{e(t["commit"][:7])}</a></td></tr>' for t in S["tests"])
    out.append(f'<section id="d-numbers" aria-labelledby="h-numbers"><h2 id="h-numbers">Numbers you can check</h2>'
               f'<table><thead><tr><th scope="col">What</th><th scope="col">Value</th><th scope="col">How it is counted</th><th scope="col">Source</th></tr></thead><tbody>{nums}</tbody></table>'
               f'<h3>Tests, re-run on {e(S["run_on"])} at the commit linked</h3>'
               f'<table><thead><tr><th scope="col">Repository</th><th scope="col">Result</th><th scope="col">Command</th><th scope="col">Commit</th></tr></thead><tbody>{tests}</tbody></table></section>')
    out.append('<section id="d-history" aria-labelledby="h-history"><h2 id="h-history">Experience</h2><ol class="d-time">' +
               "".join(f'<li data-ref="timeline:{i}"><b>{e(t["from"])} — {e(t["to"])}</b> {e(t["title"])}. {e(t["scope"])}</li>' for i, t in enumerate(d["timeline"])) + "</ol>"
               + counted(d, P, 0)[1] + "</section>")
    out.append('<section id="d-lead" aria-labelledby="h-lead"><h2 id="h-lead">Leadership</h2><ul>' +
               "".join(f'<li data-ref="leadership:{i}">{e(x["text"])} ({e(where(d, x["src"]))}) {src(d, x["src"])}</li>' for i, x in enumerate(d["leadership"])) + "</ul></section>")
    out.append('<section id="d-open" aria-labelledby="h-open"><h2 id="h-open">Open items, not finished</h2><ul>' +
               "".join(f'<li data-ref="poam:{i}"><code>{e(x["id"])}</code> {e(x["item"])} ({e(where(d, x["src"]))}) {src(d, x["src"])}</li>' for i, x in enumerate(d["poam"])) + "</ul></section>")
    out.append(f'<section id="d-clouds" aria-labelledby="h-clouds"><h2 id="h-clouds">Three clouds</h2>{counted(d, P, 1)[1]}</section>')
    ed, c = sub["education"], sub["contact"]
    out.append(f'<section id="d-school" aria-labelledby="h-school"><h2 id="h-school">Education</h2><p>{e(ed["name"])}<br>{e(ed["detail"])}</p></section>')
    out.append(f'<section id="d-post" aria-labelledby="h-post"><h2 id="h-post">Contact</h2><p>{e(sub["location"])}<br>'
               f'<a href="{e(c["linkedin"])}">{e(c["linkedin"])}</a><br><a href="{e(c["github"])}">{e(c["github"])}</a></p></section>')
    out.append(f'<section id="d-news" aria-labelledby="h-news"><h2 id="h-news">Field notes</h2><p><a href="{B}journal/">Read the field notes</a></p>'
               f'<p><a href="{B}breach/">Try to breach the lab: play the attacker against recorded evidence</a></p>'
               "</section>")
    out.append(f'<p class="d-note">{e(d["package"]["note"])}</p>')
    out.append('<p class="d-note">Type: Instrument Serif, Source Serif and IBM Plex, under the SIL Open Font License (assets/fonts/). No script and no third-party requests.</p>')
    return "\n".join(out)


def page(d, P, S, key, mark=""):
    f = d["focus"][key]
    name, role, desc = d["subject"]["name"], f["role"], f["summary"]
    B = "../" if f["path"] else ""   # role pages sit one folder down
    url = SITE + (f["path"] + "/" if f["path"] else "city/")
    return f"""<!doctype html>
<html lang="en" data-focus="{e(key)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#08070a">
<title>{e(name)} · {e(role)} · The record</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(name)} · {e(role)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="{B}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{B}assets/site/site.css">
<link rel="stylesheet" href="{B}assets/site/record.css">
</head>
<body class="record">
<a class="skip" href="#doc">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="mark" href="{B or './'}" aria-label="{e(name)}, home">{mark}<span>{e(name)}</span></a>
    <nav aria-label="Sections"><ul>
      <li><a href="#d-identity">Layers</a></li><li><a href="#d-numbers">Numbers</a></li><li><a href="#d-history">Experience</a></li><li><a class="nav-contact" href="#d-post">Contact</a></li>
    </ul></nav>
  </div>
</header>
<main class="doc wrap" id="doc" tabindex="-1">
{document(d, P, S, key, B)}
</main>
</body>
</html>
"""


def coverage(d, P, S, text):
    """Every fact in profile.json has a place a visitor reaches within two taps (Places, then the place), every counted
    thing matches its figure, and everything the city shows is also in the document. Returns (facts checked, errors)."""
    err, n = [], 0
    doc = text[text.index('<main class="doc'):text.index("</main>")]
    indoc = lambda s: html.escape(str(s), quote=True) in doc
    tap1 = {"district:" + l["id"] for l in d["layers"]} | {"civic:" + c["id"] for c in P["civic"]} | {"civic:open"}   # what Places lists
    # the six districts: each statement, scene and every piece of work has a building in its district, shown in the district's panel
    for lay in d["layers"]:
        lid = lay["id"]
        if "district:" + lid not in tap1: err.append(f"district {lid} not in Places")
        if len(P["items"][lid]) != len(lay["work"]): err.append(f"{lid}: {len(lay['work'])} statements but {len(P['items'][lid])} buildings")
        for t in [lay["statement"], lay["scene"], *[w["text"] for w in lay["work"]]]:
            n += 1
            if not indoc(t): err.append(f"not in the document: {t[:50]}")
        for i in range(len(lay["work"])):
            sm = S["show"].get(f"{lid}:{i}")
            if not sm: err.append(f"{lid}:{i} has no Show me"); continue
            for k in ("result", "limits"):
                if not sm.get(k): err.append(f"{lid}:{i} Show me lacks {k}")
                elif not indoc(sm[k]): err.append(f"{lid}:{i} {k} not in the document")
            if sm.get("problem") and not indoc(sm["problem"]): err.append(f"{lid}:{i} problem not in the document")
            for x in sm["evidence"]:
                if x["url"] not in doc: err.append(f"{lid}:{i} evidence link not in the document")
    # the civic places, by what each one shows
    shows = {c["id"]: c["shows"] for c in P["civic"]}
    need = {"leadership": d["leadership"], "timeline": d["timeline"], "education": [d["subject"]["education"]], "contact": [d["subject"]["contact"]], "location": [d["subject"]["location"]]}
    for key, things in need.items():
        if not any(key in v for v in shows.values()): err.append(f"no civic place shows {key}")
        for t in things:
            n += 1
            for v in (t.values() if isinstance(t, dict) else [t]):
                v = v.get("text", v) if isinstance(v, dict) else v
                if isinstance(v, str) and v not in ("P20", "P23", "P25", "P26") and not v.startswith("E-") and not indoc(v): err.append(f"{key}: not in the document: {v[:50]}")
    for i, o in enumerate(d["poam"]):
        n += 1
        if not any(x["poam"] == i for x in P["open"]): err.append(f"open item {o['id']} has no scaffold")
        if not indoc(o["item"]): err.append(f"open item {o['id']} not in the document")
    # every figure is drawn exactly as many times as it says (30+ is drawn as 30), and is reachable within two taps
    counts = {x["count"]["stat"]: (x["count"]["n"], x.get("id") or x["label"]) for x in P["civic"] + [y for v in P["items"].values() for y in v] if x.get("count")}
    for i, st in enumerate(d["subject"]["stats"]):
        n += 1
        if i not in counts: err.append(f"figure {st['figure']} has no counted place"); continue
        want = int(st["figure"].rstrip("+"))
        if counts[i][0] != want: err.append(f"figure {st['figure']} drawn {counts[i][0]} times")
        if f'data-stat="{i}"' not in doc: err.append(f"figure {st['figure']} not in the document")
    # every source is cited somewhere a visitor can see, with its label
    used = {w["src"] for l in d["layers"] for w in l["work"]} | {l["scene_src"] for l in d["layers"]} | {x["src"] for x in d["leadership"] + d["poam"]}
    for sid, s in d["sources"].items():
        n += 1
        if sid not in used: err.append(f"source {sid} is cited by nothing")
        if not indoc(s["label"]): err.append(f"source {sid} not in the document")
    # the numbers and tests
    for x in S["numbers"] + S["tests"]:
        n += 1
        if (x.get("link") or x.get("url")) not in doc: err.append(f"number not in the document: {x.get('what') or x.get('src')}")
    return n, err
