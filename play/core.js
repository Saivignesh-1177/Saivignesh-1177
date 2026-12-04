// The shared workshop: one clock for every moving part, synthesised sound, the scoreboard, and the facts from profile.json.
// Everything runs on this device. Nothing typed on this page is sent anywhere, stored, or logged.
export const Q = new URLSearchParams(location.search);
export const CAPTURE = Q.has("capture");                            // stills and clips step the clock by hand
export const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const clamp01 = (k) => Math.max(0, Math.min(1, k));
export const ease = (k) => 1 - Math.pow(1 - k, 3);
export const fmt = (x) => x.toFixed(3).replace(/0+$/, "").replace(/\.$/, "") || "0";
export const clip = (s, n) => { const a = [...s]; return a.length > n ? a.slice(0, n).join("") + "…" : s; };

// ---------------------------------------------------------------- one clock for every moving part
let now = 0;
const jobs = new Set();
export const springs = new Set();
export const T = (s) => (CALM ? s * 0.12 : s);
export function tween(dur, fn, delay = 0) { return new Promise((res) => jobs.add({ t0: now + T(delay), dur: T(dur), fn, res })); }
export const later = (delay, fn) => tween(0, (k) => k >= 1 && fn(), delay);
export function step(dt) {
  now += dt;
  for (const j of jobs) {
    if (now < j.t0) continue;
    const k = j.dur > 0 ? clamp01((now - j.t0) / j.dur) : 1;
    j.fn(k);
    if (k >= 1) { jobs.delete(j); j.res(); }
  }
  for (const s of springs) s.step(dt);
}
if (!CAPTURE) { let last = performance.now(); const loop = (t) => { step(Math.min(0.05, (t - last) / 1000)); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

// ---------------------------------------------------------------- sound, synthesised here: clicks, clacks, a motor, a stamp
export const S = { on: true, ctx: null, out: null, noise: null, lastTick: 0 };
export function ac() {
  if (!S.on || CAPTURE) return null;
  if (!S.ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    S.ctx = new C(); S.out = S.ctx.createGain(); S.out.gain.value = 0.6; S.out.connect(S.ctx.destination);
    const b = S.ctx.createBuffer(1, S.ctx.sampleRate * 0.5, S.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    S.noise = b;
  }
  if (S.ctx.state === "suspended") S.ctx.resume();
  return S.ctx;
}
export function burst(freq, dur, gain, q = 1.2, when = 0) {
  const c = ac(); if (!c) return; const t = c.currentTime + when;
  const src = c.createBufferSource(); src.buffer = S.noise;
  const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(S.out); src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.02);
}
export function tone(f1, f2, dur, gain, type = "sine", when = 0) {
  const c = ac(); if (!c) return; const t = c.currentTime + when;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(S.out); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  key: () => { burst(2400, 0.035, 0.5, 2); tone(160, 90, 0.06, 0.18, "triangle"); },
  tick: () => { const c = ac(); if (!c || c.currentTime - S.lastTick < 0.035) return; S.lastTick = c.currentTime; burst(5200, 0.012, 0.16, 3); },
  clack: (when = 0) => { burst(1500, 0.05, 0.45, 1.5, when); tone(240, 120, 0.07, 0.16, "triangle", when); },
  flipBack: (when = 0) => burst(2600, 0.03, 0.12, 2, when),
  slide: () => { burst(900, 0.09, 0.25, 0.8); burst(3000, 0.02, 0.3, 2, 0.08); },
  drop: (when = 0) => tone(900, 300, 0.09, 0.08, "sine", when),
  motor: (dur) => { const c = ac(); if (!c) return; const t = c.currentTime;
    const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(130, t + dur * 0.4); o.frequency.linearRampToValueAtTime(80, t + dur);
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.08); g.gain.setValueAtTime(0.09, t + dur - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(S.out); o.start(t); o.stop(t + dur + 0.05); },
  print: () => { for (let i = 0; i < 9; i++) burst(3800 + (i % 2) * 900, 0.018, 0.18, 4, i * 0.045); },
  stamp: () => { tone(110, 45, 0.22, 0.5, "sine"); burst(700, 0.12, 0.6, 0.7); },
  verdict: (v) => {
    if (v === "block") { tone(196, 0, 0.22, 0.12, "square"); tone(164, 0, 0.3, 0.12, "square", 0.2); }
    else if (v === "review") { tone(660, 0, 0.16, 0.1, "triangle"); tone(520, 0, 0.22, 0.1, "triangle", 0.15); }
    else { tone(880, 0, 0.3, 0.09); tone(1320, 0, 0.45, 0.07, "sine", 0.09); }
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, 0.35, 0.09, "triangle", i * 0.09)),
};

// ---------------------------------------------------------------- the scoreboard, shared by every machine
const tally = {}, outs = {};
export function scoreboard(host, labels) {
  for (const [k, label] of labels) {
    const d = el("div", "counter c-" + k), o = el("output", null, "0");
    d.append(el("span", null, label), o); host.append(d); tally[k] = 0; outs[k] = o;
  }
}
export function bump(k) {
  tally[k]++; const o = outs[k]; o.textContent = String(tally[k]);
  tween(0.4, (t) => { o.style.transform = `scale(${1 + 0.45 * (1 - ease(t))})`; });
}

// ---------------------------------------------------------------- facts: profile.json is the only source for claims about me
export const profile = fetch(new URL("profile.json", import.meta.url)).then((r) => r.json());
export async function claim(node, srcId) {
  const p = await profile, work = p.layers.flatMap((l) => l.work).find((w) => w.src === srcId), src = p.sources[srcId];
  if (!work) return;
  node.textContent = work.text + " ";
  const a = el("a", null, "Source: " + src.label); a.href = src.url; node.append(a);
}

// on a phone the stages are stacked, so the page follows a run from one stage to the next
export function follow(id) {
  if (innerWidth >= 860) return;
  const e = $(id), from = scrollY, to = Math.max(0, e.getBoundingClientRect().top + scrollY - 14);
  if (Math.abs(to - from) < 4) return;
  tween(0.45, (k) => scrollTo(0, from + (to - from) * ease(k)));
}
