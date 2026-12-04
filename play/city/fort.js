// The fortified city: real historical defences, each one a structure, each paired with its cloud equivalent in
// defences.json. A defence I have built (profile.json proves it) is lit, signed and manned. One I have not is drawn
// as a dashed outline on scaffolding, outside the wall, with no promise attached. All shapes are drawn here.
import {
  Group, Mesh, InstancedMesh, Object3D, Color, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, PlaneGeometry, CircleGeometry,
  LatheGeometry, Vector2, MeshBasicMaterial, AdditiveBlending, DoubleSide, EdgesGeometry, LineSegments, LineDashedMaterial, Float32BufferAttribute,
  BufferGeometry, Points, PointsMaterial,
} from "../vendor/three-0.187.0/three.module.js";
import { mat, sign, canvasTex, FONT } from "./kit.js";
import { M, T, at, box, cyl, prism, shadow, R } from "./town.js";
import { mergeStatic, joinWorld } from "./districts.js";

const TAU = Math.PI * 2, D = Math.PI / 180;
const face = (x, z) => Math.atan2(-x, -z);   // the front (+z) turned to the fountain

// where each structure stands: proven ones in the town, the outlines outside the wall (rule b)
export const SPOTS = {
  keep: [-8.0, 2.2], barbican: [0, 30.0], horse: [-5.6, 36.0], seals: [-2.5, 25.5], search: [2.6, 18.5], muster: [-3.1, 14.5],
  inspector: [18.6, 1.4], well: [11.4, 16.0], stepwell: [-18.0, 8.6], granary: [-16.6, 11.4], geese: [Math.sin(147 * D) * 13.95, Math.cos(147 * D) * 13.95],
  walls: [Math.sin(-125 * D) * 20.7, Math.cos(-125 * D) * 20.7],
  sally: [Math.sin(-103 * D) * 23.4, Math.cos(-103 * D) * 23.4], rotation: [Math.sin(-160 * D) * 25.2, Math.cos(-160 * D) * 25.2], keys: [16.6, 24.2],
  beacons: [[-33, -15], [-52, -29], [-74, -44], [-100, -60], [-130, -78]],
};
// ground the houses must leave clear: [x, z, radius]
export const KEEP_OUT = [[-8.0, 2.2, 2.4], [0, 30.0, 4.5], [-2.5, 25.5, 1.3], [2.6, 18.5, 3.6], [-3.1, 14.5, 1.0], [18.6, 1.4, 1.4], [11.4, 16.0, 1.4],
  [-18.0, 8.6, 2.2], [-16.6, 11.4, 1.6], [-15.6, 9.4, 2.6], [SPOTS.walls[0], SPOTS.walls[1], 1.6]];

let GLOW_A = null, GLOW_B = null, OUTLINE = null;
const glowMat = (strong) => (strong ? (GLOW_A ||= new MeshBasicMaterial({ map: T.glow, color: 0xFFB45A, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  : (GLOW_B ||= new MeshBasicMaterial({ map: T.glow, color: 0xFFB45A, transparent: true, opacity: 0.38, blending: AdditiveBlending, depthWrite: false, toneMapped: false })));
// a lantern on a bracket: the bulb, a warm wash on the wall behind and a pool of light on the ground
function lantern(g, x, y, z, wash = true) {
  g.add(at(new Mesh(new SphereGeometry(0.09, 8, 6), M.lampOn), x, y, z));
  if (wash) { const w = new Mesh(new PlaneGeometry(2.6, 2.6), glowMat(true)); w.position.set(x, y - 0.3, z - 0.08); w.userData.glow = true; g.add(w); }
  const p = new Mesh(new PlaneGeometry(3.2, 3.2), glowMat(false)); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.06, z + 0.6); p.userData.glow = true; g.add(p);
}
const plate = (t, sub, w = 2.4) => sign(t, { w, h: 0.46, bg: "#1C1B19", fg: "#F6EFDC", px: 70, sub, lit: true });
// a banner on a pole, with an emblem drawn on cloth
function emblem(draw, bg = "#7A1F1F") {
  return canvasTex(128, 192, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, 128, 192); x.fillStyle = "#00000030"; x.fillRect(0, 0, 128, 10);
    x.beginPath(); x.moveTo(0, 170); x.lineTo(64, 192); x.lineTo(128, 170); x.lineTo(128, 192); x.lineTo(0, 192); x.fillStyle = "#0B1220"; x.fill();
    x.strokeStyle = x.fillStyle = "#F2D48A"; x.lineWidth = 7; x.lineCap = "round"; draw(x);
  });
}
function banner(g, x, y, z, tex, h = 1.1) {
  g.add(at(cyl(0.03, 0.03, h + 0.4, M.iron, 5), x, y + (h + 0.4) / 2 - 0.2, z));
  const c = new Mesh(new PlaneGeometry(h * 0.62, h), mat(0xffffff, 0.9, 0, { map: tex, side: DoubleSide })); c.position.set(x + h * 0.33, y + h * 0.6, z); g.add(c);
}
const KEY = (x) => { x.beginPath(); x.arc(64, 58, 22, 0, TAU); x.stroke(); x.beginPath(); x.moveTo(64, 80); x.lineTo(64, 150); x.moveTo(64, 120); x.lineTo(84, 120); x.moveTo(64, 140); x.lineTo(80, 140); x.stroke(); };
const EYE = (x) => { x.beginPath(); x.moveTo(20, 92); x.quadraticCurveTo(64, 40, 108, 92); x.quadraticCurveTo(64, 144, 20, 92); x.stroke(); x.beginPath(); x.arc(64, 92, 13, 0, TAU); x.fill(); };

