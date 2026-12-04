// People of the town, built from simple solids and moved by code. One rig, many temperaments: the intruder creeps and
// flinches, the gate guard is slow and steady, the clerk fidgets. Feet are driven by the distance walked, so nobody slides.
import { Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, SphereGeometry, CylinderGeometry, BoxGeometry, CapsuleGeometry, ConeGeometry, PointLight, Vector3, MathUtils } from "../vendor/three-0.187.0/three.module.js";

const mat = (color, rough = 0.8, metal = 0) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
function limb(len, r, m) { const p = new Group(), s = new Mesh(new CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10), m); s.position.y = -len / 2; s.castShadow = true; p.add(s); return p; }

// the shared skeleton: hips → spine → chest → neck → head; shoulders → elbows; thighs → knees → feet
function rig(L) {
  const g = new Group(), hips = new Group(), spine = new Group(), chest = new Group(), neck = new Group(), head = new Group();
  g.add(hips); hips.position.y = L.hip; hips.add(spine); spine.add(chest); chest.position.y = L.torso * 0.45; chest.add(neck); neck.position.y = L.torso * 0.55; neck.add(head); head.position.y = 0.1;
  const legs = [-1, 1].map((sx) => { const th = limb(L.hip * 0.52, L.leg, L.mLeg); th.position.set(sx * 0.11, 0, 0); hips.add(th); const kn = limb(L.hip * 0.5, L.leg * 0.92, L.mLeg); kn.position.y = -L.hip * 0.52; th.add(kn); const foot = new Mesh(new BoxGeometry(0.13, 0.08, 0.25), L.mBoot); foot.position.set(0, -L.hip * 0.5 + 0.02, 0.05); foot.castShadow = true; kn.add(foot); return { th, kn }; });
  const arms = [-1, 1].map((sx) => { const sh = limb(0.34, L.arm, L.mArm); sh.position.set(sx * L.shoulder, L.torso * 0.5, 0); chest.add(sh); const el = limb(0.32, L.arm * 0.92, L.mArm); el.position.y = -0.34; sh.add(el); const hand = new Mesh(new SphereGeometry(0.055, 10, 8), L.mHand); hand.position.y = -0.34; hand.castShadow = true; el.add(hand); return { sh, el, hand }; });
  return { g, hips, spine, chest, neck, head, legs, arms };
}

// a pose is a set of named targets; the rig eases toward them at its own rate, so every move has follow-through
const REST = { crouch: 0, lean: 0, look: 0, lookUp: 0, reachR: 0, reachL: 0, armsUp: 0, shield: 0, recoil: 0, teeter: 0, sway: 0, raiseR: 0, push: 0 };

