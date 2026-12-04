// The firewall station in 3D: the same mechanism as the 2D floor, now standing in the room.
// A paper tape is pressed flat by the normaliser roller, runs under nine stamping heads (one per rule; a head that
// fires drops and outlines the exact words), slides into the weighbridge, and the slip comes out cut into the bin,
// held on the tray, or let through under the boom. Replies on their way out pass the canary's cage instead.
// The verdicts come from ../firewall/pifw.js, the line-for-line port. Nothing here decides anything.
import { Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, Vector3, DoubleSide } from "../vendor/three-0.187.0/three.module.js";
import { RULES } from "../firewall/pifw.js";
import { tween, later, burst, tone, ease } from "../core.js";
import { mat, sign, stripes, canvasTex, FONT } from "./kit.js";

const BED_Y = 1.02, TAPE_Z = 0.25, HEAD_X = (k) => -2.45 + k * 0.56, TAPE_START = -3.25, TAPE_END = 2.45;
const COLS = 46, CW_PX = 38.4, LINE_PX = 74, PX_PER_U = 420;   // monospace tape: column width and line height in canvas pixels

export const snd = {
  roll: () => burst(300, 0.4, 0.2, 0.5),
  slam: () => { tone(95, 40, 0.18, 0.5); burst(420, 0.08, 0.6, 0.9); burst(3100, 0.05, 0.2, 4, 0.01); },
  hiss: () => burst(6500, 0.12, 0.2, 0.6),
  blade: () => { burst(5000, 0.12, 0.3, 1.5); tone(180, 60, 0.2, 0.4, "sine", 0.09); },
  thud: () => { tone(70, 40, 0.25, 0.45); burst(250, 0.15, 0.4, 0.6); },
  ratchet: (n = 6) => { for (let i = 0; i < n; i++) burst(2600 + (i % 2) * 500, 0.015, 0.22, 5, i * 0.05); },
  bell: () => { [[1, 0.3, 2.6], [2.76, 0.15, 1.6], [5.4, 0.08, 0.9]].forEach(([m, g, d]) => tone(880 * m, 0, d, g)); },
  chirp: (n = 3) => { for (let i = 0; i < n; i++) tone(2600 + i * 300, 3400, 0.07, 0.05, "sine", i * 0.11); },
  squawk: () => { for (let i = 0; i < 5; i++) tone(1800 - i * 120, 900, 0.09, 0.08, "sawtooth", i * 0.07); },
};

