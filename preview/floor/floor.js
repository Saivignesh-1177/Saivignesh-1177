// The factory floor: a split-flap scoreboard over the walkway, the machines along it, the crates still being unpacked.
// Everything runs on this device. Nothing typed here is sent anywhere, stored, or logged.
import { $, el, S, sfx, step, profile, tween, burst, CAPTURE } from "../core.js";

$("sound").addEventListener("click", (e) => {
  S.on = !S.on; e.currentTarget.setAttribute("aria-pressed", String(S.on)); $("sound-label").textContent = S.on ? "Sound on" : "Sound off";
  if (S.on) sfx.key();
});
profile.then((p) => {
  $("who-name").textContent = p.subject.name;
  $("who-role").textContent = Object.values(p.focus)[0].role;
  $("foot-src").textContent = `Every claim on this page comes from profile.json (package ${p.package.id}, revision ${p.package.revision}) and cites its source.`;
}).catch(() => {});

// ---------------------------------------------------------------- the split-flap board
const ROWS = [["attempts", "Attempts"], ["caught", "Caught"], ["review", "Held for a human"], ["through", "Let through"], ["beat", "You beat it"]];
const board = {};
for (const [k, label] of ROWS) {
  const row = el("div", "flaprow r-" + k), name = el("span", "flap-l", label), cells = el("span", "cells");
  const digits = [0, 1, 2].map(() => { const c = el("span", "flap"); const top = el("i", "top", "0"), bot = el("i", "bot", "0"), leaf = el("i", "leaf", "0"); c.append(top, bot, leaf); cells.append(c); return { c, top, bot, leaf, v: "0" }; });
  const out = el("output", "sr", "0");
  row.append(name, cells, out); $("board").append(row);
  board[k] = { n: 0, digits, out };
}
const flapClick = (when = 0) => burst(3400, 0.012, 0.3, 5, when);
async function flipTo(d, ch) {
  // one leaf at a time, through every character in between, like the real board
  const order = "0123456789";
  let i = order.indexOf(d.v);
  while (d.v !== ch) {
    i = (i + 1) % 10; const next = order[i];
    d.leaf.textContent = d.v; d.top.textContent = next; d.leaf.classList.add("go");
    flapClick();
    await tween(0.07, (k) => d.leaf.style.setProperty("--rx", (-180 * k).toFixed(1) + "deg"));
    d.bot.textContent = next; d.v = next; d.leaf.classList.remove("go"); d.leaf.style.setProperty("--rx", "0deg"); d.leaf.textContent = next;
  }
}
export function score(k) {
  const b = board[k]; b.n++; b.out.textContent = String(b.n);
  const s = String(Math.min(999, b.n)).padStart(3, "0");
  b.digits.forEach((d, i) => { d.q = (d.q || Promise.resolve()).then(() => flipTo(d, s[i])); });
}

// ---------------------------------------------------------------- the machines on the floor, in walking order
// Each machine is its own module, ./<id>.js, exporting id, mount(host, { score }), ready() and api. A machine that
// fails to load stays in its crate; the rest of the floor still runs.
const MACHINES = [["gate", "Prompt-injection firewall"], ["vault", "Agent guardrail"], ["xray", "Model supply-chain scanner"],
  ["valves", "Workflow auditor"], ["tower", "Detection lab"], ["tubes", "Zero-trust lab"], ["till", "Receipts"]];
const mods = {};
const floorReady = Promise.all(MACHINES.map(async ([file, name], i) => {
  const bay = el("div", "bay"); bay.id = "bay-" + file; $("floor").append(bay);
  try {
    const m = await import(`./${file}.js`);
    m.mount(bay, { score }); mods[file] = m; await m.ready();
  } catch (e) {
    if (!(e instanceof TypeError) || !String(e.message).match(/import|fetch|module/i)) console.error(e);
    bay.className = "crate"; bay.textContent = "";
    bay.append(el("span", "c-no", String(i + 1)), el("span", "c-nm", name), el("span", "c-what", "Still in its crate. It comes onto the floor next."));
  }
}));

// ---------------------------------------------------------------- for stills and clips
// __m.api stays the firewall's, so the earlier capture scripts still work; __m.m.<file>.api reaches any machine.
window.__m = { frame: step, ready: () => floorReady, get api() { return mods.gate?.api; }, m: mods, score };
if (CAPTURE) document.documentElement.classList.add("capture");
