// Sound, synthesised here (no recordings, nothing fetched). Nothing plays until the visitor's first tap.
// Every sound that carries meaning also has a caption, so the page reads the same with the sound off.
export const A = { ctx: null, out: null, noise: null, on: false, beds: {}, caption: () => {} };

export function start() {
  if (A.ctx) { if (A.ctx.state === "suspended") A.ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  A.ctx = new C(); A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.7 : 0; A.out.connect(A.ctx.destination);
  const b = A.ctx.createBuffer(1, A.ctx.sampleRate * 2, A.ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = 0.97 * last + 0.03 * w; d[i] = i % 2 ? w : last * 6; }   // half white, half brown, interleaved
  A.noise = b; beds();
}
export function setOn(on) { A.on = on; if (on) start(); if (A.out) A.out.gain.setTargetAtTime(on ? 0.7 : 0, A.ctx.currentTime, 0.15); }

const now = () => A.ctx.currentTime;
function env(g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
export function tone(f1, f2, dur, gain, type = "sine", when = 0) {
  if (!A.ctx || !A.on) return; const t = now() + when, o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); env(g, t, 0.006, gain, dur);
  o.connect(g).connect(A.out); o.start(t); o.stop(t + dur + 0.05);
}
export function noise(freq, dur, gain, q = 1, when = 0, type = "bandpass") {
  if (!A.ctx || !A.on) return; const t = now() + when, s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
  s.buffer = A.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, 0.004, gain, dur);
  s.connect(f).connect(g).connect(A.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}

// the moments of the night, each with its caption
export const fx = {
  tap: () => { tone(880, 660, 0.07, 0.12, "triangle"); noise(3000, 0.03, 0.15, 3); },
  step: () => noise(500 + Math.random() * 200, 0.05, 0.05, 2),
  blip: (hi) => tone(hi ? 1320 : 990, null, 0.09, 0.12, "square"),
  buzz: () => { A.caption("the reader buzzes: refused"); tone(110, 100, 0.5, 0.18, "sawtooth"); tone(116, 104, 0.5, 0.12, "sawtooth"); },
  slam: () => { A.caption("the portcullis slams down"); noise(140, 0.6, 0.9, 0.7, 0, "lowpass"); tone(70, 38, 0.5, 0.5); for (let i = 0; i < 6; i++) noise(2400 + i * 300, 0.12, 0.18, 6, 0.03 + i * 0.05); },
  chains: () => { A.caption("chains rattle; the bridge rises"); for (let i = 0; i < 14; i++) noise(1800 + (i % 3) * 400, 0.06, 0.16, 5, i * 0.07); tone(55, 50, 1.2, 0.25, "triangle"); },
  splash: () => noise(900, 0.5, 0.25, 0.6),
  lamp: (ok) => ok ? tone(784, null, 0.35, 0.16, "sine") : tone(330, 300, 0.16, 0.13, "square"),
  shutter: () => { A.caption("the shutter crashes down"); for (let i = 0; i < 10; i++) noise(700 - i * 40, 0.05, 0.2, 3, i * 0.035); noise(120, 0.5, 0.8, 0.8, 0.38, "lowpass"); tone(60, 40, 0.4, 0.4, "sine", 0.38); },
  clunk: () => { A.caption("the vault bolts lock"); noise(200, 0.25, 0.6, 1.5, 0, "lowpass"); tone(90, 70, 0.3, 0.4, "triangle"); noise(3200, 0.04, 0.2, 4, 0.02); },
  strain: () => noise(260, 0.35, 0.18, 2),
  bell: () => { A.caption("the watchtower bell rings"); for (const [f, g] of [[440, 0.3], [440 * 2.76, 0.12], [440 * 5.4, 0.06], [440 * 0.5, 0.15]]) tone(f, f * 0.995, 2.6, g, "sine"); },
  hum: () => tone(220, null, 0.6, 0.06, "sine"),
  quill: () => noise(5200, 0.09, 0.08, 2),
  stamp: () => { A.caption("the record is sealed"); noise(180, 0.25, 0.7, 1, 0, "lowpass"); tone(80, 60, 0.2, 0.35); },
  whoosh: () => noise(600, 0.7, 0.08, 0.5),
  // the break-ins
  port: () => { A.caption("chains run out; the portcullis drops"); for (let i = 0; i < 10; i++) noise(1500 + (i % 3) * 300, 0.05, 0.14, 5, i * 0.04); noise(110, 0.6, 0.9, 0.8, 0.42, "lowpass"); tone(58, 36, 0.5, 0.45, "triangle", 0.42); },
  gate: () => { A.caption("a shutter drops; the way is barred"); for (let i = 0; i < 6; i++) noise(700 - i * 50, 0.05, 0.2, 3, i * 0.03); noise(130, 0.5, 0.8, 0.8, 0.25, "lowpass"); },
  shut: () => { A.caption("a steel shutter slams down"); for (let i = 0; i < 8; i++) noise(760 - i * 50, 0.05, 0.22, 3, i * 0.03); noise(130, 0.55, 0.9, 0.8, 0.3, "lowpass"); tone(62, 38, 0.45, 0.45, "sine", 0.3); },
  refused: () => { tone(110, 100, 0.42, 0.16, "sawtooth"); tone(117, 104, 0.42, 0.1, "sawtooth"); },
  alarm: () => { A.caption("the watchtower bell rings: an alert is raised"); for (const [f, g] of [[440, 0.3], [440 * 2.76, 0.12], [440 * 5.4, 0.06], [440 * 0.5, 0.15]]) tone(f, f * 0.995, 2.2, g, "sine"); },
  slip: () => { A.caption("nothing stops him: he slips through"); noise(520, 0.8, 0.07, 0.5); tone(300, 180, 0.6, 0.05, "triangle"); },
  lost: () => { A.caption("something is carried out"); tone(392, 330, 0.5, 0.1, "triangle"); tone(294, 247, 0.9, 0.09, "triangle", 0.18); },
  door: () => { A.caption("the archive doors open"); tone(140, 120, 0.9, 0.12, "sawtooth"); noise(300, 0.9, 0.08, 1); },
};

// beds: one quiet loop per district, mixed by how close the camera is
function loop(gain) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; s.loop = true; const g = A.ctx.createGain(); g.gain.value = 0; s.connect(g); s.start(); return { s, g }; }
function beds() {
  const c = A.ctx, B = A.beds;
  const mk = (name, build) => { const out = c.createGain(); out.gain.value = 0; out.connect(A.out); build(out); B[name] = out; };
  mk("night", (o) => { const { s, g } = loop(); const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 380; g.gain.value = 0.12; s.disconnect(); s.connect(f).connect(g).connect(o); });   // wind
  mk("gate", (o) => { const { s, g } = loop(); const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.6; g.gain.value = 0.08; s.disconnect(); s.connect(f).connect(g).connect(o); });   // wind through the arch
  mk("water", (o) => { const { s, g } = loop(); const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 520; f.Q.value = 1.8; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.35; lg.gain.value = 260; l.connect(lg).connect(f.frequency); l.start(); g.gain.value = 0.12; s.disconnect(); s.connect(f).connect(g).connect(o); });
  mk("factory", (o) => { const h = c.createOscillator(); h.type = "sawtooth"; h.frequency.value = 55; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 160; const g = c.createGain(); g.gain.value = 0.09; h.connect(f).connect(g).connect(o); h.start(); });
  mk("vault", (o) => { const h = c.createOscillator(); h.frequency.value = 40; const g = c.createGain(); g.gain.value = 0.07; h.connect(g).connect(o); h.start(); });
  mk("tower", (o) => { const { s, g } = loop(); const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1800; g.gain.value = 0.035; s.disconnect(); s.connect(f).connect(g).connect(o); });
  mk("archive", (o) => { const h = c.createOscillator(); h.frequency.value = 98; const g = c.createGain(); g.gain.value = 0.025; h.connect(g).connect(o); h.start(); });
}
export function mix(levels) { if (!A.ctx) return; for (const k in A.beds) A.beds[k].gain.setTargetAtTime(levels[k] ?? 0, A.ctx.currentTime, 0.4); }
// crickets at night: small random chirps, only while the city is drawn
export function crickets(k) { if (!A.ctx || !A.on || k < 0.4 || Math.random() > 0.03 * k) return; const f = 4200 + Math.random() * 600; for (let i = 0; i < 3; i++) tone(f, null, 0.03, 0.025 * k, "sine", i * 0.06); }
