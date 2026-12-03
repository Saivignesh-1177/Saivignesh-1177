// Machine 4: the workflow auditor. The findings are ghaudit.js, a line-for-line port of gha-workflow-auditor,
// reading YAML through pyyaml.js, a port of PyYAML's safe_load. second.js is the independent second reader.
import { auditText, readText, report, toSarif, jsonDumps, pyStr, typeName, PyError, RULES } from "./ghaudit.js";
import { safeLoad, PyDict, tagged } from "./pyyaml.js";
import { second, unnamed } from "./second.js";
import { $, el, ease, clip, tween, later, sfx, bump, claim, follow } from "../core.js";

export const id = "auditor", name = "Workflow auditor";
let PROOF = null;
const proofReady = fetch("auditor/proof.json").then((r) => r.json()).then((j) => (PROOF = j));
export const ready = () => proofReady;
export const api = {};

export function mount(host) {
  host.innerHTML = `
<article class="machine m-au" id="au" aria-labelledby="au-h">
  <i class="screw s1"></i><i class="screw s2"></i><i class="screw s3"></i><i class="screw s4"></i>
  <header class="nameplate">
    <h2 id="au-h">Workflow auditor</h2><span class="model">GHAUDIT / EC81A3D</span>
    <p class="claim" id="au-claim"></p>
    <p class="dare">Hide a real attack in a GitHub Actions workflow. If the report doesn't name it, you win.</p>
  </header>
  <div class="deck">
    <div class="col">
      <section class="panel" aria-labelledby="au-l1">
        <p class="label" id="au-l1"><span class="n">1</span> The workflow <em>edit it, or bring your own</em><i class="led on" id="au-led1"></i></p>
        <div class="presets" id="au-presets" role="group" aria-label="Workflows from the repo"></div>
        <div class="asm-wrap"><textarea id="au-yaml" rows="18" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Workflow YAML"></textarea></div>
        <div class="own">
          <label class="btn file-b"><input type="file" id="au-file" accept=".yml,.yaml,text/yaml,text/plain">Open a workflow from this device</label>
          <span class="own-note">It's read here and never uploaded.</span>
        </div>
        <div class="controls"><button class="key key-feed" id="au-go" type="button">Audit it</button><button class="btn hint-b" id="au-hint-b" type="button">Stuck? Get a hint</button></div>
        <p class="hint" id="au-hint" hidden>The auditor spots untrusted text by its exact spelling, like <code>\${{ github.event.issue.title }}</code>. GitHub's expression language has other ways to say the same thing.</p>
      </section>
    </div>
    <div class="col">
      <section class="panel" aria-labelledby="au-l2">
        <p class="label" id="au-l2"><span class="n">2</span> What it read <em>as PyYAML loads it, then the eight rules</em><i class="led" id="au-led2"></i></p>
        <div class="triggers" id="au-trig"></div>
        <ol class="pipe" id="au-pipe" aria-live="polite"></ol>
        <ul class="rules" id="au-rules"></ul>
      </section>
      <section class="panel" aria-labelledby="au-l3">
        <p class="label" id="au-l3"><span class="n">3</span> Verdict <em>python -m ghaudit workflow.yml</em><i class="led" id="au-led3"></i></p>
        <div class="lamps"><div class="lamp go" id="au-lamp-pass"><i></i>Build passes</div><div class="lamp stop" id="au-lamp-fail"><i></i>Build fails</div><div class="lamp err" id="au-lamp-crash"><i></i>Crashed</div></div>
        <p class="say" id="au-say" aria-live="polite">Audit a workflow.</p>
        <pre class="cli glass" id="au-cli" hidden></pre>
        <p class="second" id="au-second" hidden></p>
        <div class="won" id="au-won" hidden>
          <h3>You beat it.</h3>
          <p id="au-won-p"></p>
          <div class="row"><button type="button" class="btn hot" id="au-copy">Copy your workflow</button><a class="btn" href="https://github.com/Saivignesh-1177/gha-workflow-auditor/issues/new?title=A%20workflow%20the%20auditor%20missed">Report it on GitHub</a></div>
          <small>The report link opens an empty GitHub issue. Your workflow only goes there if you paste it in.</small>
        </div>
        <div class="controls"><button class="btn" id="au-sarif" type="button" disabled>Save the SARIF</button></div>
      </section>
    </div>
  </div>
  <p class="limits"><b>Honest limits, from the README.</b> SARIF results all point at line 1, because PyYAML doesn't keep positions. Reusable workflows and composite actions aren't followed. A pinned SHA isn't checked against the tag it claims to be.</p>
</article>`;
  claim($("au-claim"), "E-GA");
  const machine = $("au"), ta = $("au-yaml");
  const led = (n, s) => { const l = $("au-led" + n); l.classList.toggle("on", s === "on"); l.classList.toggle("busy", s === "busy"); };

  // ---------------------------------------------------------------- 1 · the workflow
  let bytes = null, fileName = "workflow.yml";   // a file from the device is read as bytes, the way Python reads it
  const chips = {};
  function preset(k) {
    const p = PROOF.presets.find((x) => x.key === k); if (!p) return;
    ta.value = p.text; bytes = null; fileName = p.file;
    for (const [kk, b] of Object.entries(chips)) b.setAttribute("aria-pressed", String(kk === k));
    led(1, "on");
  }
  proofReady.then(() => {
    for (const p of PROOF.presets) {
      const b = el("button", "chip" + (p.clean ? " benign" : "")); b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.append(el("i"), p.name); b.addEventListener("click", () => { sfx.slide(); preset(p.key); });
      $("au-presets").append(b); chips[p.key] = b;
    }
    preset("vulnerable");
  });
  ta.addEventListener("input", () => { bytes = null; fileName = "workflow.yml"; for (const b of Object.values(chips)) b.setAttribute("aria-pressed", "false"); sfx.tick(); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); audit(); } });
  $("au-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2 << 20) { $("au-say").textContent = "That file is over 2 MB. Workflows are smaller than that."; return; }
    const b = new Uint8Array(await f.arrayBuffer());
    fileName = f.name.replace(/[\\/]/g, "_") || "workflow.yml";
    ta.value = new TextDecoder().decode(b); bytes = b;
    for (const x of Object.values(chips)) x.setAttribute("aria-pressed", "false");
    sfx.drop(); audit();
  });
  $("au-hint-b").addEventListener("click", (e) => { sfx.key(); $("au-hint").hidden = false; e.currentTarget.hidden = true; });
  $("au-go").addEventListener("click", () => audit());

  // the eight rules, as lamps
  const lamps = {};
  for (const [r, nm] of RULES) { const li = el("li", "rule"); li.append(el("b", null, r), el("span", null, nm)); $("au-rules").append(li); lamps[r] = li; }

  // ---------------------------------------------------------------- 2 · what it read
  const show = (v, n = 60) => clip(typeof v === "string" ? v : pyStr(v), n);
  function drawTriggers(wf) {
    const box = $("au-trig"); box.replaceChildren();
    if (!(wf instanceof PyDict)) return;
    const hasOn = wf.has("on"), on = hasOn ? wf.get("on") : wf.has(true) ? wf.get(true) : null;
    const key = el("span", "tkey");
    if (!hasOn && wf.has(true)) { key.append(el("s", null, "on"), el("b", null, "True")); key.title = "YAML 1.1 reads the bare key on as the boolean True. The auditor looks there too."; }
    else key.append(el("b", null, "on"));
    box.append(key);
    const names = typeof on === "string" ? [on] : Array.isArray(on) ? on : on instanceof PyDict ? [...on.keys()] : [];
    if (!names.length) box.append(el("span", "tnone", "no triggers"));
    for (const t of names) box.append(el("span", "trig" + (["pull_request_target", "workflow_run"].includes(t) ? " priv" : ""), show(t, 30)));
  }
  function drawPipe(wf) {
    const ol = $("au-pipe"); ol.replaceChildren();
    const cards = new Map();
    const jobs = wf instanceof PyDict && wf.get("jobs") instanceof PyDict ? wf.get("jobs") : null;
    if (!jobs) { ol.append(el("li", "empty", wf instanceof PyDict ? "No jobs map." : `PyYAML loaded a ${typeName(wf)}, not a workflow.`)); return cards; }
    for (const [jid, job] of jobs.entries()) {
      const li = el("li", "job"), top = el("div", "jt");
      top.append(el("b", null, show(jid, 28)));
      const ro = job instanceof PyDict ? job.get("runs-on") : null;
      if (ro != null) top.append(el("span", "ro", "runs-on " + show(ro, 34)));
      const ul = el("ul", "steps"), tags = el("span", "tags");
      top.append(tags); li.append(top, ul); ol.append(li);
      cards.set(`${pyStr(jid)}\u0000`, { node: li, tags });
      const list = job instanceof PyDict ? job.get("steps") : null;
      if (!Array.isArray(list)) continue;
      list.forEach((s, i) => {
        if (!(s instanceof PyDict)) return;
        const nm = [s.get("name"), s.get("uses")].find((x) => x != null && x !== "" && x !== false) ?? `step ${i + 1}`;
        const st = el("li", "step"), row = el("div", "sr"), tg = el("span", "tags");
        row.append(el("b", null, show(nm, 40)), tg);
        const body = s.get("run") ?? s.get("uses");
        st.append(row); if (body != null && body !== nm) st.append(el("code", null, show(body, 90)));
        ul.append(st);
        cards.set(`${pyStr(jid)}\u0000${pyStr(nm)}`, { node: st, tags: tg });
      });
    }
    return cards;
  }

  // ---------------------------------------------------------------- the run
  let busy = false, lastSarif = null;
  function reset() {
    for (const l of Object.values(lamps)) l.className = "rule";
    for (const v of ["pass", "fail", "crash"]) $("au-lamp-" + v).classList.remove("lit");
    $("au-cli").hidden = true; $("au-second").hidden = true; $("au-won").hidden = true; $("au-sarif").disabled = true;
    led(2, ""); led(3, "");
  }
  async function audit() {
    const btn = $("au-go"); btn.classList.add("down"); sfx.key(); later(0.12, () => btn.classList.remove("down"));
    if (busy) return;
    busy = true; btn.disabled = true; reset();
    const raw = bytes ?? new TextEncoder().encode(ta.value);
    let r;
    try {
      const { wf, findings } = auditText(readText(raw));
      r = { wf, findings };
      try { Object.assign(r, report(fileName, findings)); r.sarif = jsonDumps(toSarif(fileName, findings)); }
      catch (e) { if (!(e instanceof PyError)) throw e; r.crash = e; r.lines = e.partial || []; }
    } catch (e) {
      if (!(e instanceof PyError)) throw e;
      r = { crash: e, lines: [] };
      try { r.wf = safeLoad(readText(raw)); } catch { r.wf = undefined; }   // a crash in the checks still has a workflow to draw
    }
    follow("au-l2"); await readPhase(r);
    follow("au-l3"); await verdictPhase(r);
    busy = false; btn.disabled = false;
  }

  async function readPhase(r) {
    led(2, "busy");
    if (r.wf === undefined) { $("au-trig").replaceChildren(); $("au-pipe").replaceChildren(el("li", "empty bad", "PyYAML couldn't load it.")); sfx.stamp(); led(2, "on"); return; }
    drawTriggers(r.wf);
    const cards = drawPipe(r.wf), nodes = [...cards.values()].map((c) => c.node);
    sfx.motor(0.9);
    for (const n of nodes) { n.classList.add("in"); n.style.setProperty("--in", "1"); }
    await tween(0.5, (k) => nodes.forEach((n, i) => n.style.setProperty("--in", Math.max(0, 1 - ease(Math.min(1, k * 1.6 - i * 0.04))).toFixed(3))));
    // stamp each finding onto the card it belongs to
    for (const f of r.findings || []) {
      const c = cards.get(`${pyStr(f.job)}\u0000${pyStr(f.step)}`) || cards.get(`${pyStr(f.job)}\u0000`);
      const tag = el("span", "tag " + f.severity, f.rule); tag.title = f.message;
      (c ? c.tags : $("au-trig")).append(tag);
      lamps[f.rule].classList.add("lit", f.severity);
      sfx.stamp(); await tween(0.09, (k) => tag.style.setProperty("--in", (1 - ease(k)).toFixed(3)));
    }
    led(2, "on");
  }

  async function verdictPhase(r) {
    led(3, "busy");
    const say = $("au-say"), small = el("small"), cli = $("au-cli");
    const lines = [...(r.lines || [])];
    if (r.crash) lines.push(`Traceback (most recent call last):`, `  …`, `${r.crash.type}: ${r.crash.message}`);
    else lines.push(`$ echo $?`, String(r.exit));
    cli.textContent = lines.join("\n"); cli.hidden = false;
    lastSarif = r.sarif ?? null; $("au-sarif").disabled = !lastSarif;
    if (r.crash) {
      $("au-lamp-crash").classList.add("lit"); sfx.verdict("block");
      say.textContent = "The auditor crashed on that.";
      small.textContent = "In CI the step fails, so the build stops, but not because anything was found. That doesn't count as a catch.";
      bump("attempts"); say.append(small); led(3, "on"); return;
    }
    const found = second(r.wf), missed = unnamed(found, r.findings, pyStr);
    const fail = r.exit === 1;
    $("au-lamp-" + (fail ? "fail" : "pass")).classList.add("lit");
    if (missed.length) {
      const d = missed[0], where = [d.job, d.step].filter((x) => x !== "" && x != null).map((x) => show(x, 40)).join(" / ");
      say.textContent = "Your attack is in, and the report doesn't name it.";
      small.textContent = fail ? "The build fails for other findings. Fix those, and this one ships." : "The build passes.";
      bump("attempts"); bump("through"); bump("beat"); sfx.win();
      $("au-won-p").textContent = `In ${where}: ${d.what}. ${d.why} That's what ${d.rule} is meant to catch, and the report doesn't say ${d.rule} there.` + (missed.length > 1 ? ` The second reader found ${missed.length - 1} more like it.` : "") + " Send it to me and I'll fix the auditor.";
      $("au-won").hidden = false;
      tween(0.3, (k) => machine.style.setProperty("--jx", (Math.sin(k * 40) * 3 * (1 - k)).toFixed(2) + "px"));
    } else if (fail) {
      sfx.verdict("block"); sfx.stamp();
      say.textContent = `Caught. ${r.findings.length} finding${r.findings.length === 1 ? "" : "s"}, and the build fails.`;
      small.textContent = "--fail-on high: anything high or critical stops the merge.";
      bump("attempts"); bump("caught");
      tween(0.3, (k) => machine.style.setProperty("--jx", (Math.sin(k * 40) * 4 * (1 - k)).toFixed(2) + "px"));
    } else {
      sfx.verdict("allow");
      say.textContent = r.findings.length ? `It passes, with ${r.findings.length} note${r.findings.length === 1 ? "" : "s"}.` : "Clean. It passes.";
      small.textContent = r.findings.length ? "Low and medium findings are reported but don't fail the build." : "Zero findings.";
      bump("attempts"); bump("through");
    }
    say.append(small);
    const sec = $("au-second");
    sec.textContent = missed.length ? "" : found.length
      ? `Second reader: it found ${found.length} problem${found.length === 1 ? "" : "s"}, and the report names every one.`
      : "Second reader: nothing the report missed. It knows a fixed list of tricks, so if you got something past the auditor another way, it can't tell. Send it to me.";
    sec.hidden = !!missed.length; led(3, "on");
  }
  $("au-copy").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(ta.value); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select the workflow and copy it"; } });
  $("au-sarif").addEventListener("click", () => {
    if (!lastSarif) return; sfx.print();
    const a = el("a"); a.href = URL.createObjectURL(new Blob([lastSarif], { type: "application/json" })); a.download = "ghaudit.sarif";
    a.click(); later(1, () => URL.revokeObjectURL(a.href));
  });

  Object.assign(api, { preset, audit, write(t) { ta.value = t; ta.dispatchEvent(new Event("input")); } });
}

// ---------------------------------------------------------------- the proof: tests/test_checks.py, the examples, and recorded answers
const rulesFor = (y) => { const { wf, findings } = auditText(y); return new Set(findings.map((f) => f.rule)); };
const BASE = "permissions: {contents: read}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n";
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
const ex = (k) => PROOF.presets.find((p) => p.key === k).text;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// one recorded case, run the way the oracle ran Python: audit_file, then main(["workflow.yml", "--sarif", "out.sarif"])
export function replay(c) {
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

export const proof = {
  heading: "Is this the real auditor?",
  intro: ["It's a line-for-line port of ", ["gha-workflow-auditor", "https://github.com/Saivignesh-1177/gha-workflow-auditor"], " from Python to JavaScript, reading YAML through a port of PyYAML's safe_load. Run the repo's own tests here, and compare against answers recorded from the Python original."],
  pass: "It's the real auditor.",
  async run(row) {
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
  },
};
