// The city I guard. A small town at night; six districts, one for each layer of the defence; an intruder who tries
// each one. Then the visitor explores. Every word shown comes from profile.json with its source; the page sends nothing
// anywhere and keeps one note on this device (that the opening was seen, so it is not forced on a second visit).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, FogExp2, HemisphereLight, DirectionalLight, SpotLight, Vector2, Vector3, Raycaster,
  ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, MathUtils,
} from "../vendor/three-0.187.0/three.module.js";
import { buildTown, R } from "./town.js";
import { makeIntruder, makeGuard, makeClerk, makeWalker } from "./people.js";
import { buildOpening, E } from "./director.js";
import { A, start as audioStart, setOn, fx, mix, crickets } from "./snd.js";

const Q = new URLSearchParams(location.search);
const CAPTURE = Q.has("capture");
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches && !Q.has("motion");
const $ = (id) => document.getElementById(id);
const body = document.body;
const h = (window.__c = { ready: false });
const SEEN = "city.opening.seen";
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// ---------------------------------------------------------------- the document is always the way out
function toDocument(why) {
  body.classList.remove("city", "boot"); h.fallback = why || "chosen";
  if (why) { const p = document.createElement("p"); p.className = "d-why"; p.textContent = why; $("doc").prepend(p); }
  if (why === CALM_WHY) { const a = document.createElement("a"); a.href = "?motion"; a.className = "go"; a.textContent = "Show the moving city anyway"; $("doc").querySelector(".d-why").after(a); }
  try { loopStop(); } catch {}
}
const CALM_WHY = "Your device asks for reduced motion, so this is the document version. It has every fact the city shows.";
$("doclink").addEventListener("click", (e) => { e.preventDefault(); toDocument(); history.pushState(null, "", "#doc"); $("doc").focus(); scrollTo(0, 0); });
for (const a of document.querySelectorAll(".back-city")) a.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", location.pathname + location.search); location.reload(); });
addEventListener("popstate", () => { if (location.hash !== "#doc" && !body.classList.contains("city")) location.reload(); });
if (location.hash === "#doc") toDocument();
else if (CALM) toDocument(CALM_WHY);
else boot().catch((err) => { console.error(err); toDocument("The 3D city could not start on this device, so here is the document. It has every fact the city shows."); });

let loopStop = () => {};

