// Try to beat my machines. The frame: the shelf, the scoreboard, the proof bench. Each machine is its own module.
// Everything runs on this device. Nothing typed here is sent anywhere, stored, or logged.
import { $, el, S, sfx, step, scoreboard, profile, CAPTURE } from "./core.js";

const MACHINES = [
  { id: "firewall", name: "Prompt-injection firewall", mod: "./firewall/machine.js" },
  { id: "guardrail", name: "Agent guardrail", mod: "./guardrail/machine.js" },
  { id: "scanner", name: "Model supply-chain scanner", mod: "./scanner/machine.js" },
  { id: "auditor", name: "Workflow auditor", mod: "./auditor/machine.js" },
  { id: "detection", name: "Detection lab" },
  { id: "zerotrust", name: "Zero-trust lab" },
  { id: "receipts", name: "Receipts printer" },
];

$("sound").addEventListener("click", (e) => {
  S.on = !S.on; e.currentTarget.setAttribute("aria-pressed", String(S.on)); $("sound-label").textContent = S.on ? "Sound on" : "Sound off";
  if (S.on) sfx.key();
});

scoreboard($("score"), [["attempts", "Attempts"], ["caught", "Caught"], ["review", "Held for a human"], ["through", "Let through"], ["beat", "You beat it"]]);

profile.then((p) => {
  $("who-name").textContent = p.subject.name;
  $("who-role").textContent = Object.values(p.focus)[0].role;
  $("foot-src").textContent = `Every claim on this page comes from profile.json (package ${p.package.id}, revision ${p.package.revision}) and cites its source.`;
}).catch(() => {});

// ---------------------------------------------------------------- the shelf: one machine on the bench at a time
const buttons = {}, loaded = {};
let current = null;
for (const m of MACHINES) {
  const li = el("li"), b = el("button", null, m.name); b.type = "button";
  b.append(el("span", m.mod ? "live" : "next", m.mod ? "Running" : "Being built"));
  if (m.mod) b.addEventListener("click", () => { sfx.slide(); show(m.id, true); }); else b.disabled = true;
  li.append(b); $("shelf").append(li); buttons[m.id] = b;
}

async function show(id, fromShelf = false) {
  const m = MACHINES.find((x) => x.id === id && x.mod) || MACHINES[0];
  if (!loaded[m.id]) {
    const mod = await import(m.mod), host = el("section", "bay"); host.dataset.machine = m.id;
    $("stage").append(host); mod.mount(host); loaded[m.id] = { mod, host };
  }
  for (const [k, v] of Object.entries(loaded)) v.host.hidden = k !== m.id;
  for (const [k, b] of Object.entries(buttons)) if (k === m.id) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  current = loaded[m.id].mod;
  const pr = current.proof;
  $("proof-h").textContent = pr.heading;
  $("proof-intro").replaceChildren(...pr.intro.map((x) => { if (typeof x === "string") return x; const a = el("a", null, x[0]); a.href = x[1]; return a; }));
  $("proof-out").replaceChildren(); $("proof-run").textContent = "Run the proof in your browser";
  if (location.hash.slice(1) !== m.id) history.replaceState(null, "", "#" + m.id);
  if (fromShelf && innerWidth < 860) $("stage").scrollIntoView({ block: "start" });
  return current.ready();
}
const booted = show(location.hash.slice(1));
addEventListener("hashchange", () => show(location.hash.slice(1)));

// ---------------------------------------------------------------- the proof bench: the repo's own tests, run here
$("proof-run").addEventListener("click", async (e) => {
  const btn = e.currentTarget, out = $("proof-out"), pr = current.proof; btn.disabled = true; sfx.key(); out.replaceChildren();
  const t0 = performance.now();
  const row = (ok, text, cls = "") => { const li = el("li", cls); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); out.append(li); if (!CAPTURE) sfx.tick(); return ok; };
  let all = false;
  try { all = await pr.run(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
  const head = el("li", "head");
  head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `${pr.pass} Every check passed in ${Math.round(performance.now() - t0)} ms, on your device.` : "Something here doesn't match the original. Please tell me."));
  out.prepend(head); if (all) sfx.win(); btn.disabled = false; btn.textContent = "Run it again";
});

// ---------------------------------------------------------------- for stills and clips
window.__m = { frame: step, show, ready: () => booted, get api() { return Object.values(loaded).find((v) => !v.host.hidden).mod.api; } };
