// An operator: a person built from simple solids, moved by code. Personality lives in three places: how they idle,
// how they react, and how they sound (a short synthesised babble at their own pitch, never recorded speech).
import { Group, Mesh, MeshStandardMaterial, SphereGeometry, CylinderGeometry, BoxGeometry, CapsuleGeometry, ConeGeometry, TorusGeometry, Vector3 } from "../vendor/three-0.187.0/three.module.js";
import { tone, burst, CALM } from "../core.js";

const mat = (color, rough = 0.7, metal = 0) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

function limb(len, r, m) {
  // a limb hangs from its pivot at the top: rotate the pivot, the limb follows
  const pivot = new Group(), seg = new Mesh(new CapsuleGeometry(r, len - 2 * r, 4, 10), m);
  seg.position.y = -len / 2; seg.castShadow = true; pivot.add(seg); return pivot;
}

export function makeOperator(look) {
  // look options beyond colour: tache, glasses, cap (false: bare head), bun, board (clipboard), tall/wide (body scale), idle style
  const L = Object.assign({ skin: 0xC98E66, coat: 0x2F4B6E, trousers: 0x23262B, cap: 0x1E2F45, band: 0xF4B400, hair: 0x3A2A1E, pitch: 170, tache: true, glasses: false, hat: true, bun: false, board: true, tall: 1, wide: 1, idle: "steady" }, look);
  const g = new Group(), body = new Group(); g.add(body); body.scale.set(L.wide, L.tall, L.wide);
  const mSkin = mat(L.skin, 0.8), mCoat = mat(L.coat, 0.75), mTrou = mat(L.trousers, 0.85), mCap = mat(L.cap, 0.6), mBand = mat(L.band, 0.4, 0.3), mHair = mat(L.hair, 0.9), mBoot = mat(0x141414, 0.6);
  const mWhite = mat(0xF4F1EA, 0.5), mBlack = mat(0x111111, 0.4), mBoard = mat(0x8B5A2B, 0.8), mPaper = mat(0xF7F0DC, 0.9), mBrass = mat(0xC99A45, 0.35, 0.8);

  // legs and boots
  const hipL = limb(0.86, 0.085, mTrou), hipR = limb(0.86, 0.085, mTrou);
  hipL.position.set(-0.11, 0.9, 0); hipR.position.set(0.11, 0.9, 0);
  for (const h of [hipL, hipR]) { const boot = new Mesh(new BoxGeometry(0.15, 0.09, 0.27), mBoot); boot.position.set(0, -0.86, 0.05); boot.castShadow = true; h.add(boot); }
  body.add(hipL, hipR);
  // torso: a coat, slightly barrel-chested, with brass buttons and a whistle on a cord
  const torso = new Group(); torso.position.y = 0.9; body.add(torso);
  const coat = new Mesh(new CylinderGeometry(0.2, 0.24, 0.66, 14), mCoat); coat.position.y = 0.33; coat.castShadow = true; torso.add(coat);
  const belly = new Mesh(new SphereGeometry(0.22, 14, 10), mCoat); belly.scale.set(1, 0.8, 0.9); belly.position.set(0, 0.22, 0.04); torso.add(belly);
  for (let i = 0; i < 3; i++) { const b = new Mesh(new SphereGeometry(0.018, 8, 6), mBrass); b.position.set(0, 0.5 - i * 0.14, 0.215 + (i === 2 ? 0.02 : 0)); torso.add(b); }
  const whistle = new Mesh(new CylinderGeometry(0.014, 0.014, 0.06, 8), mBrass); whistle.rotation.z = Math.PI / 2; whistle.position.set(0.09, 0.42, 0.22); torso.add(whistle);
  // shoulders and arms
  const shL = limb(0.36, 0.06, mCoat), shR = limb(0.36, 0.06, mCoat);
  shL.position.set(-0.26, 0.6, 0); shR.position.set(0.26, 0.6, 0); torso.add(shL, shR);
  const elL = limb(0.34, 0.055, mCoat), elR = limb(0.34, 0.055, mCoat);
  elL.position.y = -0.34; elR.position.y = -0.34; shL.add(elL); shR.add(elR);
  for (const e of [elL, elR]) { const hand = new Mesh(new SphereGeometry(0.06, 10, 8), mSkin); hand.position.y = -0.36; e.add(hand); }
  // the clipboard lives in the left hand
  const board = new Group(); board.position.set(0, -0.36, 0.06); board.rotation.x = -0.4; elL.add(board);
  const bb = new Mesh(new BoxGeometry(0.22, 0.3, 0.015), mBoard), bp = new Mesh(new BoxGeometry(0.19, 0.25, 0.004), mPaper), bc = new Mesh(new BoxGeometry(0.08, 0.025, 0.02), mBrass);
  bp.position.z = 0.01; bc.position.set(0, 0.14, 0.012); board.add(bb, bp, bc); board.visible = L.board;
  // head: neck, face, nose, moustache, eyes with brows that can frown, and the peaked cap
  const neck = new Mesh(new CylinderGeometry(0.06, 0.07, 0.08, 10), mSkin); neck.position.y = 0.7; torso.add(neck);
  const head = new Group(); head.position.y = 0.86; torso.add(head);
  const face = new Mesh(new SphereGeometry(0.15, 18, 14), mSkin); face.scale.set(0.95, 1.08, 1); face.castShadow = true; head.add(face);
  const nose = new Mesh(new SphereGeometry(0.035, 10, 8), mSkin); nose.scale.set(1, 1, 1.4); nose.position.set(0, -0.005, 0.15); head.add(nose);
  const tache = new Mesh(new CapsuleGeometry(0.022, 0.12, 4, 8), mHair); tache.rotation.z = Math.PI / 2; tache.position.set(0, -0.05, 0.14); if (L.tache) head.add(tache);
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const w = new Mesh(new SphereGeometry(0.026, 10, 8), mWhite); w.position.set(0.055 * s, 0.035, 0.125); head.add(w);
    const p = new Mesh(new SphereGeometry(0.014, 8, 6), mBlack); p.position.set(0, 0, 0.018); w.add(p); eyes.push(w);
    const br = new Mesh(new BoxGeometry(0.06, 0.014, 0.014), mHair); br.position.set(0.055 * s, 0.075, 0.135); head.add(br); brows.push(br);
  }
  const hair = new Mesh(new SphereGeometry(0.153, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), mHair); hair.position.y = 0.01; hair.rotation.x = -0.25; head.add(hair);
  if (L.glasses) for (const s of [-1, 1]) { const rim = new Mesh(new TorusGeometry(0.036, 0.006, 6, 16), mBlack); rim.position.set(0.055 * s, 0.035, 0.15); head.add(rim); }
  if (L.glasses) { const bridge = new Mesh(new BoxGeometry(0.04, 0.006, 0.006), mBlack); bridge.position.set(0, 0.04, 0.155); head.add(bridge); }
  if (L.bun) { const b = new Mesh(new SphereGeometry(0.07, 12, 10), mHair); b.position.set(0, 0.08, -0.13); head.add(b); }
  const cap = new Group(); cap.position.y = 0.11; head.add(cap); cap.visible = L.hat;
  const crown = new Mesh(new CylinderGeometry(0.165, 0.15, 0.09, 18), mCap), band = new Mesh(new CylinderGeometry(0.152, 0.152, 0.03, 18), mBand), peak = new Mesh(new CylinderGeometry(0.13, 0.13, 0.012, 18, 1, false, -Math.PI / 2.2, Math.PI / 1.1), mBlack);
  crown.position.y = 0.04; band.position.y = -0.005; peak.position.set(0, -0.02, 0.06); peak.rotation.x = 0.15; cap.add(crown, band, peak);
  const badge = new Mesh(new TorusGeometry(0.02, 0.007, 6, 12), mBrass); badge.position.set(0, 0.04, 0.165); cap.add(badge);

  // ---------------------------------------------------------------- behaviour
  const st = { t: Math.random() * 10, look: new Vector3(0, 1.4, 5), lookNow: new Vector3(0, 1.4, 5), mood: "watch", moodT: 0, frown: 0, hop: 0, lean: 0, nod: 0 };
  const pose = { shL: [0.1, 0, 0.12], shR: [0.05, 0, -0.12], elL: [-1.2, 0, 0], elR: [-0.2, 0, 0], spine: 0, headTilt: 0 };
  const cur = JSON.parse(JSON.stringify(pose));
  function lookAt(v) { st.look.copy(v); }
  function react(kind) { st.mood = kind; st.moodT = 0; }
  function update(dt) {
    st.t += dt; st.moodT += dt; const t = st.t, m = st.mood, k = st.moodT;
    // targets for this moment
    const P = JSON.parse(JSON.stringify(pose)); let bob = Math.sin(t * 2.1) * 0.006, frown = 0, hop = 0, lean = 0, nod = 0, turn = 0;
    if (m === "watch") {
      P.elR = [-0.25 + Math.sin(t * 0.7) * 0.05, 0, 0]; if (Math.sin(t * 0.37) > 0.92) nod = 0.25;
      // each person idles in their own way
      if (L.idle === "fidget") { P.elR = [-0.9 + Math.sin(t * 3.1) * 0.12, 0, 0]; P.shR = [-0.35, 0, -0.15]; turn = Math.sin(t * 0.9) * 0.08; }
      if (L.idle === "slow") { bob *= 0.5; turn = Math.sin(t * 0.25) * 0.35; lean = 0.04; }
      if (L.idle === "restless") { hop = Math.max(0, Math.sin(t * 1.6)) * 0.015; turn = Math.sin(t * 1.3) * 0.15; P.shL = [0.1 + Math.sin(t * 1.6) * 0.15, 0, 0.12]; }
      if (L.idle === "stiff") { bob *= 0.3; P.shL = [0, 0, 0.05]; P.shR = [0, 0, -0.05]; P.elR = [-0.1, 0, 0]; P.elL = [-0.1, 0, 0]; }
      if (L.idle === "quick") { P.elR = [-1.3 + Math.sin(t * 6) * 0.2, 0, 0]; P.elL = [-1.3 + Math.cos(t * 6) * 0.2, 0, 0]; P.shR = [-0.5, 0, -0.2]; P.shL = [-0.5, 0, 0.2]; }
    }
    if (m === "catch") {   // a sharp stamp of the hand, a hop, then a satisfied tap on the clipboard
      if (k < 0.9) { P.shR = [-2.6, 0, -0.3]; P.elR = [-0.4, 0, 0]; hop = Math.max(0, Math.sin(k * Math.PI / 0.9)) * 0.12; }
      else { P.shR = [-0.9, 0, -0.4]; P.elR = [-1.4 + Math.sin(k * 18) * 0.15, 0, 0]; }
      if (k > 2.2) react("watch");
    }
    if (m === "miss") {    // both hands to the cap, a slump
      P.shL = [-2.7, 0, 0.5]; P.shR = [-2.7, 0, -0.5]; P.elL = [-1.6, 0, 0]; P.elR = [-1.6, 0, 0]; lean = 0.18; frown = 1; bob = -0.03;
      if (k > 2.4) react("watch");
    }
    if (m === "wrong") {   // arms folded, foot tapping, head shaking
      P.shL = [-0.9, 0, 0.6]; P.shR = [-0.9, 0, -0.6]; P.elL = [-1.7, 0.3, 0]; P.elR = [-1.7, -0.3, 0]; frown = 1; turn = Math.sin(k * 9) * 0.25;
      hipR.rotation.x = Math.max(0, Math.sin(k * 10)) * -0.2; if (k > 2.4) { hipR.rotation.x = 0; react("watch"); }
    }
    if (m === "fine") { P.shR = [-0.6, 0, -0.2]; P.elR = [-1.1, 0, 0]; nod = Math.sin(k * 8) * 0.18; if (k > 1.4) react("watch"); }
    if (m === "held") { P.shR = [-1.4, 0.4, -0.2]; P.elR = [-1.0, 0, 0]; P.headTilt = 0.25; if (k > 2) react("watch"); }
    if (m === "cheer") { const w = Math.sin(k * 10); P.shL = [-2.8, 0, 0.3 + w * 0.2]; P.shR = [-2.8, 0, -0.3 - w * 0.2]; P.elL = [-0.2, 0, 0]; P.elR = [-0.2, 0, 0]; hop = Math.abs(Math.sin(k * 6)) * 0.1; }
    const rate = CALM ? 30 : 10;
    for (const key of ["shL", "shR", "elL", "elR"]) for (let i = 0; i < 3; i++) cur[key][i] = damp(cur[key][i], P[key][i], rate, dt);
    shL.rotation.set(...cur.shL); shR.rotation.set(...cur.shR); elL.rotation.set(...cur.elL); elR.rotation.set(...cur.elR);
    st.frown = damp(st.frown, frown, 8, dt); st.hop = damp(st.hop, hop, 14, dt); st.lean = damp(st.lean, lean, 6, dt); st.nod = damp(st.nod, nod, 10, dt);
    brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * st.frown * 0.45; b.position.y = 0.075 - st.frown * 0.012; });
    body.position.y = st.hop + bob; torso.rotation.x = st.lean;
    // eyes and head follow what they're watching, with a lag that reads as attention
    st.lookNow.lerp(st.look, 1 - Math.exp(-4 * dt));
    const local = g.worldToLocal(st.lookNow.clone()); const yaw = Math.atan2(local.x, local.z), pitch = Math.atan2(local.y - 1.75, Math.hypot(local.x, local.z));
    head.rotation.y = damp(head.rotation.y, Math.max(-1, Math.min(1, yaw)) + turn, 6, dt);
    head.rotation.x = damp(head.rotation.x, -Math.max(-0.5, Math.min(0.4, pitch)) + st.nod, 6, dt);
    head.rotation.z = damp(head.rotation.z, P.headTilt, 6, dt);
    torso.rotation.y = damp(torso.rotation.y, Math.max(-0.5, Math.min(0.5, yaw)) * 0.35, 3, dt);
    // a blink every few seconds
    const blink = (t % 3.7) < 0.12 ? 0.15 : 1; eyes.forEach((e) => (e.scale.y = blink));
  }
  // a voice: syllables at their own pitch, the melody falling for a complaint and rising for a cheer
  function voice(text, kind) {
    const n = Math.min(14, Math.max(3, Math.round(text.length / 6)));
    const slope = kind === "miss" || kind === "wrong" ? -0.35 : kind === "catch" || kind === "cheer" ? 0.3 : 0.05;
    for (let i = 0; i < n; i++) {
      const f = L.pitch * (1 + slope * (i / n)) * (1 + ((i * 7919) % 5) * 0.045);
      tone(f, f * 0.92, 0.075, 0.06, "square", i * 0.085); tone(f * 2.02, 0, 0.06, 0.025, "triangle", i * 0.085); burst(1800, 0.02, 0.05, 2, i * 0.085);
    }
  }
  return { group: g, update, lookAt, react, voice, head };
}
