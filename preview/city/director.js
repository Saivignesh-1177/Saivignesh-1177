// The opening: 03:14, one hooded figure, six layers, about forty seconds. Everything here is a function of the clock,
// so the night can be skipped, replayed or filmed frame by frame and always plays the same.
// The six sentences on screen are each layer's own "scene" line from profile.json, with its source.
import { Vector3, MathUtils } from "../vendor/three-0.187.0/three.module.js";
import { fx } from "./snd.js";

const V = (x, y, z) => new Vector3(x, y, z);
export const E = {
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  out: (k) => 1 - Math.pow(1 - k, 3),
  in: (k) => k * k * k,
  sine: (k) => 0.5 - Math.cos(Math.PI * k) / 2,
  // a heavy drop: accelerates, hits, bounces once and settles
  slam: (k) => { if (k < 0.62) return Math.pow(k / 0.62, 2.2); const u = (k - 0.62) / 0.38; return 1 - Math.sin(u * Math.PI) * 0.08 * (1 - u); },
  // overshoot and settle (follow-through)
  back: (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
};
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const span = (t, a, b) => clamp01((t - a) / (b - a));

export function buildOpening(town, cast, layers, sources) {
  const { gate, bridges, factory, bank, tower, court } = town;
  const W = (o, x, y, z) => o.localToWorld(V(x, y, z));
  const I = cast.intruder;
  // ---------------------------------------------------------------- where things are, taken from the town itself
  const reader = W(gate.reader, 0, 0, 0), standGate = W(gate.reader, -0.55, 0, 0.75);
  const facDoor = W(factory.g, 0, 0, 3.15), bankStand = W(bank.g, 0, 0.45, 2.25), ledgerP = W(court.g, 0, 1.75, 2.35);
  const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

  // ---------------------------------------------------------------- the intruder's route: segments with eased speed, and events on the way
  const segs = [], evs = [], marks = {};
  let T = 0, P = V(1.0, 0, 29.4);
  const mark = (n) => (marks[n] = T);
  const wait = (d) => { segs.push({ t0: T, t1: T + d, a: P.clone(), b: P.clone(), mode: "still" }); T += d; };
  const go = (to, speed, mode = "walk", ease = E.sine) => { const d = P.distanceTo(to); const dur = Math.max(0.25, d / speed); segs.push({ t0: T, t1: T + dur, a: P.clone(), b: to.clone(), mode, ease }); T += dur; P = to.clone(); };
  const ev = (fn, dt = 0) => evs.push({ t: T + dt, fn });
  const pose = (o, dt = 0) => ev(() => { for (const k in o) I.set(k, ...(Array.isArray(o[k]) ? o[k] : [o[k]])); }, dt);
  const face = (yaw, dt = 0) => ev(() => (I.yawHold = yaw), dt);
  const free = (dt = 0) => ev(() => (I.yawHold = null), dt);

  // 0 · the title: he comes up the road in the dark, low and careful
  mark("title");
  pose({ crouch: 0.42, lean: 0.1, sway: 0 });
  go(V(1.1, 0, 27.6), 1.35, "creep");
  pose({ look: [0.7, 5] }); pose({ look: [-0.6, 5] }, 0.35); pose({ look: [0, 6] }, 0.65); wait(0.75);
  go(standGate, 1.3, "creep");
  // 1 · identity: the badge, the reader, the portcullis
  mark("identity");
  face(ang(standGate, reader)); pose({ crouch: 0.15 }); wait(0.35);
  pose({ look: [0.5, 7] }); pose({ look: [0.0, 7] }, 0.35); wait(0.55);
  ev(() => (I.badge.visible = true)); pose({ reachR: [1, 8] }); wait(0.45);
  mark("read"); wait(0.85);
  mark("refuse"); wait(0.12);
  mark("slam"); pose({ recoil: [1, 16], armsUp: [0.55, 14], reachR: [0, 10] });
  ev(() => (I.badge.visible = false), 0.25);
  go(V(standGate.x - 0.35, 0, standGate.z + 0.85), 2.2, "still", E.out);
  pose({ recoil: [0.15, 3], armsUp: [0, 3] }); face(1.05); pose({ look: [0.35, 6] }); wait(1.0);
  free(); pose({ look: [0, 5], lookUp: [0.4, 4] }); wait(0.4); pose({ lookUp: [0, 4], crouch: 0.4 });
  // over the wall, west of the gate
  const foot = V(-8.32, 0, 21.32), top = V(-8.05, 4.35, 20.55), down = V(-7.67, 0, 19.66);
  go(foot, 3.6, "run");
  mark("climb"); pose({ crouch: 0.1, armsUp: [1, 6] }); face(ang(foot, V(0, 0, 0)));
  go(top, 2.3, "climb", E.inOut);
  pose({ armsUp: [0, 8], crouch: 0.6 }); go(down, 2.4, "drop", E.in); free();
  pose({ crouch: [1, 20] }); wait(0.25); pose({ crouch: [0.3, 6] });
  // 2 · network: he runs for the bridge, and it rises in front of him
  mark("network");
  const edge = V(0.15, 0, R13(0.15) + 0.35), back = V(0.25, 0, R13(0.25) + 1.15);
  go(V(-4.0, 0, 20.0), 4.6, "run", E.in); go(V(-1.4, 0, 16.8), 5.0, "run", (k) => k); go(edge, 4.0, "run", E.out);
  mark("teeter"); face(Math.PI); pose({ teeter: [1, 9], lean: [0.25, 8] }); wait(1.1);
  pose({ teeter: [0, 4], lean: [-0.15, 5], recoil: [0.4, 6] }); go(back, 1.4, "still", E.out); pose({ recoil: [0, 3], lean: [0, 3] });
  wait(0.4); free();
  // 3 · workload: along the moat to the factories, and the eight lamps
  mark("toFactory");
  const facWay = [V(4.5, 0, 13.4), V(9.0, 0, 11.0), V(facDoor.x - 0.4, 0, facDoor.z + 0.9), facDoor];
  pose({ crouch: 0.25 }); go(facWay[0], 5.2, "run", E.in); go(facWay[1], 5.6, "run", (k) => k); go(facWay[2], 4.8, "run", E.out); go(facWay[3], 1.4, "creep");
  mark("workload"); face(ang(facDoor, W(factory.g, 0, 0, 0))); pose({ crouch: 0.15, reachR: [0.8, 6] }); wait(0.7);
  mark("lamps"); wait(2.35);
  mark("shutter"); pose({ recoil: [1, 14], reachR: [0, 10], armsUp: [0.4, 12] }); go(V(facDoor.x - 0.6, 0, facDoor.z + 0.9), 2, "still", E.out);
  pose({ recoil: [0, 3], armsUp: [0, 3] }); wait(0.6);
  // 4 · data: at the vault (he crossed the moat while we flew over)
  mark("toBank");
  T += 1.1; P = V(bankStand.x - 2.2, 0, bankStand.z + 2.4); segs.push({ t0: T - 0.001, t1: T, a: P.clone(), b: P.clone(), mode: "still" });
  go(V(bankStand.x - 0.5, 0.45, bankStand.z + 0.6), 2.4, "creep"); go(bankStand, 1.2, "creep");
  mark("data"); face(ang(bankStand, W(bank.vault, 0, 0, 0))); pose({ crouch: 0.05, reachR: [1, 6], reachL: [1, 6] }); wait(0.55);
  mark("pull1"); pose({ lean: [-0.35, 10] }); wait(0.35); pose({ lean: [0.1, 8] }); wait(0.45);
  mark("pull2"); pose({ lean: [-0.45, 12] }); wait(0.4); mark("bolts"); pose({ lean: [0, 6] }); wait(0.7);
  pose({ reachR: [0, 5], reachL: [0, 5], recoil: [0.3, 6] }); wait(0.4); free();
  // 5 · detection: out into the plaza, and the searchlight finds him
  mark("toPlaza"); pose({ recoil: 0, crouch: 0.45 });
  const plaza = V(-0.2, 0, 2.7);
  go(V(bankStand.x - 0.9, 0, bankStand.z + 1.4), 2.0, "creep"); go(plaza, 2.0, "creep");
  mark("seen"); face(ang(plaza, W(tower.g, 0, 0, 0))); pose({ crouch: [0.05, 12], shield: [1, 10], recoil: [0.6, 12] }); wait(0.55);
  mark("bell"); wait(1.3);
  pose({ shield: [0.3, 4], recoil: [0.2, 4] }); wait(0.4); free();
  // 6 · evidence: he runs; the archive opens and writes the night down
  mark("evidence"); pose({ shield: [0, 4], recoil: 0, crouch: 0.2 });
  go(V(-5.5, 0, 6.0), 4.4, "run", E.in); go(V(-9.4, 0, 2.0), 4.8, "run", (k) => k); go(V(-13.4, 0, -6), 5, "run", (k) => k);
  mark("gone");
  const END = marks.evidence + 8.0; marks.end = END; marks.rise = END - 2.8;
  segs.sort((a, b) => a.t0 - b.t0);

  function R13(x) { return Math.sqrt(13.4 * 13.4 - x * x); }

  // ---------------------------------------------------------------- captions: the layer's own words, at the layer's moment
  const L = Object.fromEntries(layers.map((l) => [l.id, l]));
  const cap = (id, n) => ({ k: `${n} · ${L[id].title} · ${L[id].question}`, t: L[id].scene, s: "source: " + sources[L[id].scene_src].label });
  const caps = [
    { at: 0, k: "At night", t: "Someone is trying to break in.", s: "Watch each layer of the defence stop him." },
    { at: marks.identity - 0.3, ...cap("identity", 1) },
    { at: marks.network - 0.9, ...cap("network", 2) },
    { at: marks.workload - 1.2, ...cap("workload", 3) },
    { at: marks.data - 1.6, ...cap("data", 4) },
    { at: marks.seen - 0.6, ...cap("detection", 5) },
    { at: marks.evidence + 0.2, ...cap("evidence", 6) },
    { at: marks.rise + 0.4, k: "The city I guard", t: "Six layers, six districts. Tap one to see the work behind it.", s: "Every statement in this city cites its source." },
  ];

  // ---------------------------------------------------------------- camera: keyframes taken from the places, eased, and allowed to settle
  const C = [];
  const key = (t, pos, at, ease = E.inOut) => C.push({ t, pos, at, ease });
  key(0, V(11, 12.5, 42), V(-0.5, 3.6, 18));
  key(1.3, V(10.4, 11.6, 40.6), V(-0.4, 3.4, 18.4));
  key(marks.identity - 0.5, V(7.6, 2.6, 30.4), V(0.4, 2.4, 23.2));
  key(marks.identity + 0.5, V(6.7, 2.05, 28.9), V(0.6, 2.2, 23.6));
  key(marks.slam + 0.9, V(6.3, 2.0, 28.4), V(0.5, 2.3, 23.6));
  key(marks.climb + 0.1, V(-2.6, 3.0, 30.5), V(-8.0, 2.6, 21.6));
  key(marks.climb + 1.6, V(-3.6, 5.6, 28.5), V(-8.0, 3.6, 20.6));
  key(marks.network - 0.9, V(-11.0, 12.5, 25.5), V(-3.5, 0.8, 16.5));
  key(marks.network + 0.4, V(-2.0, 11.0, 15.5), V(-0.6, 0.6, 12.6));
  key(marks.network + 1.6, V(4.9, 5.0, 11.2), V(-0.2, 0.5, 12.9));
  key(marks.teeter + 1.5, V(4.6, 4.8, 11.3), V(-0.2, 0.6, 12.9));
  key(marks.toFactory + 1.1, V(4.4, 6.5, 12.6), V(9.5, 1.0, 9.8));
  key(marks.workload - 0.2, V(facDoor.x - 4.9, 3.0, facDoor.z + 5.5), V(facDoor.x + 0.6, 2.8, facDoor.z - 0.6));
  key(marks.shutter + 0.9, V(facDoor.x - 4.5, 2.9, facDoor.z + 5.0), V(facDoor.x + 0.6, 2.6, facDoor.z - 0.6));
  key(marks.toBank + 1.0, W(bank.g, 0, 13, 13), W(bank.g, 0, 1.5, 1.5));
  key(marks.data - 0.4, V(bankStand.x - 4.6, 2.6, bankStand.z + 2.2), V(bankStand.x + 0.4, 1.8, bankStand.z - 0.4));
  key(marks.bolts + 0.8, V(bankStand.x - 4.2, 2.5, bankStand.z + 2.0), V(bankStand.x + 0.4, 1.8, bankStand.z - 0.4));
  key(marks.toPlaza + 0.6, V(bankStand.x - 5.6, 4.6, bankStand.z + 3.6), V(bankStand.x - 0.6, 1.2, bankStand.z + 0.6));
  key(marks.seen - 0.5, V(7.0, 8.5, 9.5), V(-7.5, 5.0, -3.0));
  key(marks.seen + 0.7, V(6.4, 7.8, 6.6), V(-0.2, 0.7, 2.7));
  key(marks.bell + 1.4, V(6.1, 7.4, 6.3), V(-0.2, 0.8, 2.7));
  key(marks.evidence + 0.4, W(court.g, 2.6, 6.5, 9.5), W(court.g, 0, 1.8, 2.0));
  key(marks.evidence + 1.5, W(court.g, 1.2, 2.6, 6.6), W(court.g, 0, 2.0, 1.4));
  key(marks.evidence + 2.6, W(court.g, 0.25, 2.95, 3.75), W(court.g, 0, 1.6, 2.3));
  key(marks.rise, W(court.g, 0.2, 2.9, 3.65), W(court.g, 0, 1.6, 2.3));
  const endKey = { t: END, pos: V(26, 27, 44), at: V(0, 1, 4), ease: E.inOut }; C.push(endKey);
  const camAt = (t, outPos, outAt) => {
    let i = 0; while (i < C.length - 1 && C[i + 1].t <= t) i++;
    const a = C[i], b = C[Math.min(i + 1, C.length - 1)];
    const k = b === a ? 1 : b.ease(span(t, a.t, b.t));
    outPos.lerpVectors(a.pos, b.pos, k); outAt.lerpVectors(a.at, b.at, k);
    // a hand on the camera: a slow, small drift so nothing is ever perfectly still
    const fw = Math.max(span(t, marks.toFactory - 0.2, marks.toFactory + 0.6) * (1 - span(t, marks.workload - 1.0, marks.workload - 0.2)), span(t, marks.climb - 0.6, marks.climb) * (1 - span(t, marks.network - 1.2, marks.network - 0.3)));
    if (fw > 0) outAt.lerp(V(I.g.position.x, I.g.position.y + 1, I.g.position.z), E.sine(fw) * 0.75);
    outPos.x += Math.sin(t * 0.7) * 0.05; outPos.y += Math.sin(t * 0.53 + 1) * 0.04; outAt.x += Math.sin(t * 0.41) * 0.03;
  };

  // ---------------------------------------------------------------- the town's moving parts, as functions of the clock
  const bridgeS = bridges[0];
  const ledgerLines = [];
  function props(t) {
    // the reader: dark, two amber blinks while it checks, then red
    if (t < marks.read) gate.setReader(0x274233, 0.15);
    else if (t < marks.refuse) { const b = Math.floor((t - marks.read) / 0.24) % 2 === 0; gate.setReader(b ? 0xFFB547 : 0x3a2a10, b ? 0.8 : 0.1); }
    else if (t < marks.end + 3) gate.setReader(0xFF3B2F, 1.1 + 0.25 * Math.sin(t * 10) * (t < marks.slam + 1.5 ? 1 : 0));
    else gate.setReader(0x3DDC84, 0.5);
    // the portcullis: a small lift (anticipation), the drop, the bounce; it rises again at dawn
    const up = gate.port.userData.up;
    let py = up;
    if (t >= marks.slam - 0.18 && t < marks.slam) py = up + 0.12 * E.out(span(t, marks.slam - 0.18, marks.slam));
    else if (t >= marks.slam) py = (up + 0.12) * (1 - E.slam(span(t, marks.slam, marks.slam + 0.42)));
    if (t > marks.end) py = up * E.inOut(span(t, marks.end + 0.5, marks.end + 3.5));
    gate.port.position.y = py;
    // the drawbridge: chains take the strain (a small dip), then both leaves rise; they come down again at dawn
    let lift = 0;
    const r0 = marks.network + 0.55;
    if (t > r0 - 0.25 && t < r0) lift = -0.04 * Math.sin(span(t, r0 - 0.25, r0) * Math.PI);
    else if (t >= r0) lift = 1.25 * E.back(span(t, r0, r0 + 1.25));
    if (t > marks.end) lift *= 1 - E.inOut(span(t, marks.end + 0.5, marks.end + 4));
    for (const leaf of bridgeS.leaves) leaf.rotation.x = -leaf.userData.dir * lift;
    bridgeS.warn.material.color.setHex(lift > 0.2 ? (Math.floor(t * 3) % 2 ? 0xFF3B2F : 0x8a1a14) : 0x3a1512);
    // the eight lamps: one green, then seven reds, one by one
    factory.lamps.forEach((l, i) => {
      const on = t >= marks.lamps + (i === 0 ? 0 : 0.55 + i * 0.22) && t < marks.end + 2;
      l.material.color.setHex(!on ? 0x2a2320 : i === 0 ? 0x3DDC84 : 0xFF3B2F);
    });
    factory.doorLight.intensity = t >= marks.lamps && t < marks.end + 2 ? 4 : 0;
    // the shutter: rolls down in a rush, bounces on the sill; rises at dawn
    let sh = 0.05;
    if (t >= marks.shutter) sh = 0.05 + 0.95 * E.slam(span(t, marks.shutter, marks.shutter + 0.45));
    if (t > marks.end) sh = 1 - 0.95 * E.inOut(span(t, marks.end + 1, marks.end + 3.5));
    factory.slats.scale.y = sh;
    // the vault: the wheel will not turn; the bolts shoot home
    const tug = (m) => t > m && t < m + 0.45 ? Math.sin(span(t, m, m + 0.45) * Math.PI) * 0.06 : 0;
    bank.wheel.rotation.z = tug(marks.pull1) - tug(marks.pull2) * 1.3;
    const bolt = t > marks.bolts ? E.back(span(t, marks.bolts, marks.bolts + 0.25)) : 0;
    bank.bolts.children.forEach((b, i) => { const a = i / 10 * Math.PI * 2; const r = 1.0 + 0.22 * bolt; b.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.18); });
    bank.path.material.opacity = 0.8 * E.inOut(span(t, marks.data - 1.4, marks.data - 0.2)) * (t < marks.end ? 1 : 1 - span(t, marks.end, marks.end + 2));
    // the searchlight: sweeps the town, then finds him and holds; the bell swings
    const head = tower.head, sweep = Math.sin(t * 0.55) * 1.1 + 0.9;
    const tgt = V(Math.sin(sweep) * 10 - 6, 0, Math.cos(sweep) * 10 - 2);
    if (t > marks.seen - 0.35 && t < marks.end) tgt.lerp(I.g.position, E.out(span(t, marks.seen - 0.35, marks.seen + 0.1)));
    head.lookAt(tower.head.parent.localToWorld(V(0, 0, 0)).lerp(tgt, 1));
    head.userData.tgt = tgt;
    tower.spot.intensity = tower.spot.userData.dayOff ? 0 : 420; tower.beam.material.opacity = 0.085;
    tower.pool.position.set(tgt.x, 0.06, tgt.z); tower.pool.material.opacity = t > marks.seen - 0.2 && t < marks.end ? 0.55 : 0.28;
    tower.bell.rotation.z = t > marks.bell ? Math.sin((t - marks.bell) * 9) * 0.5 * Math.exp(-(t - marks.bell) * 0.9) : 0;
    // the archive: doors swing open onto warm light; the ledger fills in
    const open = t > marks.evidence ? E.back(span(t, marks.evidence, marks.evidence + 0.9)) : 0;
    const close = t > marks.end + 1 ? E.inOut(span(t, marks.end + 1, marks.end + 3)) : 0;
    court.doors.forEach((d) => (d.rotation.y = d.userData.sx * 1.3 * open * (1 - close)));
    court.cLight.intensity = 5 * open * (1 - close);
    writeLedger(t);
  }
  const rows = [
    ["03:14:0" + Math.floor(marks.refuse % 10), "gate", "badge refused"],
    ["03:14:" + (10 + Math.floor(marks.teeter % 10)), "bridge", "no route"],
    ["03:14:" + (20 + Math.floor(marks.shutter % 10)), "factory", "1 allowed · 7 denied"],
    ["03:14:" + (20 + Math.floor(marks.bolts % 10)), "vault", "locked"],
    ["03:14:" + (30 + Math.floor(marks.seen % 10)), "watchtower", "seen · alerted"],
  ];
  let ledgerShown = -1, seal = "";
  crypto.subtle?.digest("SHA-256", new TextEncoder().encode(rows.map((r) => r.join(" ")).join("\n"))).then((b) => (seal = [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("")));
  function writeLedger(t) {
    const n = t < marks.evidence + 1.4 ? 0 : Math.min(rows.length + 1, 1 + Math.floor((t - marks.evidence - 1.4) / 0.42));
    if (n === ledgerShown) return; ledgerShown = n;
    const tex = court.page, c = tex.userData.ctx, w = 512, h = 384;
    c.fillStyle = "#F3EAD3"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#c9b99a"; c.lineWidth = 1; for (let y = 70; y < h; y += 44) { c.beginPath(); c.moveTo(24, y); c.lineTo(w - 24, y); c.stroke(); }
    c.fillStyle = "#3a2a1a"; c.font = "600 30px " + '"Instrument Serif", Georgia, serif'; c.fillText("The night of the attempt", 28, 46);
    c.font = "400 19px " + '"Plex Mono", Menlo, monospace';
    for (let i = 0; i < Math.min(n, rows.length); i++) { const r = rows[i]; c.fillStyle = "#2a2018"; c.fillText(`${r[0]}  ${r[1].padEnd(10)} ${r[2]}`, 28, 100 + i * 44); }
    if (n > rows.length) {
      c.save(); c.translate(380, 330); c.rotate(-0.12); c.strokeStyle = "#9E2B2B"; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 44, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#9E2B2B"; c.font = "600 18px " + '"Plex Sans", sans-serif'; c.textAlign = "center"; c.fillText("SEALED", 0, -4); c.font = "400 12px " + '"Plex Mono", monospace'; c.fillText((seal || "sha-256").slice(0, 10), 0, 16); c.restore();
      c.fillStyle = "#5a4a3a"; c.font = "400 15px " + '"Plex Mono", monospace'; c.fillText("sha-256 " + (seal ? seal.slice(0, 24) + "…" : ""), 28, 352);
    }
    tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sounds on cue (each fires once as the clock passes it)
  const cues = [
    [marks.read + 0.0, () => fx.blip()], [marks.read + 0.48, () => fx.blip()], [marks.refuse, fx.buzz], [marks.slam, fx.slam],
    [marks.network + 0.3, fx.chains], [marks.teeter + 0.1, () => fx.splash()],
    [marks.lamps, () => fx.lamp(true)], ...[1, 2, 3, 4, 5, 6, 7].map((i) => [marks.lamps + 0.55 + i * 0.22, () => fx.lamp(false)]), [marks.shutter, fx.shutter],
    [marks.pull1, fx.strain], [marks.pull2, fx.strain], [marks.bolts, fx.clunk],
    [marks.seen - 0.2, () => fx.hum()], [marks.bell, fx.bell], [marks.evidence, fx.door],
    ...rows.map((_, i) => [marks.evidence + 1.4 + i * 0.42, fx.quill]), [marks.evidence + 1.4 + rows.length * 0.42, fx.stamp], [marks.rise, fx.whoosh],
  ];

  // ---------------------------------------------------------------- the intruder at time t
  let lastT = 0, cueI = 0, evI = 0;
  function reset() { lastT = 0; cueI = 0; evI = 0; ledgerShown = -1; I.yawHold = null; for (const k in I.P.target) { I.P.target[k] = 0; I.P.cur[k] = 0; } I.P.last = null; I.badge.visible = false; I.g.visible = true; }
  function intruderAt(t, dt) {
    let s = segs[0]; for (const x of segs) if (x.t0 <= t) s = x;
    const k = s.mode === "still" && s.a.equals(s.b) ? 1 : (s.ease || E.sine)(span(t, s.t0, s.t1));
    const p = V(0, 0, 0).lerpVectors(s.a, s.b, k);
    if (s.mode === "climb") { p.lerpVectors(s.a, s.b, E.inOut(span(t, s.t0, s.t1))); p.y = s.b.y * E.inOut(span(t, s.t0, s.t1)); }
    if (s.mode === "drop") p.y = s.a.y * (1 - E.in(span(t, s.t0, s.t1)));
    const moving = s.mode !== "still" && t < s.t1;
    let yaw = I.yawHold;
    if (yaw == null) { const d = V(0, 0, 0).subVectors(s.b, s.a); yaw = d.lengthSq() > 1e-4 ? Math.atan2(d.x, d.z) : I.g.rotation.y; }
    const cur = I.g.rotation.y, diff = Math.atan2(Math.sin(yaw - cur), Math.cos(yaw - cur));
    I.place(p.x, p.z, cur + diff * (1 - Math.exp(-9 * dt)), dt, moving && s.mode === "run");
    I.g.position.y = p.y;
    if (s.mode === "climb" && moving) { I.set("armsUp", 0.6 + 0.4 * Math.sin(t * 14)); }
    I.g.visible = t < marks.gone + 0.2;
  }
  function update(t, dt) {
    if (t < lastT) reset();
    while (evI < evs.length && evs[evI].t <= t) evs[evI++].fn();
    while (cueI < cues.length && cues[cueI][0] <= t) { if (t - cues[cueI][0] < 0.3) cues[cueI][1](); cueI++; }
    intruderAt(t, dt); props(t); lastT = t;
  }
  evs.sort((a, b) => a.t - b.t); cues.sort((a, b) => a[0] - b[0]);
  const setEnd = (pos, at) => { endKey.pos.copy(pos); endKey.at.copy(at); };
  return { dur: END, marks, caps, camAt, update, reset, setEnd };
}