function animate(P, R, s, dt, t) {
  for (const k in P.target) P.cur[k] = damp(P.cur[k], P.target[k], P.rate[k] ?? P.rateAll, dt);
  const c = P.cur, sp = P.speed;
  // the gait: phase advances with distance, amplitude grows with speed
  const amp = Math.min(1, sp / 1.2) * (P.runK ? 1.25 : 0.85), ph = P.phase;
  const breathe = Math.sin(t * P.breath) * 0.012, weight = Math.sin(t * 0.37 + P.seed) * c.sway;
  R.hips.position.y = P.hip - c.crouch * 0.28 + Math.abs(Math.sin(ph)) * 0.05 * amp - 0.025 * amp + breathe * 0.4;
  R.hips.position.x = weight * 0.05;
  R.spine.rotation.x = c.crouch * 0.55 + c.lean + amp * (P.runK ? 0.22 : 0.06) - c.recoil * 0.45;
  R.spine.rotation.z = -weight * 0.06 + Math.sin(ph) * 0.04 * amp;
  R.chest.rotation.y = -Math.sin(ph) * 0.18 * amp; R.chest.scale.setScalar(1 + breathe);
  R.neck.rotation.y = c.look; R.neck.rotation.x = -c.lookUp - c.crouch * 0.35 + c.recoil * 0.2;
  R.legs.forEach((l, i) => {
    const s2 = i ? 1 : -1, sw = Math.sin(ph + (i ? Math.PI : 0));
    l.th.rotation.x = -sw * 0.55 * amp - c.crouch * 0.75 + (i ? weight * 0.05 : -weight * 0.05);
    l.kn.rotation.x = Math.max(0, Math.cos(ph + (i ? Math.PI : 0))) * 0.9 * amp + c.crouch * 1.25 + 0.04;
    l.th.rotation.z = s2 * 0.03;
  });
  R.arms.forEach((a, i) => {
    const s2 = i ? 1 : -1, sw = Math.sin(ph + (i ? 0 : Math.PI));
    const reach = i ? c.reachR : c.reachL, raise = i ? c.raiseR : 0;
    a.sh.rotation.x = sw * 0.5 * amp - reach * 1.35 - c.armsUp * 2.6 - c.shield * (i ? 0 : 2.2) - raise * 2.9 + c.push * -1.2 + Math.sin(t * 2.6 + i) * c.teeter * 0.9;
    a.sh.rotation.z = s2 * (0.08 + c.armsUp * 0.35 + c.teeter * 1.2 + c.recoil * 0.25) + Math.cos(t * 7 + i * 2) * c.teeter * 0.6;
    a.el.rotation.x = -0.15 - 0.5 * amp - reach * 0.1 - c.shield * (i ? 0 : 1.4) - c.armsUp * 0.3 - c.push * 0.3;
  });
}

function person(L, style) {
  const R = rig(L);
  const P = { target: { ...REST }, cur: { ...REST }, rate: {}, rateAll: style.rate, speed: 0, phase: 0, runK: false, hip: L.hip, breath: style.breath, seed: Math.random() * 9, last: null };
  const me = {
    g: R.g, R, P,
    set(k, v, rate) { P.target[k] = v; if (rate) P.rate[k] = rate; else delete P.rate[k]; },
    // place the body: position and heading are given; the gait follows from how far it moved
    place(x, z, yaw, dt, run = false) {
      const p = R.g.position; const d = P.last ? Math.hypot(x - P.last.x, z - P.last.z) : 0;
      P.speed = dt > 0 ? damp(P.speed, d / dt, 10, dt) : P.speed; P.phase += d / (run ? 0.55 : 0.36) * Math.PI * 0.5; P.runK = run;
      p.set(x, p.y, z); if (yaw != null) R.g.rotation.y = yaw; P.last = { x, z };
    },
    update(dt, t) { animate(P, R, style, dt, t); style.idle?.(me, dt, t); },
  };
  return me;
}

// ---------------------------------------------------------------- the intruder: a hooded shape with no face
export function makeIntruder() {
  const cloakM = mat(0x2e333e, 0.78), dark = mat(0x16181d, 0.9);
  const L = { hip: 0.92, torso: 0.62, leg: 0.075, arm: 0.06, shoulder: 0.24, mLeg: dark, mArm: cloakM, mBoot: mat(0x0a0a0b, 0.7), mHand: mat(0x15161a, 0.8) };
  const me = person(L, { rate: 9, breath: 3.1 });
  const { chest, head, hips } = me.R;
  const cloak = new Mesh(new CylinderGeometry(0.2, 0.36, 0.95, 14, 1, true), cloakM); cloak.position.y = -0.18; cloak.castShadow = true; cloak.material.side = 2; chest.add(cloak);
  const back = new Mesh(new SphereGeometry(0.24, 14, 10), cloakM); back.scale.set(1, 1.1, 0.8); back.position.y = 0.1; back.castShadow = true; chest.add(back);
  const hood = new Mesh(new SphereGeometry(0.19, 16, 12), cloakM); hood.scale.set(1, 1.15, 1.1); hood.position.y = 0.1; hood.castShadow = true; head.add(hood);
  const tip = new Mesh(new ConeGeometry(0.12, 0.22, 10), cloakM); tip.rotation.x = -0.9; tip.position.set(0, 0.2, -0.12); head.add(tip);
  const voidFace = new Mesh(new SphereGeometry(0.13, 14, 10), new MeshBasicMaterial({ color: 0x020203 })); voidFace.scale.set(1, 1.1, 0.5); voidFace.position.set(0, 0.07, 0.13); head.add(voidFace);
  // a fake badge in the right hand, for the gate
  const badge = new Mesh(new BoxGeometry(0.16, 0.22, 0.012), new MeshBasicMaterial({ color: 0xF6EFDC })); badge.position.set(0, -0.06, 0.05); badge.visible = false; me.R.arms[1].hand.add(badge);
  me.badge = badge;
  return me;
}