// ---------------------------------------------------------------- the structures
const B = {
  keep(g) {   // a square stone tower with four corner turrets, slit windows lit from inside, and the key on its banner
    const w = 2.8, h = 7.4;
    g.add(at(box(w + 0.5, 0.5, w + 0.5, M.stoneDark), 0, 0.25, 0));
    g.add(at(box(w, h, w, M.stone), 0, h / 2, 0));
    g.add(at(box(w + 0.3, 0.3, w + 0.3, M.stone), 0, h + 0.15, 0));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (i % 3 === 0) continue; const r = w / 2 + 0.05; const c = box(0.36, 0.45, 0.3, M.stone);
      const s = (i % 3) === 1 ? -0.5 : 0.5, side = Math.floor(i / 3); const along = s * w * 0.4; const pos = [[along, r], [r, -along], [-along, -r], [-r, along]][side]; c.position.set(pos[0], h + 0.52, pos[1]); c.rotation.y = side * Math.PI / 2; g.add(c); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.add(at(cyl(0.48, 0.52, h + 1.4, M.stone, 12), sx * w / 2, (h + 1.4) / 2, sz * w / 2)); g.add(at(new Mesh(new ConeGeometry(0.62, 1.1, 12), M.slate), sx * w / 2, h + 1.95, sz * w / 2)); }
    g.add(at(box(0.9, 1.6, 0.1, M.woodDark), 0, 1.3, w / 2 + 0.02));
    const arch = new Mesh(new CylinderGeometry(0.45, 0.45, 0.1, 14, 1, false, -Math.PI / 2, Math.PI), M.woodDark); arch.rotation.x = Math.PI / 2; arch.rotation.z = Math.PI / 2; arch.position.set(0, 2.1, w / 2 + 0.02); g.add(arch);
    for (const side of [0, 1, 2, 3]) for (const y of [3.4, 5.2]) { const wnd = new Mesh(new PlaneGeometry(0.2, 0.62), WIN()); const a = side * Math.PI / 2; wnd.position.set(Math.sin(a) * (w / 2 + 0.02), y, Math.cos(a) * (w / 2 + 0.02)); wnd.rotation.y = a; g.add(wnd); }
    g.add(at(cyl(0.04, 0.04, 2.2, M.iron, 5), 0, h + 1.3, 0));
    const ban = new Mesh(new PlaneGeometry(1.0, 1.5), mat(0xffffff, 0.9, 0, { map: emblem(KEY, "#7A1F1F"), side: DoubleSide })); ban.position.set(0, h - 1.2, w / 2 + 0.03); g.add(ban);
    lantern(g, -0.75, 2.3, w / 2 + 0.2); lantern(g, 0.75, 2.3, w / 2 + 0.2, false);
    const p = plate("The keep", "key vault · one identity, one secret", 2.4); p.position.set(0, 0.85, w / 2 + 0.36); g.add(p);
    return [[1.1, w / 2 + 0.9, 0]];
  },
  barbican(g) {   // an outwork in front of the gate: two drum towers, an arch over the road, and walls back to the gatehouse
    for (const sx of [-1, 1]) {
      g.add(at(cyl(1.15, 1.3, 5.2, M.stone, 16), sx * 2.75, 2.6, 2.2)); g.add(at(cyl(1.35, 1.35, 0.35, M.stone, 16), sx * 2.75, 5.35, 2.2));
      for (let i = 0; i < 12; i += 2) { const a = i / 12 * TAU; g.add(at(box(0.36, 0.45, 0.3, M.stone), sx * 2.75 + Math.sin(a) * 1.25, 5.75, 2.2 + Math.cos(a) * 1.25, a)); }
      g.add(at(box(0.6, 3.3, 4.6, M.stone), sx * 3.0, 1.65, -0.4));
      for (let k = 0; k < 4; k++) g.add(at(box(0.62, 0.42, 0.38, M.stone), sx * 3.0, 3.5, -2.2 + k * 1.1));
      for (const y of [2.2, 3.8]) { const s = new Mesh(new PlaneGeometry(0.14, 0.5), WIN()); s.position.set(sx * 2.75, y, 2.2 + 1.31); g.add(s); }
      lantern(g, sx * 1.55, 2.9, 2.75);
    }
    g.add(at(box(3.2, 1.5, 1.6, M.stone), 0, 4.15, 2.2));
    const arch = new Mesh(new CylinderGeometry(1.6, 1.6, 1.6, 18, 1, true, -Math.PI / 2, Math.PI), M.stone); arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2; arch.position.set(0, 3.4, 2.2); g.add(arch);
    for (let k = -2; k <= 2; k++) g.add(at(box(0.4, 0.42, 1.6, M.stone), k * 0.62, 5.1, 2.2));
    g.add(at(box(3.4, 0.04, 5.6, M.stoneDark), 0, 0.04, 0));
    banner(g, -2.75, 5.6, 2.2, emblem(EYE, "#1F3A5A"), 1.0);
    const p = plate("The barbican", "edge filtering · checked before the gate", 2.6); p.position.set(0, 4.15, 3.02); g.add(p);
    return [[-1.9, 3.6, 0], [1.9, 3.6, 0]];
  },
  horse(g) {   // the gift, stopped outside behind a barrier, its hatch open: looked inside before it goes anywhere
    const wood = M.wood, plank = M.deck;
    g.add(at(box(3.2, 0.25, 1.4, M.woodDark), 0, 0.42, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wh = cyl(0.32, 0.32, 0.14, wood, 12); wh.rotation.x = Math.PI / 2; wh.position.set(sx * 1.2, 0.32, sz * 0.76); g.add(wh); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.26, 1.5, 0.26, plank), sx * 0.95, 1.3, sz * 0.32));
    g.add(at(box(2.6, 1.0, 0.95, plank), 0, 2.5, 0));
    const neck = box(0.5, 1.5, 0.5, plank); neck.position.set(1.2, 3.3, 0); neck.rotation.z = -0.5; g.add(neck);
    g.add(at(box(0.95, 0.42, 0.44, plank), 1.75, 3.95, 0));
    const tail = box(0.16, 0.9, 0.16, M.woodDark); tail.position.set(-1.4, 2.4, 0); tail.rotation.z = 0.5; g.add(tail);
    g.add(at(box(0.8, 0.6, 0.05, mat(0x120c08, 1)), -0.1, 2.5, 0.5));   // the open hatch
    const hatch = box(0.8, 0.6, 0.06, plank); hatch.position.set(-0.1, 2.0, 0.78); hatch.rotation.x = 1.1; g.add(hatch);
    // the barrier between it and the road, and the inspector's lamp
    for (let k = 0; k < 5; k++) g.add(at(box(0.12, 1.1, 0.12, M.woodDark), -1.8 + k * 0.9, 0.55, 1.6));
    g.add(at(box(3.8, 0.1, 0.1, M.woodDark), 0, 0.95, 1.6)); g.add(at(box(3.8, 0.1, 0.1, M.woodDark), 0, 0.5, 1.6));
    g.add(at(cyl(0.05, 0.06, 2.2, M.iron, 6), 2.2, 1.1, 1.4)); lantern(g, 2.2, 2.25, 1.5, false);
    const p = plate("Held outside", "scanned before it is loaded", 2.0); p.position.set(0, 1.4, 1.68); g.add(p);
    return [[2.6, 1.0, Math.PI]];
  },
  seals(g) {   // the clerk of passes: a desk, a ledger of passes and a great red seal on a post
    g.add(at(box(1.6, 0.9, 0.8, M.woodDark), 0, 0.45, 0)); g.add(at(box(1.8, 0.08, 1.0, M.wood), 0, 0.94, 0));
    g.add(at(box(0.6, 0.02, 0.42, mat(0xF3EAD3, 0.9)), -0.3, 0.99, 0.05));
    g.add(at(cyl(0.05, 0.05, 1.9, M.iron, 6), 0.65, 1.0, -0.2));
    const sealTex = canvasTex(256, 256, (x) => { x.fillStyle = "#8E1F1F"; x.beginPath(); x.arc(128, 128, 124, 0, TAU); x.fill(); x.strokeStyle = "#C9584A"; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 98, 0, TAU); x.stroke();
      x.fillStyle = "#E9A58F"; x.font = `600 44px ${FONT.sans}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("ONE", 128, 104); x.fillText("JOURNEY", 128, 152); });
    const seal = new Mesh(new CircleGeometry(0.5, 28), mat(0xffffff, 0.5, 0.1, { map: sealTex, side: DoubleSide })); seal.position.set(0.65, 2.15, -0.14); g.add(seal);
    lantern(g, -0.7, 1.7, 0.1, false);
    const p = plate("Seals at the gate", "a signed pass, short-lived", 1.9); p.position.set(0, 0.55, 0.42); g.add(p);
    return [[-0.9, 0.9, 0]];
  },
  search(g) {   // the searchers' table inside the gate: an opened crate and a balance
    g.add(at(box(1.6, 0.85, 0.8, M.wood), 0, 0.42, 0));
    g.add(at(box(0.5, 0.36, 0.4, M.wood), -0.4, 1.03, 0)); g.add(at(box(0.5, 0.05, 0.4, M.deck), -0.4, 1.32, -0.3));
    g.add(at(cyl(0.03, 0.03, 0.7, M.brass, 6), 0.4, 1.2, 0)); g.add(at(box(0.8, 0.03, 0.03, M.brass), 0.4, 1.55, 0));
    for (const sx of [-1, 1]) g.add(at(cyl(0.14, 0.1, 0.04, M.brass, 12), 0.4 + sx * 0.38, 1.3, 0));
    lantern(g, 0.8, 1.6, 0.3, false);
    const p = plate("Searches at the gate", "what leaves is checked", 1.9); p.position.set(0, 0.5, 0.42); g.add(p);
    return [[-1.0, 0.7, 0.3]];
  },
  muster(g) {   // the roll board: who holds which post, read and checked
    for (const sx of [-1, 1]) g.add(at(box(0.12, 2.2, 0.12, M.woodDark), sx * 0.8, 1.1, 0));
    const roll = canvasTex(256, 192, (x) => { x.fillStyle = "#EDE2C6"; x.fillRect(0, 0, 256, 192); x.fillStyle = "#2A2520"; x.font = `600 26px ${FONT.sans}`; x.textAlign = "center"; x.fillText("MUSTER ROLL", 128, 30);
      for (let i = 0; i < 6; i++) { x.fillStyle = "#6a6050"; x.fillRect(30, 52 + i * 22, 150, 4); x.strokeStyle = i === 3 ? "#8E1F1F" : "#2C5F4A"; x.lineWidth = 4; x.beginPath(); if (i === 3) { x.moveTo(24, 54 + i * 22); x.lineTo(186, 54 + i * 22); } else { x.moveTo(200, 52 + i * 22); x.lineTo(208, 60 + i * 22); x.lineTo(224, 44 + i * 22); } x.stroke(); } });
    g.add(at(new Mesh(new PlaneGeometry(1.5, 1.1), mat(0xffffff, 0.9, 0, { map: roll })), 0, 1.45, 0.07)); g.add(at(box(1.62, 1.22, 0.06, M.woodDark), 0, 1.45, 0.02));
    g.add(at(prism(1.9, 0.4, 0.5, M.roof), 0, 2.15, 0));
    lantern(g, 0, 2.05, 0.3, false);
    return [[1.1, 0.5, 0]];
  },
  inspector(g) {   // the inspector of works: a lodge, a plan on the table, a plumb line on its tripod
    g.add(at(box(1.6, 1.9, 1.3, M.plaster), 0, 0.95, -0.4)); g.add(at(prism(1.9, 0.7, 1.5, M.slate), 0, 1.9, -0.4));
    g.add(at(box(0.6, 1.3, 0.06, M.woodDark), -0.35, 0.65, 0.27)); const wnd = new Mesh(new PlaneGeometry(0.45, 0.45), WIN()); wnd.position.set(0.42, 1.15, 0.27); g.add(wnd);
    const plan = canvasTex(256, 192, (x) => { x.fillStyle = "#1F3A5A"; x.fillRect(0, 0, 256, 192); x.strokeStyle = "#CFE3F5"; x.lineWidth = 3; x.strokeRect(30, 30, 120, 90); x.strokeRect(150, 60, 70, 60); x.beginPath(); x.moveTo(30, 150); x.lineTo(220, 150); x.stroke();
      x.strokeStyle = "#3DDC84"; x.lineWidth = 6; x.beginPath(); x.moveTo(170, 20); x.lineTo(182, 34); x.lineTo(206, 8); x.stroke(); });
    g.add(at(box(1.0, 0.75, 0.6, M.wood), 0.1, 0.38, 0.75)); const sheet = new Mesh(new PlaneGeometry(0.9, 0.55), mat(0xffffff, 0.8, 0, { map: plan })); sheet.rotation.x = -Math.PI / 2; sheet.position.set(0.1, 0.77, 0.75); g.add(sheet);
    const tri = new Group(); tri.position.set(-0.9, 0, 0.9); g.add(tri);
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, l = box(0.04, 1.6, 0.04, M.wood); l.position.set(Math.sin(a) * 0.3, 0.78, Math.cos(a) * 0.3); l.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); tri.add(l); }
    tri.add(at(cyl(0.005, 0.005, 0.9, M.iron, 3), 0, 1.1, 0)); tri.add(at(new Mesh(new ConeGeometry(0.06, 0.14, 8), M.brass), 0, 0.6, 0));
    lantern(g, 0.42, 1.65, 0.32, false);
    const p = plate("Inspector of works", "policy checks on every template", 2.0); p.position.set(0, 2.45, 0.38); g.add(p);
    return [[0.9, 1.3, 0]];
  },
  well(g) {   // the covered well: a stone ring, a locked lid, a roof and a windlass
    g.add(at(cyl(0.72, 0.78, 0.85, M.stone, 18), 0, 0.42, 0));
    g.add(at(cyl(0.7, 0.7, 0.08, M.woodDark, 18), 0, 0.89, 0));
    g.add(at(box(0.2, 0.14, 0.06, M.brass), 0, 0.92, 0.7));
    for (const sx of [-1, 1]) g.add(at(box(0.12, 1.7, 0.12, M.woodDark), sx * 0.78, 0.95, 0));
    g.add(at(prism(2.0, 0.6, 1.3, M.roof), 0, 1.8, 0));
    const wl = cyl(0.12, 0.12, 1.5, M.wood, 10); wl.rotation.z = Math.PI / 2; wl.position.y = 1.45; g.add(wl);
    lantern(g, 0.78, 1.6, 0.12, false);
    const p = plate("The covered well", "supply-chain checks", 1.7); p.position.set(0, 0.5, 0.83); g.add(p);
    return [[-1.1, 0.4, 0]];
  },
  stepwell(g) {   // a stepwell, after India's: a stepped pit down to water, inside a low parapet
    const n = 5, top = 0.55;
    for (let k = 0; k < n; k++) { const s = 3.0 - k * 0.5, y = top - k * 0.12;
      for (const [x, z, w, d] of [[0, -s / 2 + 0.12, s, 0.25], [0, s / 2 - 0.12, s, 0.25], [-s / 2 + 0.12, 0, 0.25, s], [s / 2 - 0.12, 0, 0.25, s]]) g.add(at(box(w, y, d, k % 2 ? M.stone : M.stoneDark), x, y / 2, z)); }
    const water = new Mesh(new PlaneGeometry(0.6, 0.6), mat(0x1c3550, 0.1, 0.4, { emissive: 0x2a5580, emissiveIntensity: 0.4 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.06; g.add(water);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4; g.add(at(cyl(0.1, 0.12, 1.2, M.stone, 8), Math.sin(a) * 2.0, 0.6, Math.cos(a) * 2.0)); }
    lantern(g, 0, 1.5, 1.7, false); g.add(at(cyl(0.04, 0.05, 1.5, M.iron, 6), 0, 0.75, 1.7));
    const p = plate("Stepwell", "backup and recovery · water", 1.7); p.position.set(0.9, 0.9, 1.72); g.add(p);
    return [[-1.3, 1.9, 0]];
  },
  granary(g) {   // a granary after the Roman horrea: thick walls, buttresses, high small windows, a stout door
    g.add(at(box(2.2, 2.6, 1.8, M.stone), 0, 1.3, 0)); g.add(at(prism(2.5, 0.9, 2.1, M.roof), 0, 2.6, 0));
    for (const sx of [-1, 0, 1]) g.add(at(box(0.3, 1.8, 0.3, M.stoneDark), sx * 0.9, 0.9, 0.95));
    g.add(at(box(0.7, 1.3, 0.08, M.woodDark), 0.45, 0.65, 0.92)); g.add(at(box(0.2, 0.1, 0.1, M.brass), 0.45, 0.7, 0.97));
    for (const sx of [-1, 1]) { const w = new Mesh(new PlaneGeometry(0.3, 0.2), WIN()); w.position.set(sx * 0.55, 2.2, 0.91); g.add(w); }
    const p = plate("Granary", "backup and recovery · grain", 1.7); p.position.set(-0.35, 1.7, 0.93); g.add(p);
    lantern(g, -0.35, 2.15, 1.0, false);
    return [];
  },
  geese(g, live) {   // a low wattle pen and four geese; one keeps its head up
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; g.add(at(box(0.36, 0.38, 0.05, M.woodDark), Math.sin(a) * 0.75, 0.19, Math.cos(a) * 0.55, a)); }
    const white = mat(0xEDE8DC, 0.85), beak = mat(0xE08A2E, 0.6);
    [[-0.25, -0.15, 0.4], [0.2, 0.1, -1.2], [0.3, -0.2, 2.2], [-0.1, 0.25, 0.9]].forEach(([x, z, ry], k) => {
      const go = new Group(); at(go, x, 0, z, ry); g.add(go);
      const b = new Mesh(new SphereGeometry(0.17, 10, 8), white); b.scale.set(1, 0.8, 1.45); b.position.y = 0.2; go.add(b);
      const nk = new Group(); nk.position.set(0, 0.28, 0.18); go.add(nk);
      nk.add(at(cyl(0.035, 0.045, 0.3, white, 6), 0, 0.14, 0)); nk.add(at(new Mesh(new SphereGeometry(0.06, 8, 6), white), 0, 0.3, 0.02));
      const bk = new Mesh(new ConeGeometry(0.025, 0.09, 6), beak); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.29, 0.1); nk.add(bk);
      if (k === 0) { nk.userData.live = true; live.push((t) => (nk.rotation.x = Math.sin(t * 1.3) * 0.25 - 0.1)); }
    });
    const p = plate("The geese", "canary tokens · an alarm", 1.4); p.position.set(0, 0.62, 0.62); p.rotation.x = -0.15; g.add(p);
    return [];
  },
  walls(g) {   // the wall under survey: scaffold, ladder, a fresh patch of stone and the surveyor's lantern
    const pipe = mat(0x8a7350, 0.8);
    g.add(at(box(1.6, 1.2, 0.12, mat(0xd8cdb4, 0.9, 0, { map: T.stone })), 0, 2.2, -0.2));
    const list = canvasTex(256, 192, (x) => { x.fillStyle = "#EDE2C6"; x.fillRect(0, 0, 256, 192); x.fillStyle = "#2A2520"; x.font = `600 24px ${FONT.sans}`; x.textAlign = "center"; x.fillText("DEFECTS", 128, 28);
      for (let i = 0; i < 5; i++) { x.fillStyle = "#6a6050"; x.fillRect(30, 50 + i * 26, 150, 4); x.strokeStyle = i < 3 ? "#2C5F4A" : "#8a7d62"; x.lineWidth = 4; x.beginPath(); if (i < 3) { x.moveTo(200, 50 + i * 26); x.lineTo(208, 58 + i * 26); x.lineTo(224, 42 + i * 26); } else x.rect(200, 40 + i * 26, 18, 18); x.stroke(); } });
    g.add(at(box(0.1, 1.5, 0.1, M.woodDark), -1.3, 0.75, 0.6)); g.add(at(new Mesh(new PlaneGeometry(1.0, 0.75), mat(0xffffff, 0.9, 0, { map: list })), -1.3, 1.6, 0.66));
    const lad = new Group(); lad.position.set(1.3, 0, 0.9); lad.rotation.z = 0.15; g.add(lad);
    for (const sx of [-1, 1]) lad.add(at(box(0.05, 3.0, 0.05, pipe), sx * 0.2, 1.5, 0));
    for (let k = 0; k < 7; k++) lad.add(at(box(0.4, 0.04, 0.04, pipe), 0, 0.3 + k * 0.42, 0));
    g.add(at(cyl(0.16, 0.13, 0.25, M.woodDark, 10), -0.5, 1.46, 0.4));
    lantern(g, -0.8, 3.1, 0.5, false);
    const p = plate("Surveying the walls", "weaknesses found, tracked to closure", 2.0); p.position.set(0, 0.6, 0.9); g.add(p);
    return [[-1.4, 1.0, 0]];
  },
};
let WIN_M2 = null;
const WIN = () => (WIN_M2 ||= new MeshBasicMaterial({ color: 0xFFC870, map: T.window, toneMapped: false }));

// ---------------------------------------------------------------- the inner wall: a second ring, on the island's edge, open at the four bridges
function rings(root) {
  const g = new Group(); root.add(g);
  const r0 = 10.35, r1 = 10.85, hgt = 2.5, half = 0.2;   // half the gap, in radians, either side of each bridge
  const prof = [[r0, 0], [r1, 0], [r1, hgt], [r0, hgt], [r0, 0]].map(([x, y]) => new Vector2(x, y));
  const tex = T.stone.clone(); tex.repeat.set(10, 0.9); tex.needsUpdate = true;
  const m = mat(0xffffff, 0.92, 0, { map: tex });
  for (let q = 0; q < 4; q++) { const a0 = q * Math.PI / 2 + half; g.add(new Mesh(new LatheGeometry(prof, 36, a0, Math.PI / 2 - 2 * half), m)); }
  const n = 72, cren = new InstancedMesh(new BoxGeometry(0.42, 0.42, 0.5), M.stone, n), d = new Object3D(); let k = 0;
  for (let q = 0; q < 4; q++) for (let i = 0; i < 18; i++) { const a = q * Math.PI / 2 + half + 0.03 + (i / 17) * (Math.PI / 2 - 2 * half - 0.06); d.position.set(Math.sin(a) * (r0 + r1) / 2, hgt + 0.21, Math.cos(a) * (r0 + r1) / 2); d.rotation.y = a; d.updateMatrix(); cren.setMatrixAt(k++, d.matrix); }
  g.add(cren);
  const t = new Group(); g.add(t);
  for (let q = 0; q < 4; q++) for (const s of [-1, 1]) { const a = q * Math.PI / 2 + s * (half + 0.02), x = Math.sin(a) * 10.6, z = Math.cos(a) * 10.6;
    t.add(at(cyl(0.6, 0.66, 3.4, M.stone, 12), x, 1.7, z)); t.add(at(new Mesh(new ConeGeometry(0.78, 1.1, 12), M.slate), x, 3.95, z)); }
  mergeStatic(t); shadow(g); cren.castShadow = true;
  g.userData.place = "def:rings";
  return g;
}

// ---------------------------------------------------------------- the beacon chain: towers on hills, out to the horizon
function beacons(root, live) {
  const g = new Group(); root.add(g);
  const hill = mat(0xffffff, 1, 0, { map: T.grass.clone() }); hill.map.repeat.set(4, 4); hill.map.needsUpdate = true;
  const fires = [], flame = new MeshBasicMaterial({ map: T.glow, color: 0xFF9A3C, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide }), coreM = new MeshBasicMaterial({ color: 0xFFD58A, toneMapped: false });
  SPOTS.beacons.forEach(([x, z], k) => {
    const s = 1 + k * 0.35, b = new Group(); at(b, x, 0, z); g.add(b);
    const h = new Mesh(new SphereGeometry(6 * s, 20, 10, 0, TAU, 0, Math.PI / 2), hill); h.scale.y = 0.42; b.add(h);
    const y0 = 6 * s * 0.42 - 0.3;
    b.add(at(cyl(0.9 * s, 1.15 * s, 4.2 * s, M.stone, 10), 0, y0 + 2.1 * s, 0));
    b.add(at(cyl(0.75 * s, 0.4 * s, 0.6 * s, M.iron, 10), 0, y0 + 4.5 * s, 0));
    const f = new Group(); f.position.set(0, y0 + 5.0 * s, 0); b.add(f); f.userData.live = true;
    for (let q = 0; q < 2; q++) { const fl = new Mesh(new PlaneGeometry(2.6 * s, 3.4 * s), flame);
      fl.rotation.y = q * Math.PI / 2; f.add(fl); }
    const core = new Mesh(new ConeGeometry(0.4 * s, 1.0 * s, 8), coreM); core.position.y = 0.1 * s; f.add(core);
    fires.push({ f, k, s, core });
  });
  shadow(g, false, true); mergeStatic(g);
  // the chain is laid and watched, with an ember in each brazier; on an alarm the fires catch one after another, near to
  // far, as each watch sees the last one burn, and they burn for a while before they are let down again
  let now = 0, from = null;
  const lit = (k) => { if (from == null) return 0; const u = now - from; return Math.min(1, Math.max(0, (u - k * 0.6) / 0.45)) * Math.min(1, Math.max(0, (24 - u) / 3)); };
  live.push((t) => { now = t; for (const { f, k } of fires) { const a = lit(k), q = (0.85 + Math.sin(t * 7 + k * 2) * 0.08 + Math.sin(t * 13 + k) * 0.05) * (0.12 + 0.88 * a);
    f.scale.set(q, q * (1 + Math.sin(t * 9 + k) * 0.06), q); f.children[0].visible = f.children[1].visible = a > 0.02; }
    if (from != null && now - from > 27) from = null; });
  g.userData.place = "def:beacons";
  return { g, fires, light: (delay = 0) => { if (from == null || now - from > 20) from = now + delay; }, dark: () => { from = null; }, lit: (k) => lit(k) };
}

// ---------------------------------------------------------------- the outlines: known defences I have not built, at the edge
function outline(root, id, x, z, ry, parts, label) {
  const g = new Group(); at(g, x, 0, z, ry); root.add(g);
  OUTLINE ||= new LineDashedMaterial({ color: 0xA9BACB, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: 0.75, toneMapped: false });
  for (const [w, h, d, px, py, pz] of parts) {
    const e = new LineSegments(new EdgesGeometry(new BoxGeometry(w, h, d)), OUTLINE); e.position.set(px, py, pz); e.computeLineDistances(); g.add(e);
    const hit = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ visible: false })); hit.position.set(px, py, pz); g.add(hit);
  }
  const pipe = mat(0x9aa3ab, 0.4, 0.8);
  for (const sx of [-1, 1]) g.add(at(cyl(0.03, 0.03, 2.6, pipe, 5), sx * 1.1, 1.3, 0.9));
  g.add(at(box(2.3, 0.04, 0.04, pipe), 0, 2.5, 0.9));
  const p = sign(label, { w: 2.0, h: 0.5, bg: "#0E1520", fg: "#A9BACB", px: 66, sub: "known · not built by me yet", lit: true }); p.position.set(0, 1.9, 0.92); g.add(p);
  g.userData.place = "def:" + id;
  return g;
}

// ---------------------------------------------------------------- the watch: a lantern-carrying sentry at every built defence (one draw each for all)
function sentries(root, spots) {
  const n = spots.length, o = new Object3D();
  const body = new InstancedMesh(new CylinderGeometry(0.17, 0.24, 1.15, 8), mat(0x26324a, 0.8), n);
  const head = new InstancedMesh(new SphereGeometry(0.13, 10, 8), mat(0xC69C7A, 0.7), n);
  const helm = new InstancedMesh(new ConeGeometry(0.16, 0.2, 8), M.steel, n);
  const lamp = new InstancedMesh(new SphereGeometry(0.07, 8, 6), M.lampOn, n);
  spots.forEach(([x, z, ry], i) => {
    o.rotation.set(0, ry, 0);
    o.position.set(x, 0.58, z); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
    o.position.set(x, 1.28, z); o.updateMatrix(); head.setMatrixAt(i, o.matrix);
    o.position.set(x, 1.45, z); o.updateMatrix(); helm.setMatrixAt(i, o.matrix);
    o.position.set(x + Math.cos(ry) * 0.3, 0.75, z - Math.sin(ry) * 0.3); o.updateMatrix(); lamp.setMatrixAt(i, o.matrix);
  });
  for (const m of [body, head, helm, lamp]) { m.castShadow = m !== lamp; m.raycast = () => {}; root.add(m); }
  const halo = new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(spots.flatMap(([x, z, ry]) => [x + Math.cos(ry) * 0.3, 0.75, z - Math.sin(ry) * 0.3]), 3)),
    new PointsMaterial({ map: T.glow, color: 0xFFB45A, size: 1.1, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false }));
  halo.userData.glow = true; halo.raycast = () => {}; root.add(halo);
  return { body, halo };
}

// ---------------------------------------------------------------- everything
export function buildFort(root, defs) {
  const live = [], out = {}, guard = [];
  const state = Object.fromEntries(defs.map((d) => [d.id, d.state]));
  const put = (id, key, x, z, ry) => {
    const g = new Group(); at(g, x, 0, z, ry); root.add(g);
    const spots = B[key](g, live) || [];
    g.updateMatrixWorld(true);
    for (const [lx, lz, lr] of spots) { const p = g.localToWorld(new (g.position.constructor)(lx, 0, lz)); guard.push([p.x, p.z, ry + lr]); }
    g.userData.place = "def:" + id; out["def:" + id] ||= g; (out["_" + id] ||= []).push(g);
    return g;
  };
  const S = SPOTS;
  if (state.keep === "built") put("keep", "keep", ...S.keep, face(...S.keep));
  if (state.barbican === "built") put("barbican", "barbican", ...S.barbican, 0);
  if (state.horse === "built") put("horse", "horse", ...S.horse, 0.25);
  if (state.seals === "built") put("seals", "seals", ...S.seals, 0);
  if (state.search === "built") put("search", "search", ...S.search, Math.PI - 0.45);
  if (state.muster === "built") put("muster", "muster", ...S.muster, face(...S.muster) + 0.6);
  if (state.inspector === "built") put("inspector", "inspector", ...S.inspector, face(...S.inspector));
  if (state.well === "built") put("well", "well", ...S.well, face(...S.well));
  if (state.stores === "built") { put("stores", "stepwell", ...S.stepwell, face(...S.stepwell)); put("stores", "granary", ...S.granary, face(...S.granary)); }
  if (state.geese === "built") put("geese", "geese", ...S.geese, face(...S.geese));
  if (state.walls === "built") put("walls", "walls", ...S.walls, face(...S.walls));
  if (state.rings === "built") out["def:rings"] = rings(root);
  let bc = null; if (state.beacons === "built") { bc = beacons(root, live); out["def:beacons"] = bc.g; }
  // the known ones: outlines on scaffolding, outside the wall
  const known = { sally: [[1.0, 1.7, 0.4, 0, 0.85, 0], [1.6, 0.3, 1.2, 0, 0.15, 0.8]], rotation: [[1.1, 2.2, 1.1, 0, 1.1, 0], [0.4, 0.6, 0.4, 0.9, 0.3, 0.6]], keys: [[1.4, 0.8, 0.8, 0, 0.4, 0], [0.22, 0.28, 0.08, -0.45, 0.55, 0.42], [0.22, 0.28, 0.08, 0, 0.55, 0.42], [0.22, 0.28, 0.08, 0.45, 0.55, 0.42]] };
  for (const d of defs) if (d.state === "known") { const [x, z] = S[d.id]; out["def:" + d.id] = outline(root, d.id, x, z, d.id === "keys" ? -0.6 : Math.atan2(x, z), known[d.id], d.name); }
  // fewer draws: each structure's still parts merged by material; then the lamps and pools of every structure become one mesh each
  for (const [k, list] of Object.entries(out)) if (k.startsWith("_")) for (const g of list) { mergeStatic(g); shadow(g); g.traverse((c) => c.userData.glow && (c.castShadow = c.receiveShadow = false)); }
  root.updateMatrixWorld(true);
  const decor = new Map();
  for (const [k, list] of Object.entries(out)) if (k.startsWith("_")) for (const g of list) g.traverse((c) => { if (c.isMesh && [GLOW_A, GLOW_B, M.lampOn, WIN_M2].includes(c.material) && !c.userData.live) { if (!decor.has(c.material)) decor.set(c.material, []); decor.get(c.material).push(c); } });
  for (const [m, list] of decor) { const one = joinWorld(list, m); one.raycast = () => {}; if (m === GLOW_A || m === GLOW_B) one.userData.glow = true; else if (m === WIN_M2) one.userData.window = true; root.add(one); for (const c of list) c.parent.remove(c); }
  const watch = sentries(root, guard);
  for (const k of Object.keys(out)) if (k.startsWith("_")) delete out[k];
  return { out, beacons: bc, sentries: watch, update: (t) => { for (const f of live) f(t); } };
}
