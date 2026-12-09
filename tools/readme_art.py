"""Generate the profile README and its outcomes artwork from profile.json and src/home.json, with fonts embedded so
GitHub renders them as designed. The header image is a PNG drawn by tools/render_readme_header.py.

    python tools/readme_art.py   # writes README.md and assets/ledger.svg

Statements that cite an unreleased repository are left out of the README, so no reader meets a private or missing repo.
"""
import base64
import json
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from build import SITE, seal  # noqa: E402  (same monogram and address as the site)

INK, RULE, PAPER, MUTED, GREEN, EDGE = "#050b18", "#1d3558", "#e9eef4", "#8597ad", "#3ddc97", "#16294a"

# Outcome figures exactly as reported in professional practice; the source key resolves to its period.
LEDGER = [
    ("35%", "more documented control coverage", "P25"),
    ("25%", "less high-risk misconfiguration", "P25"),
    ("20%", "faster incident response, team result", "P25"),
    ("99.9%", "Azure data availability, backup and DR", "P23"),
    ("40%", "less team manual effort, Terraform + PS", "P20"),
    ("30+", "microservices run by a six-engineer team", "P20"),
]


def font_face(family, file, style="normal"):
    data = base64.b64encode((ROOT / "assets/fonts" / file).read_bytes()).decode()
    return (f"@font-face{{font-family:'{family}';font-style:{style};"
            f"src:url(data:font/woff2;base64,{data}) format('woff2')}}")


FONTS = "".join([
    font_face("SVR Display", "inter-tight-latin-wght-normal.woff2"),
    font_face("SVR Mono", "ibm-plex-mono-400-normal.woff2"),
])
STYLE = (f"<style>{FONTS}.disp{{font-family:'SVR Display','Arial Narrow',sans-serif;letter-spacing:-.02em}}"
         f".mono{{font-family:'SVR Mono',Consolas,monospace;letter-spacing:.06em}}</style>")


