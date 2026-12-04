// Every place in places.json, built from simple solids: the work buildings of five districts, the civic buildings,
// the unfinished items under scaffolding, and the things that are counted (each drawn exactly as many times as
// places.json says, so the coverage check and the picture agree).
import {
  Group, Mesh, InstancedMesh, Object3D, Color, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, TorusGeometry, ConeGeometry,
  MeshBasicMaterial, DoubleSide, PointLight, Vector3, AdditiveBlending, Points, PointsMaterial, BufferGeometry, Float32BufferAttribute,
} from "../vendor/three-0.187.0/three.module.js";
import { mat, sign, canvasTex } from "./kit.js";
import { M, T, at, box, cyl, prism, shadow, R } from "./town.js";

const D = Math.PI / 180;
export const polar = (s) => (s.x != null ? [s.x, s.z] : [Math.sin(s.a * D) * s.r, Math.cos(s.a * D) * s.r]);
// the ground a place needs kept clear of houses: [x, z, radius]
export function keepOutOf(P) {
  const out = [];
  const add = (s, w = 3, d = 3) => { const [x, z] = polar(s); out.push([x, z, Math.max(w, d) * 0.62 + 0.3]); };
  for (const list of Object.values(P.items)) for (const s of list) if (s.a != null) add(s, s.w, s.d);
  for (const s of P.civic) if (s.a != null) add(s, s.w, s.d);
  for (const s of P.open) add(s, 2.8, 2.6);
  for (const q of P.quarters || []) { const a = q.a * D; for (const r of [q.r - 1.0, q.r + 1.0]) out.push([Math.sin(a) * r, Math.cos(a) * r, 0.9]); }   // the arch's two posts
  return out;
}

