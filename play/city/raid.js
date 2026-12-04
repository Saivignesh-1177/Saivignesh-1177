// The break-ins: the visitor picks an attack and sets one switch per layer; the intruder walks the attack's route and
// each step answers by its switch. This is a model, not a recording, and says so. A step marked "real rule" runs the
// tool's own rule (the ports in ../firewall, ../guardrail, ../scanner, ../auditor, ../detection) on an input taken
// from that repository's own tests, and the run follows what the rule answers. Everything is a function of the run's
// own clock, so a run can be stopped, replayed or filmed.
import { Group, Mesh, BoxGeometry, SphereGeometry, MeshBasicMaterial, PointLight, Vector3, MathUtils, Ray, Box3, Raycaster } from "../vendor/three-0.187.0/three.module.js";
import { E } from "./director.js";
import { fx } from "./snd.js";
import { mat, sign } from "./kit.js";
import { R } from "./town.js";

const V = (x, y, z) => new Vector3(x, y, z);
const span = (t, a, b) => MathUtils.clamp((t - a) / (b - a), 0, 1);
// the gate's own shops are built in town.js, with these sizes (w, h, d)
const GATE_SHOPS = { "identity:0": [3.0, 3.6, 2.6], "identity:1": [3.0, 3.8, 2.6], "identity:2": [2.6, 3.0, 2.4] };

// ---------------------------------------------------------------- the real rules, loaded only when a run needs them
const RULES = {
  async firewall(input, want) {
    const { scan } = await import("../firewall/pifw.js");
    const r = scan(input), ids = r.findings.map((f) => f.rule_id);
    const ok = r.verdict === want.verdict && want.rules.every((x) => ids.includes(x));
    return { ok, said: `${r.verdict === "block" ? "blocked" : r.verdict}: ${r.findings.length} of its rules matched (${r.findings.map((f) => `${f.name}, ${f.rule_id}`).join("; ")}), score ${r.score}` };
  },
  async guardrail(input, want) {
    const { Guard, ToolPolicy, Session } = await import("../guardrail/guardrails.js");
    const g = new Guard({ http_get: ToolPolicy({ risk: "low", allowed_domains: ["example.com"] }) }, () => 0);   // the policy of the repo's own URL tests
    const d = g.check(new Session(), "http_get", { url: input });
    return { ok: d.action === want.action, said: `${d.action === "deny" ? "refused" : d.action}: ${d.reason}` };
  },
  async scanner(input, want) {
    const { scanPickleBytes } = await import("../scanner/modelscan.js");
    const refs = Object.fromEntries(scanPickleBytes(Uint8Array.from(input, (c) => c.charCodeAt(0))).map((i) => [i.ref, i.severity]));
    const ok = JSON.stringify(refs) === JSON.stringify(want.refs);
    return { ok, said: Object.entries(refs).map(([k, v]) => `flagged the hidden call ${k} as ${v}`).join(", ") || "nothing found" };
  },
  async auditor(input, want) {
    const { auditText } = await import("../auditor/ghaudit.js");
    const f = auditText(input).findings, hit = f.find((x) => x.rule === want.rule && x.severity === want.severity);
    return { ok: !!hit, said: hit ? `rated ${hit.severity} (${hit.rule}): ${hit.message}` : `no ${want.rule} finding` };
  },
  async detection(input, want) {
    const [{ loadRules, loads, run }, proof] = await Promise.all([import("../detection/detlab.js"), fetch(new URL("../detection/proof.json", import.meta.url)).then((r) => r.json())]);
    const ev = loads(JSON.stringify({ UtcTime: "2026-10-30T10:08:00Z", product: "linux", EventID: "execve", CommandLine: input }));
    const hit = run(loadRules(proof.rules), [ev]).find((a) => a.rule_id === want.rule);
    return { ok: !!hit, said: hit ? `alarm raised: ${hit.title} (${hit.rule_id}, ${hit.level})` : `no ${want.rule} alert` };
  },
};
export function runRule(rule) { return RULES[rule.tool](rule.input, rule.expect).catch((e) => ({ ok: false, said: "the rule could not run here: " + e.message })); }