def ledger(d):
    cells = []
    for i, (fig, what, src) in enumerate(LEDGER):
        x, y = 60 + (i % 3) * 360, 96 + (i // 3) * 150
        cells.append(
            f'<text x="{x}" y="{y + 44}" class="disp" font-weight="700" font-size="56" fill="{GREEN}">{escape(fig)}</text>'
            f'<text x="{x}" y="{y + 76}" class="disp" font-weight="500" font-size="17" fill="{PAPER}">{escape(what)}</text>'
            f'<text x="{x}" y="{y + 102}" class="mono" font-size="11" fill="{MUTED}">{escape(d["sources"][src]["label"].upper())}</text>')
    grid = (f'<line x1="60" y1="236" x2="1140" y2="236" stroke="{RULE}"/>'
            f'<line x1="400" y1="96" x2="400" y2="376" stroke="{RULE}"/>'
            f'<line x1="760" y1="96" x2="760" y2="376" stroke="{RULE}"/>')
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="430" viewBox="0 0 1200 430" role="img" aria-label="Outcome figures as reported in professional practice">
{STYLE}
<rect x=".5" y=".5" width="1199" height="429" rx="18" fill="{INK}" stroke="{EDGE}"/>
<text x="60" y="56" class="mono" font-size="13" fill="{GREEN}">OUTCOMES</text>
<text x="1140" y="56" text-anchor="end" class="mono" font-size="11" fill="{MUTED}">AS REPORTED IN PROFESSIONAL PRACTICE · NOT LIVE TELEMETRY</text>
{grid}{''.join(cells)}
</svg>
"""


def cite(src_id, sources):
    s = sources[src_id]
    if s["kind"] == "repo" and s.get("released", True):
        return f"[`{s['label']}`]({s['url']})"
    if s["kind"] == "repo":
        return f"`{s['label']}` *(release pending)*"
    return f"*{s['label']}*"


def readme(d):
    who, src = d["subject"], d["sources"]
    home = json.loads((ROOT / "src/home.json").read_text(encoding="utf-8"))
    host = SITE.split("//")[1]
    public = lambda sid: src[sid].get("released", True)
    roles = " · ".join(f"[{v['label']}]({SITE}{v['path']}/)" for v in d["focus"].values())
    out = [
        '<p align="center"><img src="./assets/readme/header.png" width="100%" alt="Cloud Security Engineer. Build it. Automate it. Prove it\'s secure." /></p>',
        "",
        # one opening line: the summary's facts with the counted figures from subject.stats folded in
        "Five-plus years across AWS and Azure, plus Microsoft 365, from operating 30+ microservices and 500+ managed devices "
        "to securing regulated research data and governing cloud risk. I design the boundary, automate it, and keep the evidence that it held.",
        "",
        f"**Portfolio:** [{host}]({SITE}): selected work with measured results, capabilities and experience.  ",
        f"**Interactive lab:** [try to breach it]({SITE}{home['lab_link']['href']}), or [play the attacker]({SITE}breach/) against a zero-trust lab replayed from recorded evidence.  ",
        f"**Field notes:** [The Boundary]({SITE}journal/), articles and drawings from the labs.  ",
        f"<sub>The interactive city, read by focus: {roles}</sub>",
        "",
        "## Measured results",
        "",
        "| Project | Result | What was measured |",
        "|---|---|---|",
    ]
    for c in home["cases"]:
        url = c["links"][0][1]
        out.append(f"| [{c['name']}]({url}) | **{c['figure']}** | {c['figure_label']} |")
    out += ["", "<sub>Copied from each repository's README Results section, where the date and machine of each run are stated.</sub>", ""]
    for i, lay in enumerate(d["layers"], 1):
        out += [f"<details{' open' if i == 1 else ''}>",
                f"<summary><code>{i:02d} · {lay['title'].upper()}</code> <b>{lay['question']}</b> <i>{lay['statement']}</i></summary>", "",
                "`" + "` · `".join(lay["tools"]) + "`", ""]
        out += [f"- {m['text']}  \n  ↳ {cite(m['src'], src)}" for m in lay["work"] if public(m["src"])]
        out += ["", "</details>", ""]
    out += ['<p align="center"><img src="./assets/ledger.svg" width="100%" alt="Outcome figures as reported in professional practice" /></p>', "",
            "<sub>Outcome figures as reported in professional practice, not live telemetry. Where a figure was a team result, the statement says so.</sub>", "",
            "## Experience", "", "| Period | Role | Scope |", "|---|---|---|"]
    out += [f"| {t['from']} – {t['to']} | **{t['title']}** | {t['scope']} |" for t in d["timeline"]]
    out += ["", "## Leadership", ""] + [f"- {x['text']}" for x in d["leadership"]]
    open_items = [x for x in d["poam"] if public(x["src"])]
    if open_items:
        out += ["", "**Open items**, stated plainly.", "", "| ID | Item | Where |", "|---|---|---|"]
        out += [f"| `{x['id']}` | {x['item']} | {cite(x['src'], src)} |" for x in open_items]
    edu = who["education"]
    out += ["", "## Education", "", f"**{edu['name']}**: {edu['detail']}", "",
            f"**Certification:** {home['certification']}", "",
            "## Contact", "", f"[{home['linkedin_label']}]({who['contact']['linkedin']}) · {who['location']}", "",
            "---", "",
            f"<sub>{d['package']['note']} Generated from <code>profile.json</code> and <code>src/home.json</code>, the same sources as the site. "
            "Typefaces: Inter Tight and IBM Plex (SIL Open Font License), self-hosted. No trackers or third-party requests.</sub>", ""]
    return "\n".join(out)


def main():
    d = json.loads((ROOT / "profile.json").read_text(encoding="utf-8"))
    (ROOT / "assets/ledger.svg").write_text(ledger(d), encoding="utf-8", newline="\n")
    (ROOT / "README.md").write_text(readme(d), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
