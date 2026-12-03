// A world coming into being. Darkness, then first light, then six acts — one per layer of profile.json.
// Every figure is drawn from profile.json at load time, so if a figure changes, the world changes.
// Uses three.js 0.187.0 (MIT), kept unmodified in world/vendor/three-0.187.0 and loaded as an ES module.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, PlaneGeometry, SphereGeometry, ShaderMaterial, DataTexture,
  RGBAFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, Vector3, Vector4, Color, BackSide,
  AdditiveBlending, Points, BufferGeometry, Float32BufferAttribute, LinearSRGBColorSpace,
} from "./vendor/three-0.187.0/three.module.js";
import { buildActs } from "./acts.js";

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
  const doc = !!document.querySelector("main");
  view.textContent = doc ? "Enter the world" : "Read as a document";
  view.hidden = doc && !!note;     // once the world has stepped aside, it is not offered again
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
uniform vec3 uSun, uZen, uHor, uHorCool, uSunCol, uNight, uMoon, uMoonCol;
uniform float uLight, uBand, uSunUp, uMoonUp;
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
  c += uMoonCol * pow(max(dot(d, uMoon), 0.0), 60.0) * 0.35 * uMoonUp;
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
    uMoon: { value: new Vector3(0.45, 0.37, -0.81).normalize() }, uMoonCol: { value: new Color(0.55, 0.65, 0.9) }, uMoonUp: { value: 0 },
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
        c += uMoonCol * 5.0 * smoothstep(0.99955, 0.99972, dot(d, uMoon)) * uMoonUp;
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
    uniforms: { ...common, uShafts: poolU, uLP: lightPos, uLC: lightCol, uDeep: { value: C("deep") }, uRipple: { value: new Vector4() },
      uAtoll: { value: Array.from({ length: 6 }, () => new Vector4()) }, uAtollOn: { value: 0 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: SKY + `
      varying vec3 vW; uniform float uTime; uniform vec3 uCam, uDeep; uniform sampler2D uNoise;
      uniform vec4 uShafts[${SHAFTS}], uRipple, uAtoll[6]; uniform float uAtollOn; uniform vec3 uLP[${LIGHTS}], uLC[${LIGHTS}];
      vec2 wave(vec2 x, float dist) {
        vec2 g = vec2(0.0);
        const int N = 6;
        float L[6] = float[6](74.0, 39.0, 21.0, 11.0, 6.0, 3.1);
        float A[6] = float[6](0.06, 0.06, 0.07, 0.065, 0.055, 0.045);
        float ang[6] = float[6](0.2, -0.75, 1.3, -1.9, 0.55, 2.6);
        for (int i = 0; i < N; i++) {
          vec2 d = vec2(sin(ang[i]), -cos(ang[i]));
          float k = 6.2831 / L[i], w = sqrt(9.8 * k);
          float fade = exp(-dist / (L[i] * 55.0));
          g += d * A[i] * cos(dot(d, x) * k - w * uTime + float(i) * 1.7) * fade;
        }
        vec2 sw = x / 420.0 + vec2(uTime * 0.004, uTime * 0.003);
        float s0 = texture2D(uNoise, sw).r, sx = texture2D(uNoise, sw + vec2(0.003, 0.0)).r, sz = texture2D(uNoise, sw + vec2(0.0, 0.003)).r;
        g += vec2(sx - s0, sz - s0) * 14.0 * exp(-dist / 5000.0);
        float fd = exp(-dist / 260.0);
        vec2 q = x / 38.0 + vec2(uTime * 0.018, -uTime * 0.011);
        float h0 = texture2D(uNoise, q).g, hx = texture2D(uNoise, q + vec2(0.004, 0.0)).g, hz = texture2D(uNoise, q + vec2(0.0, 0.004)).g;
        g += vec2(hx - h0, hz - h0) * 5.0 * fd;
        return g;
      }
      void main(){
        vec3 toCam = uCam - vW; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 g = wave(vW.xz, dist);
        // atolls: a closed reef of surf round each lagoon; the quarantine lagoon lies dark
        float reef = 0.0, lag = 0.0, quar = 0.0, rw = 9.0 + dist * 0.004;
        float wob = (texture2D(uNoise, vW.xz / 1400.0).r - 0.5) * 0.16;
        for (int i = 0; i < 6; i++) { vec4 A = uAtoll[i]; if (A.z <= 0.0) continue;
          float d = length(vW.xz - A.xy) - A.z * (1.0 + wob);
          reef = max(reef, exp(-d * d / (rw * rw))); float inside = smoothstep(6.0, -30.0, d); lag = max(lag, inside); if (A.w > 0.5) quar = max(quar, inside); }
        reef *= uAtollOn; lag *= uAtollOn; quar *= uAtollOn;
        g *= 1.0 - 0.7 * lag;
        // the boundary answering: a ring of light that runs out across the water from the one secret
        vec2 rq = vW.xz - uRipple.xy; float rd = length(rq) + 1e-3, rx = rd - uRipple.z;
        float rp = exp(-rx * rx / 420.0) * uRipple.w;
        g += rq / rd * rp * 0.5 * sin(rx * 0.45);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.002;
        vec3 water = uDeep * (0.15 + 0.85 * uLight) + uSunCol * 0.012 * uSunUp * max(dot(n, uSun), 0.0);
        water = mix(water, vec3(0.010, 0.085, 0.080) * (0.12 + 0.88 * uLight), lag * (1.0 - quar));
        water = mix(water, vec3(0.030, 0.006, 0.006) * (0.2 + 0.8 * uLight), quar);
        vec3 col = mix(water, sky(r), fres);
        float rs = max(dot(r, uSun), 0.0);
        col += uSunCol * (pow(rs, 900.0) * 14.0 + pow(rs, 90.0) * 0.55) * uSunUp;
        float rm = max(dot(r, uMoon), 0.0); col += uMoonCol * (pow(rm, 700.0) * 9.0 + pow(rm, 60.0) * 0.12) * uMoonUp;
        float foam = 0.55 + 0.45 * texture2D(uNoise, vW.xz / 60.0 + uTime * 0.01).g;
        col = mix(col, vec3(0.85, 0.84, 0.80) * (0.08 + 0.92 * uLight) * foam, reef * 0.8);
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

  const A = buildActs({ scene, common, SKY, profile, mood });
  A.atolls.forEach((a, i) => ocean.material.uniforms.uAtoll.value[i].set(a.x, a.z, a.r, a.quarantine ? 1 : 0));
  return { A, renderer, scene, camera, common, sky, stars, ocean, clouds, shaftData, shaftMeshes, shaftU, poolU, lightPos, lightCol,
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
function closePanel() { const p = $("world-panel"); if (p.hidden) return; p.hidden = true; panel.opener?.focus?.(); world.fly(world.HOMEFOR ? world.HOMEFOR() : world.HOME); }

// ---------------------------------------------------------------- the world
const world = {};
const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
const ACT_NAMES = ["Light", "Sky and sea", "Land", "Lights above", "Moving things", "The keeper's record"];
// the day passes as the world fills: dawn, morning, day, evening, night, and dawn again
const DAY = [
  { el: 1.7, az: 0.38, light: 1, band: 0.65, up: 1, stars: 0, moon: 0, shafts: 1, zen: mood.zen, hor: mood.hor, cool: mood.horCool, sun: mood.sun },
  { el: 9, az: 1.15, light: 1.1, band: 0.3, up: 1, stars: 0, moon: 0, shafts: 0.8, zen: [0.012, 0.045, 0.13], hor: [0.85, 0.50, 0.26], cool: [0.16, 0.20, 0.32], sun: [2.6, 1.8, 1.0] },
  { el: 18, az: 2.3, light: 1.2, band: 0.1, up: 1, stars: 0, moon: 0, shafts: 0.55, zen: [0.014, 0.055, 0.16], hor: [0.78, 0.58, 0.40], cool: [0.24, 0.30, 0.44], sun: [2.7, 2.15, 1.5] },
  { el: 1.0, az: 3.45, light: 0.75, band: 0.9, up: 1, stars: 0.3, moon: 0, shafts: 0.2, zen: [0.008, 0.018, 0.06], hor: [0.9, 0.32, 0.11], cool: [0.07, 0.075, 0.14], sun: [2.4, 1.0, 0.35] },
  { el: -10, az: 4.4, light: 0.8, band: 0.05, up: 0, stars: 1, moon: 1, shafts: 0, zen: [0.016, 0.032, 0.09], hor: [0.06, 0.08, 0.15], cool: [0.05, 0.07, 0.13], sun: [2.4, 1.0, 0.35] },
  { el: 2.4, az: 0.38 + Math.PI * 2, light: 1, band: 0.6, up: 1, stars: 0, moon: 0, shafts: 1, zen: mood.zen, hor: mood.hor, cool: mood.horCool, sun: mood.sun },
];
const mixDay = (a, b, k) => { const o = {}; for (const key in a) o[key] = Array.isArray(a[key]) ? a[key].map((v, i) => lerp(v, b[key][i], k)) : lerp(a[key], b[key], k); return o; };

async function start() {
  const hasDoc = !!document.querySelector("main");
  const off = () => { showDocument(hasDoc ? "" : "Showing the document view."); view.hidden = !hasDoc ? false : true; };
  if (!canRun()) return off();
  let profile, bytes;
  try { bytes = await (await fetch(stage.dataset.profile || base + "profile.json")).arrayBuffer(); profile = JSON.parse(new TextDecoder().decode(bytes)); } catch { return off(); }
  let W;
  try { W = await build(profile); } catch (err) { console.warn(err); return off(); }
  Object.assign(world, W);
  const { renderer, camera, common, years, A } = W, L = profile.layers;
  renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); showDocument("Showing the document view."); });

  // camera: yaw/pitch around a position that glides
  const HOME = { pos: new Vector3(0, 9, 0), yaw: innerWidth < innerHeight ? 0.13 : 0, pitch: 0.045 };   // upright phones turn a little toward the sun
  world.HOME = HOME;
  const cam = { pos: HOME.pos.clone(), yaw: HOME.yaw, pitch: 0.045 };
  let goal = { ...HOME, pos: HOME.pos.clone() };
  world.fly = (g) => { goal = { pos: g.pos.clone(), yaw: g.yaw, pitch: g.pitch }; };
  const look = (from, at) => { const d = at.clone().sub(from); return { pos: from.clone(), yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };
  const vantage = (k) => (k === 0 ? HOME : look(A.sites[k].view.from, A.sites[k].view.to));

  // ---- acts
  const startAt = [0, null, null, null, null, null], prog = [0, 0, 0, 0, 0, 0];
  let cur = 0, auto = !Q.has("act");
  const actsNav = $("w-acts");
  ROMAN.forEach((r, k) => { const b = document.createElement("button"); b.type = "button"; b.textContent = r; b.setAttribute("aria-label", `Act ${r}: ${ACT_NAMES[k]}`);
    b.addEventListener("click", () => { stopAuto(); begin(k); }); actsNav.append(b); });
  function hud() {
    $("w-act").textContent = `${ROMAN[cur]} · ${ACT_NAMES[cur]}`; $("w-question").textContent = L[cur].question;
    [...actsNav.children].forEach((b, k) => { b.toggleAttribute("aria-current", k === cur); b.disabled = k > 0 && startAt[k] == null && !(k === cur + 1); });
    $("w-next").hidden = auto || cur >= 5; $("w-result").textContent = "";
  }
  function begin(k) {
    for (let j = 1; j < k; j++) if (startAt[j] == null) startAt[j] = T - 8;   // earlier acts complete at once
    if (startAt[k] == null) startAt[k] = T;
    cur = k; clearIntruder(); world.fly(vantage(k)); hud();
  }
  function stopAuto() { if (auto) { auto = false; hud(); } }
  $("w-next").addEventListener("click", () => begin(Math.min(5, cur + 1)));

  // ---- labels (short words in the world; the full statements are in the panel)
  const labels = [];
  const label = (text, pos, onOpen, cls = "", act = 0) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "w-label " + cls; b.append(Object.assign(document.createElement("span"), { textContent: text })); b.hidden = true;
    b.addEventListener("click", (e) => { e.stopPropagation(); stopAuto(); onOpen(b);
      if (!intr.done.includes(Lb)) { const c = camera.position, to = pos.clone(); const from = c.clone().lerp(to, 0.5); from.y = Math.max(from.y, Math.min(to.y + 60, 900)); world.fly(look(from, to)); } });
    $("world-labels").append(b); const Lb = { b, pos, act, on: 0 }; labels.push(Lb); return Lb;
  };
  const list = (add, items) => { const ol = add("ol", "", "w-work");
    for (const w of items) { const li = document.createElement("li"); const p = document.createElement("p"); p.textContent = w.text; li.append(p); if (w.src) li.append(source(w.src, profile.sources)); ol.append(li); } };
  const layerPanel = (k, focusRe) => (opener) => openPanel((body, add) => {
    const lay = L[k];
    add("p", `${ROMAN[k]} · ${ACT_NAMES[k]} · ${lay.title}`, "w-kicker"); add("h2", lay.question, "w-q"); add("p", lay.statement, "w-statement");
    list(add, [...lay.work].sort((a, b) => (focusRe && focusRe.test(b.text)) - (focusRe && focusRe.test(a.text))));
    add("p", lay.tools.join(" · "), "w-tools");
  }, opener);
  $("w-layer").addEventListener("click", (e) => { stopAuto(); layerPanel(cur)(e.currentTarget); });
  const lLantern = label("one identity · one secret", W.LANTERN.clone().setY(95), layerPanel(0, /managed identity/));
  const lDecoy = label("decoy · 403", W.DECOY.clone().setY(22), layerPanel(0, /decoy/), "w-cold");
  const lYears = label(`${years.figure} years`, new Vector3(0, 980, -3500), (opener) => openPanel((body, add) => {
    add("p", `${W.nShafts} shafts of light · one for each year`, "w-kicker"); add("h2", `${years.figure} ${years.label}`, "w-q");
    list(add, profile.timeline.map((t) => ({ text: `${t.from} — ${t.to} · ${t.title}` })));
  }, opener));
  for (const s of A.labels) label(s.text, s.pos, (opener) => openPanel((body, add) => {
    add("p", s.panel.kicker, "w-kicker"); add("h2", s.panel.title || s.text, "w-q"); list(add, s.panel.items);
  }, opener), s.cls, s.act);
  const who = profile.subject, focus = Object.values(profile.focus).find((f) => f.path && location.pathname.replace(/\/$/, "").endsWith("/" + f.path)) || Object.values(profile.focus)[0];
  $("w-name").textContent = who.name; $("w-role").textContent = focus.role;
  $("w-ident").addEventListener("click", (e) => { stopAuto(); openPanel((body, add) => {
    add("p", focus.label, "w-kicker"); add("h2", who.name, "w-q"); add("p", focus.summary, "w-statement");
    const ul = add("ul", "", "w-stats"); for (const st of who.stats) { const li = document.createElement("li"); li.textContent = `${st.figure} ${st.label}`; ul.append(li); }
  }, e.currentTarget); });

  // ---- the intruder: a red light that replays this layer's recorded lab results, and nothing else.
  //      At the record (Evidence) the check is live: your browser hashes profile.json, then a copy with one byte changed.
  const intr = { on: false, k: -1, t: 0, list: [], from: new Vector3(), to: new Vector3(), site: null, done: [] };
  const allMoves = profile.lab_run.stages.flatMap((s) => s.moves);
  const code = (m) => { const o = m.out[0], c = o.match(/\b(\d{3})\b/); return c ? c[1] : o.split(" — ")[0].replace(/[()]/g, ""); };
  const site = (k) => (k === 0 ? { target: W.LANTERN.clone(), stop: 150, water: true } : A.sites[k]);
  function clearIntruder() { intr.on = false; for (const Lb of intr.done) { Lb.b.remove(); labels.splice(labels.indexOf(Lb), 1); } intr.done = []; $("w-intruder").disabled = false; }
  async function sealMoves() {
    const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const h1 = await hex(bytes), copy = new Uint8Array(bytes.slice(0)), at = new TextDecoder().decode(bytes).indexOf("29");
    copy[at >= 0 ? at : 10] ^= 1; const h2 = await hex(copy.buffer);
    const seal = document.getElementById("seal")?.dataset.digest, holds = seal ? h1 === seal : true;
    const fill = (title, lines, verdict) => (body, add) => { add("p", "Live, in your browser · SHA-256", "w-kicker"); add("h2", title, "w-q"); add("pre", lines.join("\n"), "w-out"); add("p", verdict, "w-verdict"); };
    return [
      { short: `seal ${holds ? "holds" : "broken"} · ${h1.slice(0, 8)}…`, cls: holds ? "w-held" : "w-red", verdict: "held",
        fill: fill("Hash the record as it is", [`profile.json  ${h1}`, seal ? `the page's seal ${seal}` : ""], holds ? "Matches the seal" : "Does not match the seal") },
      { short: `one byte changed · seal broken`, cls: "w-red", verdict: "held", inside: true,
        fill: fill("Change one byte, hash again", [`original  ${h1}`, `changed   ${h2}`], "One byte breaks the seal") },
    ];
  }
  $("w-intruder").addEventListener("click", async () => {
    if (intr.on) return; stopAuto(); clearIntruder();
    intr.list = cur === 5 ? await sealMoves() : allMoves.filter((m) => m.layer === L[cur].id);
    if (!intr.list.length) return;
    intr.site = site(cur); intr.on = true; intr.k = -1; $("w-intruder").disabled = true; $("w-result").textContent = ""; next();
    const s = intr.site, c = camera.position, back = new Vector3(c.x - s.target.x, 0, c.z - s.target.z).setLength(s.stop + 520);
    // on land the act's own view already frames the target; flying closer would put the camera in the hillside
    if (s.water) world.fly(look(s.target.clone().add(back).setY(s.target.y + 70 + s.stop * 0.3), s.target.clone().setY(s.target.y * 0.6)));
  });
  function next() {
    intr.k++; intr.t = 0; const n = intr.list.length;
    if (intr.k >= n) {
      intr.on = false; $("w-intruder").disabled = false;
      const held = intr.list.filter((m) => m.verdict === "held").length, finding = intr.list.filter((m) => m.verdict === "finding").length;
      $("w-result").textContent = cur === 5 ? "Seal checked live in your browser"
        : `${n} attempt${n > 1 ? "s" : ""} · ${held} refused${finding ? ` · ${finding} finding` : ""} · recorded ${profile.lab_run.date}`;
      return;
    }
    const s = intr.site, m = intr.list[intr.k], c = camera.position;
    const base0 = Math.atan2(c.x - s.target.x, c.z - s.target.z), a = base0 + (n > 1 ? -1.0 + 2.0 * intr.k / (n - 1) : 0.4);
    const y = s.water ? 5 : s.target.y + 30;
    intr.from.set(s.target.x + Math.sin(a) * (s.stop + 620), y, s.target.z + Math.cos(a) * (s.stop + 620));
    const reach = m.verdict === "finding" || m.verdict === "design" || m.inside ? 0.15 : 1;   // a finding gets through; the record shows it
    intr.to.set(s.target.x + Math.sin(a) * s.stop * reach, y, s.target.z + Math.cos(a) * s.stop * reach);
  }
  function stepIntruder(dt) {
    if (!intr.on) { W.intruder.material.uniforms.uI.value = 0; W.lightCol.value[2].set(0, 0, 0); W.lightCol.value[3].set(0, 0, 0); W.ocean.material.uniforms.uRipple.value.w = 0; return; }
    intr.t += dt; const m = intr.list[intr.k], T = intr.t, s = intr.site;
    const go = smooth(0, 2.2, T), back = smooth(2.6, 3.6, T);
    W.intruder.position.lerpVectors(intr.from, intr.to, go - back * 0.35); W.intruder.position.y = intr.to.y - back * 12;
    W.intruder.material.uniforms.uSize.value = 46; W.intruder.material.uniforms.uI.value = (1 - back) * (0.8 + 0.2 * Math.sin(T * 30));
    W.lightCol.value[2].set(1.6, 0.1, 0.06).multiplyScalar(1 - back); W.lightPos.value[2].copy(W.intruder.position);
    const hit = smooth(2.15, 2.25, T) * (1 - smooth(2.25, 3.4, T)), rr = smooth(2.2, 3.8, T), on = T > 2.2 && T < 3.8 ? 1 - rr : 0;
    W.ocean.material.uniforms.uRipple.value.set(s.target.x, s.target.z, s.stop + rr * 380, s.water ? on * on : 0);
    W.lightCol.value[3].copy(m.verdict === "finding" ? new Vector3(1.4, 0.12, 0.05) : W.lightCol.value[0].lengthSq() ? W.lightCol.value[0] : new Vector3(0.6, 0.4, 0.15)).multiplyScalar(hit * 1.2);
    W.lightPos.value[3].copy(intr.to);
    if (T >= 2.2 && !intr.shown) {
      intr.shown = true;
      const text = m.short || `${code(m)} · ${m.control}`, cls = m.cls || (m.verdict === "finding" ? "w-red" : m.verdict === "held" ? "w-held" : "w-cold");
      const Lb = label(text, intr.to.clone().setY(intr.to.y + 40), (opener) => openPanel(m.fill || ((body, add) => {
        add("p", `Recorded ${profile.lab_run.date} · ${m.ref}`, "w-kicker"); add("h2", m.label, "w-q");
        add("pre", m.cmd, "w-cmd"); add("pre", m.out.join("\n"), "w-out");
        add("p", (m.verdict === "held" ? "Held · " : m.verdict === "finding" ? "Finding · " : m.verdict === "design" ? "By design · " : "") + m.control, "w-verdict");
        add("p", m.why, "w-statement"); add("p", m.seen, "w-seen");
        const a = add("a", "Evidence folder", "w-src"); a.href = profile.lab_run.evidence;
      }), opener), cls, cur);
      intr.done.push(Lb);
    }
    if (T > 3.8) { intr.shown = false; next(); }
  }

  // ---- input: drag to look around, tap a place to fly in
  const canvas = renderer.domElement; let down = null;
  canvas.addEventListener("pointerdown", (e) => { stopAuto(); down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: goal.yaw, pitch: goal.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 6) down.moved = true;
    const k = camera.fov * D2R / innerHeight;
    goal.yaw = down.yaw - dx * k; goal.pitch = Math.max(-0.5, Math.min(0.7, down.pitch + dy * k));
  });
  canvas.addEventListener("pointerup", (e) => {
    const d = down; down = null; if (!d || d.moved || performance.now() - d.t > 450) return;
    // a tap: the nearest label within reach opens; otherwise glide toward the place tapped
    let best = null, bd = 70;
    for (const Lb of labels) { if (Lb.b.hidden) continue; const r = Lb.b.getBoundingClientRect(); const dd = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (dd < bd) { bd = dd; best = Lb; } }
    if (best) return best.b.click();
    const dir = new Vector3((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    if (dir.y >= -0.002) return;
    const hit = camera.position.clone().add(dir.multiplyScalar(-camera.position.y / dir.y));
    const to = cam.pos.clone().lerp(hit, 0.45); to.y = Math.max(12, to.y * 0.8); if (to.length() > 5000) to.setLength(5000);
    goal = { pos: to, yaw: goal.yaw, pitch: goal.pitch };
  });
  $("world-panel-close").addEventListener("click", closePanel);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  world.HOMEFOR = () => vantage(cur);
  view.addEventListener("click", () => {
    if (!hasDoc) { location.href = view.dataset.href || base; return; }
    if (root.classList.contains("in-world")) { showDocument(); view.focus(); } else { showWorld(); }
  });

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
  let T = Q.has("act") ? 16 : 0, fpsAcc = 0, fpsN = 0, fpsT = 0;
  if (Q.has("act")) { const k = Math.max(0, Math.min(5, parseInt(Q.get("act"), 10) - 1)); for (let j = 1; j < k; j++) startAt[j] = T - 8; begin(k); const v = vantage(k); cam.pos.copy(v.pos); cam.yaw = v.yaw; cam.pitch = v.pitch; }
  hud();
  const v3 = new Vector3(), sunV = new Vector3();
  world.fps = 0;
  function frame(dt) {
    T += dt; common.uTime.value = T + 40;
    if (auto && cur < 5 && T > (cur === 0 ? 14 : startAt[cur] + 11)) begin(cur + 1);
    prog[0] = smooth(0, 9, T);
    for (let k = 1; k < 6; k++) prog[k] = startAt[k] == null ? 0 : smooth(startAt[k], startAt[k] + 7, T);
    // the light of the day: the opening ramps act I's light in from darkness, later acts blend toward theirs
    let P = { ...DAY[0], el: lerp(-2.2, 1.7, smooth(2.0, 10, T)), light: smooth(1.8, 8.5, T), up: smooth(2.2, 6.5, T),
      band: smooth(1.0, 3.2, T) * (1 - 0.35 * smooth(6, 10, T)), stars: smooth(0.2, 1.4, T) * (1 - smooth(3.2, 6.5, T)) * 0.75 };
    for (let k = 1; k < 6; k++) if (startAt[k] != null) P = mixDay(P, DAY[k], smooth(startAt[k], startAt[k] + 6, T));
    common.uZen.value.setRGB(...P.zen); common.uHor.value.setRGB(...P.hor); common.uHorCool.value.setRGB(...P.cool); common.uSunCol.value.setRGB(...P.sun);
    common.uLight.value = P.light; common.uBand.value = P.band; common.uSunUp.value = P.up * smooth(-6, 0.5, P.el); common.uMoonUp.value = P.moon;
    const el = P.el * D2R, az = P.az;
    common.uSun.value.copy(sunV.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize());
    W.stars.material.uniforms.uStars.value = P.stars;
    for (let i = 0; i < W.nShafts; i++) {
      const sd = W.shaftData[i], o = smooth(4.0 + i * 0.5, 5.8 + i * 0.5, T) * P.shafts;
      sd.open = o; W.shaftMeshes[i].material.uniforms.uOpen.value = o;
      W.shaftU.value[i].set(sd.top.x, sd.top.z, 420, o); W.poolU.value[i].set(sd.bot.x, sd.bot.z, 380, o * 0.5);
    }
    // the one secret receives light; the decoy never does
    const lit = smooth(6.8, 8.4, T), pulse = 0.85 + 0.15 * Math.sin(T * 1.3);
    W.lantern.material.uniforms.uI.value = lit * pulse; W.lantern.material.uniforms.uSize.value = 30;
    W.lightPos.value[0].copy(W.LANTERN); W.lightCol.value[0].set(...mood.lantern).multiplyScalar(0.22 * lit * pulse);
    W.decoy.material.uniforms.uI.value = smooth(7.6, 9, T) * 0.32; W.decoy.material.uniforms.uSize.value = 26;
    W.lightPos.value[1].copy(W.DECOY); W.lightCol.value[1].set(0.02, 0.03, 0.05).multiplyScalar(smooth(7.6, 9, T));
    W.ocean.material.uniforms.uAtollOn.value = prog[1];
    A.update(T, prog, 1);
    stepIntruder(dt);

    // camera glide; a slow breath of drift once the act has settled
    const k = 1 - Math.exp(-dt * 1.4);
    cam.pos.lerp(goal.pos, k); cam.yaw = lerp(cam.yaw, goal.yaw, k); cam.pitch = lerp(cam.pitch, goal.pitch, k);
    const drift = smooth(9, 14, T);
    camera.position.copy(cam.pos).add(v3.set(Math.sin(T * 0.05) * 6 * drift, Math.sin(T * 0.21) * 0.6, 0));
    const cp = Math.cos(cam.pitch);
    camera.lookAt(v3.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch + Math.sin(T * 0.13) * 0.004 * drift), -Math.cos(cam.yaw) * cp).add(camera.position));
    common.uCam.value.copy(camera.position);
    W.ocean.position.set(camera.position.x, 0, camera.position.z);
    W.sky.position.copy(camera.position); W.stars.position.copy(camera.position);
    A.setScale(renderer.domElement.height / (2 * Math.tan(camera.fov * D2R / 2)), W.ratio, P.up * Math.min(1, P.light));
    renderer.render(W.scene, camera);

    // labels follow their places, and only the current act's words are shown
    stage.style.setProperty("--ui", smooth(7.5, 9.0, T).toFixed(3));
    const first = { [lLantern.b.textContent]: smooth(8, 9.5, T), [lDecoy.b.textContent]: smooth(8.6, 10, T), [lYears.b.textContent]: smooth(9.2, 10.6, T) };
    const placed = [], hudR = document.querySelector(".w-top").getBoundingClientRect();
    for (const Lb of labels) {
      const a = Lb.act !== cur ? 0 : cur === 0 && Lb.b.textContent in first ? first[Lb.b.textContent] : intr.done.includes(Lb) ? 1 : smooth(0.55, 0.85, prog[cur]);
      v3.copy(Lb.pos).project(camera);
      const vis = a > 0.01 && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      Lb.b.hidden = !vis; if (!vis) continue;
      const half = Lb.b.offsetWidth / 2 + 8, x = Math.max(half, Math.min(innerWidth - half, (v3.x + 1) / 2 * innerWidth));   // keep words on screen
      let y = (1 - v3.y) / 2 * innerHeight; const bw = Lb.b.offsetWidth, bh = Lb.b.offsetHeight - 14;
      for (let pass = 0; pass < 6; pass++) { const hit = placed.find((q) => Math.abs(q.x - x) < (q.w + bw) / 2 + 6 && Math.abs(q.y - y) < bh + 4); if (!hit) break; y = hit.y - bh - 6; }
      if (Math.abs(x - (hudR.left + hudR.right) / 2) < (hudR.width + bw) / 2 + 6) y = Math.max(y, hudR.bottom + Lb.b.offsetHeight + 4);   // never over the act buttons
      placed.push({ x, y, w: bw });
      Lb.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      Lb.b.style.opacity = a.toFixed(3);
    }
    $("w-intruder").hidden = T < 10 || prog[cur] < 0.8;
  }
  world.frame = frame;
  world.time = () => T;
  world.act = () => cur;

  const fpsEl = Q.has("fps") ? $("w-fps") : null;
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frame(dt);
    // frame-rate guard: lower the resolution first; only if that is not enough, show the document view
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 2) {
      world.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT++;
      if (fpsEl) { fpsEl.hidden = false; fpsEl.textContent = `${world.fps.toFixed(0)} fps · ${W.ratio.toFixed(2)}× · act ${ROMAN[cur]}`; }
      if (fpsT > 1 && world.fps < 45 && W.ratio > 0.75) { W.ratio = Math.max(0.75, W.ratio * 0.8); resize(); }
      else if (fpsT > 3 && world.fps < 20 && W.ratio <= 0.75) return showDocument("Showing the document view.");
    }
    requestAnimationFrame(loop);
  }
  loopFn = loop;
  window.__world = world;   // read by the frame-rate check and the capture scripts
  showWorld();
  world.ratioNow = () => W.ratio;
  world.counts = { ...A.counts, shafts: W.nShafts };
}
start().catch((err) => { console.warn(err); showDocument("Showing the document view."); });