export function buildRaids({ scene, town, intruder: I, OUT, P, data, RAIDS, DEF, viewOf = () => null }) {
  const FD = Object.fromEntries((DEF?.defences || []).map((x) => [x.id, x])), FO = town.fort?.out || {};
  // ---------------------------------------------------------------- the effects, made once (a light added later would recompile every shader)
  const flash = new PointLight(0xFF3B2F, 0, 10, 1.6); scene.add(flash);
  const steel = mat(0x7d868f, 0.35, 0.8);
  const shutter = new Group(); scene.add(shutter); shutter.visible = false;
  const slats = new Group(); shutter.add(slats);
  for (let i = 0; i < 9; i++) slats.add(Object.assign(new Mesh(new BoxGeometry(1.5, 0.22, 0.06), steel), { castShadow: true })).children.at(-1).position.set(0, -0.12 - i * 0.23, 0);
  const lintel = new Mesh(new BoxGeometry(1.7, 0.2, 0.18), mat(0x2a2c30, 0.45, 0.75)); lintel.position.y = 0.05; shutter.add(lintel);
  const prize = new Mesh(new BoxGeometry(0.26, 0.2, 0.2), new MeshBasicMaterial({ color: 0xFFC46B, toneMapped: false })); prize.visible = false; scene.add(prize);
  const orb = new Mesh(new SphereGeometry(0.11, 12, 8), new MeshBasicMaterial({ color: 0xFFE08A, toneMapped: false })); orb.visible = false; scene.add(orb);
  const stamp = sign("WRITTEN DOWN", { w: 1.6, h: 0.42, bg: "#F3EAD3", fg: "#9E2B2B", px: 80, sub: "sealed · sha-256", lit: true }); stamp.visible = false; scene.add(stamp);
  for (const m of [prize, orb, stamp]) m.raycast = () => {};
  shutter.traverse((c) => (c.raycast = () => {}));

  // ---------------------------------------------------------------- where a step happens: the door of its place, and which way is out
  // a step with a defence happens at that defence: the gatehouse drops its portcullis; a structure of the fort shuts
  // its own gate; the moat (the bridges), the beacons (which answer from the hills) and the ledger keep the district's place
  const AT_PLACE = new Set(["moat", "beacons", "ledger"]);
  function siteOf(id, def) {
    if (def === "gatehouse" && town.gate) {
      const g = town.gate.g; g.updateMatrixWorld(true);
      // he comes from outside, through the barbican's yard, as the poisoned request does; the portcullis drops in front of him
      const door = g.localToWorld(V(0, 0, 0.95)); door.y = 0; const out = V(door.x, 0, door.z).normalize();
      return { kind: "portcullis", door, out, side: V(out.z, 0, -out.x), w: 3.2, h: 3.6 };
    }
    if (def && !AT_PLACE.has(def) && FO["def:" + def]) {
      const g = FO["def:" + def]; g.updateMatrixWorld(true);
      const inv = g.matrixWorld.clone().invert(), bb = new Box3(), m = g.matrixWorld.clone();
      g.traverse((o) => { if (!o.isMesh || !o.geometry || o.isInstancedMesh) return; o.geometry.boundingBox || o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(m.copy(inv).multiply(o.matrixWorld))); });
      const door = g.localToWorld(V(0, 0, Math.min(bb.max.z, 3) + 0.05)); door.y = g.position.y;
      const out = g.localToWorld(V(0, 0, 1)).sub(g.localToWorld(V(0, 0, 0))).setY(0).normalize();
      return { kind: "door", door, out, side: V(out.z, 0, -out.x), w: Math.min(Math.max(bb.max.x - bb.min.x, 1.2), 1.8), h: Math.min(Math.max(bb.max.y, 1.6), 2.4), g, def };
    }
    const g = OUT[id], [d, i] = id.split(":"); g.updateMatrixWorld(true);
    if (d === "network") {   // a bridge: he comes from outside the moat, the leaves rise in front of him
      const b = town.bridges.find((x) => x.g === g);
      return { kind: "bridge", b, door: g.localToWorld(V(0, 0, R.moatOut + 0.2)), out: g.localToWorld(V(0, 0, R.moatOut + 1.2)).sub(g.localToWorld(V(0, 0, R.moatOut + 0.2))).normalize(), side: g.localToWorld(V(1, 0, 0)).sub(g.localToWorld(V(0, 0, 0))).normalize(), w: 2.8, h: 2.5 };
    }
    if (id === "data:0") { const bg = town.bank.g; return { kind: "vault", door: bg.localToWorld(V(0, 0.45, 2.25)), out: bg.localToWorld(V(0, 0, 1)).sub(bg.localToWorld(V(0, 0, 0))).normalize(), side: bg.localToWorld(V(1, 0, 0)).sub(bg.localToWorld(V(0, 0, 0))).normalize(), w: 3, h: 3.2 }; }
    const s = P.items[d][+i], [w, h, dd] = s.w ? [s.w, s.h, s.d] : GATE_SHOPS[id];
    return { kind: "door", door: g.localToWorld(V(0, 0, dd / 2 + 0.04)), out: g.localToWorld(V(0, 0, 1)).sub(g.localToWorld(V(0, 0, 0))).normalize(), side: g.localToWorld(V(1, 0, 0)).sub(g.localToWorld(V(0, 0, 0))).normalize(), w, h, g };
  }
  // the camera for a step: it must see him and the door together, so it tries a ring of positions round the spot and
  // keeps the one with a clear line of sight to both, preferring a view from out in front, a little to one side
  const narrow = () => innerWidth < innerHeight * 0.8;
  // tested against each building's box, not every triangle: the search must cost well under a frame on a slow phone
  let boxes = null;
  const occluders = () => boxes ??= [...Object.values(OUT), town.bank?.g].filter(Boolean).map((g) => new Box3().setFromObject(g)).filter((b) => !b.isEmpty());
  const ray = new Ray(), _c = V(0, 0, 0), _d = V(0, 0, 0), _h = V(0, 0, 0);
  // the precise test (every triangle) is used ahead of time, while nobody is waiting; the box test is the fallback
  const rc = new Raycaster();
  const isHim = (o) => { for (; o; o = o.parent) if (o === I.g) return true; return false; };
  // only solid things of building size or smaller, near the place, are tested; the ground, the water and the town wall
  // are left out (the wall is kept out of the picture by staying inside it)
  let solids = null;
  const solidsAll = () => solids ??= (() => { const out = []; scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (!o.isMesh || !o.visible || o.material?.transparent || isHim(o) || o.raycast !== Mesh.prototype.raycast && !o.isInstancedMesh) return;
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (s.radius < 15) out.push({ o, s }); });
    return out; })();
  let near = [];
  const nearTo = (at, r) => { near = solidsAll().filter((x) => x.s.center.distanceTo(at) < r + x.s.radius).map((x) => x.o); };
  const blockedPrecise = (from, to) => { _d.subVectors(to, from); const len = _d.length(); rc.set(from, _d.divideScalar(len)); rc.near = 0.25; rc.far = len - 0.3;
    return rc.intersectObjects(near, false).some((x) => x.object.visible); };
  const blockedBox = (from, to) => { _d.subVectors(to, from); const len = _d.length(); ray.set(from, _d.divideScalar(len));
    for (const b of occluders()) { if (b.containsPoint(to)) continue; if (b.containsPoint(from)) return true; const p = ray.intersectBox(b, _h); if (p && from.distanceTo(p) < len - 0.3) return true; } return false; };
  const inTown = (p) => Math.hypot(p.x, p.z) < R.wall - 1.2;   // the town wall stands round everything; the camera stays inside it
  const shots = new Map();
  const keyOf = (key) => `${key}|${narrow() ? "n" : "w"}`;
  const SET_VIEW = { keep: { r: 0.72, y: [-0.2, -1.0], wide: true }, seals: { phi: 0.68, r: 1.5 } };   // where the search for a clear shot does worse than the defence's own view
  // a defence of the fort is filmed from its own set view, drawn back a little and aimed between it and him
  function setShot(site, stand) {
    if (site.kind === "portcullis") { const tgt = site.door.clone().lerp(stand, 0.5).setY(narrow() ? 0.4 : 1.3), th = Math.atan2(site.out.x, site.out.z) + 0.2; return { target: tgt, theta: th, phi: narrow() ? 0.72 : 1.0, radius: narrow() ? 13 : 8 }; }
    const v = SET_VIEW[site.def] && !(narrow() && SET_VIEW[site.def].wide) && viewOf("def:" + site.def); if (!v) return null;
    return { target: v.target.clone().lerp(stand, 0.45).setY((SET_VIEW[site.def].y || [1.1, 0.4])[narrow() ? 1 : 0]), theta: v.theta, phi: SET_VIEW[site.def].phi ?? Math.min(v.phi, 1.05), radius: v.radius * (SET_VIEW[site.def].r ?? 1.1) };
  }
  function shotFor(key, site, stand, far) {   // a run takes the precise shot if idle time has made it, else a quick one
    if (far === 1 && (site.kind === "portcullis" || SET_VIEW[site.def] && !(narrow() && SET_VIEW[site.def].wide))) { const s = setShot(site, stand); if (s) return s; }
    const k = keyOf(key), have = shots.get(k); if (have) return have;
    const g = shotSearch(site, stand, far, blockedBox); let r; while (!(r = g.next()).done); shots.set(k, r.value); return r.value;
  }
  // the chain is framed on its own hills: aimed at their middle, seen from the town's side
  const chainShot = () => { const k = "beacons|" + (narrow() ? "n" : "w"); if (!shots.has(k)) { const fs = town.fort.beacons.fires, a = fs[0].f.getWorldPosition(V(0, 0, 0)), z = fs.at(-1).f.getWorldPosition(V(0, 0, 0)), m = a.lerp(z, 0.42).setY(5);
    shots.set(k, { target: m, theta: Math.atan2(-m.x, -m.z) + Math.PI + 0.12, phi: 1.2, radius: narrow() ? 66 : 50 }); } return shots.get(k); };
  const standOf = (site) => { const p = site.door.clone().addScaledVector(site.out, site.kind === "bridge" ? 1.1 : 1.25); p.y = Math.max(0, site.door.y); return p; };
  const fromOf = (site) => { const p = site.door.clone().addScaledVector(site.out, 4.6).addScaledVector(site.side, 1.6); p.y = Math.max(0, site.door.y); return p; };
  const prizePath = (site) => { const from = site.door.clone(), to = site.door.clone().addScaledVector(site.out, 4).addScaledVector(site.side, -2.4); to.y = 0; return { from, to, mid: from.clone().lerp(to, 0.5) }; };
  // every step's camera, worked out precisely in idle moments after the city loads, a few rays at a time
  let jobs = null;
  // the attack the visitor is looking at goes to the front of the queue
  const keyFor = (st) => st.def && !AT_PLACE.has(st.def) ? `${st.def}@${st.ref}` : st.ref;
  function prefer(id) { if (!jobs) return; const refs = new Set(RAIDS.raids.find((r) => r.id === id)?.steps.map(keyFor)); jobs.sort((a, b) => (refs.has(b[0].replace("prize:", "")) ? 1 : 0) - (refs.has(a[0].replace("prize:", "")) ? 1 : 0)); }
  function warm() {
    if (jobs) return;
    const steps = [...new Map(RAIDS.raids.flatMap((r) => r.steps.map((s) => [keyFor(s), s]))).entries()]; jobs = [];
    for (const [key, st] of steps) {
      if (st.def === "gatehouse" || SET_VIEW[st.def] && !SET_VIEW[st.def].wide) { jobs.push(["prize:" + key, () => { const s = siteOf(st.ref, st.def), p = prizePath(s); return shotSearch({ ...s, door: p.from }, p.mid, 1.35, blockedPrecise); }]); continue; }   // its own set view needs no search
      jobs.push([key, () => { const s = siteOf(st.ref, st.def); return shotSearch(s, standOf(s), 1, blockedPrecise); }]);
      jobs.push(["prize:" + key, () => { const s = siteOf(st.ref, st.def), p = prizePath(s); return shotSearch({ ...s, door: p.from }, p.mid, 1.35, blockedPrecise); }]);
    }
    const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 6 }), 50));
    let cur = null;
    const go = (dl) => {
      // a busy device never reports spare time, so a late call still gets a few milliseconds
      const end = performance.now() + Math.max(4, Math.min(12, dl.timeRemaining() - 1));
      while (jobs.length && performance.now() < end) {
        if (!cur) { const [key, make] = jobs.shift(); if (shots.has(keyOf(key))) continue; cur = { k: keyOf(key), g: make() }; }
        const r = cur.g.next();
        if (r.done) { shots.set(cur.k, r.value); cur = null; }
      }
      if (jobs.length) idle(go, { timeout: 200 });
    };
    idle(go, { timeout: 200 });
  }
  // the search: every position round the spot is scored first on what costs nothing (how far it turns from the
  // preferred view, how close, how steep); then lines of sight are tested best-first, one position per step, and the
  // search ends as soon as no position left could beat the best one found
  function* shotSearch(site, stand, far, blocked) {
    // on a phone the caption covers the lower third, so the camera aims below him and he sits in the upper half
    const at = stand.clone().lerp(site.door, 0.4); at.y = Math.max(stand.y, 0) + (narrow() ? -0.6 : 1.2);
    const head = stand.clone().setY(Math.max(stand.y, 0) + 1.3), creep = fromOf(site).lerp(stand, 0.4).setY(Math.max(stand.y, 0) + 1.1), doorTop = site.door.clone().setY(site.door.y + Math.min(site.h, 3) * 0.6);
    const pref = Math.atan2(site.out.x + site.side.x * 0.55, site.out.z + site.side.z * 0.55);
    const base = (site.kind === "bridge" ? 8.5 : 7.2) * (narrow() ? 1.4 : 1) * far;
    const cands = [];
    for (const rk of [1, 0.78, 0.6]) for (const phi of [1.12, 0.92, 0.72]) for (let k = 0; k < 24; k++) {
      const theta = pref + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12), r = base * rk;
      const c = V(at.x + r * Math.sin(phi) * Math.sin(theta), at.y + r * Math.cos(phi), at.z + r * Math.sin(phi) * Math.cos(theta));
      const turn = Math.abs(Math.atan2(Math.sin(theta - pref), Math.cos(theta - pref)));
      cands.push({ c, theta, phi, radius: r, prior: (inTown(c) ? 0 : 200) + turn * 6 + (1 - rk) * 8 + Math.abs(phi - 1.0) * 4 });
    }
    cands.sort((x, y) => x.prior - y.prior);
    if (blocked === blockedPrecise) nearTo(at, base + 2);
    let best = null, tried = 0;
    for (const x of cands) {
      if (best && (x.prior >= best.score || ++tried > 40)) break;   // forty looks are enough: keep the best of them
      const score = x.prior + (blocked(x.c, head) ? 100 : 0) + (blocked(x.c, doorTop) ? 25 : 0) + (blocked(x.c, creep) ? 15 : 0);
      if (!best || score < best.score) best = { score, theta: x.theta, phi: x.phi, radius: x.radius };
      yield;
    }
    return { target: at, theta: best.theta, phi: best.phi, radius: best.radius };
  }

  // ---------------------------------------------------------------- a run
  let run = null;
  const L = Object.fromEntries(data.layers.map((l) => [l.id, l]));
  function start(id, sw) {
    const raid = RAIDS.raids.find((r) => r.id === id);
    run = { raid, sw: { ...sw }, i: -1, t: 0, beat: null, log: [], lost: [], seen: null, recorded: null, stopped: null, done: false };
    I.g.visible = false; I.P.last = null; I.yawHold = null; for (const k in I.P.target) { I.P.target[k] = 0; I.P.cur[k] = 0; }
    next();
    return run;
  }
  const logBeat = () => { const b = run.beat; if (b && !b.prize && !b.logged) { b.logged = true; run.log.push({ st: b.st, outcome: b.outcome, rule: b.rule }); } };
  function next() {
    logBeat(); run.i++; run.t = 0;
    const st = run.raid.steps[run.i];
    if (!st) { run.beat = prizeBeat(); return; }
    run.beat = stepBeat(st);
  }
  function stop() { if (!run) return; reset(); run = null; }
  function reset() {
    if (town.gate?.port) town.gate.port.position.y = town.gate.port.userData.up; town.fort?.beacons?.dark();
    shutter.visible = false; flash.intensity = 0; prize.visible = false; orb.visible = false; stamp.visible = false; I.g.visible = false;
    for (const b of town.bridges) for (const leaf of b.leaves) leaf.rotation.x = b === town.bridges[2] ? -leaf.userData.dir * 1.25 : 0;   // the sealed range's bridge stays up
  }

  // one step: he creeps up, tries, and the layer answers by its switch
  function stepBeat(st) {
    const site = siteOf(st.ref, st.def), on = run.sw[st.layer];   // a step happens at its defence, or at the building of the statement that covers it
    const from = fromOf(site), stand = standOf(site);
    const b = { st, site, on, from, stand, shot: shotFor(keyFor(st), site, stand, 1), rule: null, ruleSaid: null, outcome: null, T: { arrive: 2.6, act: 3.2, hit: 3.7, end: on && st.effect === "stop" ? 7.4 : 6.4 } };
    if (st.def === "beacons" && on && st.effect === "see" && town.fort?.beacons) { b.T.end = 10.4; b.T.chain = 5.2; }
    if (st.loss && on) { b.T.loss = 3.8; b.T.hit = 5.0; b.T.end = 8.6; }
    if (st.rule) runRule(st.rule).then((r) => { b.rule = r; });
    b.cues = new Set();
    I.P.last = null; I.place(from.x, from.z, Math.atan2(stand.x - from.x, stand.z - from.z), 0); I.g.position.y = from.y; I.g.visible = true;
    I.set("crouch", 0.35); I.set("look", 0); I.set("recoil", 0); I.set("armsUp", 0); I.set("shield", 0); I.set("reachR", 0);
    return b;
  }

  function prizeBeat() {
    const key = run.beat?.st ? keyFor(run.beat.st) : "data:0", last = run.beat?.site || siteOf("data:0");
    const { from, to, mid } = prizePath(last);   // the camera holds the whole walk out: framed on its middle, stood further back
    return { prize: true, site: last, shot: shotFor("prize:" + key, { ...last, door: from }, mid, 1.35), T: { end: 6.2 }, cues: new Set(), from, to };
  }

  // ---------------------------------------------------------------- the clock
  function update(dt) {
    if (!run || run.done) return null;
    run.t += dt; const t = run.t, b = run.beat;
    const cue = (k, at, fn) => { if (t >= at && !b.cues.has(k)) { b.cues.add(k); fn(); } };
    let shake = 0;
    if (b.prize) {
      // he walks out with it: the thing that would have been lost glows in his hands
      const k = E.inOut(span(t, 0.4, 3.6)); const p = V(0, 0, 0).lerpVectors(b.from, b.to, k); p.y = Math.max(0, b.from.y * (1 - k));
      I.g.visible = true; I.place(p.x, p.z, Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z), dt, k > 0.1 && k < 0.9); I.g.position.y = p.y;
      I.set("reachR", 0.7); I.set("reachL", 0.7); I.set("crouch", 0.1);
      prize.visible = true; prize.position.copy(I.g.position).add(V(0, 1.02, 0)).addScaledVector(V(Math.sin(I.g.rotation.y), 0, Math.cos(I.g.rotation.y)), 0.34);
      flash.color.setHex(0xFF3B2F); flash.position.copy(I.g.position).add(V(0, 2, 0)); flash.intensity = 6 + 3 * Math.sin(t * 6);
      cue("lost", 0.3, () => { run.lost.push(run.raid.prize); fx.lost(); });
      if (t >= b.T.end) finish();
      return { shot: b.shot, phase: "prize", shake: 0, t };
    }
    const { st, site, on, from, stand, T } = b;
    // the approach: a careful creep, eased, with a look round before he tries
    const k = E.inOut(span(t, 0.5, T.arrive));
    const p = V(0, 0, 0).lerpVectors(from, stand, k);
    const yawTo = Math.atan2(site.door.x - p.x, site.door.z - p.z);
    if (t < T.arrive + 0.05) I.place(p.x, p.z, k < 0.98 ? Math.atan2(stand.x - from.x, stand.z - from.z) : yawTo, dt);
    cue("look", T.arrive - 0.7, () => { I.set("look", 0.6, 5); });
    cue("look2", T.arrive - 0.25, () => { I.set("look", -0.3, 6); });
    cue("try", T.act, () => { I.set("look", 0, 6); I.set("crouch", 0.12, 6); I.set("reachR", 0.9, 7); });
    // the real rule must have answered before the moment it decides; until then he waits at the door
    if (st.rule && !b.rule && t > T.hit - 0.05) { run.t = T.hit - 0.05; return { shot: b.shot, phase: "rule", shake: 0, t }; }
    const holds = on && (!st.rule || (b.rule ? b.rule.ok : true));   // before it answers (a few milliseconds) the rule is assumed to hold; nothing is decided until it has   // a switched-on layer holds; a real rule holds only if the rule itself says so
    if (st.loss && on) {   // the one thing this identity may read leaves in his hand before the rest is refused
      cue("loss", T.loss, () => { orb.visible = true; run.lost.push(st.loss); fx.lost(); });
      if (orb.visible) { const q = E.out(span(t, T.loss, T.loss + 0.9)); orb.position.lerpVectors(site.door.clone().add(V(0, 1.4, 0)), I.g.position.clone().add(V(0, 1.05, 0)).addScaledVector(site.out, -0.25), q); }
    }
    if (st.effect === "stop" && holds) {
      cue("hit", T.hit, () => {
        b.outcome = "stopped"; run.stopped = st; I.set("recoil", 1, 16); I.set("armsUp", 0.55, 14); I.set("reachR", 0, 10);
        if (site.kind === "bridge") fx.chains(); else if (site.kind === "portcullis") fx.port(); else if (site.kind === "vault") fx.clunk(); else if (site.def) fx.gate(); else fx.shut();
        setTimeout(() => fx.refused(), 120);
      });
      cue("settle", T.hit + 0.7, () => { I.set("recoil", 0.25, 3); I.set("armsUp", 0, 3); I.set("crouch", 0.3, 4); });
      if (t >= T.hit) {
        const u = t - T.hit;
        shake = Math.exp(-u * 7) * 0.09;
        flash.color.setHex(0xFF3B2F); flash.position.copy(site.door).add(V(0, 2.2, 0)).addScaledVector(site.out, site.kind === "portcullis" ? 0.2 : 1.2); flash.intensity = 22 * Math.exp(-u * 1.6) * (0.75 + 0.25 * Math.sin(u * 18));
        // he is pushed back a step, with weight
        const back = E.out(span(t, T.hit, T.hit + 0.5)); const q = stand.clone().addScaledVector(site.out, 0.7 * back); I.place(q.x, q.z, yawTo, dt);
        if (site.kind === "bridge") { const lift = 1.25 * E.back(span(t, T.hit, T.hit + 1.2)); for (const leaf of site.b.leaves) leaf.rotation.x = -leaf.userData.dir * lift; }
        else if (site.kind === "portcullis") { const up = town.gate.port.userData.up; town.gate.port.position.y = (up + 0.12) * (1 - E.slam(span(t, T.hit, T.hit + 0.42))); }
        else if (site.kind === "vault") { const bolt = E.back(span(t, T.hit, T.hit + 0.25)); town.bank.bolts.children.forEach((bb, j) => { const a = j / 10 * Math.PI * 2, r = 1.0 + 0.22 * bolt; bb.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.18); }); }
        else {   // a steel shutter crashes down over the door, bounces once on the sill
          shutter.visible = true; const top = Math.min(site.h - 0.35, 2.3);
          shutter.position.copy(site.door).add(V(0, top, 0)).addScaledVector(site.out, 0.12); shutter.rotation.set(0, Math.atan2(site.out.x, site.out.z), 0);
          slats.scale.y = 0.05 + 0.95 * Math.min(1, top / 2.1) * E.slam(span(t, T.hit, T.hit + 0.42));
        }
      } else if (t >= T.hit - 0.2 && site.kind === "portcullis") { town.gate.port.position.y = town.gate.port.userData.up + 0.12 * E.out(span(t, T.hit - 0.2, T.hit));
      } else if (t >= T.hit - 0.2 && site.kind === "door") {   // anticipation: the shutter shows its edge just before it falls
        shutter.visible = true; const top = Math.min(site.h - 0.35, 2.3);
        shutter.position.copy(site.door).add(V(0, top + 0.04 * E.out(span(t, T.hit - 0.2, T.hit)), 0)).addScaledVector(site.out, 0.12); shutter.rotation.set(0, Math.atan2(site.out.x, site.out.z), 0); slats.scale.y = 0.05;
      }
      if (t >= T.end) finish();
    } else if (st.effect === "see" && holds) {
      // the watchtower's light swings onto him and holds; the bell rings
      cue("hit", T.hit, () => { b.outcome = "seen"; run.seen = st; fx.hum(); I.set("shield", 1, 10); I.set("recoil", 0.5, 10); I.set("crouch", 0.05, 10); });
      cue("bell", T.hit + 0.4, () => fx.alarm());
      cue("off", T.hit + 1.6, () => { I.set("shield", 0.3, 4); I.set("recoil", 0, 4); });
      if (t >= T.hit - 0.35) {
        const tw = town.tower, tgt = I.g.position.clone();
        const sweep = V(Math.sin(t * 0.55) * 10 - 6, 0, Math.cos(t * 0.55) * 10 - 2).lerp(tgt, E.out(span(t, T.hit - 0.35, T.hit + 0.1)));
        tw.head.lookAt(sweep); tw.pool.position.set(sweep.x, 0.06, sweep.z); tw.pool.material.opacity = 0.6; tw.spot.intensity = 420;
        tw.bell.rotation.z = t > T.hit + 0.4 ? Math.sin((t - T.hit - 0.4) * 9) * 0.5 * Math.exp(-(t - T.hit - 0.4) * 0.9) : 0;
        flash.color.setHex(0xFFF0C8); flash.position.copy(I.g.position).add(V(0, 3, 0)); flash.intensity = 10 * E.out(span(t, T.hit - 0.2, T.hit + 0.2));
      }
      if (T.chain && b.outcome === "seen") {   // and the alarm runs on: the beacons on the hills catch, one after another
        cue("chain", T.chain - 0.3, () => { town.fort.beacons.dark(); town.fort.beacons.light(0.5); fx.hum(); });
        if (t >= T.chain - 0.3) { flash.intensity = 0; if (t >= T.end) { next(); return { shot: run.beat.shot, phase: "step", shake: 0, t: 0 }; } return { shot: chainShot(), phase: "step", shake: 0, t }; }
      }
      if (t >= T.end) { flash.intensity = 0; next(); }
    } else if (st.effect === "record" && holds) {
      cue("hit", T.hit, () => { b.outcome = "recorded"; run.recorded = st; stamp.visible = true; });
      [0, 0.25, 0.5].forEach((d, j) => cue("q" + j, T.hit + d, () => fx.quill()));
      cue("stamp", T.hit + 0.9, () => fx.stamp());
      if (stamp.visible) { const s = E.back(span(t, T.hit + 0.85, T.hit + 1.2)) * 0.9 + 0.1 * span(t, T.hit, T.hit + 0.85); stamp.scale.setScalar(Math.max(0.01, s)); stamp.position.copy(site.door).add(V(0, Math.min(site.h, 3) + 0.9, 0)).addScaledVector(site.out, 0.6); stamp.rotation.set(0, Math.atan2(site.out.x, site.out.z), -0.08); }
      flash.color.setHex(0xFFB863); flash.position.copy(site.door).add(V(0, 2, 0)).addScaledVector(site.out, 1); flash.intensity = t > T.hit ? 8 * Math.exp(-(t - T.hit) * 0.8) : 0;
      if (t >= T.end) { stamp.visible = false; flash.intensity = 0; next(); }
    } else {
      // switched off, or the rule let it pass: he slips through the door and is gone
      cue("hit", T.hit, () => { b.outcome = st.effect === "stop" ? "through" : st.effect === "see" ? "unseen" : "unrecorded"; if (st.effect === "see") run.seen ??= false; if (st.effect === "record") run.recorded ??= false; fx.slip(); });
      if (st.effect === "stop" && t >= T.hit) {
        const q = E.inOut(span(t, T.hit + 0.2, T.hit + 1.6)); const pp = stand.clone().lerp(site.door.clone().addScaledVector(site.out, -0.6), q);
        I.place(pp.x, pp.z, yawTo, dt); I.set("reachR", 0, 6); I.set("crouch", 0.3, 6);
        if (site.kind === "bridge") { const lift = 0; for (const leaf of site.b.leaves) leaf.rotation.x = lift; }
        if (q >= 1) I.g.visible = false;
      }
      if (t >= T.end - 1.2) next();
    }
    return { shot: b.shot, phase: "step", shake, t };
  }
  function finish() {
    if (run.done) return;
    logBeat(); run.done = true;
    // the log of the run: every step reached, what it did, and what the visitor's switches were
    run.result = {
      raid: run.raid, sw: run.sw, stopped: run.stopped, lost: run.lost, seen: run.seen, recorded: run.recorded, log: run.log,
      steps: run.raid.steps.slice(0, run.stopped ? run.raid.steps.indexOf(run.stopped) + 1 : run.raid.steps.length),
    };
  }
  // what the caption says now
  function caption() {
    if (!run) return null;
    const b = run.beat, n = run.raid.steps.length, head = `Break-in · ${run.raid.title}`;
    if (!b) return null;
    if (b.prize) return { k: `${head} · it got through`, t: "What would have been lost: " + run.raid.prize, s: "model · nothing stopped him on this route with these switches" };
    const st = b.st, lay = L[st.layer], sw = run.sw[st.layer] ? "on" : "off";
    const ruleLine = st.rule ? (b.rule ? `real rule, run just now in your browser: ${b.rule.said}${run.sw[st.layer] ? "" : " · switched off, so not used"}` : "real rule: running it in your browser…") : "";
    const mark = !run.sw[st.layer] ? "model · with this layer switched off, the outcome is modelled" + (st.rule && b.rule ? ` · the rule, run anyway, said: ${b.rule.said}` : "") : st.mark === "recorded" ? `recorded · ${st.evidence.text}` : st.mark === "real rule" ? ruleLine : "model · an illustration, not a test";
    const where = (() => { const [d, i] = st.ref.split(":"); return P.items[d][+i].label; })();
    const said = b.outcome == null ? (run.t < b.T.act ? (run.i === 0 ? run.raid.plain : `He moves on: ${where}.`) : "") : null;
    let text = said ?? (b.outcome === "stopped" || b.outcome === "seen" || b.outcome === "recorded" ? st.on : st.rule && run.sw[st.layer] && b.rule && !b.rule.ok ? "The rule did not answer as recorded, so he gets through." : st.off);
    if (st.loss && run.sw[st.layer] && b.outcome == null && run.t >= b.T.loss) text = "Lost: " + st.loss;
    const by = { stopped: "stopped by", seen: "seen by", recorded: "recorded in" }[b.outcome], dfn = st.def && by && FD[st.def] ? ` · ${by}: ${FD[st.def].name} (model)` : "";
    let sm = b.outcome == null && run.t < b.T.act ? "" : mark;
    if (b.T.chain && b.outcome === "seen" && run.t >= b.T.chain - 0.3) { text = "Model: the beacons pass the alert on, hill to hill. The tested part is the rule matching his command; how the alert would reach a responder is modelled."; sm = "model · an illustration, not a test"; }
    return { k: `${run.raid.title} · ${run.i + 1} of ${n} · ${lay.title} ${sw}${dfn}`, t: text, s: sm };
  }
  return { start, stop, update, caption, reset, get run() { return run; }, siteOf, warm: () => { occluders(); warm(); }, prefer, shots };
}