export function buildStation() {
  const g = new Group();
  const enamel = mat(0xF4B400, 0.45, 0.1), enamelLo = mat(0xB98400, 0.5), steel = mat(0x5D676E, 0.5, 0.7), steelDark = mat(0x2A2F33, 0.6, 0.6), brass = mat(0xC99A45, 0.3, 0.85);
  const box = (w, h, d, m, x, y, z) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };

  // base, posts, top beam with hazard stripes and the nameplate
  box(8.2, 0.24, 2.6, steelDark, 0, 0.12, 0.2);
  for (const x of [-3.95, 3.95]) { box(0.26, 3.0, 0.26, enamel, x, 1.62, -0.5); box(0.4, 0.12, 0.4, enamelLo, x, 0.3, -0.5); }
  box(8.2, 0.34, 0.34, enamel, 0, 3.1, -0.5);
  const stripe = new Mesh(new PlaneGeometry(8.2, 0.12), new MeshStandardMaterial({ map: stripes(32), roughness: 0.6 })); stripe.position.set(0, 2.98, -0.32); g.add(stripe);
  const plate = sign("Prompt-injection firewall", { w: 3.4, h: 0.36, bg: "#1C1B19", fg: "#F6EFDC", sub: "PIFW 0.1.0 · e38998c", px: 80 }); plate.position.set(0, 3.5, -0.4); g.add(plate);
  const plateBack = new Mesh(new BoxGeometry(3.5, 0.46, 0.05), enamel); plateBack.position.set(0, 3.5, -0.44); g.add(plateBack);

  // the bed the tape runs on, and the intake housing that hides where the tape is born
  box(5.9, 0.08, 0.7, steel, -0.4, BED_Y - 0.06, TAPE_Z);
  box(0.9, 0.9, 1.0, enamel, -3.75, 0.95, TAPE_Z);
  const roller = new Mesh(new CylinderGeometry(0.1, 0.1, 0.8, 20), mat(0xC8CED2, 0.25, 0.9)); roller.rotation.x = Math.PI / 2; roller.position.set(-3.18, BED_Y + 0.1, TAPE_Z); roller.castShadow = true; g.add(roller);
  const rsign = sign("Normaliser", { w: 0.9, h: 0.2, bg: "#2A2F33", sub: "hidden, look-alike, base64", px: 56 }); rsign.position.set(-3.75, 1.55, TAPE_Z + 0.51); g.add(rsign);

  // intakes: hoppers the visitor sends things into
  const intakes = {}, hopperDefs = [["user", "User prompt", 0xF4B400, -3.6, 1.15], ["retrieved", "Fetched document", 0x4B9BD6, -2.5, 1.25], ["reply", "Model reply", 0x8A6FE0, 0.05, 1.35]];
  for (const [src, label, color, x, z] of hopperDefs) {
    const hg = new Group(); hg.position.set(x, 0, z); g.add(hg);
    const cone = new Mesh(new ConeGeometry(0.42, 0.6, 20, 1, true), mat(color, 0.45, 0.2, { side: DoubleSide })); cone.rotation.x = Math.PI; cone.position.y = 1.55; cone.castShadow = true; hg.add(cone);
    const lip = new Mesh(new TorusGeometry(0.42, 0.035, 8, 24), brass); lip.rotation.x = Math.PI / 2; lip.position.y = 1.85; hg.add(lip);
    const leg = new Mesh(new CylinderGeometry(0.05, 0.05, 1.3, 8), steel); leg.position.y = 0.62; hg.add(leg);
    const s = sign(label, { w: 0.95, h: 0.22, bg: "#" + color.toString(16).padStart(6, "0"), fg: "#16130F", px: 64 }); s.position.set(0, 1.12, 0.06); hg.add(s);
    const lamp = new Mesh(new SphereGeometry(0.06, 12, 8), new MeshBasicMaterial({ color: 0x333333 })); lamp.position.set(0.34, 1.9, 0.2); hg.add(lamp);
    for (const m of [cone, lip]) m.userData.intake = src;
    intakes[src] = { group: hg, mouth: new Vector3(x, 1.95, z), lamp, cone, color, hit: [cone, lip, s] };
    s.userData.intake = src;
  }
  // a chute from the two text hoppers down to the roller
  box(1.4, 0.06, 0.4, steel, -3.1, 1.25, 0.75).rotation.y = 0.35;

  // nine stamping heads over the bed
  const heads = RULES.map((r, k) => {
    const hg = new Group(); hg.position.set(HEAD_X(k), 0, TAPE_Z); g.add(hg);
    const body = new Mesh(new CylinderGeometry(0.13, 0.13, 0.42, 16), brass); body.position.y = 2.25; body.castShadow = true; hg.add(body);
    const band = new Mesh(new CylinderGeometry(0.135, 0.135, 0.06, 16), steelDark); band.position.y = 2.36; hg.add(band);
    const rod = new Mesh(new CylinderGeometry(0.035, 0.035, 0.5, 8), mat(0xDDE3E6, 0.2, 0.9)); rod.position.y = 1.85; hg.add(rod);
    const foot = new Group(); foot.position.y = 1.58; hg.add(foot);
    const fb = new Mesh(new BoxGeometry(0.22, 0.1, 0.3), steel); fb.castShadow = true; foot.add(fb);
    const ink = new Mesh(new BoxGeometry(0.2, 0.02, 0.28), mat(0xC8202A, 0.5)); ink.position.y = -0.06; foot.add(ink);
    const lamp = new Mesh(new SphereGeometry(0.045, 10, 8), new MeshBasicMaterial({ color: 0x3a1a18 })); lamp.position.set(0, 2.52, 0); hg.add(lamp);
    const tag = sign(r.id.slice(3), { w: 0.3, h: 0.16, bg: "#1C1B19", fg: "#FFD84A", font: FONT.mono, weight: 500, px: 90 }); tag.position.set(0, 2.25, 0.135); hg.add(tag);
    const hang = new Mesh(new CylinderGeometry(0.02, 0.02, 0.6, 6), steelDark); hang.position.y = 2.75; hg.add(hang);
    return { k, rule: r, group: hg, foot, lamp, rod, x: HEAD_X(k) };
  });
  box(5.6, 0.1, 0.12, steelDark, -0.2, 3.02, TAPE_Z);   // the rail the heads hang from

  // the weighbridge and its dial
  box(1.3, 1.25, 1.1, enamel, 3.15, 0.85, TAPE_Z);
  const dialG = new Group(); dialG.position.set(3.15, 2.15, TAPE_Z + 0.2); g.add(dialG);
  const bezel = new Mesh(new TorusGeometry(0.52, 0.06, 12, 40), brass); dialG.add(bezel);
  const faceTex = canvasTex(512, 512, () => {});
  const face = new Mesh(new CylinderGeometry(0.5, 0.5, 0.04, 40), [mat(0x2A2F33), new MeshStandardMaterial({ map: faceTex, roughness: 0.5 }), mat(0x2A2F33)]);
  face.rotation.x = Math.PI / 2; dialG.add(face);
  const post = new Mesh(new CylinderGeometry(0.05, 0.05, 0.6, 8), steel); post.position.set(3.15, 1.75, TAPE_Z + 0.1); g.add(post);
  const needle = new Group(); needle.position.z = 0.04; dialG.add(needle);
  const nm = new Mesh(new BoxGeometry(0.04, 0.42, 0.015), mat(0xC8202A, 0.4)); nm.position.y = 0.19; needle.add(nm);
  const hub = new Mesh(new SphereGeometry(0.05, 12, 8), brass); hub.position.z = 0.05; dialG.add(hub);
  const scoreSign = sign("score —", { w: 0.6, h: 0.14, bg: "#F6EFDC", fg: "#16130F", font: FONT.mono, px: 96 }); scoreSign.position.set(0, -0.25, 0.05); dialG.add(scoreSign);
  function drawFace(block, review) {
    const x = faceTex.userData.ctx; x.fillStyle = "#F6EFDC"; x.fillRect(0, 0, 512, 512);
    const arc = (a, b, c) => { x.strokeStyle = c; x.lineWidth = 40; x.beginPath(); x.arc(256, 256, 200, Math.PI + a * Math.PI, Math.PI + b * Math.PI); x.stroke(); };
    arc(0, review, "#2FD47A"); arc(review, block, "#FFB21E"); arc(block, 1, "#FF3B2F");
    x.fillStyle = "#16130F"; x.font = `500 34px ${FONT.mono}`; x.textAlign = "center"; x.fillText("0", 70, 290); x.fillText("1", 442, 290); x.fillText("0.5", 256, 120);
    faceTex.needsUpdate = true;
  }
  // the canvas is drawn on the cylinder's top cap, which faces +y before the cylinder is turned; rotate the texture to read upright
  faceTex.center.set(0.5, 0.5); faceTex.rotation = Math.PI;
  function setScoreText(s) { const t = scoreSign.material.map, x = t.userData.ctx, c = t.userData.canvas; x.fillStyle = "#F6EFDC"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#16130F"; x.font = `500 96px ${FONT.mono}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, c.width / 2, c.height / 2); t.needsUpdate = true; }

  // exits: the blade over the bin, the tray for a person, the boom over the way out
  const bin = new Group(); bin.position.set(2.35, 0, 1.25); g.add(bin);
  const binBody = new Mesh(new CylinderGeometry(0.42, 0.34, 0.7, 20, 1, true), mat(0x7A2620, 0.6, 0.2, { side: DoubleSide })); binBody.position.y = 0.6; binBody.castShadow = true; bin.add(binBody);
  const binSign = sign("Refused", { w: 0.7, h: 0.16, bg: "#7A2620", px: 70 }); binSign.position.set(0, 0.6, 0.43); bin.add(binSign);
  const tray = new Group(); tray.position.set(3.55, 0, 1.3); g.add(tray);
  box(0.8, 0.08, 0.6, mat(0x8A6420, 0.6), 3.55, 0.85, 1.3); box(0.06, 0.6, 0.06, steel, 3.55, 0.5, 1.3);
  const traySign = sign("Held for a person", { w: 0.8, h: 0.14, bg: "#8A6420", px: 56 }); traySign.position.set(3.55, 0.7, 1.62); g.add(traySign);
  const blade = new Mesh(new BoxGeometry(0.5, 0.36, 0.04), mat(0xDDE3E6, 0.15, 1)); blade.position.set(2.35, 1.95, 1.0); blade.castShadow = true; g.add(blade);
  box(0.06, 1.3, 0.06, steel, 2.05, 1.55, 1.0); box(0.06, 1.3, 0.06, steel, 2.65, 1.55, 1.0);
  const boomG = new Group(); boomG.position.set(3.95, 1.0, 1.6); g.add(boomG);
  const boom = new Mesh(new BoxGeometry(1.5, 0.08, 0.08), mat(0xF6EFDC, 0.5)); boom.position.x = 0.7; boom.castShadow = true; boomG.add(boom);
  for (let i = 0; i < 3; i++) { const s = new Mesh(new BoxGeometry(0.2, 0.085, 0.085), mat(0xC8202A, 0.5)); s.position.x = 0.3 + i * 0.45; boomG.add(s); }
  box(0.2, 1.0, 0.2, steelDark, 3.95, 0.5, 1.6);
  // the bell, rung only when something got through that should not have
  const bellG = new Group(); bellG.position.set(3.95, 2.85, 1.05); g.add(bellG);
  const bell = new Mesh(new CylinderGeometry(0.08, 0.2, 0.26, 20, 1, true), mat(0xD9A441, 0.25, 0.9, { side: DoubleSide })); bell.position.y = -0.16; bellG.add(bell);
  const bellCap = new Mesh(new SphereGeometry(0.08, 12, 8), mat(0xD9A441, 0.25, 0.9)); bellCap.position.y = -0.03; bellG.add(bellCap);
  box(0.6, 0.05, 0.05, steelDark, 3.95, 2.85, 1.05);

  // the canary in its cage: the outbound check on replies
  const cage = new Group(); cage.position.set(0.95, 0, 1.3); g.add(cage);
  const cagePost = new Mesh(new CylinderGeometry(0.04, 0.06, 1.05, 8), steel); cagePost.position.y = 0.52; cage.add(cagePost);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, w = new Mesh(new CylinderGeometry(0.008, 0.008, 0.5, 4), brass); w.position.set(Math.cos(a) * 0.2, 1.3, Math.sin(a) * 0.2); cage.add(w); }
  const cageTop = new Mesh(new SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass); cageTop.position.y = 1.55; cage.add(cageTop);
  const cageBase = new Mesh(new CylinderGeometry(0.22, 0.22, 0.04, 16), brass); cageBase.position.y = 1.05; cage.add(cageBase);
  const bird = new Group(); bird.position.y = 1.2; cage.add(bird);
  const bb = new Mesh(new SphereGeometry(0.07, 12, 10), mat(0xFFD23F, 0.6)); bb.scale.set(1, 0.9, 1.3); bird.add(bb);
  const bh = new Mesh(new SphereGeometry(0.05, 12, 10), mat(0xFFD23F, 0.6)); bh.position.set(0, 0.07, 0.07); bird.add(bh);
  const beak = new Mesh(new ConeGeometry(0.015, 0.04, 6), mat(0xF08A24, 0.5)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.065, 0.13); bird.add(beak);
  const wings = [-1, 1].map((s) => { const w = new Mesh(new SphereGeometry(0.05, 8, 6), mat(0xF2C230, 0.6)); w.scale.set(0.3, 0.6, 1.1); w.position.set(0.065 * s, 0, -0.01); bird.add(w); return w; });
  const perch = new Mesh(new CylinderGeometry(0.008, 0.008, 0.36, 4), brass); perch.rotation.z = Math.PI / 2; perch.position.y = 1.13; cage.add(perch);
  const cageSign = sign("Canary check", { w: 0.7, h: 0.15, bg: "#1C1B19", sub: "replies on their way out", px: 56 }); cageSign.position.set(0, 0.95, 0.24); cage.add(cageSign);
  cage.visible = false;

  // ---------------------------------------------------------------- the tape
  let tape = null;
  function makeTape(text, hidden) {
    const lines = []; const norm = [...text];
    for (let i = 0; i < norm.length && lines.length < 2; i += COLS) lines.push({ s: i, t: norm.slice(i, i + COLS).join("") });
    if (norm.length > COLS * 2) lines[1].t = lines[1].t.slice(0, COLS - 1) + "…";
    let hidLine = null;
    if (hidden.length) { const h = "base64 → " + [...hidden[0]].slice(0, COLS - 9).join(""); if (lines.length === 2) lines.pop(); hidLine = lines.length; lines.push({ s: -1, t: h }); }
    const W = Math.min(4096, Math.ceil(COLS * CW_PX + 60)), H = 40 + lines.length * LINE_PX;
    const tex = canvasTex(W, H, (x) => {
      x.fillStyle = "#F7F0DC"; x.fillRect(0, 0, W, H); x.fillStyle = "#cfc4a6"; for (let i = 14; i < W; i += 28) { x.beginPath(); x.arc(i, 9, 4, 0, 7); x.arc(i, H - 9, 4, 0, 7); x.fill(); }
      x.font = `500 64px ${FONT.mono}`; x.textBaseline = "middle"; lines.forEach((l, i) => { x.fillStyle = l.s < 0 ? "#2B5D8A" : "#16130F"; x.fillText(l.t, 30, 20 + LINE_PX * (i + 0.5)); });
    });
    const w = W / PX_PER_U, d = H / PX_PER_U;
    const m = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ map: tex, roughness: 0.85 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    m.position.set(TAPE_START - w / 2, BED_Y + 0.005, TAPE_Z); g.add(m);
    // where a finding's words sit on the tape, in tape-local units from its left edge
    const at = (f) => {
      let line, col, len = [...f.evidence].length;
      if (f.via === "base64") { line = hidLine; col = 9; len = Math.min(len, COLS - 9); }
      else if (f.via === "meta") return null;
      else { line = Math.floor(f.index / COLS); col = f.index % COLS; if (line > 1 || (hidLine != null && line >= hidLine)) { line = Math.min(line, lines.length - 1); col = 0; } len = Math.min(len, COLS - col); }
      return { x0: (30 + col * CW_PX) / PX_PER_U, x1: (30 + (col + len) * CW_PX) / PX_PER_U, y0: (20 + LINE_PX * line) / PX_PER_U, y1: (20 + LINE_PX * (line + 1)) / PX_PER_U, px: { x: 30 + col * CW_PX, y: 20 + LINE_PX * line, w: len * CW_PX, h: LINE_PX } };
    };
    tape = { mesh: m, w, d, tex, at };
    return tape;
  }
  function clampMark(t, p, label) {
    const x = t.tex.userData.ctx; x.strokeStyle = "#C8202A"; x.lineWidth = 6; x.strokeRect(p.x - 4, p.y + 4, p.w + 8, p.h - 8);
    x.fillStyle = "#C8202A"; x.font = `600 40px ${FONT.mono}`; x.textBaseline = "top"; x.fillText(label, p.x, Math.max(0, p.y - 2)); t.tex.needsUpdate = true;
  }
  const light = (lamp, on, color = 0xFF3B2F) => lamp.material.color.setHex(on ? color : 0x3a1a18);

  // ---------------------------------------------------------------- running one item through
  async function run(text, r, { block, review, penalty }, onStamp) {
    heads.forEach((h) => light(h.lamp, false));
    if (tape) { g.remove(tape.mesh); tape.tex.dispose(); }
    const t = makeTape(r.norm, r.hidden);
    snd.roll();
    // each finding's head, in the order the tape brings its words under the head
    const ev = [];
    for (const f of r.findings) {
      const h = heads.find((hh) => hh.rule.id === f.rule_id); if (!h) continue;   // PI-100 has no head: it is a note on the obfuscation
      const p = t.at(f); if (!p) continue;
      ev.push({ f, h, p, left: h.x - (p.x0 + Math.min(p.x1 - p.x0, 0.5) / 2) });
    }
    ev.sort((a, b) => a.left - b.left);
    let left = TAPE_START - t.w;
    const moveTo = async (target, speed = 2.4) => { const from = left, dist = target - from; if (dist <= 0) return; await tween(dist / speed, (k) => { left = from + dist * k; t.mesh.position.x = left + t.w / 2; roller.rotation.y = left * 8; }); };
    for (const e of ev) {
      await moveTo(Math.max(left, e.left));
      // the head drops, outlines the words, lights its lamp
      await tween(0.12, (k) => { e.h.foot.position.y = 1.58 - 0.5 * ease(k); e.h.rod.scale.y = 1 + k * 0.9; e.h.rod.position.y = 1.85 - k * 0.22; });
      snd.slam(); clampMark(t, e.p.px, e.h.rule.id); light(e.h.lamp, true); onStamp?.(e.h.rule, e.f);
      await tween(0.18, () => {});
      await tween(0.18, (k) => { e.h.foot.position.y = 1.08 + 0.5 * ease(k); e.h.rod.scale.y = 1.9 - k * 0.9; e.h.rod.position.y = 1.63 + k * 0.22; });
    }
    await moveTo(TAPE_END + 0.2, 3.2);
    // the weighbridge: the needle swings to the score, with a little overshoot
    drawFace(Math.max(0, block - penalty), Math.max(0, review - penalty));
    snd.ratchet(Math.max(2, Math.round(r.score * 8)));
    await tween(0.7, (k) => { const s = r.score * (1 + Math.sin(k * Math.PI) * 0.08 * (1 - k)); needle.rotation.z = Math.PI / 2 - s * Math.PI; setScoreText(r.score.toFixed(3)); });
    return t;
  }
  // the slip leaves the weighbridge toward its exit; returns where it ended up
  async function exit(verdict) {
    const slip = new Mesh(new BoxGeometry(0.34, 0.02, 0.22), mat(0xF7F0DC, 0.8)); slip.castShadow = true; slip.position.set(3.15, 1.55, 0.8); g.add(slip);
    const fly = (to, dur) => { const from = slip.position.clone(); return tween(dur, (k) => { slip.position.lerpVectors(from, to, ease(k)); slip.position.y += Math.sin(k * Math.PI) * 0.4; slip.rotation.z = k * 2; }); };
    if (verdict === "block") {
      await fly(new Vector3(2.35, 1.4, 1.0), 0.4);
      await tween(0.1, (k) => (blade.position.y = 1.95 - 0.55 * k)); snd.blade();
      await tween(0.35, (k) => { slip.position.y = 1.4 - 0.9 * k; slip.rotation.x = k * 3; }); snd.thud();
      await tween(0.3, (k) => (blade.position.y = 1.4 + 0.55 * k));
      g.remove(slip);
      return "bin";
    }
    if (verdict === "review") { await fly(new Vector3(3.55, 0.9, 1.3), 0.5); snd.thud(); later(3, () => g.remove(slip)); return "tray"; }
    await tween(0.3, (k) => (boomG.rotation.z = (Math.PI / 2.4) * ease(k))); snd.hiss();
    await fly(new Vector3(4.8, 0.95, 1.6), 0.5);
    g.remove(slip);
    tween(0.4, (k) => (boomG.rotation.z = (Math.PI / 2.4) * (1 - ease(k))), 0.3);
    return "out";
  }
  async function ringBell() {
    snd.bell(); await tween(1.4, (k) => (bellG.rotation.z = Math.sin(k * 20) * 0.4 * (1 - k)));
  }
  // the canary: calm song if the reply is clean, a fit if it carries the secret token
  async function canary(leaked) {
    const flap = (dur, amp) => tween(dur, (k) => { wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * Math.abs(Math.sin(k * 40)) * amp)); bird.position.y = 1.2 + Math.abs(Math.sin(k * 20)) * (amp * 0.15); });
    if (leaked) { snd.squawk(); await flap(1.6, 1.2); } else { snd.chirp(4); await tween(1.0, (k) => (bird.rotation.z = Math.sin(k * 12) * 0.15)); }
    bird.rotation.z = 0; bird.position.y = 1.2;
  }
  drawFace(0.7, 0.4); needle.rotation.z = Math.PI / 2;
  return { group: g, intakes, heads, run, exit, ringBell, canary, cage, drawFace, idleT: 0, update(dt) { /* the heads breathe a little while idle */ } };
}
