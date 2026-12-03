// A world coming into being. Darkness, then first light, then six acts — one per layer of profile.json.
// Every figure is drawn from profile.json at load time, so if a figure changes, the world changes.
// Uses three.js 0.187.0 (MIT), kept unmodified in vendor/three-0.187.0 and loaded as an ES module.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, PlaneGeometry, SphereGeometry, ShaderMaterial, DataTexture,
  RGBAFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, Vector3, Vector4, Color, BackSide,
  AdditiveBlending, Points, BufferGeometry, Float32BufferAttribute, LinearSRGBColorSpace,
} from "../vendor/three-0.187.0/three.module.js";

const root = document.documentElement;
const Q = new URLSearchParams(location.search);
const CAPTURE = Q.has("capture");                     // screenshots and recordings step the clock by hand
const base = document.querySelector('link[rel="stylesheet"][href$="styles.css"]').getAttribute("href").replace("styles.css", "");
const $ = (id) => document.getElementById(id);
const view = $("view"), stage = $("world");
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- colour moods (linear RGB)
const MOODS = {
  gold: {   // dawn gold: amber sun over an ink-teal sea
    zen: [0.010, 0.030, 0.095], hor: [0.80, 0.36, 0.14], horCool: [0.085, 0.105, 0.19], sun: [2.4, 1.32, 0.52], night: [0.0025, 0.003, 0.006],
    deep: [0.003, 0.016, 0.028], cloudLit: [0.62, 0.26, 0.11], cloudDark: [0.040, 0.046, 0.072], lantern: [3.2, 2.0, 0.8],
  },
  pearl: {  // pearl: a cool silver dawn, rose at the horizon, white-gold sun
    zen: [0.035, 0.065, 0.150], hor: [0.72, 0.46, 0.48], horCool: [0.19, 0.21, 0.31], sun: [2.2, 1.85, 1.45], night: [0.003, 0.0035, 0.007],
    deep: [0.008, 0.026, 0.046], cloudLit: [0.62, 0.42, 0.46], cloudDark: [0.085, 0.092, 0.125], lantern: [3.0, 2.4, 1.5],
  },
};
const mood = MOODS[Q.get("mood")] || MOODS.gold;
const C = (k) => new Color(...mood[k]);

