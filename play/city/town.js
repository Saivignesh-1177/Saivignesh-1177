// The town: built in rings, the way defence in depth is built. Outside the wall, the road. The wall and its gate
// (identity). A moat with drawbridges (network). The outer ring with the factories (workload) and the watchtower hill
// (detection). The island in the middle with the bank vault (data) and the courthouse archive (evidence).
// Everything is made here from simple solids and canvas textures; no outside models.
import {
  Group, Mesh, InstancedMesh, Object3D, Color, Vector3, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, PlaneGeometry,
  RingGeometry, CircleGeometry, TorusGeometry, ExtrudeGeometry, Shape, MeshStandardMaterial, MeshBasicMaterial, Points, BufferGeometry,
  Float32BufferAttribute, PointsMaterial, AdditiveBlending, DoubleSide, SpotLight, PointLight, CanvasTexture, SRGBColorSpace, RepeatWrapping,
  ShaderMaterial, BackSide, MathUtils, LatheGeometry, Vector2,
} from "../vendor/three-0.187.0/three.module.js";
import { mat, sign, canvasTex, FONT } from "./kit.js";
import { buildDistricts, keepOutOf, mergeStatic } from "./districts.js";
import { buildFort, KEEP_OUT } from "./fort.js";
import { buildLife } from "./life.js";

export const R = { wall: 22, moatIn: 11, moatOut: 13.4, island: 10.6 };
const TAU = Math.PI * 2;
const seeded = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
const rnd = seeded(7);   // the same town every visit
const trn = seeded(11);   // and the same textures

// ---------------------------------------------------------------- textures, drawn once on canvases
function noiseTex(base, speck, n, size = 256, rep = [1, 1], draw) {
  return canvasTex(size, size, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, size, size);
    for (let i = 0; i < n; i++) { x.fillStyle = speck[(trn() * speck.length) | 0]; x.globalAlpha = 0.15 + trn() * 0.35; x.fillRect(trn() * size, trn() * size, 1 + trn() * 3, 1 + trn() * 3); }
    x.globalAlpha = 1; if (draw) draw(x, size);
  }, { repeat: rep });
}
export const T = {};
function textures() {
  T.cobble = noiseTex("#5d5850", ["#4a463f", "#6e685e", "#3c3933"], 900, 256, [26, 26], (x, s) => {
    x.strokeStyle = "#2e2b27"; x.lineWidth = 2; x.globalAlpha = 0.55;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const o = r % 2 ? 16 : 0; x.beginPath(); x.roundRect(c * 32 + o + 2, r * 32 + 2, 28, 28, 7); x.stroke(); }
  });
  T.grass = noiseTex("#3e4a2c", ["#334025", "#4b5a33", "#2b3520", "#56603a"], 2600, 256, [60, 60]);
  T.stone = canvasTex(512, 512, (x) => {
    x.fillStyle = "#4a443b"; x.fillRect(0, 0, 512, 512);   // the mortar
    const rows = 12, rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      let cx = r % 2 ? -trn() * 40 : 0;
      while (cx < 512) {
        const w = 44 + trn() * 52, l = 118 + trn() * 34, tone = `rgb(${l + 6},${l},${l - 12})`;
        const px = cx + 2, py = r * rh + 2, pw = w - 4, ph = rh - 4;
        for (const ox of [0, -512, 512]) {
          x.fillStyle = tone; x.fillRect(px + ox, py, pw, ph);
          x.fillStyle = "#ffffff22"; x.fillRect(px + ox, py, pw, 3); x.fillStyle = "#00000038"; x.fillRect(px + ox, py + ph - 4, pw, 4); x.fillRect(px + ox + pw - 3, py, 3, ph);
          for (let k = 0; k < 14; k++) { x.fillStyle = trn() < 0.5 ? "#00000018" : "#ffffff12"; x.fillRect(px + ox + trn() * pw, py + trn() * ph, 2 + trn() * 6, 2 + trn() * 4); }
        }
        cx += w;
      }
    }
  }, { repeat: [3, 2] });
  T.brick = noiseTex("#7a3b2c", ["#6a3326", "#8a4634", "#5a2b20"], 500, 256, [2, 2], (x, s) => {
    x.strokeStyle = "#c9b8a0"; x.lineWidth = 2; x.globalAlpha = 0.35;
    for (let r = 0; r < 16; r++) { x.beginPath(); x.moveTo(0, r * 16); x.lineTo(s, r * 16); x.stroke(); for (let c = 0; c < 9; c++) { const xx = c * 32 + (r % 2 ? 16 : 0); x.beginPath(); x.moveTo(xx, r * 16); x.lineTo(xx, r * 16 + 16); x.stroke(); } }
  });
  T.plaster = noiseTex("#d8cdb6", ["#c8bca4", "#e4dac4", "#bdb199"], 600, 128, [1, 1]);
  T.roof = noiseTex("#6b3a2a", ["#5c3122", "#7c4532", "#4e2a1d"], 400, 128, [3, 3], (x, s) => {
    x.strokeStyle = "#2c1912"; x.globalAlpha = 0.5; for (let r = 0; r < 8; r++) { x.beginPath(); x.moveTo(0, r * 16); x.lineTo(s, r * 16); x.stroke(); }
  });
  T.water = canvasTex(256, 256, (x) => {
    x.fillStyle = "#000"; x.fillRect(0, 0, 256, 256); x.strokeStyle = "#fff";
    for (let i = 0; i < 90; i++) { x.globalAlpha = 0.1 + trn() * 0.4; x.lineWidth = 1 + trn() * 1.5; const y = trn() * 256, x0 = trn() * 256; x.beginPath(); x.moveTo(x0, y); x.lineTo(x0 + 8 + Math.random() * 30, y); x.stroke(); }
  }, { repeat: [10, 2] });
  T.window = canvasTex(64, 96, (x) => {   // a lit room seen through a mullioned window: warm near the lamp, darker at the edges
    const g = x.createRadialGradient(32, 60, 4, 32, 54, 60); g.addColorStop(0, "#fff0c8"); g.addColorStop(0.5, "#ffc068"); g.addColorStop(1, "#a8582a"); x.fillStyle = g; x.fillRect(0, 0, 64, 96);
    x.fillStyle = "#00000030"; x.fillRect(6, 70, 52, 20);   // a table and a figure's shape inside
    x.fillStyle = "#2b2219"; x.fillRect(0, 0, 64, 5); x.fillRect(0, 91, 64, 5); x.fillRect(0, 0, 5, 96); x.fillRect(59, 0, 5, 96); x.fillRect(30, 0, 4, 96); x.fillRect(0, 40, 64, 4);
  });
  T.glow = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(0.25, "#ffffffaa"); g.addColorStop(1, "#ffffff00"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
}

