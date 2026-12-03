// Acts II–VI: the world fills up. Every count below is read from profile.json at load time.
import {
  Mesh, InstancedMesh, PlaneGeometry, BoxGeometry, CylinderGeometry, ConeGeometry, BufferGeometry, Float32BufferAttribute,
  InstancedBufferAttribute, ShaderMaterial, Points, AdditiveBlending, Object3D, Vector3, Color, DynamicDrawUsage,
} from "./vendor/three-0.187.0/three.module.js";

// ---------------------------------------------------------------- numbers, read from the words
const WORDS = { one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const num = (s) => WORDS[String(s).toLowerCase()] ?? parseFloat(s);
const findIn = (list, re) => { for (const w of list) { const m = w.text.match(re); if (m) return { n: num(m[1]), w, m }; } return null; };
const pcts = (list, skip = []) => list.flatMap((w) => [...w.text.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => ({ n: parseFloat(m[1]), w })))
  .filter((p) => !skip.includes(p.n));

// ---------------------------------------------------------------- deterministic randomness and land
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u, b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
  return a + (b - a) * v;
}
function fbm(x, z, o = 5) { let a = 0.5, s = 0, f = 1, t = 0; for (let k = 0; k < o; k++) { s += a * vnoise(x * f, z * f); t += a; a *= 0.5; f *= 2.03; } return s / t; }
const sm = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export const ISLAND = { x: 1500, z: -3700 };
function islandH(x, z) {
  const dx = (x - ISLAND.x) / 2000, dz = (z - ISLAND.z) / 1250;
  const r = Math.hypot(dx, dz) + (fbm(x / 1100, z / 1100, 3) - 0.5) * 0.5, core = Math.max(0, 1 - r);
  return 480 * Math.pow(core, 1.1) * (0.25 + 1.3 * fbm(x / 620 + 3, z / 620, 5)) - 40 * (1 - core) - 10;
}
function rangeH(x, z) {
  const t = sm(7800, 10800, -z), ridge = 1 - Math.abs(2 * fbm(x / 1900 + 7, z / 1900, 4) - 1);
  return 2300 * Math.pow(ridge, 1.7) * (0.45 + fbm(x / 2700, z / 2700, 4)) * t - 150 * (1 - t);
}
export const heightAt = (x, z) => Math.max(islandH(x, z), rangeH(x, z));

// ---------------------------------------------------------------- shading shared by land and made things
const LIT = /* glsl */`
uniform vec3 uCam; uniform float uFogFar;
vec3 shade(vec3 alb, vec3 n, vec3 w) {
  float ndl = max(dot(n, uSun), 0.0);
  vec3 amb = (mix(uHorCool, uZen, 0.5 + 0.5 * n.y) * 1.4 + uHor * 0.12) * uLight + uNight * 4.0;
  vec3 c = alb * (uSunCol * ndl * uSunUp * 0.85 + amb + uMoonCol * max(dot(n, uMoon), 0.0) * uMoonUp * 0.5);
  vec3 d = w - uCam; float dist = length(d);
  return mix(c, horizonFog(d / dist), 1.0 - exp(-dist / uFogFar));
}`;
const INST = /* glsl */`
  mat4 im = mat4(1.0);
  #ifdef USE_INSTANCING
  im = instanceMatrix;
  #endif
`;

