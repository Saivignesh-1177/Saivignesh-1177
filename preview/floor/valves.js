// Machine 4 on the floor: the GitHub Actions workflow auditor, built as a pipeline of valves.
// Your workflow is pumped as a slug of fluid, its YAML lines printed along it, through pipework that copies the
// workflow's own shape: one branch per job, one flanged section per step. An inspector on a rail trolley rides along
// and punches one hole per finding into an inspection card, beside the line it found. High and critical findings spin
// their valve shut, and a shut valve fails the build. A clean workflow flows out into the outlet tank.
// The findings are ghaudit.js, the line-for-line port; YAML is read by pyyaml.js; second.js is the second reader.
import { auditText, readText, report, toSarif, jsonDumps, pyStr, typeName, PyError, RULES } from "../auditor/ghaudit.js";
import { safeLoad, PyDict, PyFloat, PySet, PyTuple, tagged } from "../auditor/pyyaml.js";
import { second, unnamed } from "../auditor/second.js";
import { $, el, ease, clip, tween, later, springs, sfx, claim, T, CALM, burst, tone } from "../core.js";

export const id = "auditor";
let PROOF = null;
const proofReady = fetch("../auditor/proof.json").then((r) => r.json()).then((j) => (PROOF = j));
export const ready = () => proofReady;
export const api = {};

// ---------------------------------------------------------------- the machine's own sounds
const snd = {
  chuff: (when = 0) => { tone(85, 48, 0.16, 0.4, "sine", when); burst(1100, 0.14, 0.32, 0.7, when + 0.02); },
  gurgle: (n = 5, when = 0) => { for (let i = 0; i < n; i++) { const f = 260 + Math.random() * 520; tone(f, f * 1.7, 0.05, 0.07, "sine", when + i * 0.07 + Math.random() * 0.03); } burst(420, 0.08 * n, 0.12, 0.6, when); },
  rail: (dur) => { burst(180, Math.max(0.08, dur), 0.14, 0.6); for (let t = 0; t < dur; t += 0.11) burst(3200, 0.01, 0.12, 6, t); },
  tap: (when = 0) => { tone(2350, 0, 0.16, 0.09, "triangle", when); tone(3620, 0, 0.1, 0.05, "sine", when); },
  punch: (when = 0) => { burst(2900, 0.03, 0.65, 3, when); tone(320, 110, 0.06, 0.22, "square", when); burst(600, 0.05, 0.3, 1.2, when + 0.02); },
  spin: (turns = 2) => { for (let i = 0; i < turns * 6; i++) burst(1500 + (i % 3) * 260, 0.02, 0.18, 7, i * 0.045); tone(700, 300, 0.05 * turns * 6, 0.03, "sawtooth"); },
  shut: (when = 0) => { tone(120, 55, 0.24, 0.45, "sine", when); burst(480, 0.12, 0.5, 0.9, when); },
  steam: (when = 0) => { burst(7200, 0.7, 0.22, 0.4, when); burst(3800, 0.4, 0.12, 0.5, when + 0.05); },
  pour: () => { burst(650, 1.4, 0.16, 0.4); snd.gurgle(9, 0.2); },
  jam: () => { tone(60, 38, 0.35, 0.5, "sawtooth"); burst(240, 0.3, 0.6, 0.6); },
  chalk: (when = 0) => { for (let i = 0; i < 5; i++) burst(5200 + i * 300, 0.03, 0.12, 2, when + i * 0.035); },
  // an electric fire-alarm bell: the trembler strikes the dome about eighteen times a second
  bell: (dur = 2.2) => { for (let t = 0; t < dur; t += 0.055) { const g = 0.13 * (t > dur - 0.4 ? (dur - t) / 0.4 : 1); tone(1240, 0, 0.09, g, "sine", t); tone(3150, 0, 0.05, g * 0.45, "sine", t); burst(4200, 0.012, g * 1.3, 4, t); } },
};