// ---------------------------------------------------------------- small builders
export const M = {};
function mats() {
  M.stone = mat(0xffffff, 0.92, 0, { map: T.stone });
  M.stoneDark = mat(0x8c8579, 0.95, 0, { map: T.stone });
  M.brick = mat(0xffffff, 0.9, 0, { map: T.brick });
  M.plaster = mat(0xffffff, 0.95, 0, { map: T.plaster });
  M.roof = mat(0xffffff, 0.85, 0, { map: T.roof });
  M.slate = mat(0x3b4350, 0.7, 0.1);
  M.wood = mat(0x5a3c24, 0.85); M.woodDark = mat(0x3a2617, 0.9); M.deck = mat(0x9a7650, 0.85);
  M.iron = mat(0x2a2c30, 0.45, 0.75); M.brass = mat(0xC99A45, 0.35, 0.85); M.steel = mat(0x7d868f, 0.35, 0.8);
  M.enamel = mat(0xF4B400, 0.45, 0.1); M.cloth = mat(0x8E1F1F, 0.9, 0, { side: DoubleSide });
  M.lampOn = new MeshBasicMaterial({ color: 0xFFC46B, toneMapped: false });
  M.glass = mat(0x223044, 0.15, 0.6);
}
export const at = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; return m; };
export const shadow = (o, cast = true, recv = true) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = recv; } }); return o; };
export const box = (w, h, d, m) => new Mesh(new BoxGeometry(w, h, d), m);
export const cyl = (rt, rb, h, m, seg = 16) => new Mesh(new CylinderGeometry(rt, rb, h, seg), m);
export function prism(w, h, d, m) {   // a gable roof: triangle w x h, depth d, centred on its base
  const s = new Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return new Mesh(g, m);
}
function crenels(group, radius, y, count, m, arc = TAU, a0 = 0) {   // battlements around a tower or along an arc
  for (let i = 0; i < count; i++) { if (i % 2) continue; const a = a0 + (i / count) * arc; const b = box(0.42, 0.5, 0.42, m); b.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius); b.rotation.y = a; group.add(b); }
}

// ---------------------------------------------------------------- sky: a gradient dome, stars and a moon
function sky(scene) {
  const u = { top: { value: new Color(0x050a18) }, mid: { value: new Color(0x0d1a33) }, bot: { value: new Color(0x1a2640) } };
  const dome = new Mesh(new SphereGeometry(400, 32, 16), new ShaderMaterial({
    uniforms: u, side: BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(bot, mid, smoothstep(-0.05, 0.08, h)); gl_FragColor = vec4(c, 1.0); }",
  }));
  scene.add(dome);
  const n = 900, p = [];
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, e = 0.12 + Math.pow(rnd(), 0.7) * 1.3; p.push(Math.cos(a) * Math.cos(e) * 380, Math.sin(e) * 380, Math.sin(a) * Math.cos(e) * 380); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(p, 3));
  const stars = new Points(g, new PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
  scene.add(stars);
  const moon = new Mesh(new CircleGeometry(9, 32), new MeshBasicMaterial({ color: 0xF2EBD8, fog: false, transparent: true }));
  moon.position.set(-150, 170, -260); moon.lookAt(0, 0, 0); scene.add(moon);
  const halo = new Mesh(new CircleGeometry(30, 32), new MeshBasicMaterial({ map: T.glow, color: 0x8fa6c8, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, fog: false }));
  halo.position.copy(moon.position).multiplyScalar(1.01); halo.lookAt(0, 0, 0); scene.add(halo);
  return { u, stars, moon, halo };
}