async function boot() {
  // ---------------------------------------------------------------- can this device draw it?
  const canvas = $("view");
  const probe = document.createElement("canvas").getContext("webgl2");
  if (!probe) throw new Error("no webgl2");
  const data = await (await fetch("../profile.json")).json();
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile || devicePixelRatio < 2, powerPreference: "high-performance" });
  const Qual = { ratio: Math.min(devicePixelRatio, mobile ? 1.6 : 2), shadows: true };
  renderer.setPixelRatio(Qual.ratio); renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); toDocument("The 3D view stopped on this device, so here is the document. It has every fact the city shows."); });

  const scene = new Scene(); scene.fog = new FogExp2(0x1a2740, 0.0085);
  const camera = new PerspectiveCamera(50, 1, 0.1, 900);
  const hemi = new HemisphereLight(0x2a3d63, 0x0d1018, 0.6); scene.add(hemi);
  const sun = new DirectionalLight(0x8ea7d6, 0.6); sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const town = buildTown(scene);
  scene.updateMatrixWorld(true);
  // ---------------------------------------------------------------- the people
  const intruder = makeIntruder(); scene.add(intruder.g);
  // a soft moonlit key light that keeps him readable against the dark (only during the opening)
  const key = new SpotLight(0xcfe0ff, 0, 16, 0.42, 1, 1.4); key.castShadow = false; scene.add(key, key.target);
  const guard = makeGuard(); scene.add(guard.g);
  const guardHome = town.gate.g.localToWorld(new Vector3(-0.75, 0, -0.35)); guard.place(guardHome.x, guardHome.z, 0.15, 0); guard.set("sway", 1);
  const clerk = makeClerk(); scene.add(clerk.g);
  const clerkHome = town.identity.buildings[0].localToWorld(new Vector3(0.9, 0, 1.75)); clerk.place(clerkHome.x, clerkHome.z, 0.6, 0); clerk.set("sway", 0.6);
  const walkers = [0x4a5d4a, 0x6a4a5a, 0x4a5a6e].map((c, i) => { const w = makeWalker(c); scene.add(w.g); w.lap = { r: [14.3, 9.4, 14.0][i], v: [0.07, -0.09, -0.06][i], a0: [0.4, 2.2, 4.1][i] }; return w; });
  const cast = { intruder, guard, clerk, walkers };
  const opening = buildOpening(town, cast, data.layers, data.sources);

  // ---------------------------------------------------------------- light: the night of the opening, then the visitor's own hour
  const KEYS = [
    // hour, sun direction, sun colour, sun power, sky/ground light, hemi power, fog, fog density, sky top/mid/bottom, night
    [0, [-0.6, 0.8, 0.45], 0xa9c0e8, 2.3, 0x4a62a0, 0x161b26, 1.4, 0x1c2a46, 0.0068, 0x060b1a, 0x13223f, 0x24365a, 1],
    [4.6, [-0.6, 0.8, 0.45], 0xa9c0e8, 2.3, 0x4a62a0, 0x161b26, 1.4, 0x1c2a46, 0.0068, 0x060b1a, 0x13223f, 0x24365a, 1],
    [6.3, [0.9, 0.22, 0.35], 0xffa060, 1.6, 0x8a96b8, 0x3a2f2a, 0.75, 0xc79a86, 0.010, 0x34507c, 0xd99a7a, 0xf0c09a, 0.45],
    [9.5, [0.45, 1.0, 0.6], 0xfff1d8, 2.7, 0xbfd6ff, 0x6b5a45, 1.0, 0xbcd2e6, 0.0065, 0x3f7fd1, 0x9cc4ef, 0xdbe9f5, 0],
    [16, [-0.35, 0.95, 0.5], 0xfff1d8, 2.6, 0xbfd6ff, 0x6b5a45, 1.0, 0xbcd2e6, 0.0065, 0x3f7fd1, 0x9cc4ef, 0xdbe9f5, 0],
    [18.6, [-0.95, 0.2, -0.2], 0xff8a50, 1.5, 0x7d7fa6, 0x3a2a26, 0.75, 0xc08878, 0.009, 0x2b3b6b, 0xd77c5c, 0xf0b080, 0.5],
    [20.6, [-0.6, 0.8, 0.45], 0xa9c0e8, 2.3, 0x4a62a0, 0x161b26, 1.4, 0x1c2a46, 0.0068, 0x060b1a, 0x13223f, 0x24365a, 1],
    [24, [-0.6, 0.8, 0.45], 0xa9c0e8, 2.3, 0x4a62a0, 0x161b26, 1.4, 0x1c2a46, 0.0068, 0x060b1a, 0x13223f, 0x24365a, 1],
  ];
  const ca = new Color(), cb = new Color(), dir = new Vector3();
  let hourNow = 3.23;
  function light(hour) {
    hour = ((hour % 24) + 24) % 24; hourNow = hour; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = E.sine(MathUtils.clamp((hour - a[0]) / (b[0] - a[0]), 0, 1));
    const col = (j, target) => target.copy(ca.setHex(a[j])).lerp(cb.setHex(b[j]), k);
    const num = (j) => a[j] + (b[j] - a[j]) * k;
    dir.fromArray(a[1]).lerp(new Vector3().fromArray(b[1]), k).normalize();
    sun.position.copy(dir).multiplyScalar(60); col(2, sun.color); sun.intensity = num(3);
    col(4, hemi.color); col(5, hemi.groundColor); hemi.intensity = num(6);
    col(7, scene.fog.color); scene.fog.density = num(8);
    col(9, town.sky.u.top.value); col(10, town.sky.u.mid.value); col(11, town.sky.u.bot.value);
    const night = num(12);
    town.sky.stars.material.opacity = 0.85 * night; town.sky.moon.material.opacity = 0.3 + 0.7 * night; town.sky.halo.material.opacity = 0.35 * night;
    town.setNight(night); town.tower.beam.visible = night > 0.3; town.tower.spot.visible = night > 0.3;
    town.gate.lanternLight.intensity = 14 * night; guard.lamp.intensity = 2.2 * night;
    renderer.toneMappingExposure = 1.05 + 0.25 * night;
    return night;
  }
  // the light moves the short way round the clock, so night eases into the visitor's hour
  const shortWay = (from, to, dur) => ({ t: 0, from, to: from + ((to - from) % 24 + 24) % 24, dur });
  const localHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const clock = (hr) => { hr = ((hr % 24) + 24) % 24; const H = Math.floor(hr) % 24, m = Math.floor((hr % 1) * 60); return `${String(H).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
  light(3.23);

  // ---------------------------------------------------------------- the camera: scripted in the opening, the visitor's afterwards
  const cam = { pos: new Vector3(), at: new Vector3(), // the orbit, when exploring
    target: new Vector3(0, 1, 4), theta: 0.5, phi: 0.95, radius: 44, tTarget: new Vector3(0, 1, 4), tTheta: 0.5, tPhi: 0.95, tRadius: 44, fly: null };
  function resize() {
    const w = innerWidth, hh = innerHeight; renderer.setSize(w, hh, false); camera.aspect = w / hh;
    camera.fov = camera.aspect < 0.8 ? 62 : 48;
    applyOffset();
  }
  let offNow = 0.12, offX = 0;
  function applyOffset() {
    const w = innerWidth, hh = innerHeight;
    if (camera.aspect < 0.8) camera.setViewOffset(w, hh, 0, hh * offNow, w, hh); else if (offX > 0.5) camera.setViewOffset(w, hh, offX, 0, w, hh); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();
  // in portrait, keep wide shots wide: step back along the view in proportion to how narrow the screen is
  const portraitPush = () => (camera.aspect < 0.8 ? 1 + (0.8 - camera.aspect) * 0.9 : 1);
  const _p = new Vector3(), _a = new Vector3();
  { const e = new Vector3(), ea = new Vector3(); orbitPose(e, ea, cam, false); opening.setEnd(e, ea); }
  function orbitPose(out, outAt, c = cam, push = true) {
    const r = c.radius * (push && c.radius > 25 ? portraitPush() : 1);   // only the city-wide view steps back on a narrow screen
    out.set(c.target.x + r * Math.sin(c.phi) * Math.sin(c.theta), c.target.y + r * Math.cos(c.phi), c.target.z + r * Math.sin(c.phi) * Math.cos(c.theta)); outAt.copy(c.target);
  }

  // ---------------------------------------------------------------- the places: districts, and the identity district's four buildings
  const L = Object.fromEntries(data.layers.map((l) => [l.id, l]));
  const NAMES = { identity: "The gates", network: "Roads and bridges", workload: "The factories", data: "The bank vault", detection: "The watchtowers", evidence: "The courthouse archive" };
  const PLAIN = {
    identity: "Only people and programs that prove who they are get in, they get only what they need, and no password is left lying around.",
    "identity:0": "Checking, on a schedule, who can reach what, and cutting it back to only what each person needs.",
    "identity:1": "The app proves who it is without any password that could be copied, and a fake secret shows the lock holds.",
    "identity:2": "Code is shipped without a stored password, and the pipeline can hand out only one kind of permission.",
    "identity:3": "When an AI agent asks to use a tool the answer is no unless a rule allows it, and every request goes into a log that shows tampering.",
  };
  const centre = { identity: new Vector3(0, 1.5, 19.5), network: new Vector3(0, 0.5, 12.3), workload: town.factory.g.position.clone().setY(2), data: town.bank.g.position.clone().setY(2), detection: town.tower.g.position.clone().setY(8), evidence: town.court.g.position.clone().setY(2) };
  const VIEW = {
    identity: { target: new Vector3(0, 2.4, 19.6), theta: 0.25, phi: 1.12, radius: 16 },
    network: { target: new Vector3(0, 0.5, 12.4), theta: 0.6, phi: 1.0, radius: 12 },
    workload: { target: centre.workload, theta: -0.55, phi: 1.1, radius: 14 },
    data: { target: centre.data, theta: -0.9, phi: 1.12, radius: 13 },
    detection: { target: centre.detection.clone().setY(6), theta: 0.9, phi: 1.12, radius: 24 },
    evidence: { target: centre.evidence, theta: 0.3, phi: 1.12, radius: 13 },
    overview: { target: new Vector3(0, 1, 4), theta: 0.5, phi: 0.95, radius: 44 },
  };
  town.identity.buildings.forEach((b, i) => {
    const p = b.position.clone().setY(1.8), front = b.localToWorld(new Vector3(0, 0, 1)).sub(b.position);
    VIEW["identity:" + i] = { target: p, theta: Math.atan2(front.x, front.z), phi: 1.18, radius: 7 };
  });
  const src = (id) => { const s = data.sources[id]; return s.url ? `<a class="tag" href="${s.url}" rel="noopener">${esc(s.label)}</a>` : `<span class="tag">${esc(s.label)}</span>`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ORDER = ["identity", "network", "workload", "data", "detection", "evidence"];
  const LABEL = ["Access reviews", "Managed identities", "GitHub OIDC", "Agent checkpoint"];

  function panelFor(id) {
    const [d, sub] = id.split(":"), lay = L[d], n = ORDER.indexOf(d) + 1;
    if (sub != null) {
      const w = lay.work[+sub];
      return { k: `${NAMES[d]} · ${lay.title}`, h: LABEL[+sub], html: `<p class="stmt">${esc(w.text)}</p><p class="plain">${esc(PLAIN[id])}</p><p>${src(w.src)}</p><button type="button" class="go" data-go="${d}">Back to the gates</button>` };
    }
    if (d !== "identity") {
      const extra = d === "workload" ? `<p><a class="go" href="../hall/">Go inside: the factory hall</a></p>` : "";
      return { k: `District ${n} of 6 · ${lay.title} · ${lay.question}`, h: NAMES[d], html: `<p class="stmt">${esc(lay.statement)}</p><p class="soon">This district is still being built. Its work, each item with its source, is in the document for now.</p><p><a class="go" href="#d-${d}" data-doc="d-${d}">Read it in the document</a></p>${extra}` };
    }
    const items = lay.work.map((w, i) => `<li data-i="${i}"><b>${esc(LABEL[i])}.</b> ${esc(w.text)}<br>${src(w.src)} <button type="button" class="chip" data-go="identity:${i}">Show me</button></li>`).join("");
    return { k: `District ${n} of 6 · ${lay.title} · ${lay.question}`, h: NAMES[d],
      html: `<p class="stmt">${esc(lay.statement)}</p><p class="plain">${esc(PLAIN.identity)}</p><p>${esc(lay.scene)} ${src(lay.scene_src)}</p><ul class="items">${items}</ul><p class="tools">${esc(lay.tools.join(" · "))}</p>` };
  }
  function openPanel(id) {
    const p = panelFor(id);
    $("p-k").textContent = p.k; $("p-h").textContent = p.h; $("p-body").innerHTML = p.html;
    $("panel").hidden = false; body.classList.add("panel-open"); $("cap").hidden = true; $("places").hidden = true; $("hint").hidden = true;
    $("panel").focus({ preventScroll: true }); h.panel = id;
  }
  function closePanel() { $("panel").hidden = true; body.classList.remove("panel-open"); h.panel = null; }
  $("panel-x").addEventListener("click", () => { closePanel(); flyTo("overview"); });
  $("p-body").addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (g) { flyTo(g.dataset.go, true); return; }
    const d = e.target.closest("[data-doc]"); if (d) { e.preventDefault(); toDocument(); history.replaceState(null, "", "#" + d.dataset.doc); document.getElementById(d.dataset.doc)?.scrollIntoView(); }
  });
  // the places list: every district, one tap away, by touch or keyboard
  const pl = $("pl-list");
  const placesData = [...ORDER.map((d, i) => [d, NAMES[d], `${L[d].title} · ${L[d].question}${d === "identity" ? "" : " · being built"}`]), ["overview", "The whole city", "Back to where you started"]];
  for (const [id, name, sub] of placesData) { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.dataset.go = id; b.innerHTML = `${esc(name)}<span>${esc(sub)}</span>`; li.append(b); pl.append(li); }
  const hall = document.createElement("li"); hall.innerHTML = `<a class="go wide" href="../hall/">The factory hall: defend the line</a>`; pl.append(hall);
  pl.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (!b) return; $("places").hidden = true; flyTo(b.dataset.go, b.dataset.go !== "overview"); });
  $("places-b").addEventListener("click", () => { const p = $("places"); p.hidden = !p.hidden; if (!p.hidden) { closePanel(); p.querySelector("button").focus(); } poke(); });
  $("places-x").addEventListener("click", () => { $("places").hidden = true; $("places-b").focus(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("places").hidden) { $("places").hidden = true; $("places-b").focus(); } else if (!$("panel").hidden) closePanel(); } poke(); });

  function flyTo(id, open = false) {
    const v = VIEW[id]; if (!v) return;
    if (mode === "opening") endOpening(true);
    const from = { target: cam.target.clone(), theta: cam.theta, phi: cam.phi, radius: cam.radius };
    // the shorter way round
    let th = v.theta; while (th - from.theta > Math.PI) th -= Math.PI * 2; while (th - from.theta < -Math.PI) th += Math.PI * 2;
    const dist = from.target.distanceTo(v.target) + Math.abs(from.radius - v.radius);
    cam.fly = { t: 0, dur: MathUtils.clamp(0.9 + dist * 0.025, 1.0, 2.0), from, to: { ...v, theta: th }, open: open ? id : null, lift: Math.min(8, dist * 0.12) };
    if (!open) closePanel();
    fx.whoosh(); poke();
  }

  // ---------------------------------------------------------------- input: drag to look, pinch to zoom, two fingers to turn; a tap picks a building
  const ptrs = new Map(); let downAt = null, moved = 0;
  const ray = new Raycaster(), ndc = new Vector2();
  const ripple = (x, y) => { const r = document.createElement("div"); r.className = "ripple"; r.style.left = x + "px"; r.style.top = y + "px"; body.append(r); setTimeout(() => r.remove(), 520); };
  let firstTap = false;
  const wake = () => { if (!firstTap) { firstTap = true; audioStart(); } };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); poke(); wake();
    if (ptrs.size === 1) { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = 0; ripple(e.clientX, e.clientY); fx.tap(); }
  });
  let pinch = null;
  canvas.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); poke();
    if (mode === "opening") return;
    if (ptrs.size === 1) { cam.tTheta -= dx * 0.006; cam.tPhi = MathUtils.clamp(cam.tPhi - dy * 0.005, 0.35, 1.38); cam.fly = null; }
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (pinch) { cam.tRadius = MathUtils.clamp(cam.tRadius * (pinch.d / d), 6, 70); let da = ang - pinch.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); cam.tTheta -= da; }
      pinch = { d, ang }; cam.fly = null;
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0 && downAt && moved < 12 && performance.now() - downAt.t < 600) pick(e.clientX, e.clientY);
    downAt = ptrs.size ? downAt : null;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", (e) => { ptrs.delete(e.pointerId); pinch = null; downAt = null; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (mode !== "opening") { cam.tRadius = MathUtils.clamp(cam.tRadius * Math.exp(e.deltaY * 0.0012), 6, 70); cam.fly = null; } poke(); }, { passive: false });
  for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, (e) => e.preventDefault());
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
    if (k) { cam.tTheta += k[0]; cam.tPhi = MathUtils.clamp(cam.tPhi + k[1], 0.35, 1.38); e.preventDefault(); }
    if (e.key === "+" || e.key === "=") cam.tRadius = Math.max(6, cam.tRadius * 0.85); if (e.key === "-") cam.tRadius = Math.min(70, cam.tRadius * 1.15);
  });
  function placeOf(o) { while (o) { if (o.userData.place) return o.userData.place; o = o.parent; } return null; }
  function pick(x, y) {
    if (mode === "opening") return;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    for (const hit of ray.intersectObjects(town.root.children, true)) {
      const id = placeOf(hit.object); if (id) { flyTo(id, true); return; }
      if (hit.distance > 0) break;
    }
  }

  // ---------------------------------------------------------------- the HUD
  const hud = $("hud"); hud.hidden = false;
  let capShown = -1;
  function caption(i) {
    if (i === capShown) return; capShown = i; const c = opening.caps[i] || { k: "", t: "", s: "" };
    for (const [id, v] of [["capk", c.k], ["capt", c.t], ["caps", c.s]]) { const el = $(id); el.textContent = v; el.classList.remove("fade"); if (i > 0) { void el.offsetWidth; el.classList.add("fade"); } }
  }
  let sndCapUntil = 0;
  A.caption = (text) => { $("capsnd").textContent = "[" + text + "]"; sndCapUntil = clockT + 2.2; };
  // sound captions show even with the sound off: they are captions of what is happening
  const soundB = $("sound-b");
  soundB.addEventListener("click", () => { const on = !A.on; setOn(on); soundB.setAttribute("aria-pressed", String(on)); soundB.textContent = on ? "Sound on" : "Sound off"; wake(); poke(); });
  $("skip-b").addEventListener("click", () => { wake(); endOpening(true); });
  $("replay-b").addEventListener("click", () => { wake(); closePanel(); startOpening(); });

  // ---------------------------------------------------------------- the opening, and the hand-over to exploring
  let mode = "opening", openT = 0, dawn = null, clockT = 0, afterT = 0;
  function startOpening() {
    mode = "opening"; openT = 0; opening.reset(); capShown = -1; dawn = null; light(3.23); $("cap").hidden = false;
    $("skip-b").hidden = false; $("replay-b").hidden = true; $("hint").hidden = true; closePanel(); $("places").hidden = true; poke();
  }
  function endOpening(skipped) {
    if (mode !== "opening") return;
    mode = "explore"; store.set(SEEN, "1");
    // jump the night to its end state, so a skip lands in the same city the full opening leaves
    afterT = skipped ? opening.dur + 6 : opening.dur; opening.update(afterT, 0.016); intruder.g.visible = false;
    Object.assign(cam, { theta: 0.5, phi: 0.95, radius: 44 }); cam.target.copy(VIEW.overview.target); Object.assign(cam, { tTheta: 0.5, tPhi: 0.95, tRadius: 44 }); cam.tTarget.copy(cam.target);
    if (skipped) { cam.fly = { t: 0, dur: 1.4, from: { target: new Vector3().copy(_a), theta: 0.5, phi: 0.95, radius: Math.max(10, camera.position.distanceTo(_a)) }, to: { ...VIEW.overview }, open: null, lift: 3 }; }
    if (!dawn) dawn = shortWay(hourNow, Q.has("hour") ? +Q.get("hour") : localHour(), 5);
    caption(opening.caps.length - 1);
    $("skip-b").hidden = true; $("replay-b").hidden = false; $("hint").hidden = true; poke();
    later(6, () => { if (mode === "explore") { caption(-2); $("capk").textContent = ""; $("capt").textContent = ""; $("caps").textContent = ""; if (!h.panel && $("places").hidden) $("hint").hidden = false; } });
  }
  const timers = []; const later = (d, fn) => timers.push({ at: clockT + d, fn });

  // ---------------------------------------------------------------- drawing: stop when hidden, or after 30 s with nothing to do
  let shadowTick = 0, lastPoke = 0, raf = 0, running = false, fps = 60, fpsAcc = 0, fpsN = 0, slow = 0;
  function poke() { lastPoke = clockT; if (!running && !CAPTURE && !document.hidden && body.classList.contains("city")) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); } }
  loopStop = () => { running = false; cancelAnimationFrame(raf); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) loopStop(); else poke(); });
  let last = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    frame(dt);
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; guardFps(); if (Q.has("fps")) $("clock").textContent = `${Math.round(fps)} fps · ${Qual.ratio.toFixed(2)}× · shadows ${Qual.shadows ? "every frame" : "every 4th frame"}`; }
    if (mode === "explore" && !cam.fly && clockT - lastPoke > 30) { loopStop(); return; }
    raf = requestAnimationFrame(loop);
  }
  function guardFps() {
    if (clockT < 3) return;
    if (fps < 45 && Qual.ratio > 1) { Qual.ratio = Math.max(1, Qual.ratio - 0.25); renderer.setPixelRatio(Qual.ratio); resize(); return; }
    // turning shadows off would recompile every shader (a multi-second freeze on a slow phone), so they are redrawn every fourth frame instead
    if (fps < 38 && Qual.shadows) { Qual.shadows = false; renderer.shadowMap.autoUpdate = false; return; }
    if (fps < 20) { if (++slow >= 3) toDocument("This device draws the city too slowly to enjoy, so here is the document. It has every fact the city shows."); } else slow = 0;
  }

  function frame(dt) {
    clockT += dt;
    for (let i = timers.length - 1; i >= 0; i--) if (clockT >= timers[i].at) { const t = timers[i]; timers.splice(i, 1); t.fn(); }
    if (mode === "opening") {
      openT += dt; opening.update(openT, dt);
      let ci = 0; opening.caps.forEach((c, i) => { if (openT >= c.at) ci = i; }); caption(ci);
      opening.camAt(openT, _p, _a);
      if (camera.aspect < 0.8) { const back = _p.clone().sub(_a), d = back.length(); _p.copy(_a).add(back.multiplyScalar(1 + (portraitPush() - 1) * MathUtils.clamp((d - 9) / 18, 0, 1))); }
      if (openT >= opening.marks.rise && !dawn) dawn = shortWay(3.23, Q.has("hour") ? +Q.get("hour") : localHour(), opening.dur - opening.marks.rise + 2.5);
      camera.position.copy(_p); camera.lookAt(_a);
      $("clock").textContent = Q.has("fps") ? $("clock").textContent : clock(3 + 14 / 60 + openT / 3600 * 6);
      if (openT >= opening.dur) endOpening(false);
    } else {
      if (dawn) { dawn.t += dt; const k = E.inOut(Math.min(1, dawn.t / (dawn.dur || 5))); const hr = dawn.from + (dawn.to - dawn.from) * k; light(hr); if (!Q.has("fps")) $("clock").textContent = k < 1 ? clock(hr) : `${clock(hr)} · your time`; if (k >= 1) dawn = null; }
      afterT = Math.min(opening.dur + 6, afterT + dt); opening.update(afterT, dt);
      if (cam.fly) {
        const f = cam.fly; f.t += dt; const k = E.inOut(Math.min(1, f.t / f.dur));
        cam.target.lerpVectors(f.from.target, f.to.target, k); cam.theta = MathUtils.lerp(f.from.theta, f.to.theta, k); cam.phi = MathUtils.lerp(f.from.phi, f.to.phi, k);
        cam.radius = MathUtils.lerp(f.from.radius, f.to.radius, k) + Math.sin(k * Math.PI) * f.lift;
        if (k >= 1) { cam.fly = null; cam.tTarget.copy(cam.target); cam.tTheta = cam.theta; cam.tPhi = cam.phi; cam.tRadius = cam.radius; if (f.open) openPanel(f.open); }
      } else {
        const kk = 1 - Math.exp(-6 * dt);
        cam.theta += (cam.tTheta - cam.theta) * kk; cam.phi += (cam.tPhi - cam.phi) * kk; cam.radius += (cam.tRadius - cam.radius) * kk; cam.target.lerp(cam.tTarget, kk);
      }
      orbitPose(_p, _a); camera.position.copy(_p); camera.lookAt(_a);
    }
    if (clockT > sndCapUntil) $("capsnd").textContent = "";
    { const sheet = h.panel || !$("places").hidden, k = 1 - Math.exp(-7 * dt);
      const want = camera.aspect < 0.8 ? (sheet ? 0.3 : 0.12) : 0, wantX = camera.aspect >= 0.8 && innerWidth >= 900 && sheet ? 222 : 0;
      if (Math.abs(want - offNow) > 0.002 || Math.abs(wantX - offX) > 0.5) { offNow += (want - offNow) * k; offX += (wantX - offX) * k; applyOffset(); } }
    key.intensity = mode === "opening" && intruder.g.visible ? 30 : 0;
    if (key.intensity) { const ip = intruder.g.position; key.target.position.set(ip.x, ip.y + 0.9, ip.z); key.position.set(ip.x + (camera.position.x - ip.x) * 0.25, ip.y + 6, ip.z + (camera.position.z - ip.z) * 0.25); }
    // the town lives: water, smoke, flags; the guard watches whatever matters; walkers go round
    town.update(clockT);
    const watch = mode === "opening" && intruder.g.visible && intruder.g.position.distanceTo(guard.g.position) < 14 ? intruder.g.position : camera.position;
    const toW = Math.atan2(watch.x - guard.g.position.x, watch.z - guard.g.position.z) - guard.g.rotation.y;
    guard.set("look", MathUtils.clamp(Math.atan2(Math.sin(toW), Math.cos(toW)), -1.0, 1.0), 3);
    guard.set("raiseR", mode === "opening" && openT > opening.marks.slam + 0.35 && openT < opening.marks.climb + 0.8 ? 0.85 : 0, 5);
    guard.update(dt, clockT); clerk.update(dt, clockT); intruder.update(dt, clockT);
    for (const w of walkers) { const a = w.lap.a0 + clockT * w.lap.v; const x = Math.sin(a) * w.lap.r, z = Math.cos(a) * w.lap.r; w.place(x, z, a + (w.lap.v > 0 ? Math.PI / 2 : -Math.PI / 2), dt); w.update(dt, clockT); }
    // each district sounds different: mix the beds by distance
    const cp = camera.position, near = (p, r) => Math.max(0, 1 - cp.distanceTo(p) / r);
    if (A.ctx) mix({ night: 0.9 * (hourNow < 5 || hourNow > 20 ? 1 : 0.4), gate: near(centre.identity, 18), water: near(centre.network, 16), factory: near(centre.workload, 14), vault: near(centre.data, 10), tower: near(centre.detection, 20), archive: near(centre.evidence, 10) });
    crickets(hourNow < 5 || hourNow > 20 ? 1 : 0);
    (Qual.shadows || (shadowTick = (shadowTick + 1) % 4) || (renderer.shadowMap.needsUpdate = true), renderer.render(scene, camera));
    if (!h.firstFrame) { h.firstFrame = true; $("still").classList.add("gone"); }
  }

  // ---------------------------------------------------------------- start
  body.classList.remove("boot"); $("skip-b").textContent = "Skip"; $("cap").hidden = false;
  if ((store.get(SEEN) && !Q.has("opening")) || window.__skipEarly) { mode = "opening"; endOpening(false); dawn = { t: 0, from: localHour(), to: Q.has("hour") ? +Q.get("hour") : localHour() }; }
  else startOpening();
  h.ready = true;
  Object.assign(h, {
    frame: (dt) => frame(dt), mode: () => mode, openT: () => openT, dur: opening.dur, marks: opening.marks, renderer, scene, camera, fps: () => fps,
    api: { skip: () => endOpening(true), replay: startOpening, fly: (id, open = true) => flyTo(id, open), pick, panel: () => h.panel, places: () => $("places-b").click(), sound: (on) => setOn(on), info: () => ({ running, mode, cam: [cam.theta, cam.phi, cam.radius].map((v) => +v.toFixed(3)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: Qual.ratio, shadows: Qual.shadows }) },
  });
  if (!CAPTURE) poke();
}