// one geometry from several (positions and normals only)
function merge(geoms) {
  const pos = [], nor = [];
  for (const g of geoms) { const n = g.index ? g.toNonIndexed() : g; pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
  const out = new BufferGeometry();
  out.setAttribute("position", new Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  return out;
}

export function buildActs({ scene, common, SKY, profile, mood }) {
  const L = profile.layers, R = rng(20261028);
  const litMat = (alb, opts = {}) => new ShaderMaterial({
    uniforms: { ...common, uAlb: { value: new Color(...alb) }, uFogFar: { value: opts.fog || 12000 } },
    vertexShader: `varying vec3 vW, vN; void main(){ ${INST} vec4 w = modelMatrix * im * vec4(position, 1.0); vW = w.xyz;
      vN = normalize(mat3(modelMatrix) * mat3(im) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY + LIT + `uniform vec3 uAlb; varying vec3 vW, vN; void main(){ gl_FragColor = vec4(tone(shade(uAlb, normalize(vN), vW)), 1.0); }`,
  });

  // ---------------- glowing points: every counted light in the world is one of these
  const P = { pos: [], col: [], size: [], act: [], order: [], kind: [] };
  const GOLD = [2.6, 1.6, 0.6], PALE = [0.55, 0.62, 0.75], RED = [2.4, 0.25, 0.15], WARM = [2.2, 1.25, 0.45], COLD = [0.18, 0.22, 0.32];
  const light = (v, c, size, act, order = 0, kind = 0) => { P.pos.push(v.x, v.y, v.z); P.col.push(...c); P.size.push(size); P.act.push(act); P.order.push(order); P.kind.push(kind); };
  // a share out of twenty (or a hundred when it does not divide by five), lit in gold; the rest stay pale
  const tally = (p, act, from, step) => {
    const of = p.n % 5 === 0 ? 20 : 100, lit = Math.round(p.n * of / 100);
    for (let i = 0; i < of; i++) light(from.clone().addScaledVector(step, i * (20 / of)), i < lit ? GOLD : PALE, of === 20 ? 18 : 7, act, 0.2 + 0.6 * i / of);
    return { lit, of };
  };
  const labels = [];
  const lab = (text, pos, act, panel, cls = "") => labels.push({ text, pos, act, panel, cls });
  const tallyLabel = (p, t, pos, act) => lab(`${p.n}% · ${t.lit} of ${t.of}`, pos, act, { kicker: `${t.lit} of ${t.of} lights · ${p.n}%`, items: [p.w] });

  // ---------------- terrain: the island ahead and the far range
  const terrainMat = new ShaderMaterial({
    uniforms: { ...common, uRise: { value: 0 }, uFogFar: { value: 16000 } },
    vertexShader: `uniform float uRise; varying vec3 vW, vN; varying float vH;
      void main(){ vec3 p = position; vH = p.y; p.y = mix(-160.0, p.y, uRise); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY + LIT + `uniform sampler2D uNoise; varying vec3 vW, vN; varying float vH;
      void main(){ vec3 n = normalize(vN); float slope = 1.0 - n.y, nz = texture2D(uNoise, vW.xz / 3000.0).r;
        vec3 grass = vec3(0.055, 0.075, 0.028), rock = vec3(0.13, 0.11, 0.095), snow = vec3(0.80, 0.82, 0.88), sand = vec3(0.30, 0.25, 0.17);
        n = normalize(n + vec3(texture2D(uNoise, vW.xz / 260.0).g - 0.5, 0.0, texture2D(uNoise, vW.zx / 260.0).g - 0.5) * 0.35);
        vec3 alb = mix(grass, rock, smoothstep(0.22, 0.48, slope + (nz - 0.5) * 0.3));
        alb = mix(sand, alb, smoothstep(4.0, 22.0, vH));
        alb = mix(alb, snow, smoothstep(1450.0, 1850.0, vH + nz * 500.0) * (1.0 - smoothstep(0.5, 0.8, slope)));
        gl_FragColor = vec4(tone(shade(alb, n, vW)), 1.0); }`,
  });
  const heightMesh = (w, d, sx, sz, cx, cz) => {
    const g = new PlaneGeometry(w, d, sx, sz); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); const m = new Mesh(g, terrainMat); m.frustumCulled = false; scene.add(m); return m;
  };
  heightMesh(5600, 3600, 140, 90, ISLAND.x, ISLAND.z);
  heightMesh(36000, 9000, 300, 90, 0, -13000);

  // places on the land
  const onLand = (x, z, up = 0) => new Vector3(x, heightAt(x, z) + up, z);
  const sample = (n, ok, minGap, tries = 6000, box = [ISLAND.x - 2100, ISLAND.x + 2100, ISLAND.z - 1300, ISLAND.z + 1300]) => {
    const out = [];
    for (let t = 0; t < tries && out.length < n; t++) {
      const x = box[0] + R() * (box[1] - box[0]), z = box[2] + R() * (box[3] - box[2]), h = heightAt(x, z);
      if (ok(h, x, z) && out.every((q) => Math.hypot(q.x - x, q.z - z) >= minGap)) out.push(new Vector3(x, h, z));
    }
    return out;
  };
  const shoreAlong = (x, z0, z1) => { for (let z = z0; z >= z1; z -= 10) if (heightAt(x, z) > 2) return new Vector3(x, 2, z); return new Vector3(x, 2, z1); };

  // ================================================================ ACT II · Sky and sea (network)
  const net = L[1], clouds = profile.subject.stats.find((s) => /^clouds\b/i.test(s.label));
  const nClouds = parseInt(clouds.figure, 10), names = (clouds.label.match(/—\s*([^—]+?)\s*—/) || [, ""])[1].split(/,\s*/).filter(Boolean);
  const subnets = num((net.scene.match(/(\w+) subnets/i) || [, 0])[1]), quarantine = /quarantine/i.test(net.scene);
  // three great clouds: towers of soft puffs, lit from the sun's side
  const puffs = [], CLOUD_AT = [[-6200, -10000], [-1600, -12500], [2600, -10500], [7000, -13000], [-10000, -13500], [500, -16000]];
  for (let c = 0; c < nClouds; c++) {
    const [cx, cz] = CLOUD_AT[c % CLOUD_AT.length], H = 3600 + 800 * R(), Wd = 2600 + 600 * R();
    for (let i = 0; i < 140; i++) {
      const u = Math.pow(R(), 1.25), y = 1300 + u * H, rad = Wd * (1 - 0.55 * u) * Math.sqrt(R()), a = R() * Math.PI * 2;
      puffs.push({ x: cx + Math.cos(a) * rad, y: y + (R() - 0.5) * 300, z: cz + Math.sin(a) * rad * 0.6, s: (650 + 900 * R()) * (1 - 0.35 * u), order: u, c });
    }
  }
  puffs.sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z));   // far first, so near puffs draw over them
  const cloudGeo = new PlaneGeometry(1, 1), cloudMat = new ShaderMaterial({
    uniforms: { ...common, uOn: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aOrder, aSeed; uniform float uOn; varying vec2 vQ; varying vec3 vW; varying float vA, vSeed;
      void main(){ ${INST} vec3 c = (im * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(im[0].xyz) * smoothstep(aOrder * 0.8, aOrder * 0.8 + 0.2, uOn);
        vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * s; vQ = position.xy * 2.0; vW = c; vA = s > 1.0 ? 1.0 : 0.0; vSeed = aSeed;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: SKY + `uniform vec3 uCam; uniform sampler2D uNoise; varying vec2 vQ; varying vec3 vW; varying float vA, vSeed;
      void main(){ float r2 = dot(vQ, vQ); if (r2 > 1.0 || vA < 0.5) discard;
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), B = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float z = sqrt(1.0 - r2); vec3 n = normalize(R * vQ.x + U * vQ.y + B * z);
        vec3 v = normalize(vW - uCam); float s = max(dot(v, uSun), 0.0);
        float nz = texture2D(uNoise, vQ * 0.14 + vSeed).r;
        vec3 amb = mix(uHorCool, uZen, 0.6) * 2.2 * uLight + uNight * 6.0;
        float h = clamp((vW.y - 1300.0) / 4200.0, 0.0, 1.0);
        vec3 col = vec3(0.85) * (uSunCol * (0.2 + 0.8 * max(dot(n, uSun), 0.0)) * 0.42 * uSunUp + amb * 0.8) * mix(0.45, 1.0, h) * mix(0.7, 1.0, n.y * 0.5 + 0.5);
        col += uSunCol * pow(1.0 - z, 3.0) * pow(s, 6.0) * 1.4 * uSunUp + uMoonCol * max(dot(n, uMoon), 0.0) * uMoonUp * 0.25;
        float dist = length(vW - uCam); col = mix(col, horizonFog(v), 1.0 - exp(-dist / 34000.0));
        float a = pow(1.0 - sqrt(r2), 1.4) * (0.45 + 0.55 * smoothstep(0.3, 0.7, nz)) * 0.9;
        gl_FragColor = vec4(tone(col), clamp(a, 0.0, 1.0)); }`,
  });
  const cloudMesh = new InstancedMesh(cloudGeo, cloudMat, puffs.length), o3 = new Object3D();
  const aOrder = new Float32Array(puffs.length), aSeed = new Float32Array(puffs.length);
  puffs.forEach((p, i) => { o3.position.set(p.x, p.y, p.z); o3.scale.setScalar(p.s); o3.updateMatrix(); cloudMesh.setMatrixAt(i, o3.matrix); aOrder[i] = p.order; aSeed[i] = R(); });
  cloudGeo.setAttribute("aOrder", new InstancedBufferAttribute(aOrder, 1)); cloudGeo.setAttribute("aSeed", new InstancedBufferAttribute(aSeed, 1));
  cloudMesh.frustumCulled = false; cloudMesh.renderOrder = 1; scene.add(cloudMesh);
  for (let c = 0; c < nClouds; c++) {
    const [cx, cz] = CLOUD_AT[c % CLOUD_AT.length];
    lab(names[c] || `cloud ${c + 1}`, new Vector3(cx, 5600, cz), 1, { kicker: `${nClouds} clouds · one for each`, title: `${clouds.figure} ${clouds.label}`, items: [] });
  }
  // the sea divided: atolls, one for each subnet, every reef closed; the last holds quarantine
  const ATOLL_AT = [[-1250, -1450, 270], [-600, -2250, 330], [-2350, -1750, 240], [-1850, -2750, 300], [-2900, -2600, 220], [-300, -3100, 260]];
  const atolls = ATOLL_AT.slice(0, Math.min(6, subnets)).map(([x, z, r], i, all) => ({ x, z, r, quarantine: quarantine && i === all.length - 1 }));
  const netSrc = { text: net.scene, src: net.scene_src };
  lab(`${subnets} subnets · no route out`, new Vector3(-1300, 160, -2050), 1, { kicker: `${atolls.length} atolls · every reef closed`, title: net.question, items: [netSrc, ...net.work.filter((w) => /sealed|quarantine/i.test(w.text))] });
  if (quarantine) { const q = atolls[atolls.length - 1]; lab("quarantine", new Vector3(q.x, 60, q.z), 1, { kicker: "The quarantine atoll", title: net.question, items: [netSrc] }, "w-red"); light(new Vector3(q.x, 6, q.z), RED, 10, 1, 0.9, 2); }
  const p15 = pcts(net.work);
  p15.forEach((p, i) => { const t = tally(p, 1, new Vector3(-2600 + i * 60, 4, -1150 - i * 40), new Vector3(30, 0, -5)); tallyLabel(p, t, new Vector3(-2450 + i * 60, 40, -1180 - i * 40), 1); });

  // ================================================================ ACT III · Land (workload)
  const wl = L[2];
  const ms = findIn(wl.work, /(\d+)\+?\s+microservices/i), team = findIn(wl.work, /(\w+)-engineer/i);
  const gate = wl.scene.match(/(\w+) actions? allowed, (\w+) denied/i);
  const turbines = sample(ms ? ms.n : 0, (h, x, z) => h > 150 && h < 520 && z > ISLAND.z - 900, 120);
  turbines.sort((a, b) => a.x - b.x);
  const towerGeo = merge([new CylinderGeometry(1.6, 3.2, 92, 8).translate(0, 46, 0), new BoxGeometry(4, 4, 9).translate(0, 92, -1)]);
  const blade = (a) => new BoxGeometry(2.2, 46, 0.8).translate(0, 23, 0).rotateZ(a);
  const bladeGeo = merge([blade(0), blade(2.094), blade(4.189), new ConeGeometry(2.2, 4, 8).rotateX(Math.PI / 2)]);
  const towers = new InstancedMesh(towerGeo, litMat([0.62, 0.62, 0.6]), Math.max(1, turbines.length));
  const blades = new InstancedMesh(bladeGeo, litMat([0.66, 0.66, 0.64]), Math.max(1, turbines.length));
  blades.instanceMatrix.setUsage(DynamicDrawUsage); towers.instanceMatrix.setUsage(DynamicDrawUsage);
  towers.count = blades.count = turbines.length; towers.frustumCulled = blades.frustumCulled = false; scene.add(towers, blades);
  const turbineCenter = turbines.reduce((a, v) => a.add(v), new Vector3()).multiplyScalar(1 / Math.max(1, turbines.length));
  if (ms) lab(`${ms.m[1]}+ microservices`, turbineCenter.clone().setY(turbineCenter.y + 260), 2, { kicker: `${turbines.length} wind turbines · one for each microservice`, items: [ms.w] });
  const fires = team ? sample(team.n, (h) => h > 200, 300, 12000) : [];
  fires.forEach((f, i) => light(f.clone().setY(f.y + 14), WARM, 46, 2, 0.4 + 0.08 * i, 1));
  if (team && fires.length) lab(`${team.m[1]} engineers`, fires[0].clone().setY(fires[0].y + 120), 2, { kicker: `${fires.length} watch fires · one for each engineer`, items: [team.w] });
  const harbour = shoreAlong(1150, -2200, -3600);
  if (gate) {
    const ok = num(gate[1]), no = num(gate[2]), n = ok + no;
    for (let i = 0; i < n; i++) { const a = -0.9 + 1.8 * i / (n - 1); light(new Vector3(harbour.x + Math.sin(a) * 220, 6, harbour.z + 150 + Math.cos(a) * 60), i === Math.floor(n / 2) ? GOLD : RED, 12, 2, 0.5 + 0.4 * i / n); }
    lab(`${gate[1]} allowed · ${gate[2]} denied`, new Vector3(harbour.x, 70, harbour.z + 200), 2, { kicker: `${n} harbour lights · ${ok} gold, ${no} red`, title: wl.question, items: [{ text: wl.scene, src: wl.scene_src }] });
  }
  pcts(wl.work).forEach((p, i) => { const t = tally(p, 2, new Vector3(harbour.x - 620, 4, harbour.z + 260 + i * 70), new Vector3(30, 0, 0)); tallyLabel(p, t, new Vector3(harbour.x - 470, 36, harbour.z + 260 + i * 70), 2); });

  // ================================================================ ACT IV · Lights above (data)
  const dt = L[3], dev = findIn(dt.work, /(\d+)\+?\s+devices/i);
  // the lit windows gather into villages on the lower slopes facing the sea
  const villages = sample(7, (h, x, z) => h > 14 && h < 110 && z > ISLAND.z + 200, 380, 20000);
  const windows = [];
  for (let t = 0; dev && windows.length < dev.n && t < 60000; t++) {
    const v = villages[t % villages.length], a = R() * Math.PI * 2, r = Math.sqrt(R()) * 190, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r * 0.7, h = heightAt(x, z);
    if (h > 6 && h < 240 && windows.every((q) => Math.abs(q.x - x) > 7 || Math.abs(q.z - z) > 7)) windows.push(new Vector3(x, h, z));
  }
  windows.forEach((w, i) => light(w.clone().setY(w.y + 3 + R() * 7), R() < 0.15 ? [2.4, 1.9, 1.2] : WARM, 7, 3, R() * 0.9));
  if (dev) lab(`${dev.m[1]}+ devices`, new Vector3(ISLAND.x - 100, 330, ISLAND.z + 500), 3, { kicker: `${windows.length} lit windows · one for each device`, items: [dev.w] });
  const keepAt = sample(1, (h) => h > 260, 0, 8000, [ISLAND.x - 200, ISLAND.x + 700, ISLAND.z - 200, ISLAND.z + 500])[0] || onLand(ISLAND.x, ISLAND.z);
  const keep = new Mesh(merge([new CylinderGeometry(16, 20, 60, 10).translate(0, 30, 0), new ConeGeometry(20, 22, 10).translate(0, 71, 0)]), litMat([0.34, 0.31, 0.28]));
  keep.position.copy(keepAt); keep.frustumCulled = false; scene.add(keep);
  light(keepAt.clone().setY(keepAt.y + 44), GOLD, 14, 3, 0.95, 2);
  const paths = num((dt.scene.match(/(\w+) network path/i) || [, 1])[1]);
  for (let p = 0; p < paths; p++) for (let i = 0; i <= 24; i++) {
    const t = i / 24, x = harbour.x + (keepAt.x - harbour.x) * t + Math.sin(t * 9) * 60 * (1 - t), z = harbour.z + (keepAt.z - harbour.z) * t;
    light(onLand(x, z, 4), GOLD, 7, 3, 0.5 + 0.45 * t);
  }
  lab("one secret · one path", keepAt.clone().setY(keepAt.y + 150), 3, { kicker: "One keep, one lit window, one path to it", title: dt.question, items: [{ text: dt.scene, src: dt.scene_src }] });
  pcts(dt.work).forEach((p, i) => { const t = tally(p, 3, new Vector3(harbour.x + 300, 4, harbour.z + 320 + i * 70), new Vector3(30, 0, 0)); tallyLabel(p, t, new Vector3(harbour.x + 450, 36, harbour.z + 320 + i * 70), 3); });

  // ================================================================ ACT V · Moving things (detection)
  const dn = L[4], scen = findIn(dn.work, /(\w+)\s+adversary-emulation/i);
  let tip = null; for (let x = ISLAND.x - 2300; x < ISLAND.x; x += 10) { const h = heightAt(x, ISLAND.z + 150); if (h > 34) { tip = new Vector3(x + 40, heightAt(x + 40, ISLAND.z + 150), ISLAND.z + 150); break; } }
  tip = tip || onLand(ISLAND.x - 1500, ISLAND.z);
  const lighthouse = new Mesh(merge([new CylinderGeometry(5, 8, 46, 12).translate(0, 23, 0), new CylinderGeometry(6.5, 6.5, 8, 12).translate(0, 50, 0), new ConeGeometry(7.5, 7, 12).translate(0, 57.5, 0)]), litMat([0.78, 0.76, 0.72]));
  lighthouse.position.copy(tip); lighthouse.scale.setScalar(2); lighthouse.frustumCulled = false; scene.add(lighthouse);
  const lamp = tip.clone().setY(tip.y + 100);
  light(lamp, [3, 2.7, 2.1], 26, 4, 0.1, 2);
  const beamMat = () => new ShaderMaterial({
    uniforms: { ...common, uA: { value: lamp }, uB: { value: new Vector3() }, uI: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `uniform vec3 uA, uB, uCam; varying vec2 vUv; void main(){ float s = position.y + 0.5; vec3 c = mix(uA, uB, s); vec3 ax = normalize(uB - uA);
      vec3 side = normalize(cross(ax, uCam - c)); vec3 w = c + side * position.x * mix(10.0, 420.0, s); vUv = vec2(position.x + 0.5, s); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float uI; varying vec2 vUv; void main(){ float e = pow(1.0 - abs(vUv.x * 2.0 - 1.0), 2.0); float f = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.03, vUv.y);
      gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * e * f * uI * 1.1, 1.0); }`,
  });
  const beams = [0, 1].map(() => { const m = new Mesh(new PlaneGeometry(1, 1, 1, 16), beamMat()); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; });
  const boatGeo = merge([new BoxGeometry(7, 3, 26).translate(0, 1.5, 0), new BufferGeometry().setAttribute("position", new Float32BufferAttribute([0, 3, -8, 0, 30, -3, 0, 3, 7], 3)).setAttribute("normal", new Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3))]);
  const nBoats = scen ? scen.n : 0;
  const boats = new InstancedMesh(boatGeo, litMat([0.7, 0.66, 0.6]), Math.max(1, nBoats)); boats.count = nBoats; boats.instanceMatrix.setUsage(DynamicDrawUsage); boats.frustumCulled = false; scene.add(boats);
  boats.material.side = 2;
  const boatPath = Array.from({ length: nBoats }, (_, i) => ({ r: 700 + i * 120, a0: i * 0.79, w: 0.018 + 0.006 * (i % 3), cx: tip.x - 300, cz: tip.z + 1300 }));
  const boatLights = new BufferGeometry();
  boatLights.setAttribute("position", new Float32BufferAttribute(new Float32Array(Math.max(1, nBoats) * 3), 3).setUsage(DynamicDrawUsage));
  boatLights.setAttribute("color", new Float32BufferAttribute(new Float32Array(Math.max(1, nBoats) * 3), 3).setUsage(DynamicDrawUsage));
  if (scen) lab(`${scen.m[1]} scenarios`, new Vector3(tip.x - 300, 120, tip.z + 1300), 4, { kicker: `${nBoats} boats · one for each adversary-emulation scenario`, items: [scen.w] });
  lab("every attempt seen", lamp.clone().setY(lamp.y + 110), 4, { kicker: "The lighthouse", title: dn.question, items: [{ text: dn.scene, src: dn.scene_src }] });
  pcts(dn.work).forEach((p, i) => { const t = tally(p, 4, new Vector3(tip.x - 900, 4, tip.z + 600 + i * 70), new Vector3(30, 0, 0)); tallyLabel(p, t, new Vector3(tip.x - 750, 36, tip.z + 600 + i * 70), 4); });

  // ================================================================ ACT VI · The keeper's record (evidence)
  const ev = L[5], ctl = findIn(ev.work, /(\d+)\s+NIST/i), avail = findIn(ev.work, /(\d+(?:\.\d+)?)%\s+data availability/i);
  const stones = [];
  for (let i = 0, x = tip.x + 120; stones.length < (ctl ? ctl.n : 0) && x < tip.x + 2600; x += 6) {
    const s = shoreAlong(x, ISLAND.z + 1300, ISLAND.z - 600); const p = onLand(s.x, s.z - 34);
    if (p.y > 4 && p.y < 60 && (!stones.length || Math.hypot(p.x - stones[stones.length - 1].x, p.z - stones[stones.length - 1].z) > 26)) stones.push(p);
  }
  const stoneMesh = new InstancedMesh(new BoxGeometry(7, 16, 2.4).translate(0, 7, 0), litMat([0.30, 0.29, 0.27]), Math.max(1, stones.length));
  stoneMesh.count = stones.length; stoneMesh.frustumCulled = false; scene.add(stoneMesh);
  stones.forEach((s, i) => { o3.position.copy(s); o3.rotation.set(0, 0.15 * Math.sin(i), 0); o3.scale.setScalar(1); o3.updateMatrix(); stoneMesh.setMatrixAt(i, o3.matrix); light(s.clone().setY(s.y + 9).add(new Vector3(0, 0, 1.6)), GOLD, 7, 5, i / stones.length * 0.9); });
  const stoneMid = stones[Math.floor(stones.length / 2)] || tip;
  if (ctl) lab(`${ctl.m[1]} controls`, stoneMid.clone().setY(stoneMid.y + 90), 5, { kicker: `${stones.length} standing stones · one seal for each control`, items: [ctl.w] });
  if (avail) {
    const total = 1000, dark = Math.round((100 - avail.n) / 100 * total), from = stones[0] || tip;
    for (let i = 0; i < total; i++) { const t = i / total, a = t * 5.2; light(new Vector3(from.x - 200 - t * 1500 + Math.sin(a) * 160, 3, from.z + 380 + t * 260 + Math.cos(a * 1.3) * 90), i === Math.floor(total * 0.61) && dark ? COLD : GOLD, 3.2, 5, 0.2 + 0.7 * t); }
    lab(`${avail.m[1]}% · ${total - dark} of ${total.toLocaleString("en")}`, new Vector3(from.x - 900, 60, from.z + 560), 5, { kicker: `${total.toLocaleString("en")} lights on the water · ${dark} dark`, items: [avail.w] });
  }
  const lead = profile.leadership.filter((x) => /%/.test(x.text)).map((x) => ({ text: x.text, src: x.src }));
  pcts([...ev.work, ...lead], [avail ? avail.n : -1]).forEach((p, i) => {
    const at = (stones[0] || tip).clone(); const t = tally(p, 5, new Vector3(at.x - 180 + i * 0, 4, at.z + 120 + i * 60), new Vector3(30, 0, 0)); tallyLabel(p, t, new Vector3(at.x - 30, 34, at.z + 120 + i * 60), 5);
  });

  // ---------------- the point lights, built once
  const pg = new BufferGeometry();
  pg.setAttribute("position", new Float32BufferAttribute(P.pos, 3)); pg.setAttribute("color", new Float32BufferAttribute(P.col, 3));
  pg.setAttribute("size", new Float32BufferAttribute(P.size, 1)); pg.setAttribute("act", new Float32BufferAttribute(P.act, 1));
  pg.setAttribute("order", new Float32BufferAttribute(P.order, 1)); pg.setAttribute("kind", new Float32BufferAttribute(P.kind, 1));
  const pointU = { uProg: { value: [0, 0, 0, 0, 0, 0] }, uTime: common.uTime, uScale: { value: 500 }, uRatio: { value: 1 }, uDay: { value: 1 } };
  const pointMat = (dyn) => new ShaderMaterial({
    uniforms: pointU, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute vec3 color; ${dyn ? "" : "attribute float size, act, order, kind;"} uniform float uProg[6]; uniform float uTime, uScale, uRatio, uDay;
      varying vec3 vC; varying float vA;
      void main(){ ${dyn ? "float size = 30.0, act = 4.0, order = 0.0, kind = 0.0;" : ""}
        float p = uProg[int(act + 0.5)], vis = smoothstep(order * 0.75, order * 0.75 + 0.25, p);
        float fl = kind > 0.5 && kind < 1.5 ? 0.7 + 0.3 * sin(uTime * 9.0 + order * 50.0) * sin(uTime * 5.3 + order * 17.0) : kind > 1.5 ? 0.8 + 0.2 * sin(uTime * 1.6 + order * 9.0) : 1.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vA = vis * fl * mix(1.0, 0.55, uDay); vC = color;
        gl_PointSize = vis > 0.001 ? max(size * uScale / -mv.z, 2.2 * uRatio) : 0.0;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float g = exp(-r * r * 6.0) * 0.9 + exp(-r * 10.0) * 0.9;
      vec3 c = vC * g * vA; gl_FragColor = vec4(c / (1.0 + c), 1.0); }`,
  });
  const points = new Points(pg, pointMat(false)); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  const movers = new Points(boatLights, pointMat(true)); movers.frustumCulled = false; movers.renderOrder = 4; scene.add(movers);

  // ---------------- each act's place, and where the camera stands to watch it
  const look = (from, to) => ({ from, to });
  const sites = [
    null,
    { view: look(new Vector3(-380, 240, 520), new Vector3(-1400, 0, -2600)), target: new Vector3(atolls[0]?.x || 0, 5, atolls[0]?.z || -1500), stop: (atolls[0]?.r || 200) + 40, water: true },
    { view: look(new Vector3(-200, 150, -300), turbineCenter.clone().setY(turbineCenter.y * 0.6)), target: turbineCenter.clone().setY(turbineCenter.y + 60), stop: 260 },
    { view: look(new Vector3(500, 120, -1150), new Vector3(ISLAND.x - 100, 120, ISLAND.z + 300)), target: keepAt.clone().setY(keepAt.y + 40), stop: 120 },
    { view: look(new Vector3(tip.x - 1900, 110, tip.z + 2300), new Vector3(tip.x - 250, 40, tip.z + 900)), target: lamp.clone(), stop: 140 },
    { view: look(new Vector3(stoneMid.x - 520, 70, stoneMid.z + 620), stoneMid.clone().setY(stoneMid.y + 4)), target: stoneMid.clone().setY(stoneMid.y + 12), stop: 60 },
  ];

  // ---------------- per frame
  const tmp = new Object3D();
  function update(T, prog, beamOn) {
    pointU.uProg.value = prog;
    cloudMat.uniforms.uOn.value = prog[1];
    terrainMat.uniforms.uRise.value = prog[2] > 0 ? 0.04 + 0.96 * Math.pow(prog[2], 0.7) : 0;
    // turbines rise with the land, then turn
    const grow = prog[2];
    turbines.forEach((p, i) => {
      const g = Math.min(1, Math.max(0, (grow - 0.35 - 0.5 * i / turbines.length) / 0.15));
      tmp.position.copy(p).setY(p.y - 160 * (1 - terrainMat.uniforms.uRise.value)); tmp.rotation.set(0, -0.35, 0); tmp.scale.set(1, Math.max(0.001, g), 1); tmp.updateMatrix(); towers.setMatrixAt(i, tmp.matrix);
      tmp.position.y += 92 * g; tmp.translateZ(5); tmp.rotation.set(0, -0.35, T * 1.1 + i * 0.7); tmp.scale.setScalar(Math.max(0.001, g)); tmp.updateMatrix(); blades.setMatrixAt(i, tmp.matrix);
    });
    towers.instanceMatrix.needsUpdate = blades.instanceMatrix.needsUpdate = true;
    keep.position.y = keepAt.y - 160 * (1 - terrainMat.uniforms.uRise.value) - 90 * (1 - Math.min(1, prog[3] * 2));
    lighthouse.position.y = tip.y - 160 * (1 - terrainMat.uniforms.uRise.value) - 70 * (1 - Math.min(1, prog[4] * 2));
    stoneMesh.visible = prog[5] > 0.02; stoneMesh.position.y = -20 * (1 - Math.min(1, prog[5] * 1.5));
    // the lighthouse turns; boats sail; a boat the beam passes over is seen
    const ang = T * 0.55, on = prog[4] * beamOn;
    beams.forEach((b, k) => { const a = ang + k * Math.PI; b.material.uniforms.uB.value.set(lamp.x + Math.cos(a) * 2800, 4, lamp.z + Math.sin(a) * 2800); b.material.uniforms.uI.value = on; });
    const bp = boatLights.attributes.position, bc = boatLights.attributes.color;
    boatPath.forEach((b, i) => {
      const a = b.a0 + T * b.w, x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r * 0.55;
      tmp.position.set(x, -60 * (1 - Math.min(1, prog[4] * 1.6 - i * 0.08)), z); tmp.rotation.set(0, -a, 0); tmp.scale.setScalar(2.2); tmp.updateMatrix(); boats.setMatrixAt(i, tmp.matrix);
      let d = Math.atan2(z - lamp.z, x - lamp.x) - ang; d = Math.atan2(Math.sin(d), Math.cos(d)); d = Math.min(Math.abs(d), Math.PI - Math.abs(d));
      const seen = Math.exp(-d * d / 0.012) * on;
      bp.setXYZ(i, x, 70, z); bc.setXYZ(i, 2.4 + seen * 1.2, 0.25 + seen * 2.4, 0.15 + seen * 2.2);
    });
    boats.instanceMatrix.needsUpdate = true; bp.needsUpdate = bc.needsUpdate = true;
  }
  const setScale = (s, ratio, day) => { pointU.uScale.value = s; pointU.uRatio.value = ratio; pointU.uDay.value = day; };
  // what the world counts, so a check can hold it to the figures
  const counts = { shafts: null, clouds: nClouds, atolls: atolls.length, turbines: turbines.length, fires: fires.length, windows: windows.length,
    boats: nBoats, stones: stones.length, availability: avail ? 1000 : 0 };
  return { update, setScale, labels, sites, atolls, harbour, keepAt, lamp, stones, tip, counts };
}