// ---------------------------------------------------------------- the ground, the moat and the roads
function ground(root) {
  const grass = new Mesh(new RingGeometry(R.wall + 0.3, 260, 96, 1), mat(0xffffff, 1, 0, { map: T.grass }));   // outside the wall only: inside, the moat must show grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; root.add(grass);
  const town = new Mesh(new RingGeometry(R.moatOut, R.wall + 0.4, 96), mat(0xffffff, 0.95, 0, { map: T.cobble })); town.rotation.x = -Math.PI / 2; town.position.y = 0.02; town.receiveShadow = true; root.add(town);
  const isl = new Mesh(new CircleGeometry(R.moatIn, 96), mat(0xffffff, 0.95, 0, { map: T.cobble })); isl.rotation.x = -Math.PI / 2; isl.position.y = 0.02; isl.receiveShadow = true; root.add(isl);
  // the moat: water a little below the ground, stone banks
  const water = new Mesh(new RingGeometry(R.moatIn, R.moatOut, 96, 1), new MeshStandardMaterial({ color: 0x2a5580, roughness: 0.1, metalness: 0.1, emissive: 0xc8dcf5, emissiveIntensity: 0.55, emissiveMap: T.water }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.45; root.add(water);
  for (const r of [R.moatIn, R.moatOut]) { const bank = new Mesh(new CylinderGeometry(r, r, 0.9, 96, 1, true), M.stoneDark); bank.material = M.stoneDark; bank.position.y = -0.43; bank.receiveShadow = true; root.add(bank); }
  const floor = new Mesh(new RingGeometry(R.moatIn, R.moatOut, 96), mat(0x0a1520, 1)); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.85; root.add(floor);
  // the approach road to the gate, and the main street through to the island
  const road = new Mesh(new PlaneGeometry(3.4, 80), mat(0xffffff, 0.95, 0, { map: noiseTex("#4f4a42", ["#3d3a34", "#5d574d"], 700, 128, [1, 20]) }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.03, R.wall + 40); road.receiveShadow = true; root.add(road);
  return { water };
}

// ---------------------------------------------------------------- the wall and its towers (a ring with the gate at the south)
function wall(root) {
  const g = new Group(); root.add(g);
  const gap = 0.16;   // the gate interrupts the wall at the south (angle 0 = +z)
  const prof = [[R.wall - 0.65, 0], [R.wall + 0.65, 0], [R.wall + 0.65, 4.2], [R.wall + 0.4, 4.2], [R.wall + 0.4, 3.9], [R.wall - 0.65, 3.9], [R.wall - 0.65, 0]].map(([x, y]) => new Vector2(x, y));
  const wt = T.stone.clone(); wt.repeat.set(70, 1.4); wt.needsUpdate = true;
  const w = new Mesh(new LatheGeometry(prof, 160, gap, TAU - 2 * gap), mat(0xffffff, 0.92, 0, { map: wt, side: DoubleSide })); g.add(w);
  const n = 120, cren = new InstancedMesh(new BoxGeometry(0.55, 0.6, 0.3), M.stone, n), d = new Object3D();
  for (let i = 0; i < n; i++) { const a = gap + 0.02 + (i / (n - 1)) * (TAU - 2 * gap - 0.04); d.position.set(Math.sin(a) * (R.wall + 0.55), 4.5, Math.cos(a) * (R.wall + 0.55)); d.rotation.y = a; d.updateMatrix(); cren.setMatrixAt(i, d.matrix); }
  cren.castShadow = true; g.add(cren);
  for (let k = 1; k < 8; k++) {
    const a = k / 8 * TAU, t = new Group(); at(t, Math.sin(a) * R.wall, 0, Math.cos(a) * R.wall);
    t.add(at(cyl(1.5, 1.7, 6, M.stone, 18), 0, 3, 0)); crenels(t, 1.45, 6.25, 14, M.stone);
    t.add(at(new Mesh(new ConeGeometry(1.9, 2.4, 18), M.slate), 0, 7.6, 0)); g.add(t);
  }
  return shadow(g);
}

// ---------------------------------------------------------------- the gatehouse (identity)
function gatehouse(root) {
  const g = new Group(); at(g, 0, 0, R.wall); root.add(g);
  for (const sx of [-1, 1]) {
    const t = new Group(); at(t, sx * 3.65, 0, 0);
    t.add(at(cyl(1.7, 1.9, 7.6, M.stone, 20), 0, 3.8, 0)); crenels(t, 1.65, 7.85, 16, M.stone);
    t.add(at(new Mesh(new ConeGeometry(2.1, 3.2, 20), M.slate), 0, 9.6, 0));
    const fin = cyl(0.04, 0.04, 1, M.iron); fin.position.y = 11.6; t.add(fin);
    const flag = new Mesh(new PlaneGeometry(0.9, 0.5, 6, 1), M.cloth); flag.position.set(0.47, 11.85, 0); flag.userData.flag = true; t.add(flag);
    for (const y of [2.6, 4.6]) { const slit = box(0.16, 0.7, 0.1, new MeshBasicMaterial({ color: 0x1a1410 })); slit.position.set(0, y, 1.84); t.add(slit); }
    g.add(t);
  }
  // the arch block over the passage, and its walls
  g.add(at(box(4.8, 2.6, 2.4, M.stone), 0, 5.4, 0));
  for (let i = -3; i <= 3; i += 2) { const c = box(0.5, 0.55, 2.4, M.stone); c.position.set(i * 0.5, 6.97, 0); g.add(c); }
  const archTop = new Mesh(new CylinderGeometry(1.6, 1.6, 2.4, 20, 1, false, -Math.PI / 2, Math.PI), M.stone); archTop.rotation.z = Math.PI / 2; archTop.rotation.y = Math.PI / 2;
  archTop.position.set(0, 4.1, 0); archTop.scale.set(1, 1, 1); g.add(archTop);
  const dark = box(3.2, 4.1, 0.1, new MeshBasicMaterial({ color: 0x0c0a08 })); dark.position.set(0, 2.05, -1.15); g.add(dark);
  const pave = box(3.2, 0.04, 2.4, M.stoneDark); pave.position.set(0, 0.02, 0); g.add(pave);
  for (const sx of [-1, 1]) g.add(at(box(0.7, 4.1, 2.4, M.stone), sx * 1.95, 2.05, 0));
  // the portcullis: iron bars that drop into the passage
  const port = new Group(); port.position.set(0, 0, 0.95); g.add(port);
  for (let i = -3; i <= 3; i++) port.add(at(box(0.09, 4.1, 0.09, M.iron), i * 0.48, 2.05, 0));
  for (let j = 0; j < 5; j++) port.add(at(box(3.2, 0.08, 0.08, M.iron), 0, 0.4 + j * 0.85, 0));
  for (let i = -3; i <= 3; i++) { const sp = new Mesh(new ConeGeometry(0.07, 0.25, 6), M.iron); sp.rotation.x = Math.PI; sp.position.set(i * 0.48, -0.1, 0); port.add(sp); }
  port.userData.up = 3.7; port.position.y = 3.7;
  // lanterns either side of the arch (real lights, warm)
  const lights = [];
  for (const sx of [-1, 1]) {
    const arm = box(0.06, 0.06, 0.5, M.iron); arm.position.set(sx * 1.7, 3.6, 1.45); g.add(arm);
    const lamp = new Mesh(new SphereGeometry(0.16, 10, 8), M.lampOn); lamp.position.set(sx * 1.7, 3.45, 1.75); g.add(lamp); lights.push(lamp);
  }
  const lanternLight = new PointLight(0xFFB063, 14, 14, 1.6); lanternLight.position.set(0, 3.4, 2.4); g.add(lanternLight);
  // the identity reader: a post outside the gate with a lamp; every visitor shows it who they are
  const reader = new Group(); at(reader, 2.2, 0, 2.6, -0.5); g.add(reader);
  reader.add(at(box(0.32, 1.3, 0.24, M.iron), 0, 0.65, 0));
  reader.add(at(box(0.5, 0.42, 0.3, M.enamel), 0, 1.45, 0));
  const face = new Mesh(new PlaneGeometry(0.34, 0.26), new MeshBasicMaterial({ color: 0x1a2a20, toneMapped: false })); face.position.set(0, 1.47, 0.16); reader.add(face);
  const rLight = new PointLight(0x3DDC84, 0, 4.5, 1.8); rLight.position.set(0, 1.5, 0.55); reader.add(rLight);
  const setReader = (c, k = 1) => { face.material.color.set(c); rLight.color.set(c); rLight.intensity = 5 * k; };
  setReader(0x274233, 0.0);
  // the guard's booth, just inside, lit by its own lamp
  const booth = new Group(); at(booth, -3.2, 0, -2.6, 0.3); g.add(booth);
  booth.add(at(box(1.5, 2.3, 1.4, M.wood), 0, 1.15, 0));
  booth.add(at(prism(1.8, 0.7, 1.7, M.roof), 0, 2.3, 0));
  const win = new Mesh(new PlaneGeometry(0.9, 0.6), new MeshBasicMaterial({ color: 0xFFC870, toneMapped: false })); win.position.set(0, 1.45, 0.71); booth.add(win);
  const sgn = sign("THE GATE", { w: 2.6, h: 0.42, bg: "#1C1B19", fg: "#F4B400", px: 90, sub: "identity · who may enter" }); sgn.position.set(0, 7.25, 1.22); g.add(sgn);
  shadow(g);
  g.userData.place = "identity";
  return { g, port, setReader, reader, lights, lanternLight, booth };
}

// ---------------------------------------------------------------- the drawbridges over the moat (network)
function bridges(root) {
  const out = [];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const g = new Group(); g.rotation.y = a; root.add(g);
    const leaves = [];
    for (const [r, dir] of [[R.moatIn, 1], [R.moatOut, -1]]) {
      const hinge = new Group(); hinge.position.set(0, 0.02, r); g.add(hinge);
      const deck = box(2.8, 0.22, 1.2, M.deck); deck.position.set(0, -0.11, dir * 0.6); hinge.add(deck);
      for (const sx of [-1, 1]) { hinge.add(at(box(0.08, 0.08, 1.2, M.woodDark), sx * 1.36, 0.55, dir * 0.6)); for (const z of [0.1, 0.6, 1.1]) hinge.add(at(box(0.07, 0.55, 0.07, M.woodDark), sx * 1.36, 0.27, dir * z)); }
      for (let i = 0; i < 5; i++) hinge.add(at(box(2.8, 0.03, 0.06, M.woodDark), 0, 0.01, dir * (0.12 + i * 0.24)));
      hinge.userData.dir = dir; leaves.push(hinge);
    }
    // the keeper's posts and chains on the outer bank
    for (const sx of [-1, 1]) { const p = cyl(0.14, 0.18, 2.6, M.wood, 8); p.position.set(sx * 1.6, 1.3, R.moatOut + 0.4); g.add(p); }
    const warn = new Mesh(new SphereGeometry(0.13, 10, 8), new MeshBasicMaterial({ color: 0x3a1512, toneMapped: false })); warn.position.set(1.6, 2.72, R.moatOut + 0.4); g.add(warn);
    shadow(g);
    out.push({ g, leaves, a, warn });
  }
  return out;
}

// ---------------------------------------------------------------- the factory (workload): sawtooth roof, chimney, a shutter and eight lamps
function factory(root) {
  const g = new Group(); at(g, 15.6, 0, 6.2, -Math.PI / 2 + 0.42); root.add(g);   // its door faces the inner road
  g.add(at(box(7, 4.4, 5, M.brick), 0, 2.2, 0));
  for (let i = 0; i < 3; i++) { const t = prism(2.4, 1.3, 5.1, M.slate); t.rotation.z = 0; t.scale.x = 1; at(t, -2.33 + i * 2.33, 4.4, 0); g.add(t); }
  const chim = cyl(0.42, 0.55, 5.5, M.brick, 12); chim.position.set(2.4, 6.6, -1.4); g.add(chim);
  g.add(at(box(2.6, 0.12, 0.3, M.stone), 0, 3.55, 2.56));
  const door = box(2.4, 3.2, 0.1, new MeshBasicMaterial({ color: 0x120e0b })); door.position.set(0, 1.6, 2.51); g.add(door);
  // the roller shutter: slats that roll down
  const shutter = new Group(); shutter.position.set(0, 3.25, 2.58); g.add(shutter);
  const slats = new Group(); shutter.add(slats);
  for (let i = 0; i < 14; i++) slats.add(at(box(2.45, 0.22, 0.06, M.steel), 0, -0.12 - i * 0.23, 0));
  slats.scale.y = 0.05;
  // eight lamps over the door: one action allowed, seven denied
  const lamps = [];
  for (let i = 0; i < 8; i++) {
    const l = new Mesh(new SphereGeometry(0.11, 10, 8), new MeshBasicMaterial({ color: 0x2a2320, toneMapped: false })); l.position.set(-1.05 + i * 0.3, 3.85, 2.62); g.add(l); lamps.push(l);
  }
  const doorLight = new PointLight(0xFFB063, 0, 9, 1.7); doorLight.position.set(0, 4.2, 3.6); g.add(doorLight);
  const sgn = sign("THE FACTORIES", { w: 3.2, h: 0.5, bg: "#1C1B19", fg: "#F4B400", px: 80, sub: "workload · what it may run" }); sgn.position.set(0, 5.0, 2.56); g.add(sgn);
  for (let i = 0; i < 4; i++) { const w = new Mesh(new PlaneGeometry(0.9, 1.1), new MeshBasicMaterial({ color: 0xFFC870, toneMapped: false })); w.position.set(-3.51, 2.4, -1.6 + i * 1.05); w.rotation.y = -Math.PI / 2; w.userData.window = true; g.add(w); }
  shadow(g); g.userData.place = "workload";
  return { g, slats, lamps, doorLight, chim };
}

// ---------------------------------------------------------------- the bank (data): columns, bronze doors, the round vault
function bank(root) {
  const g = new Group(); at(g, 5.2, 0, -0.6, -Math.PI / 2 + 0.25); root.add(g);   // faces the plaza
  g.add(at(box(6.2, 0.45, 5.2, M.stone), 0, 0.22, 0));
  g.add(at(box(6.2, 0.25, 0.8, M.stone), 0, 0.12, 2.8));
  g.add(at(box(5.6, 4.0, 4.0, M.plaster), 0, 2.45, -0.4));
  for (let i = 0; i < 5; i++) g.add(at(cyl(0.22, 0.26, 3.6, M.plaster, 14), -2.4 + i * 1.2, 2.25, 1.95));
  g.add(at(box(6.2, 0.5, 4.8, M.plaster), 0, 4.65, 0));
  const ped = prism(6.2, 1.2, 0.6, M.plaster); ped.position.set(0, 4.9, 2.1); g.add(ped);
  g.add(at(prism(6.2, 1.2, 4.6, M.slate), 0, 4.9, -0.2));
  const sgn = sign("THE BANK VAULT", { w: 3.4, h: 0.42, bg: "#E9E0CB", fg: "#2A2520", px: 80, sub: "data · what it may read" }); sgn.position.set(0, 4.65, 2.42); g.add(sgn);
  // the vault room seen through the open front
  const hall = box(3.2, 3.2, 0.1, new MeshBasicMaterial({ color: 0x17120c })); hall.position.set(0, 2.05, 1.62); g.add(hall);
  const vault = new Group(); vault.position.set(0, 1.95, 1.7); g.add(vault);
  vault.add(new Mesh(new TorusGeometry(1.2, 0.14, 10, 40), M.steel));
  const door = new Mesh(new CylinderGeometry(1.12, 1.12, 0.3, 40), M.steel); door.rotation.x = Math.PI / 2; vault.add(door);
  const bolts = new Group(); vault.add(bolts);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = cyl(0.07, 0.07, 0.4, M.brass, 8); b.rotation.z = a + Math.PI / 2; b.position.set(Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.18); bolts.add(b); }
  const wheel = new Group(); wheel.position.z = 0.24; vault.add(wheel);
  wheel.add(new Mesh(new TorusGeometry(0.42, 0.045, 8, 28), M.brass));
  for (let i = 0; i < 3; i++) { const s = box(0.84, 0.06, 0.06, M.brass); s.rotation.z = i * Math.PI / 3; wheel.add(s); }
  wheel.add(new Mesh(new SphereGeometry(0.1, 10, 8), M.brass));
  const vLight = new PointLight(0xFFD08A, 6, 7, 1.6); vLight.position.set(0, 3.4, 2.8); g.add(vLight);
  // the one lit path to the vault
  const path = new Mesh(new PlaneGeometry(0.8, 6), new MeshBasicMaterial({ color: 0xFFC46B, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  path.rotation.x = -Math.PI / 2; path.position.set(0, 0.48, 5.4); g.add(path);
  shadow(g); path.castShadow = false;
  g.userData.place = "data";
  return { g, vault, wheel, bolts, path, vLight };
}

// ---------------------------------------------------------------- the watchtower (detection), on its hill, with a searchlight
function tower(root) {   // root: the pool of light lives in the town, not on the tower
  const g = new Group(); at(g, -17.2, 0, -5.6); root.add(g);
  const hill = new Mesh(new SphereGeometry(4.6, 24, 12, 0, TAU, 0, Math.PI / 2), mat(0xffffff, 1, 0, { map: noiseTex("#3e4a2c", ["#334025", "#4b5a33"], 500, 128, [3, 3]) }));
  hill.scale.y = 0.55; g.add(hill);
  g.add(at(cyl(1.0, 1.35, 11, M.stone, 16), 0, 7.6, 0));
  g.add(at(cyl(1.6, 1.3, 0.5, M.stone, 16), 0, 13.3, 0));
  crenels(g, 1.55, 13.8, 16, M.stone);
  const cabin = new Group(); cabin.position.y = 13.55; g.add(cabin);
  for (let i = 0; i < 4; i++) { const p = box(0.12, 1.6, 0.12, M.wood); const a = i / 4 * TAU + Math.PI / 4; p.position.set(Math.sin(a) * 1.1, 0.8, Math.cos(a) * 1.1); cabin.add(p); }
  cabin.add(at(new Mesh(new ConeGeometry(1.6, 1.5, 4), M.slate), 0, 2.3, 0)); cabin.children.at(-1).rotation.y = Math.PI / 4;
  const bell = new Group(); bell.position.set(0, 1.45, 0); cabin.add(bell);
  const bellM = new Mesh(new CylinderGeometry(0.16, 0.34, 0.45, 16, 1, true), M.brass); bellM.position.y = -0.22; bell.add(bellM);
  // the searchlight: a head that swings, a beam you can see in the haze, and a real spot
  const head = new Group(); head.position.set(0, 0.7, 0); cabin.add(head);
  const lampBody = cyl(0.3, 0.22, 0.55, M.iron, 14); lampBody.rotation.x = Math.PI / 2; head.add(lampBody);
  const lens = new Mesh(new CircleGeometry(0.28, 18), new MeshBasicMaterial({ color: 0xFFF2D0, toneMapped: false })); lens.position.z = 0.28; head.add(lens);
  const beam = new Mesh(new ConeGeometry(2.6, 22, 24, 1, true), new MeshBasicMaterial({ color: 0xFFF0C8, transparent: true, opacity: 0.09, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
  beam.rotation.x = -Math.PI / 2; beam.position.z = 11.2; head.add(beam);
  const spot = new SpotLight(0xFFF0C8, 0, 70, 0.13, 0.4, 1.1); spot.position.set(0, 0, 0.3); head.add(spot); head.add(spot.target); spot.target.position.set(0, 0, 10);
  spot.castShadow = false;
  shadow(g); beam.castShadow = false;
  const sgn = sign("THE WATCHTOWER", { w: 3, h: 0.42, bg: "#1C1B19", fg: "#F4B400", px: 80, sub: "detection · what we will see" }); sgn.position.set(0, 4.2, 1.36); g.add(sgn);
  g.userData.place = "detection";
  const pool = new Mesh(new CircleGeometry(1.5, 32), new MeshBasicMaterial({ map: T.glow, color: 0xFFF0C8, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; root.add(pool);
  return { g, head, beam, spot, bell, cabin, pool };
}

// ---------------------------------------------------------------- the courthouse archive (evidence): steps, columns, the ledger
function courthouse(root) {
  const g = new Group(); at(g, -3.8, 0, -5.4, 0.55); root.add(g);   // faces the plaza
  for (let i = 0; i < 3; i++) g.add(at(box(7.2 - i * 0.4, 0.22, 5.6 - i * 0.4, M.stone), 0, 0.11 + i * 0.22, 0.2 - i * 0.05));
  g.add(at(box(6.0, 4.2, 3.6, M.stone), 0, 2.76, -0.6));
  for (let i = 0; i < 6; i++) g.add(at(cyl(0.2, 0.24, 3.7, M.stone, 14), -2.5 + i * 1.0, 2.5, 1.65));
  g.add(at(box(6.4, 0.5, 4.4, M.stone), 0, 4.62, 0));
  g.add(at(prism(6.4, 1.3, 0.5, M.stone), 0, 4.87, 2.0));
  const dome = new Mesh(new SphereGeometry(1.5, 24, 12, 0, TAU, 0, Math.PI / 2), mat(0x5b7a72, 0.5, 0.5)); dome.position.set(0, 4.87, -0.6); g.add(dome);
  const sgn = sign("THE ARCHIVE", { w: 3, h: 0.42, bg: "#E4DCCB", fg: "#2A2520", px: 80, sub: "evidence · proof that it held" }); sgn.position.set(0, 4.62, 2.22); g.add(sgn);
  // two tall doors that open onto warm light, and inside, the ledger on its lectern
  const inside = box(2.0, 2.8, 0.1, new MeshBasicMaterial({ color: 0x8a5a2a })); inside.position.set(0, 2.06, 1.16); g.add(inside);
  const doors = [];
  for (const sx of [-1, 1]) { const hinge = new Group(); hinge.position.set(sx * 1.0, 0.66, 1.24); const d = box(1.0, 2.8, 0.1, M.woodDark); d.position.set(-sx * 0.5, 1.4, 0); hinge.add(d); g.add(hinge); hinge.userData.sx = sx; doors.push(hinge); }
  const ledger = new Group(); ledger.position.set(0, 0.66, 2.35); g.add(ledger);
  ledger.add(at(box(0.5, 1.0, 0.4, M.wood), 0, 0.5, 0));
  const page = canvasTex(512, 384, (x) => { x.fillStyle = "#F3EAD3"; x.fillRect(0, 0, 512, 384); });
  const book = new Mesh(new PlaneGeometry(0.9, 0.62), new MeshStandardMaterial({ map: page, roughness: 0.9, emissive: 0xffffff, emissiveMap: page, emissiveIntensity: 0.35 }));
  book.rotation.x = -Math.PI / 2 + 0.45; book.position.set(0, 1.07, 0.02); ledger.add(book);
  const cLight = new PointLight(0xFFB863, 0, 7, 1.8); cLight.position.set(0, 2.4, 3.2); g.add(cLight);
  shadow(g); inside.castShadow = false;
  g.userData.place = "evidence";
  return { g, doors, page, book, cLight };
}

// ---------------------------------------------------------------- the houses: timbered fronts with doors and windows, lit from inside at night
// One canvas per height (one, two or three floors): the left half is the front, the right half the side. A second
// canvas holds only the windows that are lit, so the night lights them without any extra draw.
function facade(floors) {
  const W = 512, H = 128 * floors + 48, FH = 128, lit = [];
  const draw = (x, glow) => {
    x.fillStyle = glow ? "#000" : "#E6DCC6"; x.fillRect(0, 0, W, H);
    if (!glow) { for (let i = 0; i < 500; i++) { x.fillStyle = trn() < 0.5 ? "#00000010" : "#ffffff14"; x.fillRect(trn() * W, trn() * H, 2 + trn() * 5, 2 + trn() * 5); }
      x.fillStyle = "#7d7465"; x.fillRect(0, H - 30, W, 30); x.fillStyle = "#00000030"; for (let c = 0; c < 16; c++) x.fillRect(c * 32 + (c % 2) * 6, H - 30, 2, 30); }
    const beam = (x0, y0, x1, y1, w = 9) => { if (glow) return; x.strokeStyle = "#3b2a1d"; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
    const win = (cx, cy, w, h, key) => {
      if (glow) { if (lit.includes(key)) { const gr = x.createLinearGradient(0, cy - h / 2, 0, cy + h / 2); gr.addColorStop(0, "#ffd890"); gr.addColorStop(1, "#e8963c"); x.fillStyle = gr; x.fillRect(cx - w / 2, cy - h / 2, w, h); x.fillStyle = "#000"; x.fillRect(cx - 2, cy - h / 2, 4, h); x.fillRect(cx - w / 2, cy - 2, w, 4); } return; }
      x.fillStyle = "#2b2219"; x.fillRect(cx - w / 2 - 5, cy - h / 2 - 5, w + 10, h + 10);
      x.fillStyle = "#1d2836"; x.fillRect(cx - w / 2, cy - h / 2, w, h); x.fillStyle = "#3a4c62"; x.fillRect(cx - w / 2, cy - h / 2, w, h * 0.35);
      x.fillStyle = "#2b2219"; x.fillRect(cx - 2, cy - h / 2, 4, h); x.fillRect(cx - w / 2, cy - 2, w, 4);
      x.fillStyle = "#4a5a3a"; x.fillRect(cx - w / 2 - 16, cy - h / 2, 10, h); x.fillRect(cx + w / 2 + 6, cy - h / 2, 10, h);   // shutters
      x.fillStyle = "#cfc4ac"; x.fillRect(cx - w / 2 - 8, cy + h / 2 + 4, w + 16, 6);
    };
    for (const [x0, x1, side] of [[0, 256, 0], [256, 512, 1]]) {
      beam(x0 + 5, 0, x0 + 5, H - 30); beam(x1 - 5, 0, x1 - 5, H - 30); beam(x0, 6, x1, 6);
      for (let f = 0; f < floors; f++) {
        const yb = H - 30 - f * FH, yt = yb - FH;   // this floor, from its bottom to its top
        beam(x0, yt + 4, x1, yt + 4, 8);
        if (f > 0) { beam(x0 + 8, yb - 4, x0 + 50, yt + 8, 7); beam(x1 - 8, yb - 4, x1 - 50, yt + 8, 7); }
        const cy = yb - FH * 0.5;
        if (side === 0 && f === 0) {   // the front door, between two windows
          if (!glow) { x.fillStyle = "#3a2414"; x.fillRect(x0 + 104, yb - 92, 48, 92); x.fillStyle = "#2a190d"; for (let k = 0; k < 4; k++) x.fillRect(x0 + 108 + k * 11, yb - 88, 3, 88); x.fillStyle = "#c9a55a"; x.fillRect(x0 + 142, yb - 48, 5, 5);
            x.beginPath(); x.arc(x0 + 128, yb - 92, 24, Math.PI, 0); x.fillStyle = "#2b2219"; x.fill(); }
          else if (lit.includes(`${side}${f}d`)) { x.fillStyle = "#f0a850"; x.beginPath(); x.arc(x0 + 128, yb - 92, 18, Math.PI, 0); x.fill(); }
          win(x0 + 50, cy - 4, 44, 52, `${side}${f}a`); win(x0 + 206, cy - 4, 44, 52, `${side}${f}b`);
        } else if (side === 0) { win(x0 + 78, cy, 46, 58, `${side}${f}a`); win(x0 + 178, cy, 46, 58, `${side}${f}b`); }
        else win(x0 + 128, cy, 46, 58, `${side}${f}a`);
      }
    }
  };
  for (const side of [0, 1]) for (let f = 0; f < floors; f++) for (const k of "abd") if (trn() < 0.55) lit.push(`${side}${f}${k}`);
  return { map: canvasTex(W, H, (x) => draw(x, false)), glow: canvasTex(W, H, (x) => draw(x, true)), h: floors * 1.35 + 0.45 };
}
// a box whose front and back show the left half of the canvas, the sides the right half, and the top and bottom plain plaster
function houseBox() {
  const g = new BoxGeometry(1, 1, 1), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v, u = uv.getX(i), w = uv.getY(i);
    if (f >= 4) uv.setXY(i, u * 0.5, w); else if (f <= 1) uv.setXY(i, 0.5 + u * 0.5, w); else uv.setXY(i, 0.24 + u * 0.02, 0.5 + w * 0.02); }
  return g;
}
export const HOUSE_M = [];
function houses(root, keepOut, hamlets) {
  const lots = [];
  const tryLot = (x, z, w, d, ry, out = false) => { for (const k of keepOut) if (Math.hypot(x - k[0], z - k[1]) < k[2] + Math.max(w, d) * 0.6) return;
    for (const l of lots) if (Math.hypot(x - l.x, z - l.z) < (Math.max(w, d) + Math.max(l.w, l.d)) * 0.55) return; lots.push({ x, z, w, d, f: 1 + Math.floor(rnd() * (out ? 1.6 : 2.99)), ry }); };
  for (let ring = 0; ring < 2; ring++) {
    const r = ring ? 19.6 : 16.2, n = ring ? 64 : 52;   // tried densely: the district buildings take many lots, houses fill what is left
    for (let i = 0; i < n; i++) { const a = (i + rnd() * 0.3) / n * TAU; tryLot(Math.sin(a) * r, Math.cos(a) * r, 2.4 + rnd() * 1.6, 2.6 + rnd() * 1.2, a); }
  }
  for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * TAU, r = 8.4; tryLot(Math.sin(a) * r, Math.cos(a) * r, 2.2 + rnd() * 1.2, 2.4 + rnd(), a); }
  // the hamlets outside the wall, along their lanes
  for (const [ha, hr] of hamlets) for (let i = 0; i < 14; i++) { const a = ha + (rnd() - 0.5) * 0.32, r = hr + (rnd() - 0.5) * 9; tryLot(Math.sin(a) * r, Math.cos(a) * r, 2.2 + rnd() * 1.2, 2.4 + rnd(), a + (rnd() < 0.5 ? 0 : Math.PI / 2), true); }
  const F = [1, 2, 3].map(facade), geo = houseBox(), dummy = new Object3D();
  const tints = [0xFFFFFF, 0xF2E6CF, 0xE8DCC2, 0xF6EBDA, 0xE2D3BA, 0xEDE2D0];
  const bodies = F.map((fc, k) => { const list = lots.filter((l) => l.f === k + 1); if (!list.length) return null;
    const m = mat(0xffffff, 0.92, 0, { map: fc.map, emissive: 0xffffff, emissiveMap: fc.glow, emissiveIntensity: 0 }); HOUSE_M.push(m);
    const im = new InstancedMesh(geo, m, list.length);
    list.forEach((l, i) => { l.h = fc.h; dummy.position.set(l.x, l.h / 2, l.z); dummy.rotation.set(0, l.ry, 0); dummy.scale.set(l.w, l.h, l.d); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, new Color(tints[(i * 5) % tints.length])); });
    im.castShadow = im.receiveShadow = true; root.add(im); return im; });
  const rg = (() => { const s = new Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.55); s.lineTo(-0.5, 0); const g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; })();
  const roofs = new InstancedMesh(rg, M.roof, lots.length);
  const roofT = [0xffffff, 0xd9c2b0, 0xb7a497, 0x9fa6b0];
  lots.forEach((l, i) => { dummy.position.set(l.x, l.h, l.z); dummy.rotation.set(0, l.ry + Math.PI / 2, 0); dummy.scale.set(l.d * 1.1, Math.min(l.w, 3) * 0.8, l.w * 1.08); dummy.updateMatrix(); roofs.setMatrixAt(i, dummy.matrix); roofs.setColorAt(i, new Color(roofT[(i * 7) % roofT.length])); });
  roofs.castShadow = roofs.receiveShadow = true; root.add(roofs);
  // chimneys with a little smoke, on some roofs
  const chim = lots.filter((_, i) => i % 3 === 0).map((l) => ({ x: l.x + Math.cos(l.ry) * l.w * 0.22, y: l.h + Math.min(l.w, 3) * 0.3, z: l.z - Math.sin(l.ry) * l.w * 0.22 }));
  const cm = new InstancedMesh(new BoxGeometry(0.35, 1.0, 0.35), M.brick, chim.length);
  chim.forEach((c, i) => { dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); });
  cm.castShadow = true; root.add(cm);
  return { lots, chim: chim.filter((c) => Math.hypot(c.x, c.z) < R.wall) };
}
// ---------------------------------------------------------------- the country outside the wall: fields, hedges and lanes to the hamlets
function country(root, hamlets) {
  const S = 1024, E = 130, px = (v) => (v / E + 1) / 2 * S;   // world x/z in [-130, 130] to canvas pixels
  const tex = canvasTex(S, S, (x) => {
    x.fillStyle = "#33402a"; x.fillRect(0, 0, S, S);
    const cols = ["#56602f", "#6d6a33", "#7d7040", "#3f4f2a", "#4b3b2a", "#5f6a38", "#8a7a44"];
    for (let band = 0; band < 7; band++) { const r0 = 25 + band * 15, r1 = r0 + 15, n = 10 + band * 5;
      for (let i = 0; i < n; i++) { const a0 = (i + rnd() * 0.15) / n * TAU, a1 = (i + 1) / n * TAU; const c = cols[(rnd() * cols.length) | 0];
        x.beginPath(); for (let k = 0; k <= 6; k++) { const a = a0 + (a1 - a0) * k / 6; x.lineTo(px(Math.sin(a) * r0), px(Math.cos(a) * r0)); } for (let k = 6; k >= 0; k--) { const a = a0 + (a1 - a0) * k / 6; x.lineTo(px(Math.sin(a) * r1), px(Math.cos(a) * r1)); } x.closePath();
        x.fillStyle = c; x.fill(); x.strokeStyle = "#232c1b"; x.lineWidth = 3; x.stroke();   // a hedge round every field
        if (c === "#4b3b2a" || c === "#7d7040") { x.save(); x.clip(); x.strokeStyle = "#00000030"; x.lineWidth = 1.5; const a = (a0 + a1) / 2; for (let k = -40; k < 40; k++) { x.beginPath(); x.moveTo(px(Math.sin(a) * (r0 - 5) + Math.cos(a) * k), px(Math.cos(a) * (r0 - 5) - Math.sin(a) * k)); x.lineTo(px(Math.sin(a) * (r1 + 5) + Math.cos(a) * k), px(Math.cos(a) * (r1 + 5) - Math.sin(a) * k)); x.stroke(); } x.restore(); }
      } }
    x.strokeStyle = "#8a7d62"; x.lineCap = "round";
    for (const [a, r] of hamlets) { x.lineWidth = 7; x.beginPath(); x.moveTo(px(Math.sin(a) * 23), px(Math.cos(a) * 23)); x.quadraticCurveTo(px(Math.sin(a + 0.15) * r * 0.6), px(Math.cos(a + 0.15) * r * 0.6), px(Math.sin(a) * r), px(Math.cos(a) * r)); x.stroke(); }
    x.lineWidth = 5; x.beginPath(); x.arc(px(0), px(0), (34 / E / 2) * S, 0, TAU); x.stroke();   // the lane round the walls
  });
  const fields = new Mesh(new RingGeometry(R.wall + 0.6, E, 96, 1), mat(0xffffff, 1, 0, { map: tex }));
  fields.rotation.x = -Math.PI / 2; fields.position.y = 0.012; fields.receiveShadow = true; root.add(fields);
  // the ring uses the planar map of a disc of radius E: x right, and the canvas's top is -z, as a rotated plane has it
  const uv = fields.geometry.attributes.uv, p = fields.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) / E + 1) / 2, (p.getY(i) / E + 1) / 2);
}
// ---------------------------------------------------------------- a banner for each district on the wall towers, so a district reads from afar
const BANNERS = [
  [1, "#7A2E22", "gear"], [2, "#7A2E22", "gear"], [3, "#2C5F4A", "lock"], [4, "#22406A", "scroll"], [5, "#1E4D52", "eye"], [6, "#1E4D52", "eye"], [7, "#8A6A12", "key"],
];
function towerBanners(root) {
  const draw = { gear: (x) => { x.beginPath(); x.arc(64, 90, 26, 0, TAU); x.stroke(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; x.fillRect(64 + Math.cos(a) * 34 - 7, 90 + Math.sin(a) * 34 - 7, 14, 14); } },
    lock: (x) => { x.strokeRect(40, 84, 48, 42); x.beginPath(); x.arc(64, 84, 18, Math.PI, 0); x.stroke(); x.fillRect(60, 98, 8, 16); },
    scroll: (x) => { x.strokeRect(36, 56, 56, 72); for (let k = 0; k < 4; k++) x.fillRect(46, 72 + k * 14, 36, 4); },
    eye: (x) => { x.beginPath(); x.moveTo(24, 92); x.quadraticCurveTo(64, 44, 104, 92); x.quadraticCurveTo(64, 140, 24, 92); x.stroke(); x.beginPath(); x.arc(64, 92, 12, 0, TAU); x.fill(); },
    key: (x) => { x.beginPath(); x.arc(64, 62, 20, 0, TAU); x.stroke(); x.fillRect(60, 82, 8, 64); x.fillRect(64, 118, 20, 8); x.fillRect(64, 136, 16, 8); } };
  const g = new Group(); root.add(g);
  for (const [k, bg, e] of BANNERS) {
    const tex = canvasTex(128, 192, (x) => { x.fillStyle = bg; x.fillRect(0, 0, 128, 192); x.fillStyle = "#00000030"; x.fillRect(0, 0, 128, 10);
      x.beginPath(); x.moveTo(0, 170); x.lineTo(64, 192); x.lineTo(128, 170); x.lineTo(128, 192); x.lineTo(0, 192); x.fillStyle = "#0B1220"; x.fill();
      x.strokeStyle = x.fillStyle = "#F2D48A"; x.lineWidth = 7; draw[e](x); });
    const a = k / 8 * TAU, m = mat(0xffffff, 0.9, 0, { map: tex, side: DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
    const b = new Mesh(new PlaneGeometry(1.5, 2.3), m); b.position.set(Math.sin(a) * (R.wall - 1.72), 4.3, Math.cos(a) * (R.wall - 1.72)); b.rotation.y = a + Math.PI; b.userData.banner = true; g.add(b);
  }
  return g;
}
function trees(root, keepOut) {
  const spots = [];
  for (let i = 0; i < 140; i++) { const a = rnd() * TAU, r = 26 + rnd() * 50; const x = Math.sin(a) * r, z = Math.cos(a) * r; if ((Math.abs(x) < 9 && z > 20) || keepOut.some((k) => k[2] > 8 && Math.hypot(x - k[0], z - k[1]) < k[2])) continue; spots.push([x, z, 0.8 + rnd() * 0.8]); }
  for (let i = 0; i < 10; i++) { const a = rnd() * TAU, r = 3 + rnd() * 5.5; const x = Math.sin(a) * r, z = Math.cos(a) * r; let ok = true; for (const k of keepOut) if (Math.hypot(x - k[0], z - k[1]) < k[2] + 1) ok = false; if (ok && Math.hypot(x, z) > 3.2) spots.push([x, z, 0.55 + rnd() * 0.3]); }
  const dummy = new Object3D(), n = spots.length;
  const trunks = new InstancedMesh(new CylinderGeometry(0.12, 0.18, 1.4, 6), M.woodDark, n), tops = new InstancedMesh(new ConeGeometry(1.1, 3.0, 8), mat(0x2a3a24, 0.9), n);
  spots.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.7 * s, z); dummy.scale.set(s, s, s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, (1.4 + 1.3) * s, z); dummy.rotation.y = rnd() * 3; dummy.updateMatrix(); tops.setMatrixAt(i, dummy.matrix);
    tops.setColorAt(i, new Color().setHSL(0.27 + rnd() * 0.06, 0.3, 0.22 + rnd() * 0.08));
  });
  trunks.castShadow = tops.castShadow = true; root.add(trunks, tops);
}
function lamps(root, hamlets) {
  // street lamps along the main street, round the moat and in the plaza: iron posts, bulbs, and a soft halo each
  const spots = [];
  for (let z = 43; z <= 79; z += 6) spots.push([-2.6, z]);
  for (let i = 0; i < 20; i++) { if (i === 2 || i === 3) continue; const a = (i + 0.5) / 20 * TAU; spots.push([Math.sin(a) * (R.moatOut + 0.9), Math.cos(a) * (R.moatOut + 0.9)]); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; spots.push([Math.sin(a) * 4.2, Math.cos(a) * 4.2]); }
  for (const [a, r] of hamlets) for (let d = 27; d < r - 3; d += 6) { const t = (d - 23) / (r - 23), b = a + 0.15 * 4 * t * (1 - t) * 0.5; spots.push([Math.sin(b) * d + Math.cos(b) * 1.2, Math.cos(b) * d - Math.sin(b) * 1.2]); }
  const dummy = new Object3D(), n = spots.length;
  const posts = new InstancedMesh(new CylinderGeometry(0.05, 0.08, 2.6, 6), M.iron, n), bulbs = new InstancedMesh(new SphereGeometry(0.14, 8, 6), M.lampOn, n);
  const halo = [];
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, 1.3, z); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 2.68, z); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); halo.push(x, 2.68, z);
  });
  posts.castShadow = true; root.add(posts, bulbs);
  const hg = new BufferGeometry(); hg.setAttribute("position", new Float32BufferAttribute(halo, 3));
  const halos = new Points(hg, new PointsMaterial({ map: T.glow, color: 0xFFB45A, size: 1.3, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }));
  root.add(halos);
  return { bulbs, halos, spots };
}

