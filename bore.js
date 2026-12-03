// The descent as a place: one 3D bore through six membranes. Scroll is depth; the visitor is the request.
// No libraries. Without 3D transforms, with reduced motion, or by choice, the document view stands in.

(() => {  // own scope: app.js shares the page's globals
const root = document.documentElement;
const bore = document.getElementById("bore"), sw = document.getElementById("view");
const can3d = !!bore && CSS.supports("transform-style", "preserve-3d") && CSS.supports("perspective", "1px");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = { get: () => { try { return localStorage.getItem("view"); } catch { return null; } },
                set: (v) => { try { localStorage.setItem("view", v); } catch { /* private mode: choice lasts this visit */ } } };

const view = bore?.querySelector(".view"), space = bore?.querySelector(".space");
const items = bore ? [...bore.querySelectorAll(".it")] : [];
const walls = bore ? [...bore.querySelectorAll(".wall")] : [];
const spacer = document.getElementById("spacer"), reticle = bore?.querySelector(".reticle");
const hn = document.getElementById("h-n"), hname = document.getElementById("h-name"), hreq = document.getElementById("h-req");
const gauge = new Map(bore ? [...bore.querySelectorAll(".hud-gauge li")].map((li) => [li.dataset.for, li]) : []);
const K = 3.8;                     // depth units per pixel scrolled between stops
let stops = [], HOLD = 0;          // each depth where something stands, held for HOLD px of scroll so it can be read

// Scroll is depth, but the camera rests at every plate: approach, hold, approach.
function camAt(y) {
  let s = 0, prev = 0;
  for (const z of stops) {
    const run = (z - prev) / K;
    if (y < s + run) return prev + (y - s) * K;
    s += run;
    if (y < s + HOLD) return z;
    s += HOLD; prev = z;
  }
  return prev;
}
function scrollFor(z) {
  let s = 0, prev = 0;
  for (const q of stops) { s += (q - prev) / K; if (q >= z) return s; s += HOLD; prev = q; }
  return s;
}
const Z = [], X = [], Y = [], W = [];  // per item: depth, offsets on the focal plane, and whether it is a membrane
let P = 900, D = 7000, Wt = 0, Ht = 0, total = 0, cam = 0, on = false, raf = 0, introAt = 0, here = -1;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function layout() {
  const w = innerWidth, h = innerHeight, wide = w > 900;
  P = wide ? 900 : 640;
  view.style.perspective = P + "px";
  // Plates of one layer share a stop: up to four in a 2x2 on wide screens, two stacked on phones,
  // as many as fit the screen's height. Fewer stops, shorter scroll, no claim dropped.
  let z = 0, group = null;
  const cols = wide ? 2 : 1, most = wide ? 4 : 2, gy = 18, xoff = Math.min(w * 0.22, 330), room = h * 0.74;
  const rowsOf = (list) => { const rows = []; for (let k = 0; k < list.length; k += cols) rows.push(list.slice(k, k + cols)); return rows; };
  const tall = (list) => rowsOf(list).reduce((t, row) => t + Math.max(...row.map((j) => items[j].offsetHeight)) + gy, -gy);
  const flush = () => {
    if (!group) return;
    let y = -tall(group.list) / 2;
    for (const row of rowsOf(group.list)) {
      const rh = Math.max(...row.map((j) => items[j].offsetHeight));
      row.forEach((j, k) => { X[j] = row.length === 2 ? (k ? xoff : -xoff) : 0; Y[j] = y + rh / 2; });
      y += rh + gy;
    }
    group = null;
  };
  items.forEach((el, i) => {
    const prev = items[i - 1], c = el.classList, mem = c.contains("mem");
    const plate = c.contains("plate") && !c.contains("wide");
    W[i] = mem; X[i] = 0; Y[i] = 0;
    if (plate && group && group.layer === el.dataset.layer && group.list.length < most && tall([...group.list, i]) <= room) {
      group.list.push(i); Z[i] = z; return;
    }
    flush();
    const gap = i === 0 ? 0 : mem || prev.classList.contains("mem") ? 1200 : c.contains("head") ? 850 : 700;
    z += gap; Z[i] = z;
    if (plate) group = { layer: el.dataset.layer, list: [i] };
  });
  flush();
  total = z;  // the last plate lands on the focal plane at the bottom of the scroll
  stops = [...new Set(Z)];
  HOLD = Math.round(h * 0.24);
  spacer.style.height = Math.round(scrollFor(total) + HOLD + h) + "px";
  Wt = wide ? Math.min(w * 1.15, 1700) : w * 1.25; Ht = wide ? h * 1.25 : h * 1.1;
  D = Math.max(6000, P * 8);
  const z0 = P * 0.6;
  const place = [[-Wt / 2, -Ht / 2, "rotateY(90deg)"], [Wt / 2, -Ht / 2, "rotateY(90deg)"],
                 [-Wt / 2, -Ht / 2, "rotateX(-90deg)"], [-Wt / 2, Ht / 2, "rotateX(-90deg)"]];
  walls.forEach((el, k) => {
    const side = k < 2;
    el.style.width = (side ? D : Wt) + "px"; el.style.height = (side ? Ht : D) + "px";
    el.style.transform = `translate3d(${place[k][0]}px, ${place[k][1]}px, ${z0}px) ${place[k][2]}`;
  });
  draw(true);
}

let last = performance.now(), dt = 0;
function draw(force) {
  const target = camAt(scrollY);
  if (!force && !introAt && cam === target) return;  // at rest: nothing moves, nothing is written
  cam = reduced || force || Math.abs(target - cam) < 0.5 ? target : cam + (target - cam) * (1 - Math.exp(-dt * 9));
  let c = cam;
  if (introAt) {  // the opening fall: start far above the surface and drop into the bore
    const k = clamp((performance.now() - introAt) / 2400), ease = 1 - Math.pow(1 - k, 3);
    c -= 4200 * (1 - ease);
    if (k >= 1) { introAt = 0; bore.classList.remove("intro"); }
  }
  const ring = 420;
  walls.forEach((el, k) => {
    const off = -(c % ring);
    el.style.backgroundPosition = k < 2 ? `${off}px 0` : `0 ${off}px`;
  });
  let nearest = -1, focal = 1e9;
  for (let i = 0; i < items.length; i++) {
    const el = items[i], r = Z[i] - c, mem = W[i];
    // Only what is near is solid: far plates are not drawn, far membranes glow faintly down the bore.
    const a = mem ? clamp((r + P * 0.55) / (P * 0.4)) * (0.22 + 0.78 * clamp((1900 - r) / 900)) * clamp((26000 - r) / 6000)
                  : clamp((r + P * 0.45) / (P * 0.35)) * clamp((900 - r) / 450);
    if (a <= 0) {  // stays focusable (keyboard order), just not drawn or clickable
      if (el.style.opacity !== "0") { el.style.opacity = "0"; el.style.pointerEvents = "none"; }
      continue;
    }
    el.style.opacity = a.toFixed(3);
    el.style.pointerEvents = a > 0.5 && r > -P * 0.25 ? "auto" : "none";
    el.style.transform = `translate(-50%, -50%) translate3d(${X[i]}px, ${Y[i].toFixed(1)}px, ${(-r).toFixed(1)}px)`;
    if (mem) el.style.setProperty("--o", clamp(1 - r / 2600).toFixed(3));
    if (nearest < 0 && r > -P * 0.3) nearest = i;
    focal = Math.min(focal, Math.abs(r));
  }
  // An attack belongs to its membrane: once you are well past it (not just flying to it), stand down.
  if (!atk.hidden && mem && Math.abs(Z[items.indexOf(mem)] - c) > 1800) stand(false);
  reticle.style.opacity = (0.15 + 0.85 * clamp((focal - 150) / 450)).toFixed(2);  // dim when a plate is being read
  if (nearest >= 0 && nearest !== here) {
    here = nearest;
    const it = items[nearest];
    hn.textContent = it.dataset.n; hname.textContent = it.dataset.title;
    root.dataset.layer = it.dataset.layer;
    gauge.forEach((li, id) => li.toggleAttribute("aria-current", id === it.dataset.layer));
  }
}

function loop(now) {
  dt = Math.min(0.1, (now - last) / 1000); last = now;
  draw(false);
  raf = requestAnimationFrame(loop);
}

// Same depth in both views: the layer you are in is the layer you land on.
function enter(fromUser) {
  const at = [...document.querySelectorAll("main .layer")].find((s) => s.getBoundingClientRect().bottom > innerHeight / 2);
  on = true; root.classList.add("in-bore"); bore.hidden = false;
  sw.textContent = "Read as a document";
  layout();
  const want = location.hash.slice(1) || (at && at.id !== "top" ? at.id : "");
  const i = want ? items.findIndex((el) => el.dataset.layer === want) : -1;
  scrollTo(0, i > 0 ? scrollFor(Z[i]) : 0);
  if (!fromUser && !reduced && scrollY < 10) { introAt = performance.now(); bore.classList.add("intro"); }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
}

function leave() {
  const layer = items[here]?.dataset.layer;
  on = false; cancelAnimationFrame(raf); stand(false);
  root.classList.remove("in-bore"); bore.hidden = true;
  sw.textContent = "Enter the descent";
  const target = document.getElementById(layer === "surface" ? "top" : layer);
  (target || document.body).scrollIntoView();
}

// ---- Attack this layer: replay the recorded lab result -------------------------------------------
const atk = document.getElementById("attack"), atkH = document.getElementById("atk-h");
const atkMoves = document.getElementById("atk-moves"), atkOut = document.getElementById("atk-out");
const VERDICT = { held: "Control held", finding: "Finding — recorded", design: "Allowed by design", nothing: "Answered — nothing visible" };
const moves = typeof LAB_RUN === "object" ? LAB_RUN.stages.flatMap((s) => s.moves) : [];
let run = 0, mem = null;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));

