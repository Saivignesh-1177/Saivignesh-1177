// The factory floor: a split-flap scoreboard over the walkway, the machines along it, the crates still being unpacked.
// Everything runs on this device. Nothing typed here is sent anywhere, stored, or logged.
import { $, el, S, sfx, step, profile, tween, burst, CAPTURE } from "../core.js";
import * as gate from "./gate.js";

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

// ---------------------------------------------------------------- the machines on the floor
gate.mount($("bay-firewall"), { score });
const CRATES = ["Agent guardrail", "Model supply-chain scanner", "Workflow auditor", "Detection lab", "Zero-trust lab", "Receipts printer"];
CRATES.forEach((n, i) => {
  const c = el("div", "crate"); c.append(el("span", "c-no", String(i + 2)), el("span", "c-nm", n), el("span", "c-what", "Still in its crate. It comes onto the floor next."));
  $("crates").append(c);
});

// ---------------------------------------------------------------- for stills and clips
window.__m = { frame: step, ready: () => gate.ready(), get api() { return gate.api; }, score };
if (CAPTURE) document.documentElement.classList.add("capture");