// ---------------------------------------------------------------- smoke and flags: the town breathes
function smoke(root, sources) {
  const per = 7, n = sources.length * per, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = Math.random();
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const pts = new Points(g, new PointsMaterial({ map: T.glow, color: 0x9aa3ad, size: 1.6, transparent: true, opacity: 0.22, depthWrite: false }));
  root.add(pts);
  return (t) => {
    for (let i = 0; i < n; i++) {
      const s = sources[(i / per) | 0], k = (t * 0.12 + seed[i]) % 1;
      pos[i * 3] = s.x + Math.sin(k * 6 + seed[i] * 9) * 0.3 + k * 1.6; pos[i * 3 + 1] = s.y + 0.5 + k * 4; pos[i * 3 + 2] = s.z + k * 0.6;
    }
    g.attributes.position.needsUpdate = true;
  };
}

// ---------------------------------------------------------------- the four buildings of the identity district (the checkpoint district)
function identityDistrict(root, P) {
  const out = [];
  const shop = (x, z, ry, w, h, d, label, sub, body, roofM, id) => {
    const g = new Group(); at(g, x, 0, z, ry); root.add(g);
    g.add(at(box(w, h, d, body), 0, h / 2, 0));
    const roof = prism(w * 1.12, 1.2, d * 1.1, roofM); roof.position.y = h; g.add(roof);
    const door = box(0.9, 1.7, 0.08, M.woodDark); door.position.set(0, 0.85, d / 2 + 0.03); g.add(door);
    const s = sign(label, { w: Math.min(w * 0.9, 2.8), h: 0.42, bg: "#1C1B19", fg: "#F6EFDC", px: 72, sub }); s.position.set(0, h - 0.55, d / 2 + 0.04); g.add(s);
    for (const sx of [-1, 1]) { const wdw = new Mesh(new PlaneGeometry(0.6, 0.75), new MeshBasicMaterial({ color: 0xFFC870, toneMapped: false })); wdw.position.set(sx * w * 0.3, 1.25, d / 2 + 0.03); wdw.userData.window = true; g.add(wdw); }
    g.userData.place = id; shadow(g); out.push(g); return g;
  };
  // access reviews: a clerk's office with a long ledger in the window
  const a = shop(-6.1, 17.3, Math.PI / 2 - 0.3, 3.0, 3.6, 2.6, "Access reviews", "least privilege · exceptions", M.plaster, M.roof, "identity:0");
  // workload identity: a key-less house, and its decoy door that always answers 403
  const b = shop(6.1, 17.3, -Math.PI / 2 + 0.3, 3.0, 3.8, 2.6, "Managed identities", "no reusable credential", M.plaster, M.slate, "identity:1");
  const decoy = new Group(); decoy.position.set(1.05, 0, 1.33); b.add(decoy);
  decoy.add(at(box(0.62, 1.4, 0.08, mat(0x8E1F1F, 0.7)), 0, 0.7, 0));
  const d403 = sign("403", { w: 0.5, h: 0.24, bg: "#FF4A3D", fg: "#16130F", px: 160, lit: true }); d403.position.set(0, 1.55, 0.05); decoy.add(d403);
  // delivery without a secret: the courier post, where carts pass on a short-lived token
  const c = shop(-9.9, 14.6, Math.PI / 2 + 0.35, 2.6, 3.0, 2.4, "GitHub OIDC", "no stored secret", M.brick, M.slate, "identity:2");
  // the agents' checkpoint stands in the AI quarter (districts.js builds it from places.json); here only if it has no lot there
  let arm = null;
  if (P.items.identity[3]?.a == null) {
    const dd = shop(9.9, 14.6, -Math.PI / 2 - 0.35, 2.6, 3.0, 2.4, "Agent checkpoint", "default deny", M.brick, M.roof, "identity:3");
    const bar = new Group(); bar.position.set(-1.7, 0, 1.6); dd.add(bar);
    bar.add(at(box(0.18, 1.0, 0.18, M.iron), 0, 0.5, 0));
    arm = new Group(); arm.position.set(0, 0.95, 0); bar.add(arm);
    const stripes = canvasTex(128, 16, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#F6EFDC" : "#FF4A3D"; x.fillRect(i * 16, 0, 16, 16); } });
    const pole = new Mesh(new BoxGeometry(2.2, 0.1, 0.1), mat(0xffffff, 0.6, 0, { map: stripes })); pole.position.x = 1.1; arm.add(pole);
    shadow(bar);
  }
  return { buildings: out, decoy, arm };
}

// ---------------------------------------------------------------- everything, in one call
export function buildTown(scene, P, data, DEF) {
  textures(); mats();
  const root = new Group(); scene.add(root);
  const S = sky(scene), G = ground(root);
  const W = wall(root);
  const gate = gatehouse(root), br = bridges(root), fac = factory(root), bk = bank(root), tw = tower(root), ct = courthouse(root), idd = identityDistrict(root, P);
  const dist = buildDistricts(root, P, data, { bridges: br, bank: bk, identity: idd });
  const keepOut = [...keepOutOf(P), [0, R.wall, 6], [-7.6, 20.4, 2.4], [-4.6, 19.8, 2.2], [-2.4, 18.2, 2.0], [15.6, 6.2, 5.2], [5.2, -0.6, 4.6], [-17.2, -5.6, 5.5], [-3.8, -5.4, 4.8], [0, 0, 3.4], [-6.1, 17.3, 2.6], [6.1, 17.3, 2.6], [-9.9, 14.6, 2.3], ...(P.items.identity[3]?.a == null ? [[9.9, 14.6, 2.3]] : []), [0, 15, 2.2]];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) keepOut.push([Math.sin(a) * 15.6, Math.cos(a) * 15.6, 2.2]);
  keepOut.push(...KEEP_OUT);
  const fort = buildFort(root, DEF.defences);
  const HAMLETS = [[75 * Math.PI / 180, 40], [130 * Math.PI / 180, 45], [-150 * Math.PI / 180, 42], [-55 * Math.PI / 180, 38]];
  const H = houses(root, keepOut, HAMLETS);
  country(root, HAMLETS);
  const life = buildLife(root, HAMLETS);
  trees(root, [...keepOut, ...HAMLETS.map(([a, r]) => [Math.sin(a) * r, Math.cos(a) * r, 9])]);
  const L = lamps(root, HAMLETS);
  towerBanners(root);
  const puff = smoke(root, [...H.chim, { x: fac.g.position.x + 1.2, y: 9.3, z: fac.g.position.z - 2.0 }]);
  const flags = []; root.traverse((o) => { if (o.userData.flag) flags.push(o); });
  // fewer draws: the still stonework of the wall, the gate and the four landmarks merges by material; what moves is kept apart
  for (const o of [gate.port, fac.slats.parent, bk.vault, bk.path, tw.head, tw.bell, ...ct.doors, ct.book.parent, ...flags]) o.userData.live = true;
  for (const g of [W, gate.g, fac.g, bk.g, tw.g, ct.g]) mergeStatic(g);
  const flagBase = flags.map((f) => Float32Array.from(f.geometry.attributes.position.array));
  // a fountain in the plaza
  const fount = new Group(); root.add(fount);
  fount.add(at(cyl(1.6, 1.7, 0.5, M.stone, 24), 0, 0.25, 0)); fount.add(at(cyl(1.4, 1.4, 0.05, new MeshStandardMaterial({ color: 0x1c3550, roughness: 0.1, metalness: 0.5 }), 24), 0, 0.46, 0));
  fount.add(at(cyl(0.18, 0.25, 1.3, M.stone, 12), 0, 0.9, 0)); shadow(fount);

  // windows: lit at night, glass by day
  const winLit = new Color(0xFFE4B8), winDim = new Color(0x2a2f38), winDay = new Color(0x55667a);
  let lastNight = -1;
  function setNight(k) {   // 1 = deep night, 0 = full day
    const q = Math.round(k * 20) / 20; if (q === lastNight) return; lastNight = q;
    for (const m of HOUSE_M) m.emissiveIntensity = 1.6 * q;
    L.halos.material.opacity = 0.5 * q; M.lampOn.color.setHex(q > 0.3 ? 0xFFC46B : 0xB9B2A2);
    root.traverse((o) => { if (o.userData.window) o.material.color.copy(winDay).lerp(winLit, q); if (o.userData.glow) { o.userData.o0 ??= o.material.opacity; o.material.opacity = o.userData.o0 * q; o.visible = q > 0.05; } });
  }
  function update(t) {
    G.water.material.emissiveMap.offset.x = t * 0.01; G.water.material.emissiveMap.offset.y = Math.sin(t * 0.3) * 0.02;
    puff(t); dist.update(t); fort.update(t); life.update(t, Math.max(0, lastNight));
    flags.forEach((f, j) => { const p = f.geometry.attributes.position, b = flagBase[j]; for (let i = 0; i < p.count; i++) { const x = b[i * 3] + 0.45; p.array[i * 3 + 2] = Math.sin(t * 3 + x * 5 + j) * 0.08 * x; } p.needsUpdate = true; });
  }
  return { root, dist, fort, life, sky: S, gate, bridges: br, factory: fac, bank: bk, tower: tw, court: ct, identity: idd, houses: H, lamps: L, setNight, update };
}