let opener = null;
function attack(layer, button) {
  opener = button; mem = button.closest(".mem");
  root.classList.add("hostile");
  atk.hidden = false;
  atkH.textContent = `Hostile request · ${mem.dataset.n} ${mem.dataset.title}`;
  atkMoves.replaceChildren();
  const list = moves.filter((m) => m.layer === layer);
  const pick = (b, fn) => { atkMoves.querySelectorAll("button").forEach((x) => x.removeAttribute("aria-pressed")); b.setAttribute("aria-pressed", "true"); fn(); };
  if (layer === "evidence") {
    const b = el("button", "move", "Change one byte of profile.json and check the seal");
    b.type = "button"; b.addEventListener("click", () => pick(b, tamper)); atkMoves.append(b); pick(b, tamper);
  } else {
    list.forEach((m, k) => {
      const b = el("button", "move", m.label); b.type = "button";
      b.addEventListener("click", () => pick(b, () => replay(m)));
      atkMoves.append(b);
      if (k === 0) pick(b, () => replay(m));
    });
  }
  atkMoves.querySelector("button")?.focus({ preventScroll: true });
}

function stand(refocus = true) {
  const was = atk && !atk.hidden;
  run++; root.classList.remove("hostile"); if (atk) atk.hidden = true;
  if (was && refocus) opener?.focus({ preventScroll: true });
  if (hreq) hreq.textContent = "GET /";
}

