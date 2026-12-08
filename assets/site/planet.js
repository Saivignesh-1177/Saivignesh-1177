/* The diamond planet: a sphere of faceted diamonds with green packets crossing it and thin orbit lines.
   Plain WebGL 1, no library. The page is complete without it: the box behind the canvas carries a still
   render of the same scene (planet.webp, drawn by tools/render_stills.py from this file with ?still).
   Skipped entirely under prefers-reduced-motion or without WebGL. Pauses when off screen. */
const planet = () => {
  "use strict";
  const box = document.querySelector("[data-planet]");
  if (!box) return;
  const q = new URLSearchParams(location.search);
  const STILL = q.has("still");
  if (!STILL && matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power", preserveDrawingBuffer: STILL });
  if (!gl) return;
  box.appendChild(canvas);

  // ---------- small math ----------
  const v3 = (x, y, z) => [x, y, z];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => mul(a, 1 / len(a));
  // column-major 4x4
  const mm = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const rx = (t) => { const c = Math.cos(t), s = Math.sin(t); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const ry = (t) => { const c = Math.cos(t), s = Math.sin(t); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const persp = (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

  // seeded, so the live scene and the still render are the same planet
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---------- geometry ----------
  const N = 470, R0 = 2.6, centres = [];
  const OCT = [v3(1, 0, 0), v3(-1, 0, 0), v3(0, 1, 0), v3(0, -1, 0), v3(0, 0, 1), v3(0, 0, -1)];
  const FACES = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]];
  const EDGES = [[0, 2], [1, 2], [4, 2], [5, 2], [0, 3], [1, 3], [4, 3], [5, 3], [0, 4], [4, 1], [1, 5], [5, 0]];
  const PAL = [[[0.06, 0.17, 0.36], 0.3], [[0.1, 0.36, 0.74], 0.5], [[0.16, 0.82, 0.56], 1.1]];
  const tri = [], edge = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996323;
    const n = v3(Math.cos(th) * r, y, Math.sin(th) * r), c = mul(n, R0);
    centres.push(c);
    const roll = rnd(), [col, em] = PAL[roll < 0.07 ? 2 : roll < 0.24 ? 1 : 0];
    let t = norm(cross(n, Math.abs(n[1]) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)));
    let b = cross(n, t);
    const sp = rnd() * Math.PI, cs = Math.cos(sp), sn = Math.sin(sp);
    [t, b] = [add(mul(t, cs), mul(b, sn)), add(mul(b, cs), mul(t, -sn))];
    const P = OCT.map((o) => add(c, add(add(mul(t, o[0] * 0.265), mul(n, o[1] * 0.2)), mul(b, o[2] * 0.265))));
    for (const f of FACES) {
      let [a, bb, cc] = f.map((k) => P[k]);
      let fn = norm(cross(sub(bb, a), sub(cc, a)));
      const mid = mul(add(add(a, bb), cc), 1 / 3);
      if (dot(fn, sub(mid, c)) < 0) { [bb, cc] = [cc, bb]; fn = mul(fn, -1); }
      for (const p of [a, bb, cc]) tri.push(...p, ...fn, ...col, em);
    }
    for (const [e0, e1] of EDGES) edge.push(...P[e0], ...P[e1]);
  }
  // dark core, so the gaps between diamonds read as depth
  const core = [];
  { const S = 24, R = R0 * 0.93; const pt = (i, j) => { const th = (i / S) * Math.PI, ph = (j / S) * 2 * Math.PI; return v3(R * Math.sin(th) * Math.cos(ph), R * Math.cos(th), R * Math.sin(th) * Math.sin(ph)); };
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); for (const p of [a, b, c, a, c, d]) core.push(...p, ...norm(p), 0.008, 0.016, 0.03, 0); } }
  // arcs between diamonds, each carrying a packet
  const arcs = [], arcLines = [];
  for (let i = 0; i < 40 && arcs.length < 28; i++) {
    const a = centres[Math.floor(rnd() * N)], b = centres[Math.floor(rnd() * N)], d = len(sub(a, b));
    if (d < 1.4 || d > 4.2) continue;
    const m = mul(norm(mul(add(a, b), 0.5)), R0 + 0.3 + d * 0.3);
    const at = (t) => add(add(mul(a, (1 - t) * (1 - t)), mul(m, 2 * (1 - t) * t)), mul(b, t * t));
    for (let k = 0; k < 40; k++) arcLines.push(...at(k / 40), ...at((k + 1) / 40));
    arcs.push({ at, phase: rnd(), speed: 0.05 + rnd() * 0.07 });
  }
  // orbit lines, in their own tilted frames
  const ORB = [{ r: 3.55, tilt: [1.25, 0.35], col: [0.24, 0.86, 0.59], a: 0.75, packets: [0.6, 3.4] }, { r: 3.95, tilt: [1.15, -0.5], col: [0.3, 0.55, 1.0], a: 0.4, packets: [2.1] }];
  const orbLines = ORB.map((o) => { const L = []; for (let k = 0; k < 256; k++) { const a0 = (k / 256) * 2 * Math.PI, a1 = ((k + 1) / 256) * 2 * Math.PI; L.push(Math.cos(a0) * o.r, Math.sin(a0) * o.r, 0, Math.cos(a1) * o.r, Math.sin(a1) * o.r, 0); } return L; });
  // faint stars behind, faded toward the edge of the box so it has no visible border
  const stars = [];
  for (let i = 0; i < 420; i++) stars.push((rnd() - 0.5) * 26, (rnd() - 0.5) * 26, -10 - rnd() * 14, 0.55, 0.62, 0.72, 0.35 + rnd() * 0.45, 0.05 + rnd() * 0.05);

  // ---------- GL ----------
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = (vs, fs, attrs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); } return { p, u }; };
  const MESH = prog(
    `attribute vec3 aP;attribute vec3 aN;attribute vec4 aC;uniform mat4 uM,uV,uP;varying vec3 vN,vW;varying vec4 vC;
     void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vC=aC;gl_Position=uP*uV*w;}`,
    `precision mediump float;varying vec3 vN,vW;varying vec4 vC;uniform vec3 uEye;
     void main(){vec3 N=normalize(vN),L=normalize(vec3(-.55,.5,.7)),V=normalize(uEye-vW),H=normalize(L+V);
     float d=max(dot(N,L),0.),s=pow(max(dot(N,H),0.),36.),rim=pow(1.-max(dot(N,V),0.),3.);
     float k=step(.001,vC.a);vec3 c=vC.rgb*(.1+.55*d)+vC.rgb*vC.a*.55+vec3(.6,.78,1.)*s*.55*k+vec3(.1,.4,1.)*rim*.18*k;
     gl_FragColor=vec4(c,1.);}`, ["aP", "aN", "aC"]);
  const LINE = prog(
    `attribute vec3 aP;uniform mat4 uM,uV,uP;void main(){gl_Position=uP*uV*uM*vec4(aP,1.);}`,
    `precision mediump float;uniform vec4 uC;void main(){gl_FragColor=vec4(uC.rgb*uC.a,uC.a);}`, ["aP"]);
  const PTS = prog(
    `attribute vec3 aP;attribute vec4 aC;attribute float aS;uniform mat4 uM,uV,uP;uniform float uPx,uFade;varying vec4 vC;
     void main(){vec4 p=uP*uV*uM*vec4(aP,1.);gl_Position=p;gl_PointSize=max(1.,aS*uPx/p.w);
     float f=1.-uFade*smoothstep(.45,.95,length(p.xy/p.w));vC=vec4(aC.rgb,aC.a*f);}`,
    `precision mediump float;varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=clamp(1.-r,0.,1.);a=a*a*vC.a;gl_FragColor=vec4(vC.rgb*a,a);}`, ["aP", "aC", "aS"]);
  const ATM = prog(
    `attribute vec3 aP;attribute vec3 aN;uniform mat4 uM,uV,uP;varying vec3 vN,vW;void main(){vec4 w=uM*vec4(aP*1.16,1.);vW=w.xyz;vN=mat3(uM)*aN;gl_Position=uP*uV*w;}`,
    `precision mediump float;varying vec3 vN,vW;uniform vec3 uEye;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(uEye-vW))),4.);vec3 c=vec3(.16,.75,.5)*f*.55;gl_FragColor=vec4(c,0.);}`, ["aP", "aN"]);

  const buf = (data, dyn) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b; };
  const B = { tri: buf(tri), edge: buf(edge), core: buf(core), arc: buf(arcLines), stars: buf(stars), orb: orbLines.map((l) => buf(l)) };
  const PK = 7, pkWorld = new Float32Array(arcs.length * PK * 8), pkRing = ORB.map((o) => new Float32Array(o.packets.length * PK * 8));
  B.pkWorld = buf(pkWorld, true); B.pkRing = pkRing.map((a) => buf(a, true));
  const attrs = (layout, stride) => { let off = 0; for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; }); };

  // ---------- state ----------
  let W = 1, H = 1, dpr = 1, proj, view, eye, px = 0;
  const E = 4.6, FOV = 0.52;
  function size() {
    const r = box.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, STILL ? 2 : 2);
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W; canvas.height = H;
    const asp = W / H, t = Math.tan(FOV / 2), dist = asp >= 1 ? E / t : E / (asp * t);
    proj = persp(FOV, asp, 0.1, 80); eye = [0, 0, dist]; view = trans(0, 0, -dist);
    px = (H / 2) * (1 / t);
    gl.viewport(0, 0, W, H);
  }
  let tx = 0, ty = 0, cx = 0, cy = 0, scrollRot = 0, tilted = false;
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  addEventListener("deviceorientation", (e) => { if (e.gamma == null) return; tilted = true; tx = Math.max(-1, Math.min(1, e.gamma / 30)); ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30)); }, { passive: true });
  addEventListener("scroll", () => { scrollRot = scrollY * 0.0016; }, { passive: true });

  function packets(t) {
    let o = 0;
    for (const a of arcs) {
      const h = (a.phase + t * a.speed) % 1;
      for (let k = 0; k < PK; k++) {
        const u = Math.max(0, h - k * 0.018), p = a.at(u), fade = Math.min(1, Math.sin(h * Math.PI) * 3);
        pkWorld.set([...p, k ? 0.12 : 0.6, k ? 0.68 : 1, k ? 0.45 : 0.82, (1 - k / PK) * fade, k ? 0.2 - k * 0.018 : 0.34], o); o += 8;
      }
    }
    ORB.forEach((orb, j) => { let p = 0; orb.packets.forEach((a0, i) => { const a = a0 + t * (0.16 + i * 0.03); for (let k = 0; k < PK; k++) { const b = a - k * 0.035; pkRing[j].set([Math.cos(b) * orb.r, Math.sin(b) * orb.r, 0, k ? 0.12 : 0.7, k ? 0.68 : 1, k ? 0.45 : 0.88, 1 - k / PK, k ? 0.2 - k * 0.018 : 0.34], p); p += 8; } }); });
  }

  function draw(t) {
    cx += (tx - cx) * 0.045; cy += (ty - cy) * 0.045;
    const world = mm(rx(0.25 + cy * 0.16), ry(-0.5 + t * 0.05 + scrollRot + cx * 0.32));
    const tiltM = (o) => mm(mm(rx(cy * 0.1), ry(cx * 0.18)), mm(rx(o.tilt[0]), ry(o.tilt[1])));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    const set = (P, M) => { gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uM, false, M); gl.uniformMatrix4fv(P.u.uV, false, view); gl.uniformMatrix4fv(P.u.uP, false, proj); if (P.u.uEye) gl.uniform3fv(P.u.uEye, eye); };
    // solids
    set(MESH, world);
    gl.bindBuffer(gl.ARRAY_BUFFER, B.core); attrs([3, 3, 4], 10); gl.drawArrays(gl.TRIANGLES, 0, core.length / 10);
    gl.bindBuffer(gl.ARRAY_BUFFER, B.tri); attrs([3, 3, 4], 10); gl.drawArrays(gl.TRIANGLES, 0, tri.length / 10);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);
    // lines and glow, blended
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    set(LINE, world);
    gl.uniform4f(LINE.u.uC, 0.37, 0.66, 1.0, 0.42); gl.bindBuffer(gl.ARRAY_BUFFER, B.edge); attrs([3], 3); gl.drawArrays(gl.LINES, 0, edge.length / 3);
    gl.uniform4f(LINE.u.uC, 0.24, 0.86, 0.59, 0.5); gl.bindBuffer(gl.ARRAY_BUFFER, B.arc); attrs([3], 3); gl.drawArrays(gl.LINES, 0, arcLines.length / 3);
    ORB.forEach((o, j) => { set(LINE, tiltM(o)); gl.uniform4f(LINE.u.uC, ...o.col, o.a); gl.bindBuffer(gl.ARRAY_BUFFER, B.orb[j]); attrs([3], 3); gl.drawArrays(gl.LINES, 0, orbLines[j].length / 3); });
    gl.blendFunc(gl.ONE, gl.ONE);
    set(ATM, world); gl.enable(gl.CULL_FACE); gl.bindBuffer(gl.ARRAY_BUFFER, B.core); attrs([3, 3], 10); gl.drawArrays(gl.TRIANGLES, 0, core.length / 10); gl.disable(gl.CULL_FACE);
    packets(t);
    set(PTS, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])); gl.uniform1f(PTS.u.uPx, px); gl.uniform1f(PTS.u.uFade, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, B.stars); attrs([3, 4, 1], 8); gl.drawArrays(gl.POINTS, 0, stars.length / 8);
    gl.uniform1f(PTS.u.uFade, 0);
    set(PTS, world); gl.bindBuffer(gl.ARRAY_BUFFER, B.pkWorld); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pkWorld); attrs([3, 4, 1], 8); gl.drawArrays(gl.POINTS, 0, pkWorld.length / 8);
    ORB.forEach((o, j) => { set(PTS, tiltM(o)); gl.bindBuffer(gl.ARRAY_BUFFER, B.pkRing[j]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pkRing[j]); attrs([3, 4, 1], 8); gl.drawArrays(gl.POINTS, 0, pkRing[j].length / 8); });
  }

  size();
  const T0 = 1.5;   // scene time of the still render; the live scene starts here so the hand-over has no jump
  if (STILL) { draw(T0); window.__planetDone = true; return; }

  let raf = 0, start = 0, shown = false, visible = true;
  const loop = (now) => {
    if (!start) start = now;
    draw(T0 + (now - start) / 1000);
    if (!shown) { shown = true; box.classList.add("is-live"); }
    raf = visible ? requestAnimationFrame(loop) : 0;
  };
  const go = () => {
    new ResizeObserver(() => { size(); if (!raf) draw(T0 + (performance.now() - start) / 1000); }).observe(box);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(loop); }).observe(box);
    canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(raf); raf = 0; visible = false; box.classList.remove("is-live"); canvas.remove(); });
  };
  go();
};

// The live scene starts once the page has loaded and gone idle, so shader compiles never compete with the first paint.
// The still render (?still) draws at once.
if (new URLSearchParams(location.search).has("still")) planet();
else {
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(planet, { timeout: 2500 }) : setTimeout(planet, 300));
  if (document.readyState === "complete") idle(); else addEventListener("load", idle, { once: true });
}