// ---------------------------------------------------------------- the gate guard: broad, slow, steady; rocks on his heels, holds a lantern
export function makeGuard() {
  const coat = mat(0x2B3F5C, 0.75), trou = mat(0x1f2228, 0.85), skin = mat(0xB98663, 0.8);
  const L = { hip: 0.9, torso: 0.68, leg: 0.09, arm: 0.068, shoulder: 0.28, mLeg: trou, mArm: coat, mBoot: mat(0x141414, 0.6), mHand: skin };
  const me = person(L, {
    rate: 4.5, breath: 1.7,
    idle(m, dt, t) {
      // blink, and now and then rock forward onto the toes and back
      m.blinkT = (m.blinkT ?? 2) - dt; if (m.blinkT < 0) { m.blinkT = 2.5 + Math.random() * 3.5; m.eyes.forEach((e) => (e.scale.y = 0.1)); setTimeout(() => m.eyes.forEach((e) => (e.scale.y = 1)), 110); }
      m.R.hips.rotation.x = Math.sin(t * 0.9) * 0.025 * (m.P.speed < 0.1 ? 1 : 0);
    },
  });
  const { chest, head } = me.R;
  const body = new Mesh(new CylinderGeometry(0.24, 0.29, 0.78, 16), coat); body.position.y = 0.05; body.castShadow = true; chest.add(body);
  const skirt = new Mesh(new CylinderGeometry(0.29, 0.33, 0.35, 16, 1, true), coat); skirt.position.y = -0.48; skirt.castShadow = true; chest.add(skirt);
  const belt = new Mesh(new CylinderGeometry(0.295, 0.295, 0.06, 16), mat(0x2a1c12, 0.6)); belt.position.y = -0.28; chest.add(belt);
  for (let i = 0; i < 3; i++) { const b = new Mesh(new SphereGeometry(0.02, 8, 6), mat(0xC99A45, 0.3, 0.8)); b.position.set(0, 0.25 - i * 0.15, 0.245); chest.add(b); }
  const face = new Mesh(new SphereGeometry(0.16, 16, 12), skin); face.scale.set(1, 1.1, 1); face.position.y = 0.12; face.castShadow = true; head.add(face);
  const cap = new Mesh(new CylinderGeometry(0.17, 0.16, 0.12, 16), mat(0x1E2F45, 0.6)); cap.position.y = 0.29; head.add(cap);
  const peak = new Mesh(new BoxGeometry(0.22, 0.02, 0.12), mat(0x111111, 0.4)); peak.position.set(0, 0.24, 0.15); peak.rotation.x = 0.2; head.add(peak);
  const band = new Mesh(new CylinderGeometry(0.172, 0.172, 0.035, 16), mat(0xF4B400, 0.4, 0.3)); band.position.y = 0.25; head.add(band);
  const mous = new Mesh(new BoxGeometry(0.12, 0.03, 0.03), mat(0x3a2a1e, 0.9)); mous.position.set(0, 0.06, 0.155); head.add(mous);
  me.eyes = [-1, 1].map((sx) => { const e = new Mesh(new SphereGeometry(0.018, 8, 6), mat(0x111111, 0.4)); e.position.set(sx * 0.055, 0.15, 0.148); head.add(e); return e; });
  // the lantern hangs from his left hand and glows
  const lantern = new Group(); lantern.position.set(0, -0.12, 0.02); me.R.arms[0].hand.add(lantern);
  lantern.add(new Mesh(new BoxGeometry(0.12, 0.16, 0.12), mat(0x2a2c30, 0.5, 0.7)));
  const flame = new Mesh(new SphereGeometry(0.045, 8, 6), new MeshBasicMaterial({ color: 0xFFC46B, toneMapped: false })); lantern.add(flame);
  const lamp = new PointLight(0xFFB063, 2.2, 5, 1.8); lantern.add(lamp);
  me.lantern = lantern; me.lamp = lamp;
  return me;
}