async function replay(m) {
  const id = ++run;
  hreq.textContent = m.label;
  atkOut.replaceChildren();
  const term = el("pre", "term"); atkOut.append(term);
  term.append(el("span", "cmd", "$ " + m.cmd + "\n"));
  for (const line of m.out) {
    await wait(260); if (id !== run) return;
    term.append(el("span", /FINDING|RISK/.test(line) ? "bad" : /403|401|refused|denied|blocked|Permission/i.test(line) ? "no" : "", line + "\n"));
  }
  await wait(300); if (id !== run) return;
  verdict(m.verdict, VERDICT[m.verdict], m.control, m.why, m.seen, m.ref);
}

function verdict(kind, label, control, why, seen, ref) {
  const v = el("div", "verdict v-" + kind);
  v.append(el("p", "stampv", label), el("p", "ctl", "Control · " + control), el("p", "", why));
  if (seen) v.append(el("p", "seen", "Defender saw · " + seen));
  const src = el("a", "src src-repo", "Evidence · " + ref + " · recorded " + (LAB_RUN.date || ""));
  src.href = LAB_RUN.evidence; v.append(src);
  atkOut.append(v);
  if (mem) { mem.classList.remove("struck"); void mem.offsetWidth; mem.classList.add("struck", "k-" + kind); }
  thud(kind === "held");
}

