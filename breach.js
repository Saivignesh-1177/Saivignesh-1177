// Try to Breach Me — every outcome is the recorded result from the lab run in profile.json (lab_run),
// written to assets/lab-run.js by build.py. Nothing is simulated beyond replaying those results.

const { evidence: EVIDENCE, stages: STAGES } = LAB_RUN;
const VERDICT = { held: "Control held", finding: "Finding — recorded", design: "Allowed by design", nothing: "Answered — nothing visible" };
const $ = (s, el = document) => el.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const state = { done: new Set(), gained: 0, held: 0, findings: 0, unlocked: false };
let typing = 0;

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids) n.append(k);
  return n;
}

function renderMoves() {
  const root = $("#moves");
  root.replaceChildren();
  for (const stage of STAGES) {
    const locked = stage.id === "root" && !state.unlocked;
    const box = el("section", { className: "stage" + (locked ? " locked" : "") });
    box.append(el("p", { className: "stage-k", textContent: stage.title }), el("p", { className: "stage-who", textContent: stage.who }));
    const list = el("ol", { className: "move-list" });
    for (const m of stage.moves) {
      const b = el("button", { type: "button", className: "move", disabled: locked, textContent: m.label });
      if (state.done.has(m.id)) b.classList.add("done", "v-" + m.verdict);
      b.addEventListener("click", () => play(m, b));
      list.append(el("li", {}, b));
    }
    box.append(list);
    if (stage.id === "root" && !state.unlocked) {
      const u = el("button", { type: "button", className: "unlock", textContent: "Assume breach — become root" });
      u.addEventListener("click", () => { state.unlocked = true; renderMoves(); narrate("Assume breach", "The earlier doors held. Good design assumes one will fail anyway — so from here on, you are root, holding the machine's own identity."); });
      box.append(u);
    }
    root.append(box);
  }
}

function narrate(title, text) {
  const out = $("#outcome");
  out.replaceChildren(el("p", { className: "o-k", textContent: title }), el("p", { className: "o-why", textContent: text }));
}

async function play(m, button) {
  const run = ++typing;
  // Count the move the moment it is made, so a quick next click never drops it from the score.
  if (!state.done.has(m.id)) {
    state.done.add(m.id);
    if (m.gain) state.gained++;
    if (m.verdict === "held") state.held++;
    if (m.verdict === "finding") state.findings++;
  }
  button.classList.add("done", "v-" + m.verdict);
  score();

  const out = $("#outcome");
  out.replaceChildren();
  out.append(el("p", { className: "o-k", textContent: m.label }));
  if (matchMedia("(max-width: 56rem)").matches) out.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  const term = el("pre", { className: "term" });
  out.append(term);
  const line = (t, cls) => { const s = el("span", { className: cls || "", textContent: t + "\n" }); term.append(s); return s; };
  await type(line("", "cmd"), "$ " + m.cmd, run);
  for (const o of m.out) {
    if (run !== typing) return;
    await wait(reduced ? 0 : 260);
    line(o, /403|401|denied|blocked|refused|Sorry/i.test(o) ? "deny" : /FINDING/.test(o) ? "find" : /200 OK|works/.test(o) ? "ok" : "");
  }
  if (run !== typing) return;
  const card = el("div", { className: "verdict v-" + m.verdict },
    el("p", { className: "v-head", textContent: VERDICT[m.verdict] }),
    el("p", { className: "v-why", textContent: m.why }),
    el("dl", {},
      el("div", {}, el("dt", { textContent: "Control" }), el("dd", { textContent: m.control })),
      el("div", {}, el("dt", { textContent: "Defender saw" }), el("dd", { textContent: m.seen })),
      el("div", {}, el("dt", { textContent: "Evidence" }), el("dd", {}, el("a", { href: EVIDENCE, textContent: m.ref })))));
  out.append(card);
}

async function type(node, text, run) {
  if (reduced) { node.textContent = text + "\n"; return; }
  for (let i = 1; i <= text.length; i += 3) {
    if (run !== typing) return;
    node.textContent = text.slice(0, i);
    await wait(8);
  }
  node.textContent = text + "\n";
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function score() {
  const total = STAGES.reduce((n, s) => n + s.moves.length, 0);
  $("#s-moves").textContent = `${state.done.size}/${total}`;
  $("#s-held").textContent = state.held;
  $("#s-gained").textContent = state.gained;
  $("#s-find").textContent = state.findings;
  $("#finish").disabled = state.done.size === 0;
}

function scorecard() {
  const secret = state.gained ? "1 secret — the one the app is designed to read" : "nothing";
  return `I tried to breach Sai Vignesh Rayal's zero-trust lab.\n` +
    `Moves: ${state.done.size} · Blocked: ${state.held} · Findings I surfaced: ${state.findings}\n` +
    `What I got: ${secret}.\n` +
    `Every result is replayed from recorded evidence.\nTry it: https://saivignesh-1177.github.io/Saivignesh-1177/breach/`;
}

$("#finish").addEventListener("click", () => {
  const text = scorecard();
  $("#card-text").textContent = text;
  $("#card").hidden = false;
  $("#copy").focus();
});
$("#copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("#card-text").textContent); $("#copy").textContent = "Copied"; }
  catch { $("#copy").textContent = "Select the text to copy"; }
});
$("#close").addEventListener("click", () => { $("#card").hidden = true; $("#copy").textContent = "Copy scorecard"; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#card").hidden = true; });

renderMoves();
score();
narrate("Choose a move", "Pick any attack on the left. Each one replays what actually happened when the lab was attacked on October 28, 2026 — the response, the control that answered, and what the defender saw.");