// ---------------------------------------------------------------- decide: world or document
function canRun() {
  if (Q.has("doc") || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
function showDocument(note) {
  root.classList.remove("in-world", "world-pending");
  stage.hidden = true;
  view.textContent = "Enter the world";
  view.hidden = !!note;            // a device that cannot draw the world is not offered it again
  if (note) { const n = $("world-note"); n.textContent = note; n.hidden = false; }
  running = false;
}
function showWorld() {
  root.classList.add("in-world"); root.classList.remove("world-pending");
  stage.hidden = false; view.textContent = "Read as a document"; view.hidden = false;
  if (!running) { running = true; last = performance.now(); if (!CAPTURE) requestAnimationFrame(tick); }
}
let running = false, last = 0, loopFn = null;
const tick = (now) => loopFn?.(now);

// ---------------------------------------------------------------- noise texture (tileable, generated once)
function noiseTexture(n = 256) {
  const data = new Uint8Array(n * n * 4);
  const lattice = (cells, seed) => { const g = new Float32Array(cells * cells); let s = seed;
    for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; } return g; };
  const octave = (g, cells, x, y) => {
    const fx = x / n * cells, fy = y / n * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const at = (i, j) => g[((j % cells) * cells) + (i % cells)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
  };
  const fbm = (base, seed, oct) => { const gs = []; for (let o = 0; o < oct; o++) gs.push(lattice(base << o, seed + o * 101));
    return (x, y) => { let v = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { v += a * octave(gs[o], base << o, x, y); t += a; a *= 0.5; } return v / t; }; };
  const r = fbm(4, 7, 6), g = fbm(16, 31, 4), b = fbm(64, 97, 2);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4; data[i] = r(x, y) * 255; data[i + 1] = g(x, y) * 255; data[i + 2] = b(x, y) * 255; data[i + 3] = 255;
  }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- shared GLSL: the sky, the tone curve
const SKY = /* glsl */`
uniform vec3 uSun, uZen, uHor, uHorCool, uSunCol, uNight;
uniform float uLight, uBand, uSunUp;
float towardSun(vec3 d) { return 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)); }
vec3 sky(vec3 d) {
  float e = d.y, s = max(dot(d, uSun), 0.0), az = towardSun(d);
  vec3 hor = mix(uHorCool, uHor, pow(az, 10.0));
  vec3 c = mix(hor, uZen, pow(clamp(e, 0.0, 1.0), 0.28));
  c = mix(c, hor * 0.3, smoothstep(0.0, -0.2, e));
  c *= uLight;
  c += uSunCol * (pow(s, 14.0) * 0.18 + pow(s, 120.0) * 0.7 + pow(s, 900.0) * 2.5) * uSunUp;
  float band = exp(-abs(e - 0.004) * 70.0);
  c += uSunCol * band * uBand * (0.03 + 0.97 * pow(az, 14.0));
  return c + uNight;
}
vec3 horizonFog(vec3 d) { return sky(normalize(vec3(d.x, 0.012, d.z))); }
vec3 tone(vec3 c) { c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

const LIGHTS = 4, SHAFTS = 8;

// ---------------------------------------------------------------- build the scene
async function build(profile) {
  const lay = profile.layers[0];
  const years = profile.subject.stats.find((s) => /year/i.test(s.label));
  const nShafts = Math.min(SHAFTS, parseInt(years.figure, 10));      // 5+ years = five shafts of light
  const moves = profile.lab_run.stages.flatMap((s) => s.moves).filter((m) => m.layer === lay.id);

  const canvas = $("world-canvas");
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, powerPreference: "high-performance", preserveDrawingBuffer: CAPTURE });
  renderer.outputColorSpace = LinearSRGBColorSpace;   // the shaders tone-map and encode themselves
  let ratio = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 1, 60000);
  const noise = noiseTexture();

  const common = {
    uSun: { value: new Vector3() }, uZen: { value: C("zen") }, uHor: { value: C("hor") }, uHorCool: { value: C("horCool") }, uSunCol: { value: C("sun") },
    uNight: { value: C("night") }, uLight: { value: 0 }, uBand: { value: 0 }, uSunUp: { value: 0 },
    uTime: { value: 0 }, uCam: { value: new Vector3() }, uNoise: { value: noise },
  };

  // sky dome
  const sky = new Mesh(new SphereGeometry(30000, 48, 24), new ShaderMaterial({
    uniforms: { ...common, uStars: { value: 0 } }, side: BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: SKY + `varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec3 c = sky(d);
        float s = dot(d, uSun);
        float disk = smoothstep(0.99935, 0.99962, s) * step(0.0, d.y);
        c += uSunCol * 9.0 * disk * uSunUp;
        gl_FragColor = vec4(tone(c), 1.0); }`,
  }));
  sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);

  // stars, only in the first darkness
  const sp = []; let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) {
    const a = rnd() * Math.PI * 2, e = Math.asin(0.03 + rnd() * 0.97);
    sp.push(Math.cos(a) * Math.cos(e) * 25000, Math.sin(e) * 25000, Math.sin(a) * Math.cos(e) * 25000, rnd());
  }
  const sg = new BufferGeometry();
  sg.setAttribute("position", new Float32BufferAttribute(sp.filter((_, i) => i % 4 !== 3), 3));
  sg.setAttribute("b", new Float32BufferAttribute(sp.filter((_, i) => i % 4 === 3), 1));
  const stars = new Points(sg, new ShaderMaterial({
    uniforms: { uStars: { value: 0 }, uRatio: { value: ratio } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute float b; varying float vB; uniform float uRatio; void main(){ vB = b; gl_PointSize = (0.8 + b * 1.6) * uRatio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying float vB; uniform float uStars; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.75,0.8,1.0) * (0.25 + vB * 0.75) * uStars * smoothstep(0.5, 0.1, r), 1.0); }`,
  }));
  stars.renderOrder = -1; stars.frustumCulled = false; scene.add(stars);

  // the five shafts of light: where they leave the cloud and where they meet the sea
  const shaftData = [];
  for (let i = 0; i < SHAFTS; i++) {
    const k = nShafts > 1 ? i / (nShafts - 1) - 0.5 : 0;
    const top = new Vector3(k * 3400 + Math.sin(i * 2.3) * 240, 900, -3300 - Math.cos(i * 1.7) * 700);
    const bot = new Vector3(top.x * 0.78, 0, top.z * 0.62);
    shaftData.push({ top, bot, open: 0, wt: 230 + 90 * Math.sin(i * 3.1), wb: 520 + 140 * Math.cos(i * 1.3) });
  }
  const shaftU = { value: Array.from({ length: SHAFTS }, () => new Vector4()) };   // xz top, radius, open
  const poolU = { value: Array.from({ length: SHAFTS }, () => new Vector4()) };    // xz bottom, radius, open

  // lights that touch the water: the lantern, the decoy, the intruder, a refusal flash
  const lightPos = { value: Array.from({ length: LIGHTS }, () => new Vector3()) };
  const lightCol = { value: Array.from({ length: LIGHTS }, () => new Vector3()) };

  // the sea
  const ocean = new Mesh(new PlaneGeometry(80000, 80000), new ShaderMaterial({
    uniforms: { ...common, uShafts: poolU, uLP: lightPos, uLC: lightCol, uDeep: { value: C("deep") }, uRipple: { value: new Vector4() } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY + `
      varying vec3 vW; uniform float uTime; uniform vec3 uCam, uDeep; uniform sampler2D uNoise;
      uniform vec4 uShafts[${SHAFTS}], uRipple; uniform vec3 uLP[${LIGHTS}], uLC[${LIGHTS}];
      vec2 wave(vec2 x, float dist) {
        vec2 g = vec2(0.0);
        const int N = 6;
        float L[6] = float[6](74.0, 39.0, 21.0, 11.0, 6.0, 3.1);
        float A[6] = float[6](0.10, 0.085, 0.075, 0.065, 0.055, 0.045);
        float ang[6] = float[6](0.2, -0.45, 0.9, -1.2, 0.55, 2.1);
        for (int i = 0; i < N; i++) {
          vec2 d = vec2(sin(ang[i]), -cos(ang[i]));
          float k = 6.2831 / L[i], w = sqrt(9.8 * k);
          float fade = exp(-dist / (L[i] * 55.0));
          g += d * A[i] * cos(dot(d, x) * k - w * uTime + float(i) * 1.7) * fade;
        }
        float fd = exp(-dist / 260.0);
        vec2 q = x / 38.0 + vec2(uTime * 0.018, -uTime * 0.011);
        float h0 = texture2D(uNoise, q).g, hx = texture2D(uNoise, q + vec2(0.004, 0.0)).g, hz = texture2D(uNoise, q + vec2(0.0, 0.004)).g;
        g += vec2(hx - h0, hz - h0) * 5.0 * fd;
        return g;
      }
      void main(){
        vec3 toCam = uCam - vW; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 g = wave(vW.xz, dist);
        // the boundary answering: a ring of light that runs out across the water from the one secret
        vec2 rq = vW.xz - uRipple.xy; float rd = length(rq) + 1e-3, rx = rd - uRipple.z;
        float rp = exp(-rx * rx / 420.0) * uRipple.w;
        g += rq / rd * rp * 0.5 * sin(rx * 0.45);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.002;
        vec3 water = uDeep * (0.15 + 0.85 * uLight) + uSunCol * 0.012 * uSunUp * max(dot(n, uSun), 0.0);
        vec3 col = mix(water, sky(r), fres);
        float rs = max(dot(r, uSun), 0.0);
        col += uSunCol * (pow(rs, 900.0) * 14.0 + pow(rs, 90.0) * 0.55) * uSunUp;
        for (int i = 0; i < ${SHAFTS}; i++) {
          vec4 p = uShafts[i]; if (p.w <= 0.0) continue;
          vec2 dd = vW.xz - p.xy; float pool = exp(-dot(dd, dd) / (p.z * p.z));
          col += uSunCol * pool * p.w * (0.05 + 0.65 * pow(max(dot(r, normalize(vec3(-dd.x * 0.002, 1.0, -dd.y * 0.002))), 0.0), 40.0) + 0.5 * fres);
        }
        for (int i = 0; i < ${LIGHTS}; i++) {
          vec3 lc = uLC[i]; if (dot(lc, lc) <= 0.0) continue;
          vec3 L = uLP[i] - vW; float ld = length(L);
          float sp = pow(max(dot(r, L / ld), 0.0), 220.0);
          col += lc * (sp * 3.0 + 5.0 / (1.0 + ld * ld * 0.004));
        }
        col += uLC[0] * rp * (0.6 + 2.4 * fres);
        col = mix(col, horizonFog(-v), 1.0 - exp(-dist / 11000.0));
        gl_FragColor = vec4(tone(col), 1.0);
      }`,
  }));
  ocean.rotation.x = -Math.PI / 2; ocean.frustumCulled = false; scene.add(ocean);

  // the cloud ceiling, with a gap above every shaft
  const clouds = new Mesh(new PlaneGeometry(90000, 90000), new ShaderMaterial({
    uniforms: { ...common, uShafts: shaftU, uLit: { value: C("cloudLit") }, uDark: { value: C("cloudDark") } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY + `
      varying vec3 vW; uniform float uTime; uniform vec3 uCam, uLit, uDark; uniform sampler2D uNoise; uniform vec4 uShafts[${SHAFTS}];
      void main(){
        vec2 q = vW.xz; vec2 wind = vec2(uTime * 0.0009, uTime * 0.0004);
        float n = texture2D(uNoise, q / 16000.0 + wind).r * 0.62 + texture2D(uNoise, q / 5200.0 + wind * 1.6).g * 0.28 + texture2D(uNoise, q / 1500.0 - wind * 2.0).b * 0.10;
        float hole = 0.0;
        for (int i = 0; i < ${SHAFTS}; i++) { vec4 s = uShafts[i]; vec2 d = q - s.xy; hole = max(hole, s.w * exp(-dot(d, d) / (s.z * s.z))); }
        n -= hole * 0.42;
        float cov = smoothstep(0.44, 0.64, n), thick = smoothstep(0.48, 0.86, n);
        vec3 d = normalize(vW - uCam); float s = max(dot(d, uSun), 0.0), az = towardSun(d);
        vec3 col = (uDark * (1.25 - 0.85 * thick) + uLit * pow(s, 10.0) * (1.0 - thick * 0.8)) * uLight;
        col += uSunCol * (pow(s, 28.0) * 1.1 * (1.0 - thick) + hole * 0.10) * uSunUp;
        float dist = length(vW.xz - uCam.xz);
        col = mix(col, horizonFog(d), smoothstep(2500.0, 26000.0, dist));
        float a = cov * (1.0 - smoothstep(14000.0, 34000.0, dist));
        gl_FragColor = vec4(tone(col), a);
      }`,
  }));
  clouds.rotation.x = Math.PI / 2; clouds.position.y = 900; clouds.frustumCulled = false; clouds.renderOrder = 1; scene.add(clouds);

  // shafts: soft beams billboarded around their own axis
  const shaftMeshes = shaftData.slice(0, nShafts).map((sd, i) => {
    const m = new Mesh(new PlaneGeometry(1, 1, 1, 12), new ShaderMaterial({
      uniforms: { ...common, uTop: { value: sd.top }, uBot: { value: sd.bot }, uW: { value: new Vector3(sd.wt, sd.wb, i * 0.37) }, uOpen: { value: 0 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `uniform vec3 uTop, uBot, uW, uCam; varying vec2 vUv; varying float vDist;
        void main(){ float s = position.y + 0.5; vec3 c = mix(uBot, uTop, s); vec3 ax = normalize(uTop - uBot);
          vec3 side = normalize(cross(ax, uCam - c)); vec3 w = c + side * position.x * mix(uW.y, uW.x, s);
          vUv = vec2(position.x + 0.5, s); vDist = length(uCam - w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform vec3 uSunCol, uW; uniform float uOpen, uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vDist;
        void main(){ float edge = pow(1.0 - abs(vUv.x * 2.0 - 1.0), 1.8);
          float along = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
          float streak = 0.55 + 0.45 * texture2D(uNoise, vec2(vUv.x * 0.9 + uW.z, vUv.y * 0.05 - uTime * 0.004)).b * 2.0;
          float breathe = 0.82 + 0.18 * sin(uTime * 0.35 + uW.z * 9.0);
          vec3 c = uSunCol * edge * along * streak * breathe * uOpen * 0.10 * exp(-vDist / 14000.0);
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m;
  });

  // glows: the lantern (the one secret), the decoy, the intruder, the refusal ring
  const glowMat = (col) => new ShaderMaterial({
    uniforms: { uCol: { value: new Color(...col) }, uSize: { value: 40 }, uI: { value: 0 } },
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `uniform float uSize; varying vec2 vP;
      void main(){ vP = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uI; varying vec2 vP;
      void main(){ float r = length(vP); float core = exp(-r * 22.0) * 2.4 + exp(-r * 6.0) * 0.40 + exp(-r * 2.6) * 0.08;
        vec3 c = uCol * core * uI; gl_FragColor = vec4(pow(c / (1.0 + c), vec3(1.0/2.2)) * smoothstep(1.0, 0.55, r), 1.0); }`,
  });
  const glow = (col, pos) => { const m = new Mesh(new PlaneGeometry(1, 1), glowMat(col)); m.position.copy(pos); m.renderOrder = 3; m.frustumCulled = false; scene.add(m); return m; };
  const LANTERN = new Vector3(-40, 4, -900), DECOY = new Vector3(190, 4, -840);
  const lantern = glow(mood.lantern, LANTERN), decoy = glow([0.25, 0.32, 0.42], DECOY);
  const intruder = glow([3.2, 0.25, 0.18], new Vector3());

  return { renderer, scene, camera, common, sky, stars, ocean, clouds, shaftData, shaftMeshes, shaftU, poolU, lightPos, lightCol,
    lantern, decoy, intruder, LANTERN, DECOY, nShafts, years, lay, moves, profile, mobile, get ratio() { return ratio; }, set ratio(v) { ratio = v; } };
}

// ---------------------------------------------------------------- labels and the panel
function source(id, sources) {
  const s = sources[id], el = document.createElement(s.kind === "repo" ? "a" : "span");
  el.className = "w-src"; el.textContent = "Source · " + s.label;
  if (s.kind === "repo") el.href = s.url;
  return el;
}
const panel = { el: null, opener: null };
function openPanel(fill, opener) {
  const p = $("world-panel"), body = $("world-panel-body");
  body.replaceChildren(); fill(body, (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; body.append(e); return e; });
  p.hidden = false; panel.opener = opener || document.activeElement; $("world-panel-close").focus();
}
function closePanel() { const p = $("world-panel"); if (p.hidden) return; p.hidden = true; panel.opener?.focus?.(); world.fly(world.HOME); }

// ---------------------------------------------------------------- the world
const world = {};
async function start() {
  const off = () => { showDocument(); view.hidden = true; };   // nothing to switch to
  if (!canRun()) return off();
  let profile;
  try { profile = await (await fetch(base + "profile.json")).json(); } catch { return off(); }
  let W;
  try { W = await build(profile); } catch (err) { console.warn(err); return off(); }
  Object.assign(world, W);
  const { renderer, scene, camera, common, lay, moves, years } = W;

  // camera: yaw/pitch around a position that glides
  const HOME = { pos: new Vector3(0, 9, 0), yaw: innerWidth < innerHeight ? 0.13 : 0, pitch: 0.045 };   // upright phones turn a little toward the sun
  world.HOME = HOME;
  const cam = { pos: HOME.pos.clone(), yaw: HOME.yaw, pitch: 0.045 };
  let goal = { ...HOME, pos: HOME.pos.clone() };
  world.fly = (g) => { goal = { pos: g.pos.clone(), yaw: g.yaw, pitch: g.pitch }; };
  const look = (from, at) => { const d = at.clone().sub(from); return { pos: from, yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };

  // ---- labels (short words in the world; the full statements are in the panel)
  const labels = [];
  const label = (text, pos, onOpen, cls = "") => {
    const b = document.createElement("button"); b.type = "button"; b.className = "w-label " + cls; b.append(Object.assign(document.createElement("span"), { textContent: text })); b.hidden = true;
    b.addEventListener("click", (e) => { e.stopPropagation(); onOpen(b); });
    $("world-labels").append(b); const L = { b, pos, on: 0 }; labels.push(L); return L;
  };
  const layerPanel = (focusRe) => (opener) => {
    world.fly(look(new Vector3(-150, 40, -560), W.LANTERN));
    openPanel((body, add) => {
      add("p", "I · Light · " + lay.title, "w-kicker");
      add("h2", lay.question, "w-q");
      add("p", lay.statement, "w-statement");
      const ol = add("ol", "", "w-work");
      const work = [...lay.work].sort((a, b) => (focusRe && focusRe.test(b.text)) - (focusRe && focusRe.test(a.text)));
      for (const w of work) { const li = document.createElement("li"); const p = document.createElement("p"); p.textContent = w.text; li.append(p, source(w.src, profile.sources)); ol.append(li); }
      const t = add("p", "", "w-tools"); t.textContent = lay.tools.join(" · ");
    }, opener);
  };
  const lLantern = label("one identity · one secret", W.LANTERN.clone().setY(95), layerPanel(/managed identity/));
  const lDecoy = label("decoy · 403", W.DECOY.clone().setY(22), layerPanel(/decoy/), "w-cold");
  const lYears = label(`${years.figure} years`, new Vector3(0, 980, -3500), (opener) => {
    world.fly(look(new Vector3(0, 40, -300), new Vector3(0, 420, -3000)));
    openPanel((body, add) => {
      add("p", `${W.nShafts} shafts of light · one for each year`, "w-kicker");
      add("h2", `${years.figure} ${years.label}`, "w-q");
      const ol = add("ol", "", "w-work");
      for (const t of profile.timeline) { const li = document.createElement("li"); const p = document.createElement("p"); p.textContent = `${t.from} — ${t.to} · ${t.title}`; li.append(p); ol.append(li); }
    }, opener);
  });
  const who = profile.subject, focus = Object.values(profile.focus).find((f) => location.pathname.replace(/\/$/, "").endsWith("/" + f.path) && f.path) || Object.values(profile.focus)[0];
  $("w-name").textContent = who.name; $("w-role").textContent = focus.role;
  $("w-act").textContent = "I · Light"; $("w-question").textContent = lay.question;
  $("w-ident").addEventListener("click", (e) => openPanel((body, add) => {
    add("p", focus.label, "w-kicker"); add("h2", who.name, "w-q"); add("p", focus.summary, "w-statement");
    const ul = add("ul", "", "w-stats"); for (const st of who.stats) { const li = document.createElement("li"); li.textContent = `${st.figure} ${st.label}`; ul.append(li); }
  }, e.currentTarget));

  // ---- the intruder: a red light that replays the recorded lab results for this layer, and nothing else
  const intr = { on: false, k: -1, t: 0, from: new Vector3(), to: new Vector3(), done: [] };
  const short = (m) => { const o = m.out[0]; const code = o.match(/\b(\d{3})\b/); return (code ? code[1] : o.split(" — ")[0]) + " · " + m.control; };
  $("w-intruder").addEventListener("click", () => {
    if (intr.on) return;
    for (const L of intr.done) { L.b.remove(); labels.splice(labels.indexOf(L), 1); }
    intr.done = []; intr.on = true; intr.k = -1; next();
    world.fly(look(new Vector3(-260, 70, -330), W.LANTERN.clone().setY(0)));
    $("w-intruder").disabled = true; $("w-result").textContent = "";
  });
  function next() {
    intr.k++; intr.t = 0;
    if (intr.k >= moves.length) {
      intr.on = false; $("w-intruder").disabled = false;
      const held = moves.filter((m) => m.verdict === "held").length;
      $("w-result").textContent = `${moves.length} attempts · ${held} refused · recorded ${profile.lab_run.date}`;
      return;
    }
    const a = -2.0 + 1.7 * (intr.k / Math.max(1, moves.length - 1));   // out of the dark sea, from the left round to the far side
    intr.from.set(W.LANTERN.x + Math.sin(a) * 760, 5, W.LANTERN.z - Math.cos(a) * 760);
    intr.to.set(W.LANTERN.x + Math.sin(a) * 150, 5, W.LANTERN.z - Math.cos(a) * 150);
  }
  function stepIntruder(dt) {
    if (!intr.on) { W.intruder.material.uniforms.uI.value = 0; W.lightCol.value[2].set(0, 0, 0); W.lightCol.value[3].set(0, 0, 0); W.ocean.material.uniforms.uRipple.value.w = 0; return; }
    intr.t += dt; const m = moves[intr.k], T = intr.t;
    const go = smooth(0, 2.2, T), back = smooth(2.6, 3.6, T);
    W.intruder.position.lerpVectors(intr.from, intr.to, go - back * 0.35); W.intruder.position.y = 5 - back * 12;
    W.intruder.material.uniforms.uSize.value = 46; W.intruder.material.uniforms.uI.value = (1 - back) * (0.8 + 0.2 * Math.sin(T * 30));
    W.lightCol.value[2].set(1.6, 0.1, 0.06).multiplyScalar(1 - back); W.lightPos.value[2].copy(W.intruder.position);
    const hit = smooth(2.15, 2.25, T) * (1 - smooth(2.25, 3.4, T));
    const rr = smooth(2.2, 3.8, T), on = T > 2.2 && T < 3.8 ? 1 - rr : 0;
    W.ocean.material.uniforms.uRipple.value.set(W.LANTERN.x, W.LANTERN.z, 150 + rr * 380, on * on);
    W.lightCol.value[3].copy(W.lightCol.value[0]).multiplyScalar(hit * 1.2); W.lightPos.value[3].copy(intr.to);
    if (T >= 2.2 && !m._shown) {
      m._shown = true;
      const L = label(short(m), intr.to.clone().setY(40), (opener) => openPanel((body, add) => {
        add("p", `Recorded ${profile.lab_run.date} · ${m.ref}`, "w-kicker"); add("h2", m.label, "w-q");
        add("pre", m.cmd, "w-cmd"); add("pre", m.out.join("\n"), "w-out");
        add("p", (m.verdict === "held" ? "Held · " : m.verdict === "finding" ? "Finding · " : "") + m.control, "w-verdict");
        add("p", m.why, "w-statement"); add("p", m.seen, "w-seen");
        const a = add("a", "Evidence folder", "w-src"); a.href = profile.lab_run.evidence;
      }, opener), m.verdict === "finding" ? "w-red" : "w-held");
      intr.done.push(L);
    }
    if (T > 3.8) { m._shown = false; next(); }
  }

  // ---- input: drag to look around, tap a place to fly in
  const canvas = renderer.domElement; let down = null;
  canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: goal.yaw, pitch: goal.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 6) down.moved = true;
    const k = camera.fov * D2R / innerHeight;
    goal.yaw = Math.max(-1.2, Math.min(1.2, down.yaw - dx * k)); goal.pitch = Math.max(-0.25, Math.min(0.7, down.pitch + dy * k));
  });
  canvas.addEventListener("pointerup", (e) => {
    const d = down; down = null; if (!d || d.moved || performance.now() - d.t > 450) return;
    // a tap: the nearest label within reach opens; otherwise glide toward the place on the sea
    let best = null, bd = 70;
    for (const L of labels) { if (L.b.hidden) continue; const r = L.b.getBoundingClientRect(); const dd = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (dd < bd) { bd = dd; best = L; } }
    if (best) return best.b.click();
    const dir = new Vector3((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    if (dir.y >= -0.002) return;
    const hit = camera.position.clone().add(dir.multiplyScalar(-camera.position.y / dir.y));
    const to = cam.pos.clone().lerp(hit, 0.45); to.y = Math.max(9, to.y); if (to.length() > 2600) to.setLength(2600);
    goal = { pos: to, yaw: goal.yaw, pitch: goal.pitch };
  });
  $("world-panel-close").addEventListener("click", closePanel);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  view.addEventListener("click", () => { if (root.classList.contains("in-world")) { showDocument(); view.focus(); } else { showWorld(); } });

  // ---- size
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(W.ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const hfov = w < h ? 78 : 70;                     // keep the horizon wide on a phone held upright
    camera.fov = Math.max(42, Math.min(80, 2 * Math.atan(Math.tan(hfov * D2R / 2) / camera.aspect) / D2R));
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize); resize();

  // ---- the clock. The opening: darkness, a line of light on the horizon, the sun, then the shafts.
  let T = 0, fpsAcc = 0, fpsN = 0, fpsT = 0;
  const v3 = new Vector3();
  world.fps = 0;
  function frame(dt) {
    T += dt; common.uTime.value = T + 40;
    const stars = smooth(0.2, 1.4, T) * (1 - smooth(3.2, 6.5, T)) * 0.75;
    common.uBand.value = smooth(1.0, 3.2, T) * (1 - 0.35 * smooth(6, 10, T));
    common.uLight.value = smooth(1.8, 8.5, T);
    common.uSunUp.value = smooth(2.2, 6.5, T);
    const el = lerp(-2.2, 1.7, smooth(2.0, 10, T)) * D2R;
    const az = 0.38;   // the sun stands a little right of the shafts
    common.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    W.stars.material.uniforms.uStars.value = stars;
    for (let i = 0; i < W.nShafts; i++) {
      const sd = W.shaftData[i], o = smooth(4.0 + i * 0.5, 5.8 + i * 0.5, T);
      sd.open = o; W.shaftMeshes[i].material.uniforms.uOpen.value = o;
      W.shaftU.value[i].set(sd.top.x, sd.top.z, 420, o); W.poolU.value[i].set(sd.bot.x, sd.bot.z, 380, o * 0.5);
    }
    // the one secret receives light; the decoy never does
    const lit = smooth(6.8, 8.4, T), pulse = 0.85 + 0.15 * Math.sin(T * 1.3);
    W.lantern.material.uniforms.uI.value = lit * pulse; W.lantern.material.uniforms.uSize.value = 30;
    W.lightPos.value[0].copy(W.LANTERN); W.lightCol.value[0].set(...mood.lantern).multiplyScalar(0.22 * lit * pulse);
    W.decoy.material.uniforms.uI.value = smooth(7.6, 9, T) * 0.32; W.decoy.material.uniforms.uSize.value = 26;
    W.lightPos.value[1].copy(W.DECOY); W.lightCol.value[1].set(0.02, 0.03, 0.05).multiplyScalar(smooth(7.6, 9, T));
    stepIntruder(dt);

    // camera glide; a slow breath of drift once the act is complete
    const k = 1 - Math.exp(-dt * 1.6);
    cam.pos.lerp(goal.pos, k); cam.yaw = lerp(cam.yaw, goal.yaw, k); cam.pitch = lerp(cam.pitch, goal.pitch, k);
    const drift = smooth(9, 14, T);
    camera.position.copy(cam.pos).add(v3.set(Math.sin(T * 0.05) * 6 * drift, Math.sin(T * 0.21) * 0.6, 0));
    const cp = Math.cos(cam.pitch);
    camera.lookAt(v3.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch + Math.sin(T * 0.13) * 0.004 * drift), -Math.cos(cam.yaw) * cp).add(camera.position));
    common.uCam.value.copy(camera.position);
    W.ocean.position.set(camera.position.x, 0, camera.position.z);
    W.sky.position.copy(camera.position); W.stars.position.copy(camera.position);
    renderer.render(scene, camera);

    // labels follow their places; HUD arrives once there is light
    const ui = smooth(7.5, 9.0, T);
    stage.style.setProperty("--ui", ui.toFixed(3));
    const shown = { [lLantern.b.textContent]: smooth(8, 9.5, T), [lDecoy.b.textContent]: smooth(8.6, 10, T), [lYears.b.textContent]: smooth(9.2, 10.6, T) };
    for (const L of labels) {
      const a = L.b.textContent in shown ? shown[L.b.textContent] : 1;
      v3.copy(L.pos).project(camera);
      const vis = a > 0.01 && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      L.b.hidden = !vis; if (!vis) continue;
      const half = L.b.offsetWidth / 2 + 8, x = Math.max(half, Math.min(innerWidth - half, (v3.x + 1) / 2 * innerWidth));   // keep words on screen
      L.b.style.transform = `translate(${x.toFixed(1)}px, ${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
      L.b.style.opacity = a.toFixed(3);
    }
    $("w-intruder").hidden = T < 10;
  }
  world.frame = frame;
  world.time = () => T;

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frame(dt);
    // frame-rate guard: lower the resolution first; only a device that still cannot keep up gets the document
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 2) {
      world.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT++;
      if (fpsT > 1 && world.fps < 45 && W.ratio > 0.75) { W.ratio = Math.max(0.75, W.ratio * 0.8); resize(); }
      else if (fpsT > 3 && world.fps < 20 && W.ratio <= 0.75) return showDocument("This device draws the world too slowly, so here is the document.");
    }
    requestAnimationFrame(loop);
  }
  loopFn = loop;
  window.__world = world;   // read by the frame-rate check and the capture scripts
  showWorld();
  world.ratioNow = () => W.ratio;
}
start().catch((err) => { console.warn(err); showDocument(); view.hidden = true; });