// The one attack that runs live: your browser hashes the record, then a copy with one byte changed.
async function tamper() {
  const id = ++run;
  const seal = document.getElementById("seal");
  hreq.textContent = "PUT /profile.json";
  atkOut.replaceChildren();
  const term = el("pre", "term"); atkOut.append(term);
  const say = (t, cls) => term.append(el("span", cls || "", t + "\n"));
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  try {
    say("$ sha256 profile.json", "cmd");
    const buf = await (await fetch(seal.dataset.src, { cache: "no-store" })).arrayBuffer();
    const real = hex(await crypto.subtle.digest("SHA-256", buf));
    await wait(300); if (id !== run) return;
    say(real + (real === seal.dataset.digest ? "   matches the seal" : "   DOES NOT match the seal"), real === seal.dataset.digest ? "" : "bad");
    const copy = new Uint8Array(buf.slice(0));
    let at = copy.length >> 1;
    while (at < copy.length - 1 && !/[a-z0-9]/i.test(String.fromCharCode(copy[at]))) at++;  // a visible character
    const was = String.fromCharCode(copy[at]);
    copy[at] ^= 1;
    say(`$ flip one bit of byte ${at.toLocaleString("en")}: "${was}" → "${String.fromCharCode(copy[at])}"`, "cmd");
    const forged = hex(await crypto.subtle.digest("SHA-256", copy));
    await wait(400); if (id !== run) return;
    const differ = [...forged].filter((ch, k) => ch !== real[k]).length;
    say(forged + "   seal broken", "no");
    verdict("held", "Seal broken — tamper detected", "SI-7 · AU-9",
      `One bit in ${copy.length.toLocaleString("en")} bytes changed ${differ} of the 64 digits of the hash. An altered record no longer matches the seal printed on every page.`,
      "This ran in your browser just now. Nothing was sent anywhere.", "SHA-256 of profile.json");
  } catch {
    say("Could not fetch profile.json here. Open the site over http to run this live.", "no");
  }
}

// ---- Sound: off until asked. A low tone that falls with depth, a thud when a control holds --------
let audio = null, tone = null;
const soundBtn = document.getElementById("sound");
function sound() {
  if (!audio) {
    audio = new AudioContext();
    const g = audio.createGain(); g.gain.value = 0; g.connect(audio.destination);
    const o = audio.createOscillator(); o.type = "sine"; o.connect(g); o.start();
    tone = { o, g };
  }
  const now = !soundBtn.matches("[aria-pressed=true]");
  soundBtn.setAttribute("aria-pressed", String(now)); soundBtn.textContent = now ? "Sound on" : "Sound off";
  if (now) audio.resume();
  tone.g.gain.setTargetAtTime(now ? 0.035 : 0, audio.currentTime, 0.3);
}
function thud(held) {
  if (!audio || soundBtn.getAttribute("aria-pressed") !== "true") return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.frequency.setValueAtTime(held ? 90 : 220, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35);
  g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.45);
}
setInterval(() => { if (tone && on) tone.o.frequency.setTargetAtTime(64 - 30 * clamp(cam / total), audio.currentTime, 0.4); }, 200);

// ---- Wiring --------------------------------------------------------------------------------------
if (can3d) {
  sw.hidden = false;
  sw.addEventListener("click", () => { if (on) { store.set("doc"); leave(); } else { store.set("bore"); if (location.hash === "#doc") history.replaceState(null, "", location.pathname + location.search); enter(true); } });
  bore.addEventListener("click", (ev) => { const b = ev.target.closest(".hit"); if (b) attack(b.dataset.layer, b); });
  document.getElementById("atk-close").addEventListener("click", () => stand());
  addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !atk.hidden) stand(); });
  soundBtn.addEventListener("click", sound);
  addEventListener("resize", () => { if (!on) return; const keep = here; layout(); if (keep >= 0) { scrollTo(0, scrollFor(Z[keep])); draw(true); } });
  addEventListener("hashchange", () => {
    if (location.hash === "#doc") { if (on) { store.set("doc"); leave(); } return; }
    const i = items.findIndex((el) => el.dataset.layer === location.hash.slice(1));
    if (on && i >= 0) scrollTo(0, scrollFor(Z[i]));
  });
  // Keyboard users: whatever takes focus is flown to the focal plane.
  space.addEventListener("focusin", (ev) => {
    const i = items.indexOf(ev.target.closest(".it"));
    if (i >= 0) scrollTo(0, scrollFor(Z[i]));
  });
  const choice = store.get();
  if (location.hash === "#doc" || choice === "doc" || (reduced && choice !== "bore")) sw.textContent = "Enter the descent";
  else enter(false);
}
})();