let WIN_M = null;   // one material for every window here, so they merge and the night still lights them together
const win = () => { WIN_M ||= new MeshBasicMaterial({ color: 0xFFC870, map: T.window, toneMapped: false }); const m = new Mesh(new PlaneGeometry(0.5, 0.66), WIN_M); m.userData.window = true; return m; };
const plate = (label, sub, w, light = false) => sign(label, { w: Math.min(w * 0.92, 2.9), h: 0.46, bg: light ? "#E9E0CB" : "#1C1B19", fg: light ? "#2A2520" : "#F6EFDC", px: 72, sub, lit: true });
// light without lights: a bulb over the door, a warm wash on the wall and a pool on the ground (additive quads, no shader cost)
let GLOW = null;
const GM = {};
const glowMat = (o) => (GM[o] ||= new MeshBasicMaterial({ map: GLOW, color: 0xFFB45A, transparent: true, opacity: o, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
function doorLight(g, s, y) {
  GLOW ||= T.glow; const d = (s.d || 1.2) / 2;
  const bulb = new Mesh(new SphereGeometry(0.08, 8, 6), M.lampOn); bulb.position.set(0, y, d + 0.18); g.add(bulb);
  const wash = new Mesh(new PlaneGeometry(3.2, 3.2), glowMat(0.55)); wash.position.set(0, y - 0.6, d + 0.06); wash.userData.glow = true; g.add(wash);
  const pool = new Mesh(new PlaneGeometry(4, 3), glowMat(0.42)); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.05, d + 1.2); pool.userData.glow = true; g.add(pool);
}

// ---------------------------------------------------------------- building styles: each returns the height where its sign hangs
const STYLE = {
  shop(g, s, i) {
    g.add(at(box(s.w, s.h, s.d, M.plaster), 0, s.h / 2, 0));
    const roof = prism(s.w * 1.12, 1.1, s.d * 1.1, i % 2 ? M.slate : M.roof); roof.position.y = s.h; g.add(roof);
    g.add(at(box(0.8, 1.6, 0.08, M.woodDark), 0, 0.8, s.d / 2 + 0.03));
    for (const sx of [-1, 1]) g.add(at(win(), sx * s.w * 0.31, 1.25, s.d / 2 + 0.03));
    return s.h - 0.55;
  },
  works(g, s, i) {
    g.add(at(box(s.w, s.h, s.d, M.brick), 0, s.h / 2, 0));
    g.add(at(box(s.w + 0.2, 0.22, s.d + 0.2, M.stoneDark), 0, s.h + 0.11, 0));
    for (let k = 0; k < 2; k++) { const t = prism(s.w / 2, 0.6, s.d * 0.9, i % 2 ? M.roof : M.slate); at(t, -s.w / 4 + k * s.w / 2, s.h + 0.22, 0); g.add(t); }
    g.add(at(box(1.3, 1.7, 0.08, mat(0x3c4248, 0.6, 0.5)), -s.w * 0.12, 0.85, s.d / 2 + 0.03));
    g.add(at(win(), s.w * 0.33, 1.3, s.d / 2 + 0.03));
    if (i % 3 === 0) g.add(at(cyl(0.18, 0.24, 2.2, M.brick, 10), s.w * 0.3, s.h + 1.1, -s.d * 0.2));
    return s.h - 0.5;
  },
  civic(g, s) {
    g.add(at(box(s.w + 0.5, 0.3, s.d + 0.7, M.stone), 0, 0.15, 0.2));
    g.add(at(box(s.w, s.h, s.d, M.stone), 0, s.h / 2 + 0.3, -0.1));
    for (let k = 0; k < 4; k++) g.add(at(cyl(0.12, 0.14, s.h - 0.2, M.stone, 10), -s.w * 0.36 + k * s.w * 0.24, (s.h - 0.2) / 2 + 0.3, s.d / 2 + 0.3));
    g.add(at(box(s.w + 0.3, 0.32, s.d + 0.9, M.stone), 0, s.h + 0.36, 0.2));
    const ped = prism(s.w + 0.3, 0.8, s.d + 0.9, M.stone); ped.position.y = s.h + 0.52; ped.position.z = 0.2; g.add(ped);
    g.add(at(box(0.8, 1.7, 0.06, M.woodDark), 0, 1.15, s.d / 2 - 0.06));
    return s.h + 0.36;
  },
  station(g, s, i) {
    STYLE.works(g, s, 1);
    const t = new Group(); t.position.set(-s.w * 0.28, s.h, -s.d * 0.15); g.add(t);
    t.add(at(box(0.9, 1.6, 0.9, M.brick), 0, 0.8, 0));
    t.add(at(new Mesh(new ConeGeometry(0.75, 0.8, 4), M.slate), 0, 2.0, 0)); t.children.at(-1).rotation.y = Math.PI / 4;
    return s.h - 0.5;
  },
  school(g, s) {
    const y = STYLE.shop(g, s, 1);
    const c = new Group(); c.position.set(0, s.h + 0.9, 0); g.add(c);
    c.add(at(box(0.7, 0.9, 0.7, M.plaster), 0, 0.45, 0)); c.add(at(new Mesh(new ConeGeometry(0.6, 0.8, 4), M.slate), 0, 1.3, 0)); c.children.at(-1).rotation.y = Math.PI / 4;
    const face = new Mesh(new CircleGeom(), new MeshBasicMaterial({ color: 0xF3EAD3, toneMapped: false })); face.position.set(0, 0.5, 0.36); c.add(face);
    return y;
  },
  bunker(g, s) {
    g.add(at(box(s.w, s.h, s.d, M.stoneDark), 0, s.h / 2, 0));
    g.add(at(box(s.w + 0.3, 0.35, s.d + 0.3, M.stone), 0, s.h + 0.17, 0));
    const door = new Mesh(new CylinderGeometry(0.7, 0.7, 0.16, 24), M.steel); door.rotation.x = Math.PI / 2; door.position.set(0, 0.95, s.d / 2 + 0.06); g.add(door);
    return s.h - 0.3;
  },
  depot(g, s) {   // an open-fronted warehouse; inside, shelves of devices, each with its small screen lit
    g.add(at(box(s.w, s.h, 0.2, M.brick), 0, s.h / 2, -s.d / 2));
    for (const sx of [-1, 1]) g.add(at(box(0.2, s.h, s.d, M.brick), sx * (s.w / 2 - 0.1), s.h / 2, 0));
    g.add(at(box(s.w + 0.3, 0.25, s.d + 0.3, M.slate), 0, s.h + 0.12, 0));
    return s.h - 0.4;
  },
  yard(g, s) {   // a fenced yard with a small office
    g.add(at(box(s.w, 0.06, s.d, mat(0x55524c, 0.95)), 0, 0.05, 0));
    for (const [x, z, w, d] of [[0, -s.d / 2, s.w, 0.06], [-s.w / 2, 0, 0.06, s.d], [s.w / 2, 0, 0.06, s.d]]) g.add(at(box(w, 0.7, d, M.iron), x, 0.35, z));
    g.add(at(box(1.1, 1.6, 1.0, M.plaster), -s.w / 2 + 0.7, 0.8, -s.d / 2 + 0.6));
    return 1.95;
  },
  kiosk(g) {
    g.add(at(cyl(0.6, 0.6, 1.9, mat(0x2C5F4A, 0.7), 12), 0, 0.95, 0));
    g.add(at(new Mesh(new ConeGeometry(0.95, 0.6, 12), mat(0x8E1F1F, 0.8)), 0, 2.2, 0));
    for (let k = 0; k < 6; k++) { const p = box(0.32, 0.44, 0.02, mat(0xF3EAD3, 0.9)); const a = k / 6 * Math.PI * 2; p.position.set(Math.sin(a) * 0.62, 1.2, Math.cos(a) * 0.62); p.rotation.y = a; g.add(p); }
    return 2.55;
  },
};
function CircleGeom() { return new CylinderGeometry(0.22, 0.22, 0.02, 20).rotateX(Math.PI / 2); }

// ---------------------------------------------------------------- things that are counted, and small props
function grid(g, n, cols, w, h, x0, y0, z, colorFn) {   // exactly n small lit squares, in rows
  const im = new InstancedMesh(new PlaneGeometry(w * 0.72, h * 0.72), new MeshBasicMaterial({ toneMapped: false }), n), o = new Object3D();
  for (let i = 0; i < n; i++) { o.position.set(x0 + (i % cols) * w, y0 - Math.floor(i / cols) * h, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new Color(colorFn(i))); }
  g.add(im); return im;
}
const PROP = {
  crane(g, s, live) {
    const m = new Group(); m.position.set(s.w * 0.32, s.h + 0.2, -0.2); g.add(m);
    m.add(at(box(0.14, 2.6, 0.14, M.enamel), 0, 1.3, 0));
    const jib = new Group(); jib.position.y = 2.6; jib.userData.live = true; m.add(jib); jib.add(at(box(2.4, 0.12, 0.12, M.enamel), 0.7, 0, 0));
    jib.add(at(cyl(0.01, 0.01, 1.2, M.iron, 4), 1.7, -0.6, 0)); jib.add(at(box(0.3, 0.2, 0.3, M.steel), 1.7, -1.25, 0));
    live.push((t) => (jib.rotation.y = Math.sin(t * 0.15) * 0.9));
  },
  gears(g, s, live) {
    for (const [x, r, v] of [[-0.55, 0.34, 0.5], [0.0, 0.24, -0.7]]) {
      const ge = new Group(); ge.userData.live = true; ge.position.set(s.w * 0.33 + x * 0.6, s.h - 1.0 + (x ? 0 : 0.36), s.d / 2 + 0.06); g.add(ge);
      ge.add(new Mesh(new TorusGeometry(r, 0.06, 6, 18), M.brass));
      for (let k = 0; k < 8; k++) { const tth = box(0.08, 0.1, 0.06, M.brass); const a = k / 8 * Math.PI * 2; tth.position.set(Math.cos(a) * (r + 0.07), Math.sin(a) * (r + 0.07), 0); tth.rotation.z = a; ge.add(tth); }
      live.push((t) => (ge.rotation.z = t * v));
    }
  },
  barrier(g, s, live) {
    const b = new Group(); b.position.set(-s.w / 2 - 0.2, 0, s.d / 2 + 0.9); g.add(b);
    b.add(at(box(0.16, 0.9, 0.16, M.iron), 0, 0.45, 0));
    const arm = new Group(); arm.position.y = 0.85; arm.userData.live = true; b.add(arm);
    const tex = canvasTex(128, 16, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#F6EFDC" : "#FF4A3D"; x.fillRect(i * 16, 0, 16, 16); } });
    arm.add(at(new Mesh(new BoxGeometry(1.9, 0.09, 0.09), mat(0xffffff, 0.6, 0, { map: tex })), 0.95, 0, 0));
    live.push((t) => (arm.rotation.z = Math.max(0, Math.sin(t * 0.35)) ** 6 * 1.2));   // lifts now and then for a passing build, then drops
  },
  lamps8(g, s) { for (let k = 0; k < 8; k++) g.add(at(new Mesh(new SphereGeometry(0.07, 8, 6), new MeshBasicMaterial({ color: 0xF4B400, toneMapped: false })), -0.95 + k * 0.27, s.h - 0.15, s.d / 2 + 0.06)); },
  lamps9(g, s) { for (let k = 0; k < 9; k++) g.add(at(new Mesh(new SphereGeometry(0.07, 8, 6), new MeshBasicMaterial({ color: 0xFFE2A8, toneMapped: false })), -1.0 + k * 0.25, s.h - 0.12, s.d / 2 + 0.06)); },
  arch(g, s, live) {   // the scanner's arch: a box goes through, a light sweeps it, nothing is opened
    const a = new Group(); a.position.set(-s.w / 2 - 0.9, 0, s.d / 2 + 0.2); a.rotation.y = Math.PI / 2; g.add(a);
    for (const sx of [-1, 1]) a.add(at(box(0.14, 1.5, 0.3, M.steel), sx * 0.6, 0.75, 0));
    a.add(at(box(1.34, 0.16, 0.3, M.steel), 0, 1.55, 0));
    const scan = new Mesh(new PlaneGeometry(1.1, 0.04), new MeshBasicMaterial({ color: 0x7FE0FF, toneMapped: false, side: DoubleSide })); scan.position.z = 0.0; a.add(scan);
    const crate = box(0.4, 0.34, 0.4, M.wood); crate.userData.live = scan.userData.live = true; a.add(crate);
    live.push((t) => { const k = (t * 0.25) % 1; crate.position.set(0, 0.17, -1.2 + k * 2.4); scan.position.y = 0.2 + Math.abs(Math.sin(t * 2.4)) * 1.2; });
  },
  bell(g, s, live) {
    const b = new Mesh(new CylinderGeometry(0.12, 0.26, 0.34, 14, 1, true), M.brass); b.position.set(-s.w * 0.28, s.h + 1.2, -s.d * 0.15 + 0.46); g.add(b);
    b.userData.live = true; live.push((t) => (b.rotation.x = Math.sin(t * 0.9) * 0.08));
  },
  targets8(g, s) {
    const fr = new Group(); fr.position.set(0, 0, s.d / 2 + 1.0); g.add(fr);
    fr.add(at(box(2.4, 0.08, 0.08, M.wood), 0, 1.35, 0)); for (const sx of [-1, 1]) fr.add(at(box(0.08, 1.35, 0.08, M.wood), sx * 1.2, 0.67, 0));
    for (let k = 0; k < 8; k++) { const t = new Mesh(new CylinderGeometry(0.12, 0.12, 0.03, 16), mat(k % 2 ? 0xF6EFDC : 0xB23A2E, 0.8)); t.rotation.x = Math.PI / 2; t.position.set(-1.05 + k * 0.3, 1.1, 0.05); fr.add(t); }
  },
  canary(g, s, live) {   // canary tokens: a little bird in a cage at the door
    const c = new Group(); c.userData.live = true; c.position.set(s.w / 2 + 0.25, 1.6, s.d / 2 + 0.3); g.add(c);
    c.add(at(cyl(0.01, 0.01, 0.5, M.iron, 4), 0, 0.5, 0));
    for (let k = 0; k < 8; k++) { const bar = cyl(0.008, 0.008, 0.36, M.brass, 3); const a = k / 8 * Math.PI * 2; bar.position.set(Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16); c.add(bar); }
    c.add(at(cyl(0.17, 0.17, 0.02, M.brass, 12), 0, -0.18, 0)); c.add(at(new Mesh(new SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.brass), 0, 0.17, 0));
    const bird = new Mesh(new SphereGeometry(0.06, 10, 8), new MeshBasicMaterial({ color: 0xFFD23F })); c.add(bird);
    live.push((t) => { bird.position.y = -0.08 + Math.abs(Math.sin(t * 3.1)) * 0.03 * (Math.sin(t * 0.4) > 0 ? 1 : 0); c.rotation.z = Math.sin(t * 0.8) * 0.05; });
  },
  drawers31(g, s) {   // 31 drawers, one per control in the mapping
    const im = grid(g, 31, 8, 0.32, 0.24, -1.12, 2.35, s.d / 2 + 0.36, () => 0xE8D6AE); im.userData.counts = 31;
  },
  receipts9(g, s) {
    for (let k = 0; k < 9; k++) { const p = box(0.18, 0.34, 0.01, mat(0xF6EFDC, 0.9)); p.position.set(-0.85 + k * 0.21, 1.25 + (k % 2) * 0.05, s.d / 2 + 0.05); p.rotation.z = (k % 3 - 1) * 0.08; g.add(p); }
  },
};

// ---------------------------------------------------------------- one place
function place(root, id, s, i, live, label, sub, lightSign = false) {
  const [x, z] = polar(s), g = new Group();
  at(g, x, 0, z, s.ry != null ? s.ry : Math.atan2(-x, -z)); root.add(g);   // faces the fountain unless told otherwise
  const signY = STYLE[s.style](g, s, i);
  if (label) { const p = plate(label, sub, s.w || 2.4, lightSign); p.position.set(0, signY, (s.d || 1.2) / 2 + (s.style === "civic" ? 0.66 : 0.05)); if (s.style === "kiosk") p.position.set(0, 2.62, 0.75); g.add(p); }
  if (s.prop) PROP[s.prop](g, s, live);
  if (s.style !== "flags") doorLight(g, s, s.style === "kiosk" ? 2.3 : Math.min(signY - 0.4, 2.3));
  g.userData.place = id; shadow(g); g.traverse((c) => c.userData.glow && (c.castShadow = c.receiveShadow = false));
  return g;
}

export function buildDistricts(root, P, data, town) {
  const live = [], out = {}, counts = {};
  // the bridges carry the network district: a gantry with each bridge's name over the outer bank
  P.items.network.forEach((s, i) => {
    const b = town.bridges[s.bridge]; b.g.userData.place = "network:" + i;
    const gan = new Group(); gan.position.set(0, 0, R.moatOut + 0.4); b.g.add(gan);
    gan.add(at(box(3.6, 0.16, 0.16, M.woodDark), 0, 2.72, 0));
    const p = sign(s.label, { w: 2.5, h: 0.42, bg: "#1C1B19", fg: "#F6EFDC", px: 72, sub: s.sub }); p.position.set(0, 3.06, 0.1); p.rotation.y = 0; gan.add(p);
    const back = p.clone(); back.rotation.y = Math.PI; back.position.z = -0.1; gan.add(back);
    shadow(gan);
    if (s.bridge === 2) { for (const leaf of b.leaves) leaf.rotation.x = -leaf.userData.dir * 1.25; b.warn.material = new MeshBasicMaterial({ color: 0xFF3B2F, toneMapped: false }); }   // sealed: this bridge never comes down
    out["network:" + i] = b.g;
  });
  for (const d of ["identity", "workload", "data", "detection", "evidence"]) {
    P.items[d].forEach((s, i) => {
      if (d === "identity" && s.a == null) { out[d + ":" + i] = town.identity.buildings[i]; return; }   // the gate's own shops are built with the gate
      if (s.landmark) { out[d + ":" + i] = { data: town.bank.g }[d]; return; }
      out[d + ":" + i] = place(root, d + ":" + i, s, i, live, s.label, s.sub);
    });
  }
  // the quarters: an arch over the ring road with the quarter's name, and a cool lit band under each of its buildings' eaves
  const quarters = {};
  for (const q of P.quarters || []) {
    const a = q.a * D, g = new Group(); at(g, Math.sin(a) * q.r, 0, Math.cos(a) * q.r, a + Math.PI / 2); root.add(g);   // spans the road, crosswise
    const steel = mat(0x3a4450, 0.4, 0.7), band = new MeshBasicMaterial({ color: 0x7FE0FF, toneMapped: false });
    for (const sx of [-1, 1]) { g.add(at(box(0.22, 3.6, 0.22, steel), sx * 1.0, 1.8, 0)); g.add(at(box(0.3, 0.12, 0.3, steel), sx * 1.0, 0.06, 0)); }
    g.add(at(box(2.5, 0.2, 0.22, steel), 0, 3.6, 0)); g.add(at(box(2.3, 0.05, 0.24, band), 0, 3.46, 0));
    for (const side of [0, 1]) { const p = sign(q.label.toUpperCase(), { w: 2.1, h: 0.42, bg: "#0E1A24", fg: "#7FE0FF", px: 78, sub: q.sub, lit: true }); p.position.set(0, 3.05, side ? -0.14 : 0.14); p.rotation.y = side ? Math.PI : 0; g.add(p); }
    g.userData.place = "quarter:" + q.id; shadow(g); out["quarter:" + q.id] = g; quarters[q.id] = g;
    for (const id of q.places) { const b = out[id], s = P.items[id.split(":")[0]][+id.split(":")[1]];
      b.add(at(box(s.w + 0.06, 0.07, s.d + 0.06, band), 0, s.h - 0.06, 0)); }   // the quarter's own colour, so its three buildings read as one place
  }

  // the counted things
  const yard = out["workload:0"], ys = P.items.workload[0];
  { const im = new InstancedMesh(new BoxGeometry(0.62, 0.42, 0.3), mat(0xffffff, 0.6, 0.3), ys.count.n), o = new Object3D(), cols = [0x2C5F4A, 0x8E1F1F, 0x2a4d7a, 0xC99A45, 0x5a6470];
    for (let k = 0; k < ys.count.n; k++) { const col = k % 5, row = Math.floor(k / 5) % 3, stack = Math.floor(k / 15); o.position.set(-0.75 + col * 0.66 + stack * 0.0, 0.27 + row * 0.44, -0.45 + stack * 0.62 + 0.4); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, new Color(cols[(k * 3) % 5])); }
    im.castShadow = true; yard.add(im); counts["stat:2"] = ys.count.n; }
  const dep = out["data:3"], ds = P.items.data[3];
  { const n = ds.count.n, im = grid(dep, n, 25, 0.15, 0.13, -1.8, ds.h - 0.6, -ds.d / 2 + 0.12, (k) => ((k * 37) % 11 === 0 ? 0x7FE0FF : 0x9FD8A4)); counts["stat:3"] = n;
    for (let k = 0; k < 5; k++) dep.add(at(box(ds.w - 0.5, 0.04, 0.3, M.wood), 0, ds.h - 0.69 - k * 0.52, -ds.d / 2 + 0.25));
    live.push((t) => { const k = Math.floor(t * 6) % n; im.setColorAt(k, new Color((Math.floor(t) % 2) ? 0x7FE0FF : 0x9FD8A4)); im.instanceColor.needsUpdate = true; }); }   // one device checks in at a time

  // civic buildings
  for (const [i, s] of P.civic.entries()) {
    const light = s.style === "civic";
    if (s.style === "flags") {   // one banner per cloud, each a cloud's name in plain text
      const g = new Group(); root.add(g); const names = ["AWS", "Azure"];
      names.forEach((n, k) => {
        const f = new Group(); f.position.set(-0.8 + k * 1.6, 6.4, -R.wall + 1.25); g.add(f);   // one pole per cloud on the north tower, above every street, facing the town
        f.add(at(cyl(0.05, 0.07, 3.4, M.iron, 6), 0, 1.7, 0));
        const tex = canvasTex(256, 150, (x) => { x.fillStyle = ["#2C5F4A", "#2a4d7a", "#8E1F1F"][k]; x.fillRect(0, 0, 256, 150); x.fillStyle = "#F6EFDC"; x.font = "600 64px 'Plex Sans', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(n, 128, 78); });
        for (const side of [0, 1]) {   // two faces back to back, so the name reads the right way round from either side
          const cloth = new Mesh(new PlaneGeometry(1.35, 0.8), mat(0xffffff, 0.9, 0, { map: tex })); cloth.position.set(0.7, 2.9, side ? -0.006 : 0.006); cloth.rotation.y = side ? Math.PI : 0; f.add(cloth);   // a stiff banner: a waving one would split its two faces
        }
      });
      g.userData.place = "civic:" + s.id; shadow(g); out["civic:" + s.id] = g; counts["stat:1"] = names.length; continue;
    }
    const g = place(root, "civic:" + s.id, s, i, live, s.label, s.sub, light);
    out["civic:" + s.id] = g;
    if (s.id === "history") {   // four plaques, one per era, and five lamps for the 5+ years
      for (let k = 0; k < 4; k++) g.add(at(box(0.5, 0.36, 0.03, M.brass), -0.9 + k * 0.6, 1.9, s.d / 2 + 0.36));
      for (let k = 0; k < s.count.n; k++) g.add(at(new Mesh(new SphereGeometry(0.09, 8, 6), new MeshBasicMaterial({ color: 0xFFC46B, toneMapped: false })), -0.8 + k * 0.4, 0.5, s.d / 2 + 0.75));
      counts["stat:0"] = s.count.n;
    }
    if (s.id === "townhall") for (let k = 0; k < 3; k++) g.add(at(box(0.5, 0.7, 0.03, M.cloth), -0.8 + k * 0.8, 2.3, s.d / 2 + 0.36));
    if (s.id === "post") { const bx = new Group(); bx.position.set(s.w / 2 + 0.35, 0, s.d / 2 + 0.3); g.add(bx); bx.add(at(cyl(0.2, 0.2, 1.0, mat(0x8E1F1F, 0.6), 12), 0, 0.5, 0)); bx.add(at(new Mesh(new SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8E1F1F, 0.6)), 0, 1.0, 0)); shadow(bx); }
  }

  // the open items: half-built houses under scaffolding, each named
  P.open.forEach((s, i) => {
    const item = data.poam[s.poam], [x, z] = polar(s), g = new Group(); at(g, x, 0, z, s.ry != null ? s.ry : Math.atan2(-x, -z)); root.add(g);   // outside the wall, in a builders' yard: not yet part of the city
    const w = 2.6, d = 2.4, h = 2.2;
    g.add(at(box(w, h, d, M.plaster), 0, h / 2, 0));
    g.add(at(box(w, 0.6, d, mat(0x9a8f7e, 0.95)), 0, h + 0.3, 0).translateX(0));   // the top course, unfinished
    const pipe = mat(0x9aa3ab, 0.4, 0.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(cyl(0.035, 0.035, 3.6, pipe, 5), sx * (w / 2 + 0.25), 1.8, sz * (d / 2 + 0.25)));
    for (const y of [1.2, 2.4, 3.4]) { g.add(at(box(w + 0.5, 0.05, 0.05, pipe), 0, y, d / 2 + 0.25)); g.add(at(box(w + 0.5, 0.04, 0.3, M.deck), 0, y - 0.03, d / 2 + 0.42)); }
    const tarp = new Mesh(new PlaneGeometry(w * 0.6, 1.4), mat(0x2a4d7a, 0.9, 0, { side: DoubleSide, transparent: true, opacity: 0.9 })); tarp.position.set(-w * 0.15, 2.6, -d / 2 - 0.3); g.add(tarp);
    const p = sign("Not finished", { w: 2.2, h: 0.44, bg: "#F4B400", fg: "#16130F", px: 72, sub: item.id, lit: true }); p.position.set(0, 0.9, d / 2 + 0.5); g.add(p);
    doorLight(g, { d }, 1.9);   // a work lamp on the scaffold
    g.userData.place = "open:" + i; shadow(g); g.traverse((c) => c.userData.glow && (c.castShadow = c.receiveShadow = false)); out["open:" + i] = g;
  });

  // ordinary traffic: lanterns going about their business round the two ring roads and along the main street.
  // The north road stops short of the raised bridge: the sealed range has no route out.
  const N = 96, pos = new Float32Array(N * 3), cars = [];
  for (let k = 0; k < N; k++) {
    const kind = k < 40 ? "outer" : k < 66 ? "inner" : "main";
    cars.push({ kind, ph: (k * 0.618) % 1, v: (0.006 + ((k * 37) % 13) / 13 * 0.01) * (k % 2 ? 1 : -1), lane: (k % 2 ? 0.45 : -0.45) });
  }
  const tg = new BufferGeometry(); tg.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const traffic = new Points(tg, new PointsMaterial({ map: T.glow, color: 0xFFC27A, size: 0.55, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }));
  traffic.userData.glow = true; traffic.frustumCulled = false; root.add(traffic);
  const tp = tg.attributes.position.array;   // the attribute holds its own copy
  live.push((t) => {
    for (let k = 0; k < N; k++) {
      const c = cars[k]; let x, z;
      if (c.kind === "main") {   // south road from outside the gate to the island, back and forth, easing at each end
        const u = 0.5 - 0.5 * Math.cos((t * Math.abs(c.v) * 3 + c.ph) * Math.PI * 2); x = c.lane * 1.6; z = 9.6 - u * 6.4;   // the island's main street only: nothing crosses a gate or a bridge that may be shut
      } else {
        const r = c.kind === "outer" ? 15.0 + c.lane * 0.4 : 10.0 + c.lane * 0.3, a = (c.ph + t * c.v) * Math.PI * 2;
        x = Math.sin(a) * r; z = Math.cos(a) * r;
      }
      tp[k * 3] = x; tp[k * 3 + 1] = 0.75 + Math.sin(t * 5 + k) * 0.03; tp[k * 3 + 2] = z;   // a lantern sways as it is carried
    }
    tg.attributes.position.needsUpdate = true;
  });

  // fewer draw calls: in each building, the still parts that share a material become one mesh
  for (const b of town.bridges) for (const leaf of b.leaves) leaf.userData.live = true;   // the leaves rise and fall, each merged in one piece
  if (town.identity.arm) town.identity.arm.userData.live = true;
  for (const [id, g] of Object.entries(out)) if (!/^(data:0|civic:clouds)/.test(id)) mergeStatic(g);
  // then the windows, bulbs and pools of light of every building become one mesh each, which a tap passes through
  const decor = new Set([WIN_M, M.lampOn, ...Object.values(GM)]), keep = new Map();
  root.updateMatrixWorld(true);
  for (const [id, g] of Object.entries(out)) { if (/^(identity|data:0|civic:clouds|network)/.test(id)) continue;
    g.traverse((c) => { if (c.isMesh && decor.has(c.material) && !c.userData.live) { if (!keep.has(c.material)) keep.set(c.material, []); keep.get(c.material).push(c); } }); }
  for (const [m, list] of keep) { const one = joinWorld(list, m); one.raycast = () => {}; one.userData = { ...list[0].userData }; root.add(one); for (const c of list) c.parent.remove(c); }

  // nothing still is recomputed each frame: freeze the matrices of every part that never moves
  const freeze = (o) => { if (o.userData.live) return; o.updateMatrix(); o.matrixAutoUpdate = false; for (const c of o.children) freeze(c); };
  for (const [id, g] of Object.entries(out)) if (!/^(network|identity|data:0)/.test(id)) freeze(g);
  return { out, counts, update: (t) => { for (const f of live) f(t); } };
}

export function joinWorld(list, material) {
  const parts = list.map((c) => { const q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); q.applyMatrix4(c.matrixWorld); return q; });
  const cat = (name, n) => { const arr = new Float32Array(parts.reduce((t, q) => t + q.attributes[name].count * n, 0)); let o = 0; for (const q of parts) { arr.set(q.attributes[name].array, o); o += q.attributes[name].array.length; } return new Float32BufferAttribute(arr, n); };
  const geo = new BufferGeometry(); geo.setAttribute("position", cat("position", 3)); geo.setAttribute("normal", cat("normal", 3)); geo.setAttribute("uv", cat("uv", 2));
  const m = new Mesh(geo, material); m.castShadow = false; m.receiveShadow = false; return m;
}
// merge every still, plain mesh in a building by material, wherever it sits; moving parts are marked live and kept.
// Small pieces stop casting shadows: they cost a draw each in the shadow pass and the eye never misses them.
export function mergeStatic(g) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), by = new Map();
  const walk = (o) => { for (const c of o.children) {
    if (c.isMesh && c.material.isMeshBasicMaterial) c.castShadow = false;   // lit signs and lamps throw no shadow
    if (c.userData.live) { if (c.children.length) mergeStatic(c); continue; }   // a moving part is merged within itself
    if (c.isMesh && !c.isInstancedMesh && c.geometry.attributes.uv && c.material.map !== undefined) {
      c.geometry.computeBoundingSphere(); const small = c.geometry.boundingSphere.radius * Math.max(...c.getWorldScale(new Vector3()).toArray()) < 0.5;
      const cast = c.castShadow && !small, k = c.material.uuid + (cast ? "s" : "");
      if (!by.has(k)) by.set(k, { cast, list: [] }); by.get(k).list.push(c);
    }
    walk(c);
  } };
  walk(g);
  for (const { cast, list } of by.values()) {
    if (list.length < 2) { for (const c of list) c.castShadow = cast; continue; }
    const parts = list.map((c) => { const q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); q.applyMatrix4(inv.clone().multiply(c.matrixWorld)); return q; });
    const cat = (name, n) => { const arr = new Float32Array(parts.reduce((t, q) => t + q.attributes[name].count * n, 0)); let o = 0; for (const q of parts) { arr.set(q.attributes[name].array, o); o += q.attributes[name].array.length; } return new Float32BufferAttribute(arr, n); };
    const geo = new BufferGeometry(); geo.setAttribute("position", cat("position", 3)); geo.setAttribute("normal", cat("normal", 3)); geo.setAttribute("uv", cat("uv", 2));
    const m = new Mesh(geo, list[0].material); Object.assign(m.userData, list[0].userData); m.castShadow = cast; m.receiveShadow = true;
    for (const c of list) { c.parent.remove(c); c.geometry.dispose(); }
    g.add(m);
  }
}