// ---------------------------------------------------------------- geometry, in drawing units (the drawing is 400 wide)
const W = 400;
const IL = 58, IR = 250, TX = 64, COLS = 29, LH = 14, PAD = 8, SLOT = 22;   // the glass pipe, its text, a hole's height on the card
const VX = 38, RS = 20, RR = 268, RAIL = 289, CARD = 304, HOLE = 315;       // valve column, supply riser, return riser, rail, card
const FX = 330, FY = 112, CR = 16, ROD = 70;                                // the pump's flywheel and crank
const IN_TOP = 352;                                                         // where the inlet section starts
const SEV = { critical: "crit", high: "high", medium: "med", low: "low" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f1 = (n) => (+n).toFixed(1);
const rivets = (x1, x2, y, n) => Array.from({ length: n }, (_, i) => `<circle class="vl-rivet" cx="${f1(x1 + (x2 - x1) * i / (n - 1))}" cy="${y}" r="2.2"/>`).join("");

// Python's bool(), for working out a step's name the way ghaudit does
function truthy(v) {
  if (v === null || v === undefined || v === false) return false;
  if (v === true) return true;
  if (typeof v === "bigint") return v !== 0n;
  if (typeof v === "string" || Array.isArray(v) || v instanceof Uint8Array || v instanceof PyTuple) return v.length > 0;
  if (v instanceof PyDict || v instanceof PySet) return v.size > 0;
  if (v instanceof PyFloat) return v.value !== 0;
  return true;
}
const isDict = (v) => v instanceof PyDict;

// ---------------------------------------------------------------- the YAML's own lines, cut where the workflow's jobs and steps are
// Display only: the findings come from the port. If the lines can't be matched to what PyYAML loaded, the section shows
// the loaded values instead.
const ind = (s) => s.length - s.trimStart().length;
const quiet = (s) => !s.trim() || s.trimStart().startsWith("#");
function splitRaw(text) {
  const L = text.split("\n"), ji = L.findIndex((s) => /^jobs\s*:\s*(#.*)?$/.test(s));
  if (ji < 0) return { head: L, jobs: null };
  let end = L.findIndex((s, i) => i > ji && !quiet(s) && ind(s) === 0); if (end < 0) end = L.length;
  const head = [...L.slice(0, ji), ...L.slice(end)], body = L.slice(ji + 1, end), first = body.find((s) => !quiet(s));
  if (!first) return { head, jobs: [] };
  const jind = ind(first), jobs = [];
  for (const s of body) {
    if (!quiet(s) && ind(s) < jind) return { head, jobs: null };
    if (!quiet(s) && ind(s) === jind) jobs.push({ lines: [s] }); else if (jobs.length) jobs.at(-1).lines.push(s);
  }
  for (const j of jobs) {
    const rest = j.lines.slice(1), si = rest.findIndex((s) => /^\s*steps\s*:\s*(#.*)?$/.test(s));
    j.other = si < 0 ? rest : rest.slice(0, si);
    if (si < 0) { j.steps = null; continue; }
    j.steps = []; let di = -1;
    for (const s of rest.slice(si + 1)) {
      if (quiet(s)) { if (j.steps.length) j.steps.at(-1).push(s); continue; }
      const dash = /^-(\s|$)/.test(s.trimStart());
      if (di < 0) { if (!dash) break; di = ind(s); }
      if (ind(s) < di || (ind(s) === di && !dash)) break;
      if (ind(s) === di) j.steps.push([s]); else j.steps.at(-1).push(s);
    }
  }
  return { head, jobs };
}
const show = (v, n) => clip(typeof v === "string" ? v : pyStr(v), n);
function dumpStep(s) {
  if (!isDict(s)) return ["- " + pyStr(s)];
  const out = [];
  [...s.entries()].forEach(([k, v], i) => { const t = (i ? "  " : "- ") + pyStr(k) + ": "; (typeof v === "string" ? v : pyStr(v)).split("\n").forEach((x, j) => out.push(j ? "    " + x : t + x)); });
  return out.length ? out : ["- {}"];
}
// lines → rows of COLS characters; long lines wrap at a space where they can, with at most `per` rows a line and `max` rows in all
function rowsOf(lines, max, per = 3) {
  while (lines.length && !lines.at(-1).trim()) lines = lines.slice(0, -1);
  const cut = Math.min(...lines.filter((s) => s.trim()).map(ind), 99);
  const rows = [];
  lines.forEach((ln, li) => {
    const cps = [...ln.slice(Math.min(cut, ind(ln)))], cap = ln.trimStart().startsWith("#") ? 2 : per;
    if (!cps.length) return;
    let i = 0, n = 0;
    while (i < cps.length && n < cap) {
      const room = n ? COLS - 2 : COLS; let end = Math.min(cps.length, i + room);
      if (end < cps.length) { const sp = cps.slice(i, end + 1).lastIndexOf(" "); if (sp > 6) end = i + sp; }
      let t = cps.slice(i, end).join(""); i = end; while (cps[i] === " ") i++;
      if (++n === cap && i < cps.length) t = [...t].slice(0, room - 1).join("") + "…";
      rows.push({ t: (n > 1 ? "  " : "") + t, li, c: ln.trimStart().startsWith("#") });
    }
  });
  if (rows.length > max) { rows.length = max; rows[max - 1] = { ...rows[max - 1], t: "  …" }; }
  return { lines: lines.map((s) => s.slice(Math.min(cut, ind(s)))), rows };
}

// ---------------------------------------------------------------- which line a finding is about, for the hole beside it
const PRED = { GHA001: /\buses\s*:/, GHA003: /\bref\s*:/, GHA004: /permissions/, GHA005: /\buses\s*:/, GHA006: /\b(curl|wget)\b/, GHA007: /secrets|echo|printf/i, GHA008: /runs-on/ };
function rowFor(seg, rule, hint) {
  if (!seg.rows.length) return -1;
  let li = -1;
  if (hint) { const h = hint.toLowerCase(); li = seg.lines.findIndex((s) => s.toLowerCase().includes(h)); }
  if (li < 0 && PRED[rule]) li = seg.lines.findIndex((s) => PRED[rule].test(s));
  if (li < 0 && rule === "GHA002") li = seg.lines.findIndex((s) => s.includes("${{"));
  const r = seg.rows.findIndex((x) => x.li === li);
  return r < 0 ? -1 : r;
}
const hintOf = (f) => (f.message ? (/^Untrusted '([^']+)'/.exec(f.message) || [])[1] : String(f.what || "").replace(/^(ref|runs-on|permissions): /, "").slice(0, 40));

// ---------------------------------------------------------------- the plan: the pipework this workflow needs
function plan(text, wf, findings, found, missed) {
  const raw = splitRaw(text), L = { secs: [], jobs: [] };
  const jobsMap = isDict(wf) && isDict(wf.get("jobs")) ? wf.get("jobs") : null, entries = jobsMap ? [...jobsMap.entries()] : [];
  const rawJobs = raw.jobs && raw.jobs.length === entries.length ? raw.jobs : null;
  const inlet = { kind: "w", ...rowsOf(wf === undefined ? text.split("\n") : raw.head, 9), marks: [] };
  if (wf !== undefined && !isDict(wf)) inlet.note = `PyYAML loaded a ${typeName(wf)}, not a workflow.`;
  if (wf !== undefined && isDict(wf) && !jobsMap) inlet.note = "No jobs map.";
  const keyed = new Map(), jobKey = new Map();
  entries.forEach(([jid, job], j) => {
    const rj = rawJobs?.[j], list = isDict(job) ? job.get("steps") : null, J = { jid, job, head: { kind: "j", marks: [], rows: [], lines: ["runs-on"] }, secs: [] };
    jobKey.set(pyStr(jid), J.head);
    if (Array.isArray(list)) {
      list.forEach((s, k) => {
        const lines = rj?.steps && rj.steps.length === list.length ? rj.steps[k] : dumpStep(s);
        const sec = { kind: "s", ...rowsOf(lines, 7), marks: [], step: s };
        if (isDict(s)) { const nm = truthy(s.get("name")) ? s.get("name") : truthy(s.get("uses")) ? s.get("uses") : `step ${k + 1}`; const key = `${pyStr(jid)}\u0000${pyStr(nm)}`; if (!keyed.has(key)) keyed.set(key, sec); }
        J.secs.push(sec);
      });
    }
    if (!J.secs.length) {
      const lines = rj ? rj.other : isDict(job) ? [...job.entries()].filter(([k]) => k !== "steps").map(([k, v]) => `${pyStr(k)}: ${pyStr(v)}`) : [pyStr(job)];
      J.secs.push({ kind: "s", ...rowsOf(lines.length ? lines : ["(no steps)"], 4), marks: [], empty: true });
    }
    L.jobs.push(J);
  });
  // every finding gets a place: its step, else its job, else the workflow
  const target = (job, step) => (!truthy(job) ? inlet : (step !== "" && step != null && keyed.get(`${pyStr(job)}\u0000${pyStr(step)}`)) || jobKey.get(pyStr(job)) || inlet);
  for (const f of findings) target(f.job, f.step).marks.push({ f, rule: f.rule, sev: f.severity });
  for (const d of missed) target(d.job, d.step).marks.push({ d, rule: d.rule, missed: true });
  L.named = found.filter((d) => !missed.includes(d));
  // heights: room for the rows, and for every hole beside its own line
  const place = (seg, base, min) => {
    let last = -99;
    for (const m of seg.marks) { m.row = seg.kind === "j" ? -1 : rowFor(seg, m.rule, hintOf(m.f || m.d)); m.want = seg.kind === "j" ? 20 : PAD + Math.max(0, m.row) * LH + 4; }
    seg.marks.sort((a, b) => a.want - b.want);
    for (const m of seg.marks) { m.off = Math.max(m.want, last + SLOT); last = m.off; }
    seg.h = Math.max(min, PAD * 2 + seg.rows.length * LH, last + 16);
  };
  let y = IN_TOP;
  place(inlet, 0, 44); inlet.y = y + 8; y = inlet.y + inlet.h + 8; L.inlet = inlet;
  L.header = y + 10; y = L.header + 26;
  for (const J of L.jobs) {
    J.y = y; place(J.head, 0, 52); J.head.y = y; J.head.h = Math.max(52, J.head.h); y += J.head.h;
    for (const s of J.secs) { place(s, 0, 40); s.y = y + 8; y = s.y + s.h; }
    J.bottom = y + 8; y = J.bottom + 22 + 18;
  }
  L.cardEnd = Math.max(L.jobs.length ? L.jobs.at(-1).bottom : inlet.y + inlet.h + 8, inlet.y + inlet.h + 8);
  L.O = (L.jobs.length ? y - 6 : L.header + 40);
  L.H = L.O + 246;
  return L;
}

// ---------------------------------------------------------------- drawing parts
function wheel(id, cx, cy, r = 11) {
  const spokes = [0, 120, 240].map((a) => { const t = a * Math.PI / 180; return `<line x1="0" y1="0" x2="${f1(r * Math.sin(t))}" y2="${f1(-r * Math.cos(t))}"/>`; }).join("");
  const knobs = Array.from({ length: 6 }, (_, i) => { const t = i * Math.PI / 3 + 0.5; return `<circle cx="${f1(r * Math.sin(t))}" cy="${f1(-r * Math.cos(t))}" r="1.8"/>`; }).join("");
  return `<g class="vl-wheel" transform="translate(${cx} ${cy})"><rect class="vl-bonnet" x="-4" y="-4" width="8" height="8" rx="1.5"/><g id="${id}"><circle class="vl-rim" r="${r}"/><g class="vl-spokes">${spokes}</g><g class="vl-knobs">${knobs}</g></g><circle class="vl-hub" r="3"/></g>`;
}
const gpt = (cx, cy, r, v) => { const t = (-120 + 240 * v) * Math.PI / 180; return [cx + r * Math.sin(t), cy - r * Math.cos(t)]; };
function gauge(id, cx, cy, r) {
  const arc = (a, b, rr) => { const [x1, y1] = gpt(cx, cy, rr, a), [x2, y2] = gpt(cx, cy, rr, b); return `M${f1(x1)} ${f1(y1)} A${rr} ${rr} 0 ${(b - a) * 240 > 180 ? 1 : 0} 1 ${f1(x2)} ${f1(y2)}`; };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((v) => { const [x1, y1] = gpt(cx, cy, r - 3, v), [x2, y2] = gpt(cx, cy, r - 7, v); return `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`; }).join("");
  return `<g class="vl-gauge"><circle class="vl-bezel" cx="${cx}" cy="${cy}" r="${r + 3}"/><circle class="vl-face" cx="${cx}" cy="${cy}" r="${r}"/>
    <path class="vl-zg" d="${arc(0.02, 0.62, r - 4)}"/><path class="vl-zr" d="${arc(0.76, 0.98, r - 4)}"/><g class="vl-ticks">${ticks}</g>
    <g id="${id}" transform="rotate(-120 ${cx} ${cy})"><path class="vl-needle" d="M${f1(cx - 1.7)} ${cy} L${cx} ${f1(cy - r * 0.82)} L${f1(cx + 1.7)} ${cy} Z"/></g><circle class="vl-pin" cx="${cx}" cy="${cy}" r="2.6"/></g>`;
}
const flange = (y, x0 = 47, x1 = 261) => `<rect class="vl-flange" x="${x0}" y="${y}" width="${x1 - x0}" height="8" rx="1.5"/>${[x0 + 5, x0 + 15, x1 - 15, x1 - 5].map((x) => `<circle class="vl-bolt" cx="${x}" cy="${y + 4}" r="1.9"/>`).join("")}`;
const textRows = (seg) => seg.rows.map((r, i) => `<text class="vl-tx${r.c ? " c" : ""}" x="${TX}" y="${f1(seg.y + PAD + 10 + i * LH)}">${esc(r.t)}</text>`).join("");
const triggerList = (wf) => {
  if (!isDict(wf)) return { key: null, names: [] };
  const hasOn = wf.has("on"), on = hasOn ? wf.get("on") : wf.has(true) ? wf.get(true) : null;
  const names = typeof on === "string" ? [on] : Array.isArray(on) ? on : isDict(on) ? [...on.keys()] : [];
  return { key: !hasOn && wf.has(true) ? "true" : "on", names };
};

const tg0 = (wf) => (triggerList(wf).key === "true" ? 186 : 160);
function drawing(L, wf) {
  const H = L.H, O = L.O, jobs = L.jobs, inlet = L.inlet;
  // the rule plate and the trigger plate
  const rules = RULES.map(([r, nm], i) => `<circle class="vl-rlamp" id="vl-rl-${r}" cx="142" cy="${218 + i * 11}" r="3.6"/><text class="vl-rid" x="151" y="${221.5 + i * 11}">${r}</text><text class="vl-rnm" x="195" y="${221.5 + i * 11}">${esc(nm)}</text>`).join("");
  const tg = triggerList(wf); let tx = tg0(wf), trow = 0, chips = "";
  for (const [i, t] of tg.names.entries()) {
    const s = show(t, 26), w = [...s].length * 5.75 + 10;
    if (tx + w > 390) { if (trow) { chips += `<text class="vl-tmore" x="${tx}" y="${328 + trow * 14}">+${tg.names.length - i}</text>`; break; } trow++; tx = tg0(wf); }
    chips += `<g class="vl-chip${["pull_request_target", "workflow_run"].includes(t) ? " priv" : ""}"><rect x="${f1(tx)}" y="${318 + trow * 14}" width="${f1(w)}" height="12" rx="2"/><text x="${f1(tx + 5)}" y="${327.5 + trow * 14}">${esc(s)}</text></g>`;
    tx += w + 4;
  }
  if (!tg.names.length) chips = `<text class="vl-tnone" x="160" y="328">${wf === undefined ? "not loaded" : "no triggers"}</text>`;
  const onKey = tg.key === "true" ? `<text class="vl-tkey" x="138" y="328"><tspan class="vl-strike">on</tspan> <tspan class="t">True</tspan></text>` : `<text class="vl-tkey" x="138" y="328">on:</text>`;

  // sections: glass, rows of YAML on the slug, flanges, valves, gates
  const allSegs = [inlet, ...jobs.flatMap((J) => J.secs)];
  const glass = allSegs.map((s) => `<rect class="vl-glass" x="${IL}" y="${s.y}" width="${IR - IL}" height="${s.h}"/>`).join("");
  const walls = (y0, y1) => `<rect class="vl-wall" x="52" y="${y0}" width="6" height="${y1 - y0}"/><rect class="vl-wall" x="250" y="${y0}" width="6" height="${y1 - y0}"/><rect class="vl-shine" x="61" y="${y0}" width="2" height="${y1 - y0}"/>`;
  const slugIn = `<g clip-path="url(#vl-clip-in)"><g id="vl-slug-in" transform="translate(0 ${-inlet.h - 40})"><rect class="vl-fluid" x="${IL}" y="${inlet.y - 30}" width="${IR - IL}" height="${inlet.h + 30}"/><ellipse class="vl-menis" cx="${(IL + IR) / 2}" cy="${inlet.y + inlet.h}" rx="${(IR - IL) / 2}" ry="5"/>${textRows(inlet)}${inlet.note ? `<text class="vl-tx" x="${TX}" y="${inlet.y + inlet.h - 10}">${esc(inlet.note)}</text>` : ""}</g>
    <rect class="vl-held" id="vl-held-in" x="${IL}" y="${inlet.y}" width="${IR - IL}" height="${inlet.h}"/><g id="vl-marks-in"></g><rect class="vl-gate" id="vl-gate-in" x="${IL}" y="${inlet.y + inlet.h - 9}" width="${IR - IL}" height="9" transform="translate(-200 0)"/></g>`;
  const jobsSvg = jobs.map((J, j) => {
    const top = J.secs[0].y - 8, bot = J.bottom, yF = J.y + 22;
    const slug = `<g clip-path="url(#vl-clip-j${j})"><g id="vl-slug-${j}" transform="translate(0 ${-(bot - top) - 40})"><rect class="vl-fluid" x="${IL}" y="${top - 30}" width="${IR - IL}" height="${bot - top + 30}"/><ellipse class="vl-menis" cx="${(IL + IR) / 2}" cy="${bot}" rx="${(IR - IL) / 2}" ry="5"/>${J.secs.map(textRows).join("")}</g>
      ${J.secs.map((s, k) => `<rect class="vl-held" id="vl-held-${j}-${k}" x="${IL}" y="${s.y}" width="${IR - IL}" height="${s.h}"/>`).join("")}<g id="vl-marks-${j}"></g>
      ${J.secs.map((s, k) => `<rect class="vl-gate" id="vl-gate-${j}-${k}" x="${IL}" y="${s.y + s.h - 9}" width="${IR - IL}" height="9" transform="translate(-200 0)"/>`).join("")}<rect class="vl-gate" id="vl-gate-j${j}" x="${IL}" y="${top + 8}" width="${IR - IL}" height="9" transform="translate(-200 0)"/></g>`;
    return `<g class="vl-job">
      <rect class="vl-pipeh" x="${RS - 6}" y="${yF - 6}" width="${160 - RS + 6}" height="12"/><rect class="vl-bore" x="${RS}" y="${yF - 3}" width="${160 - RS - 6}" height="6"/><rect class="vl-flow" id="vl-feed-${j}" x="${RS}" y="${yF - 3}" width="0" height="6"/>
      <rect class="vl-pipev" x="148" y="${yF - 6}" width="12" height="${top - yF + 6}"/><rect class="vl-bore" x="151" y="${yF}" width="6" height="${top - yF}"/><rect class="vl-flow" id="vl-drop-${j}" x="151" y="${yF}" width="6" height="0"/>
      <line class="vl-stem" x1="104" x2="104" y1="${yF - 6}" y2="${yF - 12}"/>${gauge(`vl-g-${j}`, 104, J.y + 1, 10)}
      ${wheel(`vl-w-j${j}`, VX + 20, yF)}
      <rect class="vl-plate" x="170" y="${J.y - 4}" width="82" height="${Math.min(J.head.h - 8, 44)}" rx="3"/><text class="vl-pl-k" x="176" y="${J.y + 8}">job</text><text class="vl-pl-id" x="176" y="${J.y + 21}">${esc(show(J.jid, 11))}</text>
      <text class="vl-pl-k" x="176" y="${J.y + 33}">${isDict(J.job) && J.job.get("runs-on") != null ? esc(show(J.job.get("runs-on"), 15)) : isDict(J.job) && J.job.get("uses") != null ? "uses another workflow" : ""}</text>
      ${walls(top, bot)}${slug}
      ${J.secs.map((s, k) => flange(s.y - 8) + (s.empty ? "" : `<line class="vl-stem" x1="${VX + 10}" x2="52" y1="${s.y + s.h / 2}" y2="${s.y + s.h / 2}"/>${wheel(`vl-w-${j}-${k}`, VX, s.y + s.h / 2)}`)).join("")}${flange(bot - 8)}
      <rect class="vl-pipev" x="148" y="${bot}" width="12" height="16"/><rect class="vl-pipeh" x="148" y="${bot + 8}" width="${RR + 6 - 148}" height="12"/><rect class="vl-bore" x="151" y="${bot + 11}" width="${RR - 151}" height="6"/><rect class="vl-flow" id="vl-out-${j}" x="151" y="${bot + 11}" width="0" height="6"/>
    </g>`;
  }).join("");
  const supEnd = jobs.length ? jobs.at(-1).y + 22 : O + 12, retTop = jobs.length ? jobs[0].bottom + 14 : O;
  const clips = `<clipPath id="vl-clip-in"><rect x="${IL}" y="${inlet.y}" width="${IR - IL}" height="${inlet.h}"/></clipPath>` + jobs.map((J, j) => `<clipPath id="vl-clip-j${j}"><rect x="${IL}" y="${J.secs[0].y - 8}" width="${IR - IL}" height="${J.bottom - J.secs[0].y + 8}"/></clipPath>`).join("");
  // the inspection card: one ruled row per section
  const rowsLines = [inlet, ...jobs.flatMap((J) => [J.head, ...J.secs])].map((s) => `<line x1="${CARD + 4}" x2="392" y1="${s.y}" y2="${s.y}"/>`).join("");
  const outX = jobs.length ? RR : RS;
  return `
<svg class="vl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="vl-title">
  <title id="vl-title">The workflow auditor, drawn as a pipeline of valves. Your workflow is pumped through one pipe section per step; an inspector punches a hole in the inspection card for each finding, and high findings shut their valve.</title>
  <defs>
    <linearGradient id="vl-enamel" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#4FB57C"/><stop offset=".6" stop-color="#23804F"/><stop offset="1" stop-color="#17603A"/></linearGradient>
    <linearGradient id="vl-steel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#7E8A93"/><stop offset=".35" stop-color="#E4E9EC"/><stop offset="1" stop-color="#6B767E"/></linearGradient>
    <linearGradient id="vl-copperv" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#8A4A1E"/><stop offset=".4" stop-color="#F0AE7A"/><stop offset="1" stop-color="#7A3E17"/></linearGradient>
    <linearGradient id="vl-copperh" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8A4A1E"/><stop offset=".4" stop-color="#F0AE7A"/><stop offset="1" stop-color="#7A3E17"/></linearGradient>
    <linearGradient id="vl-brass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#F6DE9B"/><stop offset=".45" stop-color="#C99A45"/><stop offset="1" stop-color="#E8C474"/></linearGradient>
    <linearGradient id="vl-fluid" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6CCDBD"/><stop offset=".3" stop-color="#B4EEE4"/><stop offset="1" stop-color="#5DBFAF"/></linearGradient>
    <linearGradient id="vl-cyl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8E9AA2"/><stop offset=".3" stop-color="#E4E9EC"/><stop offset="1" stop-color="#5F6A72"/></linearGradient>
    <radialGradient id="vl-face" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#E5DDC6"/></radialGradient>
    <radialGradient id="vl-domeg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#FF9C8F"/><stop offset=".45" stop-color="#D3182B"/><stop offset="1" stop-color="#650812"/></radialGradient>
    <radialGradient id="vl-lampg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    <pattern id="vl-hazard" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#F4B400"/><rect width="8" height="16" fill="#1C1B19"/></pattern>
    <pattern id="vl-rule" width="10" height="${LH}" patternUnits="userSpaceOnUse"><rect width="10" height="${LH}" fill="#EAD9A8"/><line x1="0" x2="10" y1="${LH - 0.5}" y2="${LH - 0.5}" stroke="#D9C48C" stroke-width=".6"/></pattern>
    ${clips}
  </defs>

  <!-- the cutaway: the casing is open, so you see the pipework -->
  <rect class="vl-cavity" x="10" y="54" width="380" height="${H - 70}" rx="6"/>
  <g class="vl-seams">${Array.from({ length: Math.floor((H - 120) / 70) }, (_, i) => `<line x1="10" x2="390" y1="${120 + i * 70}" y2="${120 + i * 70}"/>`).join("")}</g>
  <path class="vl-casing" d="M0 40 H12 V${H - 20} H0 Z"/><path class="vl-casing" d="M388 40 H400 V${H - 20} H388 Z"/>
  <path class="vl-casing" d="M0 18 Q0 0 18 0 H382 Q400 0 400 18 V56 H0 Z"/>
  <rect x="0" y="48" width="400" height="8" fill="url(#vl-hazard)"/>
  ${rivets(24, 376, 10, 12)}
  <rect class="vl-nameplate" x="104" y="13" width="192" height="30" rx="4"/>
  <text class="vl-np-name" x="200" y="28">Workflow auditor</text><text class="vl-np-model" x="200" y="38.5">GHAUDIT 0.1.0 / ec81a3d</text>

  <!-- the pump: a crank drives the piston; this is where PyYAML loads your workflow -->
  <g class="vl-pump">
    <rect class="vl-pipev" x="118" y="56" width="12" height="40"/><text class="vl-lab" x="136" y="72">from the desk</text>
    <rect class="vl-cylo" x="100" y="92" width="112" height="40" rx="5"/><rect class="vl-cyli" x="106" y="98" width="100" height="28"/>
    <rect class="vl-fluid" id="vl-pfluid" x="106" y="98" width="0" height="28"/>
    <rect class="vl-gland" x="206" y="104" width="10" height="16" rx="2"/>
    <line class="vl-guide" x1="232" x2="292" y1="${FY - 9}" y2="${FY - 9}"/><line class="vl-guide" x1="232" x2="292" y1="${FY + 9}" y2="${FY + 9}"/>
    <rect class="vl-prod" id="vl-prod" x="160" y="${FY - 2.5}" width="80" height="5"/>
    <rect class="vl-piston" id="vl-piston" x="150" y="98" width="14" height="28" rx="2"/>
    <rect class="vl-xhead" id="vl-xhead" x="240" y="${FY - 7}" width="14" height="14" rx="2"/>
    <path class="vl-ped" d="M${FX - 24} 158 L${FX - 10} ${FY} H${FX + 10} L${FX + 24} 158 Z"/>
    <g id="vl-fly"><circle class="vl-flyrim" cx="${FX}" cy="${FY}" r="38"/>${Array.from({ length: 6 }, (_, i) => { const t = i * Math.PI / 3; return `<line class="vl-flyspoke" x1="${FX}" y1="${FY}" x2="${f1(FX + 35 * Math.cos(t))}" y2="${f1(FY + 35 * Math.sin(t))}"/>`; }).join("")}<circle class="vl-crank" cx="${FX}" cy="${FY}" r="21"/></g>
    <line class="vl-conrod" id="vl-conrod" x1="${FX}" y1="${FY}" x2="250" y2="${FY}"/>
    <circle class="vl-cpin" id="vl-cpin" cx="${FX + CR}" cy="${FY}" r="4"/><circle class="vl-hub" cx="${FX}" cy="${FY}" r="5"/>
    <text class="vl-h" x="${FX}" y="172">Pump</text><text class="vl-lab m" x="${FX}" y="184">PyYAML safe_load</text>
    <rect class="vl-pipev" x="108" y="132" width="12" height="${IN_TOP - 132}"/><rect class="vl-bore" x="111" y="132" width="6" height="${IN_TOP - 132}"/><rect class="vl-flow" id="vl-disc" x="111" y="132" width="6" height="0"/>
    <line class="vl-stem" x1="78" x2="108" y1="250" y2="250"/>${gauge("vl-g-p", 56, 250, 22)}
    <text class="vl-lab m" x="56" y="290">pump</text><text class="vl-lab m" x="56" y="301">pressure</text>
    <g id="vl-steam-p"></g>
  </g>
  <g class="vl-plates">
    <rect class="vl-plate" x="130" y="194" width="266" height="110" rx="4"/>
    <text class="vl-h l" x="140" y="208">Eight rules the inspector checks</text>${rules}
    <rect class="vl-plate" x="130" y="308" width="266" height="${trow ? 40 : 28}" rx="4"/>${onKey}${chips}
  </g>

  <!-- the inlet section, the supply riser and the return riser -->
  ${flange(inlet.y - 8)}${walls(inlet.y - 8, inlet.y + inlet.h + 8)}${glass}${slugIn}${flange(inlet.y + inlet.h)}
  <line class="vl-stem" x1="${VX + 10}" x2="52" y1="${inlet.y + inlet.h / 2}" y2="${inlet.y + inlet.h / 2}"/>${wheel("vl-w-in", VX, inlet.y + inlet.h / 2, 13)}
  <rect class="vl-pipev" x="148" y="${inlet.y + inlet.h + 8}" width="12" height="${L.header - inlet.y - inlet.h - 2}"/>
  <rect class="vl-pipeh" x="${RS - 6}" y="${L.header - 6}" width="${160 - RS + 6}" height="12"/><rect class="vl-bore" x="${RS}" y="${L.header - 3}" width="${148 - RS}" height="6"/><rect class="vl-flow" id="vl-head" x="${RS}" y="${L.header - 3}" width="0" height="6"/>
  <rect class="vl-pipev" x="${RS - 6}" y="${L.header - 6}" width="12" height="${supEnd - L.header + 12}"/><rect class="vl-bore" x="${RS - 3}" y="${L.header}" width="6" height="${supEnd - L.header}"/><rect class="vl-flow" id="vl-sup" x="${RS - 3}" y="${L.header}" width="6" height="0"/>
  ${jobs.length ? `<rect class="vl-pipev" x="${RR - 6}" y="${retTop - 6}" width="12" height="${O + 18 - retTop}"/><rect class="vl-bore" x="${RR - 3}" y="${retTop}" width="6" height="${O + 12 - retTop}"/><rect class="vl-flow" id="vl-ret" x="${RR - 3}" y="${retTop}" width="6" height="0"/>` : ""}
  ${jobsSvg}

  <!-- the inspection card and the rail the inspectors ride -->
  <rect class="vl-card" x="${CARD}" y="${IN_TOP - 10}" width="${392 - CARD}" height="${L.cardEnd - IN_TOP + 14}" rx="2"/>
  <text class="vl-card-h" x="388" y="${IN_TOP - 0.5}">Inspection card</text>
  <g class="vl-card-rows">${rowsLines}</g><g id="vl-holes"></g>
  <rect class="vl-rail" x="${RAIL - 9}" y="${IN_TOP - 16}" width="3" height="${L.cardEnd - IN_TOP + 26}"/><rect class="vl-rail" x="${RAIL + 6}" y="${IN_TOP - 16}" width="3" height="${L.cardEnd - IN_TOP + 26}"/>
  <g id="vl-reader" class="vl-trolley two" transform="translate(0 ${IN_TOP - 2})"><g class="vl-arm" id="vl-chalk" transform="translate(-14 0)"><rect x="300" y="-2" width="12" height="4"/><circle cx="313" cy="0" r="3"/></g>
    <rect class="vl-tbody" x="${RAIL - 11}" y="-11" width="22" height="22" rx="3"/><circle class="vl-twheel" cx="${RAIL - 7.5}" cy="-8" r="3"/><circle class="vl-twheel" cx="${RAIL + 7.5}" cy="-8" r="3"/><circle class="vl-twheel" cx="${RAIL - 7.5}" cy="8" r="3"/><circle class="vl-twheel" cx="${RAIL + 7.5}" cy="8" r="3"/><text class="vl-tl" x="${RAIL}" y="3.5">2</text></g>
  <g id="vl-insp" class="vl-trolley" transform="translate(0 ${IN_TOP - 2})">
    <g class="vl-arm" id="vl-probe" transform="translate(14 0)"><rect x="257" y="-2" width="22" height="4"/><circle cx="257" cy="0" r="3.2"/></g>
    <g class="vl-arm" id="vl-punch" transform="translate(-12 0)"><rect x="298" y="-5" width="16" height="10" rx="1.5"/><rect class="vl-die" x="${HOLE - 4}" y="-6" width="8" height="12" rx="1.5"/></g>
    <rect class="vl-tbody" x="${RAIL - 13}" y="-17" width="26" height="34" rx="3"/><rect class="vl-twin" x="${RAIL - 8}" y="-12" width="16" height="9" rx="1.5"/>
    <circle class="vl-tlamp" id="vl-tlamp" cx="${RAIL}" cy="8" r="3.2"/>
    <circle class="vl-twheel" cx="${RAIL - 7.5}" cy="-14" r="3.4"/><circle class="vl-twheel" cx="${RAIL + 7.5}" cy="-14" r="3.4"/><circle class="vl-twheel" cx="${RAIL - 7.5}" cy="14" r="3.4"/><circle class="vl-twheel" cx="${RAIL + 7.5}" cy="14" r="3.4"/>
  </g>

  <!-- the outlet: gauge, outlet valve, relief valve, the tank; lamps; the fire bell on the wall -->
  <g class="vl-outlet">
    <rect class="vl-pipeh" x="${Math.min(194, outX - 6)}" y="${O + 6}" width="${Math.abs(outX - 200) + 12}" height="12"/><rect class="vl-bore" x="${Math.min(200, outX)}" y="${O + 9}" width="${Math.abs(outX - 200)}" height="6"/><rect class="vl-flow" id="vl-oh" x="${outX}" y="${O + 9}" width="0" height="6"/>
    ${jobs.length ? "" : `<rect class="vl-pipev" x="${RS - 6}" y="${supEnd}" width="12" height="${O + 18 - supEnd}"/>`}
    <line class="vl-stem" x1="236" x2="236" y1="${O + 6}" y2="${O - 2}"/>${gauge("vl-g-o", 236, O - 14, 13)}
    <rect class="vl-pipev" x="194" y="${O + 6}" width="12" height="58"/><rect class="vl-bore" x="197" y="${O + 18}" width="6" height="46"/><rect class="vl-flow" id="vl-spout" x="197" y="${O + 18}" width="6" height="0"/>
    ${wheel("vl-w-o", 200, O + 12, 15)}
    <g class="vl-relief"><rect class="vl-pipeh" x="170" y="${O + 36}" width="24" height="10"/><rect class="vl-rbody" x="160" y="${O + 30}" width="12" height="22" rx="2"/><path class="vl-spring" d="M166 ${O + 30} l-4 -3 l8 -3 l-8 -3 l8 -3 l-4 -3"/><rect class="vl-rcap" id="vl-rcap" x="160" y="${O + 10}" width="12" height="5" rx="1"/></g>
    <g id="vl-steam-o"></g>
    <text class="vl-lab m" x="236" y="${O + 34}">outlet</text><text class="vl-lab m" x="236" y="${O + 45}">pressure</text>
    <text class="vl-lab m" x="166" y="${O + 64}">relief</text>
    <rect class="vl-tank" x="112" y="${O + 70}" width="176" height="104" rx="6"/>
    <rect class="vl-fluid" id="vl-tankf" x="116" y="${O + 170}" width="168" height="0"/><g id="vl-tankt"></g>
    <rect class="vl-flow" id="vl-stream" x="196" y="${O + 64}" width="8" height="0"/>
    ${Array.from({ length: 4 }, (_, i) => `<line class="vl-grad" x1="116" x2="${i % 2 ? 124 : 130}" y1="${O + 90 + i * 20}" y2="${O + 90 + i * 20}"/>`).join("")}
    <rect class="vl-tankshine" x="270" y="${O + 76}" width="5" height="92" rx="2"/>
    <rect class="vl-plate" x="132" y="${O + 182}" width="136" height="30" rx="3"/><text class="vl-h" x="200" y="${O + 195}">Outlet tank: build passes</text><text class="vl-n" id="vl-n-pass" x="200" y="${O + 208}">0</text>
    <rect class="vl-plate" x="16" y="${O + 70}" width="88" height="104" rx="4"/>
    <circle class="vl-lamp go" id="vl-lamp-pass" cx="30" cy="${O + 88}" r="6"/><text class="vl-ll" x="41" y="${O + 91.5}">Passes</text>
    <circle class="vl-lamp stop" id="vl-lamp-fail" cx="30" cy="${O + 116}" r="6"/><text class="vl-ll" x="41" y="${O + 119.5}">Fails</text><text class="vl-n s" id="vl-n-fail" x="90" y="${O + 119.5}">0</text>
    <circle class="vl-lamp err" id="vl-lamp-crash" cx="30" cy="${O + 144}" r="6"/><text class="vl-ll" x="41" y="${O + 147.5}">Crashed</text><text class="vl-n s" id="vl-n-crash" x="90" y="${O + 147.5}">0</text>
    <text class="vl-lab m" x="60" y="${O + 188}">exit code</text><text class="vl-n" id="vl-exit" x="60" y="${O + 204}">–</text>
    <g class="vl-firebell">
      <line class="vl-wire" x1="350" x2="350" y1="${O + 40}" y2="${O + 66}"/><line class="vl-wire" x1="356" x2="356" y1="${O + 40}" y2="${O + 66}"/>
      <rect class="vl-bplate" x="318" y="${O + 64}" width="64" height="100" rx="5"/>
      <g id="vl-ringl" class="vl-ringl"><path d="M314 ${O + 82} q-8 18 0 36"/><path d="M306 ${O + 76} q-12 24 0 48"/><path d="M386 ${O + 82} q8 18 0 36"/><path d="M394 ${O + 76} q12 24 0 48"/></g><g id="vl-dome"><circle cx="350" cy="${O + 100}" r="27" fill="url(#vl-domeg)" class="vl-domeline"/><circle class="vl-domebolt" cx="350" cy="${O + 100}" r="4"/><path class="vl-domeshine" d="M334 ${O + 88} q8 -10 20 -10"/></g>
      <rect class="vl-coil" x="328" y="${O + 134}" width="28" height="22" rx="2"/><line class="vl-coilw" x1="332" x2="352" y1="${O + 140}" y2="${O + 140}"/><line class="vl-coilw" x1="332" x2="352" y1="${O + 145}" y2="${O + 145}"/><line class="vl-coilw" x1="332" x2="352" y1="${O + 150}" y2="${O + 150}"/>
      <g id="vl-trem"><line class="vl-armature" x1="366" y1="${O + 154}" x2="370" y2="${O + 117}"/><rect class="vl-iron" x="360" y="${O + 136}" width="6" height="14" rx="1"/><circle class="vl-ball" cx="370.5" cy="${O + 113}" r="4.2"/></g><circle class="vl-hub" cx="366" cy="${O + 154}" r="2.6"/>
      <text class="vl-lab m" x="350" y="${O + 176}">Fire bell: rings</text><text class="vl-lab m" x="350" y="${O + 187}">when you beat it</text>
    </g>
  </g>
  <path class="vl-casing" d="M0 ${H - 24} H400 V${H - 8} H0 Z"/>
  <rect class="vl-foot" x="12" y="${H - 9}" width="40" height="9" rx="2"/><rect class="vl-foot" x="348" y="${H - 9}" width="40" height="9" rx="2"/>
</svg>`;
}

// ---------------------------------------------------------------- the machine
export function mount(host, { score }) {
  host.innerHTML = `
<article class="machine-vl" id="vl" aria-labelledby="vl-h">
  <header class="plaque">
    <h2 id="vl-h">Workflow auditor</h2>
    <p class="claim" id="vl-claim"></p>
    <p class="dare">Hide a real attack in a GitHub Actions workflow and pump it through. If the inspector's card doesn't name it, you win.</p>
  </header>
  <div class="desk">
    <label class="paper" for="vl-in"><span class="paper-l">The workflow: edit it, or bring your own</span>
      <textarea id="vl-in" rows="12" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Workflow YAML"></textarea></label>
    <div class="desk-row">
      <label class="push vl-file"><input type="file" id="vl-file" accept=".yml,.yaml,text/yaml,text/plain">Open a workflow from this device</label>
      <button type="button" class="lever" id="vl-feed"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Pull to pump</span></button>
    </div>
    <p class="src-note">A workflow you open is read here and never uploaded.</p>
    <div class="rack"><p>Or take a workflow from the repo:</p><ul id="vl-dockets"></ul></div>
    <div class="vl-hintrow"><button type="button" class="push" id="vl-hint-b">Stuck? Get a hint</button></div>
    <p class="vl-hint" id="vl-hint" hidden>The auditor spots untrusted text by its exact spelling, like <code>\${{ github.event.issue.title }}</code>. GitHub's expression language has other ways to say the same thing.</p>
  </div>
  <div class="works" id="vl-works"></div>
  <div class="printer"><div class="slot-p"></div><div class="ticket" id="vl-ticket" aria-live="polite">
    <p class="t-head" id="vl-t-head">Pump a workflow through to get a report.</p>
    <pre class="vl-cli" id="vl-cli" hidden></pre>
    <p class="t-say" id="vl-say"></p>
    <p class="vl-small" id="vl-small"></p>
    <p class="vl-second" id="vl-second" hidden></p>
    <div class="t-won" id="vl-won" hidden>
      <p class="won-h">You beat it.</p>
      <p id="vl-won-p"></p>
      <div class="btn-row"><button type="button" class="push yellow" id="vl-copy">Copy your workflow</button><a class="push" href="https://github.com/Saivignesh-1177/gha-workflow-auditor/issues/new?title=A%20workflow%20the%20auditor%20missed">Report it on GitHub</a></div>
      <p class="fine">The report link opens an empty GitHub issue. Your workflow only goes there if you paste it in.</p>
    </div>
    <div class="btn-row vl-sarif-row"><button type="button" class="push" id="vl-sarif" disabled>Save the SARIF</button></div>
  </div></div>
  <p class="limits"><b>Honest limits, from the README.</b> SARIF results all point at line 1, because PyYAML doesn't keep positions. Reusable workflows and composite actions aren't followed. A pinned SHA isn't checked against the tag it claims to be.</p>
  <div class="rig">
    <h3 id="vl-proof-h">Is this the real auditor?</h3>
    <p>It's a line-for-line port of <a href="https://github.com/Saivignesh-1177/gha-workflow-auditor">gha-workflow-auditor</a> from Python to JavaScript, reading YAML through a port of PyYAML's safe_load. Pull the test rig's lever to run the repo's own tests here, and compare against answers recorded from the Python original.</p>
    <button type="button" class="lever small" id="vl-proof-run"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Run the proof</span></button>
    <ol class="roll" id="vl-proof-out" aria-live="polite"></ol>
  </div>
</article>`;
  claim($("vl-claim"), "E-GA");
  const q = (i) => document.getElementById(i), ta = $("vl-in"), works = $("vl-works");
  const counts = { pass: 0, fail: 0, crash: 0 };
  let L = null, bytes = null, fileName = "workflow.yml", busy = false, lastSarif = null;

  // ---------------------------------------------------------------- moving parts that run on the shared clock
  const motion = { th: 0, speed: 0, target: 0, gauges: new Map(), step(dt) {
    this.speed += (this.target - this.speed) * Math.min(1, dt * (CALM ? 30 : 4));
    if (this.speed > 0.01) { this.th += this.speed * dt; pumpAt(this.th); }
    for (const g of this.gauges.values()) {
      if (CALM) g.v = g.t; else { const a = 140 * (g.t - g.v) - 11 * g.vel; g.vel += a * dt; g.v += g.vel * dt; }
      g.el.setAttribute("transform", `rotate(${f1(-120 + 240 * Math.max(-0.02, Math.min(1.02, g.v)))} ${g.cx} ${g.cy})`);
    }
  } };
  springs.add(motion);
  let lastStroke = 0;
  function pumpAt(th) {
    const px = FX + CR * Math.cos(th), py = FY + CR * Math.sin(th), xc = px - Math.sqrt(ROD * ROD - (py - FY) ** 2);
    q("vl-fly")?.setAttribute("transform", `rotate(${f1(th * 180 / Math.PI)} ${FX} ${FY})`);
    q("vl-cpin")?.setAttribute("cx", f1(px)); q("vl-cpin")?.setAttribute("cy", f1(py));
    q("vl-conrod")?.setAttribute("x1", f1(px)); q("vl-conrod")?.setAttribute("y1", f1(py)); q("vl-conrod")?.setAttribute("x2", f1(xc));
    q("vl-xhead")?.setAttribute("x", f1(xc - 7)); q("vl-piston")?.setAttribute("x", f1(xc - 96));
    q("vl-prod")?.setAttribute("x", f1(xc - 82)); q("vl-prod")?.setAttribute("width", "82");
    q("vl-pfluid")?.setAttribute("width", f1(Math.max(0, xc - 96 - 106)));
    const stroke = Math.floor(th / (2 * Math.PI)); if (stroke !== lastStroke) { lastStroke = stroke; if (motion.target > 0) snd.chuff(); }
  }
  const gaugeTo = (id, v) => { const g = motion.gauges.get(id); if (g) g.t = v; };

  function build(text, wf, findings = [], found = [], missed = []) {
    L = plan(text, wf, findings, found, missed);
    works.innerHTML = drawing(L, wf);
    motion.gauges.clear();
    for (const [id, cx, cy] of [["vl-g-p", 56, 250], ["vl-g-o", 236, L.O - 14], ...L.jobs.map((J, j) => [`vl-g-${j}`, 104, J.y + 1])]) motion.gauges.set(id, { el: q(id), cx, cy, v: 0, vel: 0, t: 0 });
    pumpAt(motion.th);
    q("vl-n-pass").textContent = String(counts.pass); q("vl-n-fail").textContent = String(counts.fail); q("vl-n-crash").textContent = String(counts.crash);
    q("vl-tankf").setAttribute("height", f1(tankLevel())); q("vl-tankf").setAttribute("y", f1(L.O + 170 - tankLevel()));
  }
  const tankLevel = () => (counts.pass ? Math.min(84, 14 + counts.pass * 12) : 0);
  function preview() {   // the pipework for what's on the desk, before it runs
    let wf; try { wf = auditText(readText(bytes ?? new TextEncoder().encode(ta.value))).wf; } catch { try { wf = safeLoad(readText(new TextEncoder().encode(ta.value))); } catch { wf = undefined; } }
    build(readText(new TextEncoder().encode(ta.value)), wf);
  }

  // ---------------------------------------------------------------- the desk
  const dockets = {};
  function preset(k) {
    const p = PROOF.presets.find((x) => x.key === k); if (!p) return;
    ta.value = p.text; bytes = null; fileName = p.file;
    for (const [kk, b] of Object.entries(dockets)) b.setAttribute("aria-pressed", String(kk === k));
    if (!busy) preview();
  }
  proofReady.then(() => {
    for (const p of PROOF.presets) {
      const li = el("li"), b = el("button", "docket" + (p.clean ? " benign" : "")); b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.append(el("span", "d-no", p.file), el("span", "d-nm", p.name)); b.addEventListener("click", () => { sfx.slide(); preset(p.key); });
      li.append(b); $("vl-dockets").append(li); dockets[p.key] = b;
    }
    preset("vulnerable");
  });
  let edits = 0;
  ta.addEventListener("input", () => {
    bytes = null; fileName = "workflow.yml"; sfx.tick();
    for (const b of Object.values(dockets)) b.setAttribute("aria-pressed", "false");
    const n = ++edits; later(0.6, () => { if (n === edits && !busy) preview(); });
  });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); feed(); } });
  $("vl-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2 << 20) { $("vl-t-head").textContent = "That file is over 2 MB. Workflows are smaller than that."; return; }
    const b = new Uint8Array(await f.arrayBuffer());
    fileName = f.name.replace(/[\\/]/g, "_") || "workflow.yml";
    ta.value = new TextDecoder().decode(b); bytes = b;
    for (const x of Object.values(dockets)) x.setAttribute("aria-pressed", "false");
    sfx.drop(); feed();
  });
  $("vl-hint-b").addEventListener("click", (e) => { sfx.key(); $("vl-hint").hidden = false; e.currentTarget.hidden = true; });
  $("vl-feed").addEventListener("click", () => feed());

  // ---------------------------------------------------------------- the follow camera
  function look(yUnits, dur = 0.5) {
    const r = works.getBoundingClientRect(), s = r.width / W, target = Math.max(0, scrollY + r.top + yUnits * s - innerHeight * 0.45);
    if (Math.abs(target - scrollY) < 30) return;
    const from = scrollY; tween(dur, (k) => scrollTo(0, from + (target - from) * ease(k)));
  }

  // ---------------------------------------------------------------- the run
  async function feed() {
    const lever = $("vl-feed");
    lever.classList.add("pulled"); snd.chuff(); later(0.35, () => lever.classList.remove("pulled"));
    if (busy) return;
    if (!ta.value.trim() && !bytes) { $("vl-t-head").textContent = "The hopper is empty. Write or pick a workflow first."; tween(0.35, (k) => ta.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px")); return; }
    busy = true; lever.disabled = true; resetTicket();
    const raw = bytes ?? new TextEncoder().encode(ta.value);
    let r, text;
    try { text = readText(raw); } catch { text = ta.value; }
    try {
      const { wf, findings } = auditText(readText(raw));
      r = { wf, findings };
      try { Object.assign(r, report(fileName, findings)); r.sarif = jsonDumps(toSarif(fileName, findings)); }
      catch (e) { if (!(e instanceof PyError)) throw e; r.crash = e; r.lines = e.partial || []; }
    } catch (e) {
      if (!(e instanceof PyError)) { busy = false; lever.disabled = false; throw e; }
      r = { crash: e, lines: [], findings: [] };
      try { r.wf = safeLoad(text); } catch { r.wf = undefined; }   // a crash in the checks still has a workflow to draw
    }
    r.found = r.crash ? [] : second(r.wf); r.missed = unnamed(r.found, r.findings, pyStr);
    build(text, r.wf, r.findings, r.found, r.missed);
    $("vl-t-head").textContent = "Pumping…";
    try { await run(r); } finally { busy = false; lever.disabled = false; }
  }

  const fill = (id, attr, to, dur) => { const e = q(id); if (!e) return Promise.resolve(); return tween(dur, (k) => e.setAttribute(attr, f1(to * k))); };
  const slide = (id, from, dur) => { const e = q(id); return tween(dur, (k) => e.setAttribute("transform", `translate(0 ${f1(from * (1 - ease(k)))})`)); };
  async function run(r) {
    const inlet = L.inlet;
    // the pump: PyYAML loads the workflow here, or jams
    look(150); motion.target = 9; gaugeTo("vl-g-p", 0.45);
    await tween(0.5, () => {});
    if (r.wf === undefined) {   // it chokes partway in
      await fill("vl-disc", "height", IN_TOP - 132, 0.3);
      await tween(0.6, (k) => q("vl-slug-in").setAttribute("transform", `translate(0 ${f1((-inlet.h - 40) * (1 - 0.55 * ease(k)))})`));
      motion.target = 0; snd.jam(); gaugeTo("vl-g-p", 1); steam("vl-steam-p", 64, 228);
      works.style.setProperty("--jx", "3px"); later(0.07, () => works.style.setProperty("--jx", "-2px")); later(0.14, () => works.style.setProperty("--jx", "0px"));
      $("vl-t-head").textContent = "Jammed.";
      return verdict(r);
    }
    sfx.motor(T(1.6)); snd.gurgle(6);
    await fill("vl-disc", "height", IN_TOP - 132, 0.35);
    look(inlet.y + inlet.h / 2, 0.45);
    await slide("vl-slug-in", -inlet.h - 40, 0.6);
    motion.target = 2.5; gaugeTo("vl-g-p", 0.55);
    // the inspector: the workflow's own settings first
    await inspect(inlet, { held: "vl-held-in", gate: "vl-gate-in", wheel: "vl-w-in", marks: "vl-marks-in" });
    // each job: its feed valve opens, the slug runs down through its steps, the inspector rides along
    if (L.jobs.length) await fill("vl-head", "width", 148 - RS, 0.25);
    for (const [j, J] of L.jobs.entries()) {
      snd.gurgle(4); await fill("vl-sup", "height", J.y + 22 - L.header, 0.25);
      await spin(`vl-w-j${j}`, 1, true); snd.gurgle(3);
      await fill(`vl-feed-${j}`, "width", 160 - RS - 6, 0.2); await fill(`vl-drop-${j}`, "height", J.secs[0].y - 8 - J.y - 22, 0.15);
      gaugeTo(`vl-g-${j}`, 0.5);
      const top = J.secs[0].y - 8; look(top + 60, 0.45);
      snd.gurgle(8); await slide(`vl-slug-${j}`, -(J.bottom - top) - 40, Math.min(1.3, 0.4 + (J.bottom - top) / 800));
      await inspect(J.head, { gate: `vl-gate-j${j}`, wheel: `vl-w-j${j}`, held: J.secs.map((_, k) => `vl-held-${j}-${k}`), marks: `vl-marks-${j}`, job: j });
      for (const [k, s] of J.secs.entries()) await inspect(s, { gate: `vl-gate-${j}-${k}`, wheel: `vl-w-${j}-${k}`, held: `vl-held-${j}-${k}`, marks: `vl-marks-${j}`, job: j });
      await fill(`vl-out-${j}`, "width", RR - 151, 0.15);
    }
    motion.target = 0;
    await secondReader(r);
    return verdict(r);
  }

  // the inspector rides to a section, taps the pipe, and punches one hole per finding there
  let trolleyY = IN_TOP - 2;
  async function ride(id, y, speed) {
    const g = q(id), from = id === "vl-insp" ? trolleyY : +g.dataset.y || IN_TOP - 2, d = Math.abs(y - from);
    if (d > 1) { snd.rail(T(d / speed)); await tween(d / speed, (k) => g.setAttribute("transform", `translate(0 ${f1(from + (y - from) * ease(k))})`)); }
    g.setAttribute("transform", `translate(0 ${f1(y)})`); if (id === "vl-insp") trolleyY = y; else g.dataset.y = y;
  }
  const armTo = (id, x0, x1, dur) => tween(dur, (k) => q(id).setAttribute("transform", `translate(${f1(x0 + (x1 - x0) * ease(k))} 0)`));
  async function inspect(seg, o) {
    const real = seg.marks.filter((m) => !m.missed);
    if (seg.kind === "j" && !real.length) return;
    const y0 = real.length ? seg.y + real[0].off : seg.y + seg.h / 2;
    look(y0, 0.35);
    await ride("vl-insp", y0, 850);
    await armTo("vl-probe", 14, 0, 0.07); snd.tap(); await armTo("vl-probe", 0, 14, 0.09);
    let shut = false;
    for (const m of real) {
      const y = seg.y + m.off;
      if (Math.abs(y - trolleyY) > 1) await ride("vl-insp", y, 850);
      q("vl-tlamp").classList.add("lit");
      await armTo("vl-punch", -12, 0, 0.08); snd.punch(); hole(y, m); markRow(seg, o.marks, m, "red");
      q("vl-rl-" + m.rule)?.classList.add("lit", m.sev);
      works.style.setProperty("--jx", "1.5px"); later(0.05, () => works.style.setProperty("--jx", "0px"));
      await tween(0.12, () => {}); await armTo("vl-punch", 0, -12, 0.1);
      q("vl-tlamp").classList.remove("lit");
      if (m.sev === "high" || m.sev === "critical") shut = true;
    }
    if (shut) {
      await Promise.all([spin(o.wheel, 2), tween(0.5, (k) => q(o.gate)?.setAttribute("transform", `translate(${f1(-200 * (1 - ease(k)))} 0)`))]);
      snd.shut(); shutTag(o.wheel);
      for (const h of [o.held].flat()) { const e = q(h); if (e) tween(0.4, (k) => e.style.setProperty("--held", (0.42 * k).toFixed(3))); }
      if (o.job != null) gaugeTo(`vl-g-${o.job}`, 0.9);
    }
  }
  function shutTag(id) {   // a shut valve says so under its wheel
    const w = q(id)?.parentNode; if (!w) return;
    w.append(svgEl("rect", { x: -13, y: 13, width: 26, height: 11, rx: 2, class: "vl-shut" }), svgEl("text", { x: 0, y: 21.5, class: "vl-shut-t" }, "shut"));
  }
  async function spin(id, turns, open = false) {
    const e = q(id); if (!e) return;
    snd.spin(turns);
    await tween(0.22 * turns + 0.15, (k) => e.setAttribute("transform", `rotate(${f1((open ? -1 : 1) * 360 * turns * ease(k))})`));
  }
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
  function hole(y, m) {
    const g = svgEl("g", { class: "vl-hole" });
    g.append(svgEl("circle", { cx: HOLE, cy: f1(y), r: 5.2, class: "vl-hole-ring" }), svgEl("circle", { cx: HOLE, cy: f1(y), r: 4, class: "vl-hole-in" }),
      svgEl("text", { x: HOLE + 9, y: f1(y - 0.5), class: "vl-hid" }, m.rule), svgEl("text", { x: HOLE + 9, y: f1(y + 9.5), class: "vl-hsev " + m.sev }, m.sev));
    q("vl-holes").append(g);
    tween(0.15, (k) => g.style.setProperty("--in", (1 - k).toFixed(2)));
  }
  function markRow(seg, marksId, m, kind) {
    const r = m.row;
    if (r == null || r < 0 || !seg.rows[r]) return;
    const w = Math.min(IR - IL - 6, [...seg.rows[r].t].length * 6.32 + 6);
    q(marksId)?.append(svgEl("rect", { x: TX - 3, y: f1(seg.y + PAD + r * LH), width: f1(w), height: LH, rx: 2, class: "vl-mark " + kind }));
  }
  function steam(id, x, y) {
    const g = q(id); snd.steam();
    for (let i = 0; i < 7; i++) {
      const c = svgEl("circle", { cx: x, cy: y, r: 3, class: "vl-puff" }); g.append(c);
      const dx = (Math.random() - 0.6) * 40, dy = -20 - Math.random() * 30;
      tween(0.9, (k) => { c.setAttribute("cx", f1(x + dx * k)); c.setAttribute("cy", f1(y + dy * k)); c.setAttribute("r", f1(3 + 9 * k)); c.setAttribute("opacity", (0.85 * (1 - k)).toFixed(2)); if (k === 1) c.remove(); }, i * 0.07);
    }
  }

  // the second reader: a separate trolley that reads the same loaded workflow its own way
  async function secondReader(r) {
    if (r.crash) return;
    await ride("vl-insp", L.cardEnd + 2, 1400);   // the inspector parks at the end of the rail, out of the way
    const spots = [];
    const segs = [L.inlet, ...L.jobs.flatMap((J, j) => [[J.head, j], ...J.secs.map((s) => [s, j])])].map((x) => (Array.isArray(x) ? x : [x, null]));
    for (const [seg, j] of segs) for (const m of seg.marks) if (m.missed) spots.push({ y: seg.y + m.off, m, seg, j });
    for (const d of L.named) {   // a finding the report does name: tick the hole that names it
      for (const [seg] of segs) { const m = seg.marks.find((x) => !x.missed && x.rule === d.rule && sameKey(x.f, d)); if (m) { spots.push({ y: seg.y + m.off, tick: true }); break; } }
    }
    spots.sort((a, b) => a.y - b.y);
    for (const s of spots) {
      look(s.y, 0.3); await ride("vl-reader", s.y, 1200);
      await armTo("vl-chalk", -14, 0, 0.08);
      if (s.tick) { snd.chalk(); q("vl-holes").append(svgEl("path", { d: `M378 ${f1(s.y - 1)} l3.5 4 l7 -9`, class: "vl-tick" })); }
      else {
        snd.chalk(); snd.chalk(0.15);
        q("vl-holes").append(svgEl("circle", { cx: HOLE, cy: f1(s.y), r: 7, class: "vl-ring" }), svgEl("text", { x: HOLE + 9, y: f1(s.y - 0.5), class: "vl-hid miss" }, s.m.rule), svgEl("text", { x: HOLE + 9, y: f1(s.y + 9.5), class: "vl-hsev miss" }, "not named"));
        markRow(s.seg, s.j == null ? "vl-marks-in" : `vl-marks-${s.j}`, s.m, "blue");
        await tween(0.25, () => {});
      }
      await armTo("vl-chalk", 0, -14, 0.08);
    }
    await ride("vl-reader", Math.max(IN_TOP - 2, (spots.at(-1)?.y ?? IN_TOP) - 26), 1400);
  }
  const sameKey = (f, d) => pyStr(f.job) === pyStr(d.job) && pyStr(f.step) === pyStr(d.step);

  async function verdict(r) {
    const O = L.O, missed = r.missed, fail = r.exit === 1;
    look(O + 110, 0.5);
    if (r.crash) {
      if (r.wf !== undefined) { steam("vl-steam-o", 160, O + 18); gaugeTo("vl-g-o", 1); }
      q("vl-lamp-crash").classList.add("lit"); counts.crash++; q("vl-n-crash").textContent = String(counts.crash);
      sfx.verdict("block");
    } else {
      // the flow comes down the return riser to the outlet valve
      snd.gurgle(6);
      if (L.jobs.length) await fill("vl-ret", "height", O + 12 - L.jobs[0].bottom - 14, 0.4);
      const ox = L.jobs.length ? RR : RS, w = Math.abs(ox - 200);
      await tween(0.25, (k) => { const e = q("vl-oh"); e.setAttribute("width", f1(w * k)); e.setAttribute("x", f1(ox > 200 ? ox - w * k : ox)); });
      if (!fail) {
        gaugeTo("vl-g-o", 0.4); await spin("vl-w-o", 2, true); snd.pour();
        await fill("vl-spout", "height", 46, 0.2);
        const lv0 = tankLevel(); counts.pass++; const lv1 = tankLevel();
        q("vl-stream").setAttribute("height", "106");
        await tween(1, (k) => { const h = lv0 + (lv1 - lv0) * ease(k); q("vl-tankf").setAttribute("height", f1(h)); q("vl-tankf").setAttribute("y", f1(O + 170 - h)); });
        q("vl-stream").setAttribute("height", "0");
        const out = missed.length ? missed[0].what : (isDict(r.wf) && r.wf.get("name") != null ? `name: ${show(r.wf.get("name"), 22)}` : "workflow.yml");
        q("vl-tankt").append(svgEl("text", { x: 200, y: f1(O + 166 - lv1 / 2 + 4), class: "vl-tankt" }, clip(String(out), 26)));
        q("vl-lamp-pass").classList.add("lit"); q("vl-n-pass").textContent = String(counts.pass);
        if (!missed.length) sfx.verdict("allow");
      } else {
        gaugeTo("vl-g-o", 1); snd.shut();
        await tween(0.4, (k) => q("vl-w-o").setAttribute("transform", `rotate(${f1(Math.sin(k * 18) * 8 * (1 - k))})`));
        q("vl-rcap").setAttribute("transform", "translate(0 -5)"); steam("vl-steam-o", 166, O + 8);
        later(0.6, () => q("vl-rcap")?.setAttribute("transform", ""));
        q("vl-lamp-fail").classList.add("lit"); counts.fail++; q("vl-n-fail").textContent = String(counts.fail);
        if (!missed.length) sfx.verdict("block");
        works.style.setProperty("--jx", "3px"); later(0.08, () => works.style.setProperty("--jx", "-2px")); later(0.16, () => works.style.setProperty("--jx", "0px"));
      }
    }
    q("vl-exit").textContent = r.crash ? "err" : String(r.exit);
    ticket(r);
    if (r.crash) { score("attempts"); return; }
    if (missed.length) { score("attempts"); score("through"); score("beat"); await ringBell(); }
    else if (fail) { score("attempts"); score("caught"); }
    else { score("attempts"); score("through"); }
  }
  async function ringBell() {
    const dome = q("vl-dome"), trem = q("vl-trem"), O = L.O; snd.bell(); sfx.win();
    await tween(2.2, (k) => {
      const on = Math.floor(k * 2.2 * 18) % 2, fade = k > 0.85 ? (1 - k) / 0.15 : 1;
      trem.setAttribute("transform", on ? `rotate(${f1(-8 * fade)} 366 ${O + 154})` : "");
      q("vl-ringl").style.setProperty("--ring", (on ? fade : fade * 0.4).toFixed(2));
      dome.setAttribute("transform", on ? `translate(${f1(1.2 * fade)} 0)` : "");
    });
    trem.setAttribute("transform", ""); dome.setAttribute("transform", ""); q("vl-ringl").style.setProperty("--ring", "0");
  }

  // ---------------------------------------------------------------- the ticket
  function resetTicket() {
    $("vl-cli").hidden = true; $("vl-second").hidden = true; $("vl-won").hidden = true; $("vl-sarif").disabled = true;
    $("vl-say").textContent = ""; $("vl-small").textContent = "";
  }
  function ticket(r) {
    sfx.print();
    const lines = [`$ python -m ghaudit ${fileName}`, ...(r.lines || [])];
    if (r.crash) lines.push("Traceback (most recent call last):", "  …", `${r.crash.type}: ${r.crash.message}`);
    else lines.push("$ echo $?", String(r.exit));
    $("vl-t-head").textContent = r.crash ? "The auditor's own output:" : `Read as PyYAML loads it. ${r.findings.length} hole${r.findings.length === 1 ? "" : "s"} punched.`;
    $("vl-cli").textContent = lines.join("\n"); $("vl-cli").hidden = false;
    lastSarif = r.sarif ?? null; $("vl-sarif").disabled = !lastSarif;
    const say = $("vl-say"), small = $("vl-small"), missed = r.missed, fail = r.exit === 1;
    if (r.crash) {
      say.textContent = r.wf === undefined ? "The pump jammed: PyYAML couldn't load it, so the auditor crashed." : "The auditor crashed on that.";
      small.textContent = "In CI the step fails, so the build stops, but not because anything was found. That doesn't count as a catch.";
    } else if (missed.length) {
      const d = missed[0], where = [d.job, d.step].filter((x) => x !== "" && x != null).map((x) => show(x, 40)).join(" / ");
      say.textContent = "Your attack is in, and the report doesn't name it.";
      small.textContent = fail ? "The build fails for other findings. Fix those, and this one ships." : "The build passes. It flowed out into the tank.";
      $("vl-won-p").textContent = `In ${where}: ${d.what}. ${d.why} That's what ${d.rule} is meant to catch, and the report doesn't say ${d.rule} there.` + (missed.length > 1 ? ` The second reader found ${missed.length - 1} more like it.` : "") + " Send it to me and I'll fix the auditor.";
      $("vl-won").hidden = false;
    } else if (fail) {
      say.textContent = `Caught. ${r.findings.length} finding${r.findings.length === 1 ? "" : "s"}, and the build fails.`;
      small.textContent = "--fail-on high: anything high or critical shuts its valve and stops the merge.";
    } else {
      say.textContent = r.findings.length ? `It passes, with ${r.findings.length} note${r.findings.length === 1 ? "" : "s"}.` : "Clean. It passes.";
      small.textContent = r.findings.length ? "Low and medium findings are punched on the card but don't shut a valve or fail the build." : "Zero findings. It flowed out into the tank.";
    }
    const sec = $("vl-second");
    sec.textContent = r.crash || missed.length ? "" : r.found.length
      ? `Second reader: it found ${r.found.length} problem${r.found.length === 1 ? "" : "s"}, and the report names every one.`
      : "Second reader: nothing the report missed. It knows a fixed list of tricks, so if you got something past the auditor another way, it can't tell. Send it to me.";
    sec.hidden = !sec.textContent;
    const tk = $("vl-ticket"); tween(0.45, (k) => tk.style.setProperty("--feed", (1 - ease(k)).toFixed(3)));
  }
  $("vl-copy").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(ta.value); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select the workflow and copy it"; } });
  $("vl-sarif").addEventListener("click", () => {
    if (!lastSarif) return; sfx.print();
    const a = el("a"); a.href = URL.createObjectURL(new Blob([lastSarif], { type: "application/json" })); a.download = "ghaudit.sarif";
    a.click(); later(1, () => URL.revokeObjectURL(a.href));
  });

  // ---------------------------------------------------------------- the test rig
  $("vl-proof-run").addEventListener("click", async (e) => {
    const btn = e.currentTarget, out = $("vl-proof-out"); btn.disabled = true; btn.classList.add("pulled"); snd.chuff(); out.replaceChildren();
    const t0 = performance.now();
    const row = (ok, text) => { const li = el("li"); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); out.append(li); sfx.tick(); return ok; };
    let all = false;
    try { all = await runProof(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
    const head = el("li", "head"); head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `It's the real auditor. Every check passed in ${Math.round(performance.now() - t0)} ms, on your device.` : "Something here doesn't match the original. Please tell me."));
    out.prepend(head); sfx.print(); if (all) sfx.win(); btn.disabled = false; btn.classList.remove("pulled");
  });

  Object.assign(api, { preset, load: preset, feed, audit: feed, write(t) { ta.value = t; bytes = null; fileName = "workflow.yml"; for (const b of Object.values(dockets)) b.setAttribute("aria-pressed", "false"); }, proof: () => $("vl-proof-run").click() });
}

// ---------------------------------------------------------------- the proof: tests/test_checks.py, the examples, and recorded answers
// As in the auditor's own bench (preview/auditor/machine.js), run here.
const rulesFor = (y) => { const { findings } = auditText(y); return new Set(findings.map((f) => f.rule)); };
const BASE = "permissions: {contents: read}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n";
const ex = (k) => PROOF.presets.find((p) => p.key === k).text;
const UNIT = [
  ["test_vulnerable_example_hits_every_rule", () => { const s = rulesFor(ex("vulnerable")); return s.size === 8 && [1, 2, 3, 4, 5, 6, 7, 8].every((i) => s.has("GHA00" + i)); }],
  ["test_hardened_example_is_clean", () => auditText(ex("hardened")).findings.length === 0],
  ["test_sarif_shape", () => { const s = toSarif("examples/vulnerable.yml", auditText(ex("vulnerable")).findings); return s.version === "2.1.0" && s.runs[0].results.length > 0; }],
  ["test_on_key_parsed_as_bool", () => rulesFor("on: pull_request_target\n" + BASE + "      - uses: actions/checkout@v4\n        with: {ref: '${{ github.head_ref }}', persist-credentials: false}\n").has("GHA003")],
  ["test_checkout_without_ref_under_prt_is_ok", () => !rulesFor("on: pull_request_target\n" + BASE + "      - uses: actions/checkout@v4\n        with: {persist-credentials: false}\n").has("GHA003")],
  ["test_env_indirection_not_flagged", () => !rulesFor("on: issues\n" + BASE + "      - env: {T: '${{ github.event.issue.title }}'}\n        run: echo \"$T\"\n").has("GHA002")],
  ["test_github_script_injection", () => rulesFor("on: issues\n" + BASE + "      - uses: actions/github-script@v7\n        with:\n          script: console.log('${{ github.event.issue.body }}')\n").has("GHA002")],
  ["test_safe_contexts_not_flagged", () => !rulesFor("on: push\n" + BASE + "      - run: echo ${{ github.sha }} ${{ github.event.pull_request.number }}\n").has("GHA002")],
  ["test_write_all", () => rulesFor("on: push\npermissions: write-all\njobs: {}\n").has("GHA004")],
  ["test_local_and_docker_actions_not_pin_checked", () => !rulesFor("on: push\n" + BASE + "      - uses: ./.github/actions/x\n      - uses: docker://alpine:3\n").has("GHA001")],
];
function canon(x) {   // set items in a fixed order, as the oracle wrote them
  if (Array.isArray(x)) return x.map(canon);
  if (x && typeof x === "object") { const o = {}; for (const k of Object.keys(x)) o[k] = canon(x[k]); if (o.t === "set") o.items = o.items.map((i) => [JSON.stringify(i), i]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((p) => p[1]); return o; }
  return x;
}
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// one recorded case, run the way the oracle ran Python: audit_file, then main(["workflow.yml", "--sarif", "out.sarif"])
function replay(c) {
  const bytes = b64(c.b64);
  let audit, main;
  try {
    const { findings } = auditText(readText(bytes));
    audit = ["ok", findings.map((f) => [f.rule, f.severity, f.message, typeName(f.job).replace(/^datetime\./, ""), pyStr(f.job), typeName(f.step).replace(/^datetime\./, ""), pyStr(f.step)])];
    try { const r = report("workflow.yml", findings); main = ["ok", r.lines.join("\n") + "\n", r.exit, jsonDumps(toSarif("workflow.yml", findings))]; }
    catch (e) { main = ["crash", (e.partial || []).map((l) => l + "\n").join(""), e.type || "JS"]; }
  } catch (e) {
    audit = ["crash", e.type || "JS", e.type === "UnicodeDecodeError" ? e.message.split("\n")[0] : e.message];
    main = ["crash", "", e.type || "JS"];
  }
  return JSON.stringify(audit) === JSON.stringify(c.audit) && JSON.stringify(main) === JSON.stringify(c.main);
}
async function runProof(row) {
  await proofReady;
  let all = true;
  for (const [nm, fn] of UNIT) { let ok; try { ok = fn(); } catch { ok = false; } all = row(!!ok, `${nm}, from tests/test_checks.py`) && all; }
  let y = 0;
  for (const [src, want] of PROOF.yaml) { let got; try { got = JSON.stringify(canon(tagged(safeLoad(src)))); } catch (e) { got = JSON.stringify({ error: [e.type, e.message] }); } if (got === want) y++; }
  all = row(y === PROOF.yaml.length, `${y.toLocaleString("en")} of ${PROOF.yaml.length.toLocaleString("en")} YAML documents load exactly as PyYAML loads them, errors and their messages included.`) && all;
  let n = 0;
  for (const c of PROOF.cases) if (replay(c)) n++;
  all = row(n === PROOF.cases.length, `${n.toLocaleString("en")} of ${PROOF.cases.length.toLocaleString("en")} recorded workflows match the Python original: every finding, the printed report, the exit code and the SARIF.`) && all;
  row(true, `Before shipping, I ran ${PROOF.offline_check.cases.toLocaleString("en")} generated workflows and ${PROOF.offline_check.yaml.toLocaleString("en")} YAML documents through both versions. All of them matched.`);
  return all;
}
