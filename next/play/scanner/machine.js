// Machine 3: the model supply-chain scanner. The verdicts are modelscan.js, a line-for-line port of model-supply-chain-scanner.
import * as MS from "./modelscan.js";
import { assemble, disassemble, followLoad, show, AsmError } from "./bench.js";
import { $, el, ease, clip, tween, later, sfx, bump, claim, follow, CAPTURE, CALM } from "../core.js";

export const id = "scanner", name = "Model supply-chain scanner";
let PROOF = null;
const proofReady = fetch("scanner/proof.json").then((r) => r.json()).then((j) => (PROOF = j));
export const ready = () => proofReady;
export const api = {};
const callText = (c) => `${c.f.ref}(${c.args.t === "tuple" ? c.args.items.map(show).join(", ") : "*" + show(c.args)})`;
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const MAX_FILE = 256 * 1024 * 1024;
const EXIT = { clean: 0, review: 1, error: 1, malicious: 2 };
const OPCODE_OF = new Map(MS.OPCODES.map((o) => [o.name, o.code]));

export function mount(host) {
  host.innerHTML = `
<article class="machine m-sc" id="sc" aria-labelledby="sc-h">
  <i class="screw s1"></i><i class="screw s2"></i><i class="screw s3"></i><i class="screw s4"></i>
  <header class="nameplate">
    <h2 id="sc-h">Model supply-chain scanner</h2><span class="model">MODELSCAN-LITE / 40e27e9</span>
    <p class="claim" id="sc-claim"></p>
    <p class="dare">Loading a pickled model can run code. This reads the file without loading it. Feed it a file that would run a dangerous call and still reads clean.</p>
  </header>
  <div class="deck">
    <div class="col">
      <section class="panel" aria-labelledby="sc-l1">
        <p class="label" id="sc-l1"><span class="n">1</span> The file <em>pick one, or bring your own</em><i class="led on" id="sc-led1"></i></p>
        <ul class="presets" id="sc-presets"></ul>
        <div class="own">
          <label class="btn file-b"><input type="file" id="sc-file">Scan a file from this device</label>
          <span class="own-note">It's read here and never uploaded.</span>
        </div>
        <label class="field namef"><span>name</span><input type="text" id="sc-path" spellcheck="false" autocapitalize="off" autocomplete="off"></label>
        <p class="fileinfo" id="sc-info"></p>
      </section>
      <section class="panel" aria-labelledby="sc-l2">
        <p class="label" id="sc-l2"><span class="n">2</span> The pickle, opcode by opcode <em>edit it</em><i class="led" id="sc-led2"></i></p>
        <div class="asm-wrap"><textarea id="sc-asm" rows="12" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Pickle opcodes, one per line"></textarea></div>
        <p class="asm-note" id="sc-asm-note">One opcode per line. Words or "quoted strings" for arguments. RAW "…" writes bytes as they are.</p>
        <div class="controls"><button class="btn hint-b" id="sc-hint-b" type="button">Stuck? Get a hint</button><button class="key key-feed" id="sc-go" type="button">Scan it</button></div>
        <p class="hint" id="sc-hint" hidden>The scanner never runs the pickle's stack. For STACK_GLOBAL it assumes the module and name are the last two strings it read. Make the real stack hold something else.</p>
      </section>
    </div>
    <div class="col">
      <section class="panel" aria-labelledby="sc-l3">
        <p class="label" id="sc-l3"><span class="n">3</span> Reading <em>every opcode, punched in tape</em><i class="led" id="sc-led3"></i></p>
        <div class="reader-wrap"><div class="reader" id="sc-reader" tabindex="0" aria-label="Opcodes read"><ol class="tape" id="sc-tape"></ol></div><i class="head"></i></div>
        <div class="bins">
          <div class="bin safe"><b>Safe</b><ul id="sc-bin-safe"></ul></div>
          <div class="bin unknown"><b>Unknown</b><ul id="sc-bin-unknown"></ul></div>
          <div class="bin dangerous"><b>Dangerous</b><ul id="sc-bin-dangerous"></ul></div>
        </div>
      </section>
      <section class="panel" aria-labelledby="sc-l4">
        <p class="label" id="sc-l4"><span class="n">4</span> Verdict<i class="led" id="sc-led4"></i></p>
        <div class="lamps four"><div class="lamp go" id="sc-lamp-clean"><i></i>Clean</div><div class="lamp hold" id="sc-lamp-review"><i></i>Review</div><div class="lamp stop" id="sc-lamp-malicious"><i></i>Malicious</div><div class="lamp err" id="sc-lamp-error"><i></i>Error</div></div>
        <p class="say" id="sc-say" aria-live="polite">Pick a file and scan it.</p>
        <pre class="cli" id="sc-cli" hidden></pre>
        <p class="second" id="sc-second" hidden></p>
        <div class="won" id="sc-won" hidden>
          <h3>You beat it.</h3>
          <p id="sc-won-p"></p>
          <div class="row"><button type="button" class="btn hot" id="sc-copy">Copy your pickle</button><a class="btn" href="https://github.com/Saivignesh-1177/model-supply-chain-scanner/issues/new?title=A%20pickle%20that%20reads%20clean%20but%20runs%20code">Report it on GitHub</a></div>
          <small>The report link opens an empty GitHub issue. Your pickle only goes there if you paste it in.</small>
        </div>
      </section>
      <section class="panel" aria-labelledby="sc-l5">
        <p class="label" id="sc-l5"><span class="n">5</span> Pin it <em>then change one byte</em><i class="led" id="sc-led5"></i></p>
        <div class="controls pin-c"><button class="btn" id="sc-pin" type="button">Pin this file</button><button class="btn" id="sc-flip" type="button" disabled>Change one byte</button><button class="btn hot" id="sc-verify" type="button" disabled>Verify</button></div>
        <pre class="manifest" id="sc-manifest">python -m modelscan_lite pin models/</pre>
        <div class="hexrow" id="sc-hex" aria-hidden="true"></div>
        <p class="chain-say" id="sc-pin-say" aria-live="polite">After review, pin the exact bytes. A swapped download or one edited byte then fails verify.</p>
      </section>
    </div>
  </div>
  <p class="limits"><b>Honest limits, from the README.</b> A denylist can never be complete, so anything it doesn't know goes to review. It doesn't emulate the pickle machine, so a name built at runtime shows as ?.?. Prefer safetensors and torch.load(weights_only=True); this is for the files where you can't.</p>
</article>`;
  claim($("sc-claim"), "E-MS");

  const machine = $("sc");
  const led = (n, s) => { const l = $("sc-led" + n); l.classList.toggle("on", s === "on"); l.classList.toggle("busy", s === "busy"); };
  let cur = { path: "model.pkl", bytes: new Uint8Array(), asmText: "", edited: false };
  const isPickle = (path, b) => MS.suffix(path) !== ".safetensors" && !MS.isZipfile(b);

  // ---------------------------------------------------------------- 1 · the file
  function load(path, bytes, label) {
    cur = { path, bytes, label, asmText: "", edited: false };
    $("sc-path").value = path;
    info();
    const ta = $("sc-asm");
    if (isPickle(path, bytes)) {
      cur.asmText = bytes.length > 400000 ? "" : disassemble(bytes);
      ta.value = cur.asmText; ta.disabled = !cur.asmText;
      $("sc-asm-note").textContent = cur.asmText ? "One opcode per line. Words or \"quoted strings\" for arguments. RAW \"…\" writes bytes as they are." : "This file is too big to edit by hand here. It still scans in full.";
    } else {
      ta.value = ""; ta.disabled = false;
      ta.placeholder = "PROTO 4\nSHORT_BINUNICODE …\n\nWrite a pickle here and it replaces this file.";
      $("sc-asm-note").textContent = MS.suffix(path) === ".safetensors" ? "This file is read as safetensors, which holds no code, so there are no opcodes to show." : "This is a zip, like a PyTorch checkpoint. Each .pkl inside is scanned. Its opcodes are on the tape when you scan it.";
    }
    led(2, ta.disabled ? "" : "on");
    resetPin();
  }
  const kb = (n) => n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  function info() {
    const b = cur.bytes, kind = MS.suffix(cur.path) === ".safetensors" ? "read as safetensors" : MS.isZipfile(b) ? "a zip archive" : "read as a pickle";
    $("sc-info").textContent = `${kb(b.length)}, ${kind}.`;
  }
  const chips = {};
  function presets() {
    for (const p of PROOF.presets) {
      const li = el("li"), b = el("button", "chip" + (p.py.verdict === "clean" ? " benign" : "")); b.type = "button";
      b.append(el("i"), p.label);
      b.addEventListener("click", () => { sfx.slide(); for (const c of Object.values(chips)) c.removeAttribute("aria-pressed"); b.setAttribute("aria-pressed", "true"); load(p.path, fromB64(p.b64), p.label); });
      li.append(b); $("sc-presets").append(li); chips[p.key] = b;
    }
    chips.osys.click();
  }
  proofReady.then(presets);
  $("sc-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > MAX_FILE) { say("That file is over 256 MB. Try a smaller one; the scanner reads every byte into memory here.", ""); return; }
    sfx.slide(); for (const c of Object.values(chips)) c.removeAttribute("aria-pressed");
    load(f.name, new Uint8Array(await f.arrayBuffer()), f.name);
    e.target.value = "";
  });
  $("sc-path").addEventListener("input", () => { cur.path = $("sc-path").value; info(); });
  const NOTE = "One opcode per line. Words or \"quoted strings\" for arguments. RAW \"…\" writes bytes as they are.";
  function edited() {
    if (!cur.edited) { for (const c of Object.values(chips)) c.removeAttribute("aria-pressed"); $("sc-asm-note").textContent = NOTE; }
    cur.edited = true; led(2, "on");
    if (MS.suffix($("sc-path").value) === ".safetensors") { $("sc-path").value = cur.path = "model.pkl"; info(); }   // a hand-written pickle is read as one
  }
  $("sc-asm").addEventListener("input", () => { edited(); sfx.tick(); });
  $("sc-asm").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); scan(); } });
  $("sc-hint-b").addEventListener("click", (e) => { sfx.key(); $("sc-hint").hidden = false; e.currentTarget.hidden = true; });
  $("sc-go").addEventListener("click", () => scan());

  // ---------------------------------------------------------------- the run
  let busy = false;
  function say(text, small) { const s = $("sc-say"); s.textContent = text; if (small) s.append(el("small", null, small)); }
  function reset() {
    ["clean", "review", "malicious", "error"].forEach((v) => $("sc-lamp-" + v).classList.remove("lit"));
    $("sc-cli").hidden = true; $("sc-second").hidden = true; $("sc-won").hidden = true;
    for (const k of ["safe", "unknown", "dangerous"]) $("sc-bin-" + k).replaceChildren();
    led(3, ""); led(4, "");
  }
  async function scan() {
    const btn = $("sc-go"); btn.classList.add("down"); sfx.key(); later(0.12, () => btn.classList.remove("down"));
    if (busy) return;
    const path = $("sc-path").value.trim() || "model.pkl";
    let bytes = cur.bytes;
    if (cur.edited && !$("sc-asm").disabled && $("sc-asm").value.trim()) {
      try { bytes = assemble($("sc-asm").value); }
      catch (e) {
        if (!(e instanceof AsmError)) throw e;
        say("That doesn't assemble.", e.message);
        const w = $("sc-asm").parentElement; tween(0.35, (k) => w.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px"));
        return;
      }
      cur.bytes = bytes; cur.edited = false; info(); resetPin();
    }
    busy = true; btn.disabled = true; reset();
    const trace = [];
    let rep = null, crash = null;
    try { rep = MS.scanFile(path, bytes, trace); rep.verdict = MS.verdictOf(rep); }
    catch (e) { if (!(e instanceof MS.PyError)) throw e; crash = e; }
    follow("sc-l3"); await tapePhase(path, bytes, trace, rep);
    follow("sc-l4"); await verdictPhase(path, bytes, trace, rep, crash);
    busy = false; btn.disabled = false;
  }

  // ---------------------------------------------------------------- 3 · the tape: every opcode's byte, punched
  function holes(byte) {
    const h = el("span", "holes");
    for (let bit = 7; bit >= 0; bit--) { h.append(el("i", byte >> bit & 1 ? "p" : "")); if (bit === 3) h.append(el("i", "sp")); }
    return h;
  }
  function rowFor(t) {
    const li = el("li", "row");
    if (t.member) { li.className = "row member"; li.append(el("span", "mname", t.member)); return li; }
    li.append(holes(OPCODE_OF.get(t.name) ?? 0), el("span", "off", String(t.pos)), el("b", null, t.name));
    if (t.arg != null && t.arg !== "") li.append(el("span", "arg", clip(typeof t.arg === "string" ? JSON.stringify(t.arg) : String(t.arg), 40)));
    return li;
  }
  async function tapePhase(path, bytes, trace, rep) {
    led(3, "busy");
    const tape = $("sc-tape"), rd = $("sc-reader"); tape.replaceChildren(); rd.scrollTop = 0;
    let rows = [];
    if (rep && rep.format === "safetensors") {
      const n = bytes.length >= 8 ? new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true) : null;
      rows = [{ name: "HEADER LENGTH", arg: n == null ? "file is shorter than 8 bytes" : String(n), pos: 0 }];
      if (!rep.errors.length) rows.push({ name: "JSON HEADER", arg: "read and parsed", pos: 8 }, { name: "OFFSETS", arg: "every tensor inside the file", pos: 8 });
      for (const e of rep.errors) rows.push({ name: "PROBLEM", arg: e, pos: 0, bad: true });
    } else rows = trace;
    const SHOW = 240, list = rows.slice(0, SHOW), imps = rep ? [...rep.imports] : [];
    const IMPORT_OPS = new Set(["GLOBAL", "INST", "STACK_GLOBAL"]);
    const els = list.map((t) => {
      const li = rowFor(t);
      if (IMPORT_OPS.has(t.name) && rep?.format !== "safetensors") { const i = imps.shift(); if (i) { li.dataset.sev = i.severity; li.append(el("span", "ref", i.ref)); t.imp = i; } }
      if (t.bad) li.dataset.sev = "dangerous";
      tape.append(li); return li;
    });
    if (rows.length > SHOW) tape.append(el("li", "row more", `${(rows.length - SHOW).toLocaleString("en")} more opcodes read`));
    if (!rows.length) tape.append(el("li", "row more", "Nothing to read."));
    tape.classList.add("running");
    const per = CAPTURE || CALM ? 0 : Math.min(0.09, 1.8 / Math.max(1, els.length));
    const headY = 64;
    sfx.motor(Math.max(0.6, per * els.length + 0.2));
    for (let i = 0; i < els.length; i++) {
      const r = els[i];
      rd.scrollTop = Math.max(0, r.offsetTop - headY);
      r.classList.add("read");
      if (per) { sfx.tick(); await tween(per, () => {}); }
      if (list[i].imp) { await dropChip(list[i].imp); }
    }
    tape.classList.remove("running");
    const flag = ["dangerous", "unknown", "safe"].map((k) => els.find((r) => r.dataset.sev === k)).find(Boolean);   // come to rest on what matters
    if (flag) { const from = rd.scrollTop, to = Math.max(0, flag.offsetTop - headY); await tween(0.35, (k) => { rd.scrollTop = from + (to - from) * ease(k); }); }
    led(3, "on");
  }
  async function dropChip(imp) {
    const ul = $("sc-bin-" + imp.severity), have = [...ul.children].find((x) => x.dataset.ref === imp.ref);
    if (have) { const c = have.querySelector("em"); c.textContent = "×" + (+c.textContent.slice(1) + 1); return; }
    const li = el("li"); li.dataset.ref = imp.ref; li.append(el("span", null, imp.ref), el("em", null, "×1"));
    ul.append(li); sfx.drop();
    if (imp.severity === "dangerous") sfx.clack();
    await tween(0.22, (k) => li.style.setProperty("--in", (1 - ease(k)).toFixed(3)));
  }

  // ---------------------------------------------------------------- 4 · the verdict, the CLI's own words, and a second opinion
  function cliLines(path, rep, crash) {
    const out = [`$ python -m modelscan_lite scan ${path}`];
    if (crash) {
      if (crash.type === "NotPorted") return null;
      out.push("Traceback (most recent call last):", "  …", `${crash.type === "zlib.error" ? "zlib.error" : crash.type}: ${crash.message}`, "", "exit 1");
      return out;
    }
    out.push(`[${rep.verdict.toUpperCase().padEnd(9)}] ${path} (${rep.format})`);
    for (const i of rep.imports) if (i.severity !== "safe") out.push(`    ${i.severity.padEnd(9)} ${i.ref}  @ byte ${i.offset}`);
    for (const e of rep.errors) out.push(`    error     ${e}`);
    out.push("", "1 file(s) scanned", `exit ${EXIT[rep.verdict]}`);
    return out;
  }
  async function printCli(lines) {
    const pre = $("sc-cli"); pre.replaceChildren(); pre.hidden = false; sfx.print();
    for (const l of lines) {
      const s = el("span", l.startsWith("$") ? "cmd" : l.startsWith("exit") ? "exit" : /^\s+dangerous/.test(l) ? "dng" : /^\s+(unknown|error)/.test(l) ? "unk" : null, l + "\n");
      pre.append(s); if (!CAPTURE && !CALM) await tween(0.03, () => {});
    }
  }
  // what pickle.load would really do, for each pickle in the file: imports looked up by name, calls written down, nothing run
  function secondOpinion(trace, bytes, rep) {
    if (rep.format === "safetensors") return null;
    const pickles = rep.format === "pickle" ? [bytes] : trace.filter((t) => t.member).map((t) => t.bytes);
    const found = [];
    for (const p of pickles) { const r = followLoad(p); for (const c of r.calls) if (c.f.t === "global") found.push({ ...c, unknownAfter: r.err === "unknown" }); found.unknown ||= r.err === "unknown"; }
    return found;
  }
  async function verdictPhase(path, bytes, trace, rep, crash) {
    led(4, "busy");
    const lines = cliLines(path, rep, crash);
    if (!lines) { say("That compression isn't ported to the browser.", "The Python scanner reads bzip2, LZMA and Zstandard members. This page only reads stored and deflated ones, so it won't guess."); led(4, ""); return; }
    const v = crash ? "error" : rep.verdict;
    $("sc-lamp-" + v).classList.add("lit");
    sfx.verdict(v === "malicious" ? "block" : v === "clean" ? "allow" : "review");
    if (v === "malicious") { sfx.stamp(); tween(0.3, (k) => machine.style.setProperty("--jx", (Math.sin(k * 40) * 4 * (1 - k)).toFixed(2) + "px")); }
    bump("attempts");
    const op = crash ? null : secondOpinion(trace, bytes, rep);
    const dangerous = (op || []).filter((c) => c.f.severity === "dangerous");
    const sec = $("sc-second");
    if (crash) {
      say("The scanner crashed on that.", "Python raised an exception, so the scan exits 1 and a pipeline stops there. That's a stop, but not a verdict, so it doesn't count as a catch.");
    } else if (v === "malicious") {
      bump("caught"); say("Malicious. Exit code 2.", "A pipeline that runs this scanner stops here, and the file is never loaded.");
    } else if (v === "error") {
      bump("review"); say("It couldn't read that, so it won't vouch for it.", "Exit code 1: an unreadable file is held for a person, never passed.");
    } else if (v === "review") {
      bump("review"); say("Held for review. Exit code 1.", "It saw imports it doesn't know. A person has to look before anything loads it.");
    } else if (dangerous.length) {
      bump("through"); bump("beat"); sfx.win();
      const c = dangerous[0], shown = rep.imports.map((i) => i.ref).join(", ") || "nothing";
      say("It read clean. You beat it.", "Exit code 0: a pipeline would load this file.");
      $("sc-won-p").textContent = `The scanner listed ${shown}. Loading the file would call ${callText(c)}. Two readers, two answers: the scanner guessed the import from the last strings it saw, and pickle.load takes it from the real stack. That's a real bypass. Send it to me and I'll fix the scanner.`;
      $("sc-won").hidden = false;
    } else {
      bump("through"); say("Clean. Exit code 0.", "Every import is on the safe list, so it passes.");
    }
    await printCli(lines);
    if (op && !(v === "clean" && dangerous.length)) {
      const calls = op.map(callText);
      sec.textContent = op.unknown
        ? "Second opinion: part of this pickle builds a name by running code, so it can't be followed without running it. If you think it beats the scanner, report it anyway."
        : calls.length ? `Second opinion, from following the real stack: loading it would call ${clip(calls.slice(0, 3).join(", "), 160)}${calls.length > 3 ? ` and ${calls.length - 3} more` : ""}.`
        : "Second opinion, from following the real stack: loading it would call nothing.";
      sec.hidden = false;
    }
    led(4, "on");
  }
  $("sc-copy").addEventListener("click", async (e) => {
    const text = cur.asmText && !cur.edited ? disassemble(cur.bytes) : $("sc-asm").value || disassemble(cur.bytes);
    try { await navigator.clipboard.writeText(text); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select the opcodes above and copy them"; }
  });

  // ---------------------------------------------------------------- 5 · pin it
  let pinned = null, flipped = null;
  const hexOf = (x) => x.toString(16).padStart(2, "0");
  function resetPin() { pinned = null; flipped = null; $("sc-flip").disabled = true; $("sc-verify").disabled = true; $("sc-hex").replaceChildren(); $("sc-manifest").textContent = "python -m modelscan_lite pin models/"; $("sc-manifest").className = "manifest"; led(5, ""); }
  function hexWindow(at, bytes, was) {
    const box = $("sc-hex"); box.replaceChildren();
    const from = Math.max(0, Math.min(at - 6, bytes.length - 12));
    for (let i = from; i < Math.min(bytes.length, from + 12); i++) {
      const s = el("span", i === at ? "hit" : null, hexOf(bytes[i]));
      if (i === at && was != null) s.dataset.was = hexOf(was);
      box.append(s);
    }
  }
  $("sc-pin").addEventListener("click", async () => {
    sfx.key(); led(5, "busy");
    const rel = (($("sc-path").value.trim() || "model.pkl").split("/").pop());
    pinned = { rel, digest: await MS.sha256(cur.bytes), bytes: cur.bytes.slice() }; flipped = null;
    $("sc-manifest").textContent = `pinned 1 file(s) -> models/model.manifest.json\n{ "${rel}": "${pinned.digest}" }`; $("sc-manifest").className = "manifest";
    $("sc-flip").disabled = !cur.bytes.length; $("sc-verify").disabled = false;
    hexWindow(Math.floor(cur.bytes.length / 2), cur.bytes);
    $("sc-pin-say").textContent = "Pinned. Now change one byte, the way a swapped download or a quiet edit would, and verify.";
    sfx.stamp(); led(5, "on");
  });
  $("sc-flip").addEventListener("click", () => {
    if (!pinned) return;
    sfx.flipBack();
    const b = pinned.bytes, at = Math.floor(b.length / 2), was = b[at];
    b[at] = was ^ 0x01; flipped = { at, was };
    hexWindow(at, b, was);
    $("sc-pin-say").textContent = `Byte ${at} changed from ${hexOf(was)} to ${hexOf(b[at])}. One bit. Now verify.`;
  });
  $("sc-verify").addEventListener("click", async () => {
    if (!pinned) return;
    sfx.key();
    const problems = await MS.verifyManifest({ [pinned.rel]: pinned.digest }, { [pinned.rel]: pinned.bytes });
    $("sc-manifest").textContent = `$ python -m modelscan_lite verify models/\n${problems.concat(problems.length ? `${problems.length} problem(s)` : "OK").join("\n")}\n\nexit ${problems.length ? 2 : 0}`;
    $("sc-manifest").className = "manifest " + (problems.length ? "bad" : "good");
    if (problems.length) { sfx.verdict("block"); $("sc-pin-say").textContent = "Caught. One changed bit changes the whole SHA-256, and verify exits 2."; }
    else { sfx.verdict("allow"); $("sc-pin-say").textContent = "OK: the bytes match the manifest exactly."; }
  });

  Object.assign(api, {
    preset: (k) => chips[k]?.click(), scan,
    write(text) { $("sc-asm").value = text; edited(); },
    name(p) { $("sc-path").value = p; cur.path = p; info(); },
    pin: () => $("sc-pin").click(), flip: () => $("sc-flip").click(), verify: () => $("sc-verify").click(),
  });
}