// ---------------------------------------------------------------- the clerk at access reviews: thin, quick, fidgety; a ledger under one arm
export function makeClerk() {
  const coat = mat(0x6B4A2E, 0.85), trou = mat(0x2b2b2b, 0.85), skin = mat(0xD2A27E, 0.8);
  const L = { hip: 0.86, torso: 0.58, leg: 0.07, arm: 0.055, shoulder: 0.22, mLeg: trou, mArm: coat, mBoot: mat(0x2a1c12, 0.6), mHand: skin };
  const me = person(L, {
    rate: 11, breath: 2.4,
    idle(m, dt, t) {
      m.fid = (m.fid ?? 1.5) - dt;
      if (m.fid < 0) { m.fid = 1.2 + Math.random() * 2.2; const r = Math.random(); m.set("look", r < 0.4 ? -0.6 : r < 0.8 ? 0.5 : 0, 9); m.set("reachR", r > 0.6 ? 0.55 : 0.15, 12); }
      m.blinkT = (m.blinkT ?? 1) - dt; if (m.blinkT < 0) { m.blinkT = 1.6 + Math.random() * 2; m.eyes.forEach((e) => (e.scale.y = 0.1)); setTimeout(() => m.eyes.forEach((e) => (e.scale.y = 1)), 90); }
    },
  });
  const { chest, head } = me.R;
  const body = new Mesh(new CylinderGeometry(0.19, 0.22, 0.7, 14), coat); body.position.y = 0.04; body.castShadow = true; chest.add(body);
  const face = new Mesh(new SphereGeometry(0.14, 16, 12), skin); face.scale.set(0.95, 1.15, 1); face.position.y = 0.12; face.castShadow = true; head.add(face);
  const hair = new Mesh(new SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x2a2018, 0.9)); hair.position.y = 0.16; head.add(hair);
  const specs = new Mesh(new BoxGeometry(0.16, 0.035, 0.02), mat(0xC99A45, 0.3, 0.8)); specs.position.set(0, 0.15, 0.135); head.add(specs);
  me.eyes = [-1, 1].map((sx) => { const e = new Mesh(new SphereGeometry(0.015, 8, 6), mat(0x111111, 0.4)); e.position.set(sx * 0.045, 0.15, 0.14); head.add(e); return e; });
  const ledger = new Mesh(new BoxGeometry(0.22, 0.3, 0.04), mat(0x7a2020, 0.7)); ledger.position.set(0.02, -0.05, 0.1); ledger.rotation.x = -0.3; me.R.arms[0].hand.add(ledger);
  return me;
}

// ---------------------------------------------------------------- a townsperson: an ordinary walk, a little hat
export function makeWalker(tint = 0x4a5d4a) {
  const coat = mat(tint, 0.85), skin = mat(0xC48F6B, 0.8);
  const L = { hip: 0.88, torso: 0.6, leg: 0.07, arm: 0.055, shoulder: 0.22, mLeg: mat(0x2a2a2e, 0.85), mArm: coat, mBoot: mat(0x1a1a1a, 0.6), mHand: skin };
  const me = person(L, { rate: 7, breath: 2 });
  const body = new Mesh(new CylinderGeometry(0.2, 0.25, 0.75, 12), coat); body.position.y = 0.03; body.castShadow = true; me.R.chest.add(body);
  const face = new Mesh(new SphereGeometry(0.14, 12, 10), skin); face.position.y = 0.12; me.R.head.add(face);
  const hat = new Mesh(new CylinderGeometry(0.12, 0.17, 0.12, 12), mat(0x2b2420, 0.8)); hat.position.y = 0.27; me.R.head.add(hat);
  return me;
}