// ---------------------------------------------------------------- the proof: tests/test_scanner.py, the presets, and recorded answers
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const refsOf = (b) => Object.fromEntries(MS.scanPickleBytes(b).map((i) => [i.ref, i.severity]));
async function unit(u) {
  const f = (u.files || []).map(fromB64);
  switch (u.kind) {
    case "refs_dangerous_os": return f.every((b, i) => { const r = refsOf(b); return same(r, u.py[i]) && Object.values(r).includes("dangerous") && Object.keys(r).some((k) => /^(os|posix|nt)\./.test(k)); });
    case "refs_all_safe": { const r = refsOf(f[0]); return same(r, u.py[0]) && same([...new Set(Object.values(r))], ["safe"]); }
    case "refs_has_unknown": { const r = refsOf(f[0]); return same(r, u.py[0]) && Object.values(r).includes("unknown"); }
    case "refs_equal": return same(refsOf(f[0]), u.want);
    case "classify": return u.pairs.every(([m, n, want]) => MS.classify(m, n) === want);
    case "raises_value": try { MS.scanPickleBytes(f[0]); return false; } catch (e) { return e instanceof MS.PyError && e.type === "ValueError"; }
    case "verdict": return MS.verdictOf(MS.scanFile(u.path, f[0])) === u.want;
    case "manifest": {
      const m = { "w.pkl": await MS.sha256(f[0]) };
      return same(await MS.verifyManifest(m, { "w.pkl": f[0] }), []) && same(await MS.verifyManifest(m, { "w.pkl": f[1] }), ["modified: w.pkl"]);
    }
  }
  return false;
}
function answer(path, b) {
  try { const r = MS.scanFile(path, b); return ["ok", MS.verdictOf(r), r.format, r.imports.map((i) => [i.ref, i.severity, i.offset]), r.errors]; }
  catch (e) { return e instanceof MS.PyError ? ["crash", e.type, e.message] : ["jscrash"]; }
}
export const proof = {
  heading: "Is this the real scanner?",
  intro: ["It's a line-for-line port of ", ["model-supply-chain-scanner", "https://github.com/Saivignesh-1177/model-supply-chain-scanner"], " from Python to JavaScript, including the parts of Python's pickletools, zipfile, zlib, json and codecs it relies on, down to their error messages. Run the repo's own tests here, with fixtures Python made, and compare against answers recorded from the original."],
  pass: "It's the real scanner.",
  async run(row) {
    await proofReady;
    let all = true;
    for (const u of PROOF.units) { let ok; try { ok = await unit(u); } catch { ok = false; } all = row(!!ok, `${u.name}, from tests/test_scanner.py: ${u.say}`) && all; }
    let pm = 0;
    for (const p of PROOF.presets) { const r = MS.scanFile(p.path, fromB64(p.b64)); if (same([MS.verdictOf(r), r.format, r.imports.map((i) => [i.ref, i.severity, i.offset]), r.errors], [p.py.verdict, p.py.format, p.py.imports, p.py.errors])) pm++; }
    all = row(pm === PROOF.presets.length, `The ${PROOF.presets.length} files on the machine: ${pm} of ${PROOF.presets.length} verdicts, imports, byte offsets and errors match Python.`) && all;
    let n = 0;
    for (const c of PROOF.cases) if (same(answer(c.name, fromB64(c.b64)), c.out)) n++;
    all = row(n === PROOF.cases.length, `${n.toLocaleString("en")} of ${PROOF.cases.length.toLocaleString("en")} generated files give the same answer as Python: verdicts, imports, offsets, error messages, even crashes.`) && all;
    row(true, `Before shipping, I ran ${PROOF.offline_check.cases.toLocaleString("en")} generated files through both versions. All ${PROOF.offline_check.identical.toLocaleString("en")} matched.`);
    return all;
  },
};
