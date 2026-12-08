// The city I guard. A small town at night; six districts, one for each layer of the defence; an intruder who tries
// each one. Then the visitor explores. Every word shown comes from profile.json with its source; the page sends nothing
// anywhere and keeps one note on this device (that the opening was seen, so it is not forced on a second visit).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, FogExp2, HemisphereLight, DirectionalLight, SpotLight, Vector2, Vector3, Raycaster,
  ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, MathUtils, Box3, Ray,
  InstancedMesh, CylinderGeometry, MeshBasicMaterial, AdditiveBlending, DoubleSide, Matrix4,
} from "../vendor/three-0.187.0/three.module.js";
import { buildTown, R } from "./town.js";
import { makeIntruder, makeGuard, makeClerk, makeWalker } from "./people.js";
import { buildOpening, E } from "./director.js";
import { A, start as audioStart, setOn, fx, mix, crickets } from "./snd.js";
import { buildRaids } from "./raid.js";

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
  const HERE = (u) => new URL(u, import.meta.url).href;   // files sit beside this module, whatever page loads it
  const [data, P, SHOW, RAIDS, DEF] = await Promise.all(["../profile.json", "places.json", "showme.json", "raids.json", "defences.json"].map((u) => fetch(new URL(u, import.meta.url)).then((r) => r.json())));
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
  // a cool rim from behind whatever the camera looks at, so roofs and towers stand out against the night
  const rim = new DirectionalLight(0x9db8ff, 0); rim.castShadow = false; scene.add(rim, rim.target);

  const town = buildTown(scene, P, data, DEF);
  scene.updateMatrixWorld(true);
  // ---------------------------------------------------------------- the people
  const intruder = makeIntruder(); scene.add(intruder.g); intruder.g.name = "intruder";
  // a soft moonlit key light that keeps him readable against the dark (only during the opening)
  const key = new SpotLight(0xcfe0ff, 0, 16, 0.42, 1, 1.4); key.castShadow = false; scene.add(key, key.target);
  const guard = makeGuard(); scene.add(guard.g);
  const guardHome = town.gate.g.localToWorld(new Vector3(-0.75, 0, -0.35)); guard.place(guardHome.x, guardHome.z, 0.15, 0); guard.set("sway", 1);
  const clerk = makeClerk(); scene.add(clerk.g);
  const clerkHome = town.identity.buildings[0].localToWorld(new Vector3(0.9, 0, 1.75)); clerk.place(clerkHome.x, clerkHome.z, 0.6, 0); clerk.set("sway", 0.6);
  const walkers = [0x4a5d4a, 0x6a4a5a, 0x4a5a6e].map((c, i) => { const w = makeWalker(c); scene.add(w.g); w.lap = { r: [14.3, 9.4, 14.0][i], v: [0.07, -0.09, -0.06][i], a0: [0.4, 2.2, 4.1][i] }; return w; });
  const cast = { intruder, guard, clerk, walkers };
  const opening = buildOpening(town, cast, data.layers, data.sources);
  const raids = buildRaids({ scene, town, intruder, OUT: town.dist.out, P, data, RAIDS, DEF, viewOf: (id) => VIEW[id] });
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => raids.warm(), { timeout: 4000 }); h.raidShots = raids.shots;   // each step's camera, worked out while nobody is waiting

  // ---------------------------------------------------------------- light: the night of the opening, then the visitor's own hour
  const KEYS = [
    // hour, sun direction, sun colour, sun power, sky/ground light, hemi power, fog, fog density, sky top/mid/bottom, night
    [0, [-0.6, 0.8, 0.45], 0xb4c8ee, 2.6, 0x5a74b8, 0x1c2230, 1.75, 0x22345a, 0.0062, 0x070d20, 0x172a4c, 0x30477a, 1],
    [4.6, [-0.6, 0.8, 0.45], 0xb4c8ee, 2.6, 0x5a74b8, 0x1c2230, 1.75, 0x22345a, 0.0062, 0x070d20, 0x172a4c, 0x30477a, 1],
    [6.3, [0.9, 0.22, 0.35], 0xffa060, 1.6, 0x8a96b8, 0x3a2f2a, 0.75, 0xc79a86, 0.010, 0x34507c, 0xd99a7a, 0xf0c09a, 0.45],
    [9.5, [0.45, 1.0, 0.6], 0xfff1d8, 2.7, 0xbfd6ff, 0x6b5a45, 1.0, 0xbcd2e6, 0.0065, 0x3f7fd1, 0x9cc4ef, 0xdbe9f5, 0],
    [16, [-0.35, 0.95, 0.5], 0xfff1d8, 2.6, 0xbfd6ff, 0x6b5a45, 1.0, 0xbcd2e6, 0.0065, 0x3f7fd1, 0x9cc4ef, 0xdbe9f5, 0],
    [18.6, [-0.95, 0.2, -0.2], 0xff8a50, 1.5, 0x7d7fa6, 0x3a2a26, 0.75, 0xc08878, 0.009, 0x2b3b6b, 0xd77c5c, 0xf0b080, 0.5],
    [20.6, [-0.6, 0.8, 0.45], 0xb4c8ee, 2.6, 0x5a74b8, 0x1c2230, 1.75, 0x22345a, 0.0062, 0x070d20, 0x172a4c, 0x30477a, 1],
    [24, [-0.6, 0.8, 0.45], 0xb4c8ee, 2.6, 0x5a74b8, 0x1c2230, 1.75, 0x22345a, 0.0062, 0x070d20, 0x172a4c, 0x30477a, 1],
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
    town.setNight(night); town.tower.beam.visible = night > 0.3; town.tower.spot.visible = true; town.tower.spot.userData.dayOff = night <= 0.3;   // a light that comes and goes would recompile every shader: it only dims
    town.gate.lanternLight.intensity = 14 * night; guard.lamp.intensity = 2.2 * night;
    renderer.toneMappingExposure = 1.05 + 0.32 * night; rim.userData.k = night;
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

  // ---------------------------------------------------------------- the places: six districts and their work, the civic buildings, the unfinished items
  const L = Object.fromEntries(data.layers.map((l) => [l.id, l]));
  const NAMES = { identity: "The gates", network: "Roads and bridges", workload: "The factories", data: "The bank vault", detection: "The watchtowers", evidence: "The courthouse archive" };
  const PLAIN = {
    identity: "Only people and programs that prove who they are get in, they get only what they need, and no password is left lying around.",
    network: "Nothing gets through unless it is allowed, and every setting is checked against a written standard.",
    workload: "Servers and apps are built from written recipes, and the delivery line itself refuses unsafe changes.",
    data: "Sensitive information is labelled and kept in, on computers that are up to date and follow the rules.",
    detection: "Look for the weak spots before an attacker does, and notice when someone tries.",
    evidence: "Each safeguard is matched to a rule and tested, systems can be restored, and the records let an auditor follow it all.",
    "identity:0": "Checking, on a schedule, who can reach what, and cutting it back to only what each person needs.",
    "identity:1": "The app proves who it is without any password that could be copied, and a fake secret shows the lock holds.",
    "identity:2": "Code is shipped without a stored password, and the pipeline can hand out only one kind of permission.",
    "identity:3": "When an AI agent asks to use a tool the answer is no unless a rule allows it, and every request goes into a log that shows tampering.",
  };
  const ORDER = ["identity", "network", "workload", "data", "detection", "evidence"];
  const OUT = { ...town.dist.out, ...town.fort.out };   // every place a tap can open, the defences included
  const DEFS = Object.fromEntries(DEF.defences.map((x) => [x.id, x])), BUILT = DEF.defences.filter((x) => x.state === "built");
  // a role page (iam, grc, devsecops, microsoft) lights that role's own work: a soft beam over each place whose statement carries the role's tag
  const FOCUS = data.focus[document.documentElement.dataset.focus] || data.focus["cloud-security"];
  const ROLE = FOCUS.path ? new Set(FOCUS.lead) : null;
  const forRole = (d, i) => !!ROLE && L[d].work[i].tags.some((t) => ROLE.has(t));
  const LIT = ROLE ? ORDER.filter((d) => L[d].work.some((_, i) => forRole(d, i))) : [];
  if (ROLE) {
    const ids = ORDER.flatMap((d) => L[d].work.map((_, i) => d + ":" + i)).filter((id) => OUT[id] && forRole(...id.split(":").map((x, k) => (k ? +x : x))));
    const beams = new InstancedMesh(new CylinderGeometry(0.15, 0.9, 16, 14, 1, true),
      new MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.09, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }), ids.length);
    const bx = new Box3(), c = new Vector3(), m = new Matrix4();
    ids.forEach((id, k) => { bx.setFromObject(OUT[id]); bx.getCenter(c); beams.setMatrixAt(k, m.makeTranslation(c.x, bx.max.y + 8, c.z)); });
    beams.raycast = () => {}; beams.castShadow = beams.receiveShadow = false; scene.add(beams);
  }
  const centre = { identity: new Vector3(0, 1.5, 19.5), network: new Vector3(0, 0.5, 12.3), workload: town.factory.g.position.clone().setY(2), data: town.bank.g.position.clone().setY(2), detection: town.tower.g.position.clone().setY(8), evidence: town.court.g.position.clone().setY(2) };
  const narrowScreen = () => innerWidth < innerHeight * 0.8;
  const VIEW = {
    identity: { target: new Vector3(0, 2.4, 20.6), theta: 0.25, phi: 0.98, radius: 16 },
    network: { target: new Vector3(0, 0.5, 12.4), theta: 0.6, phi: 1.0, radius: 12 },
    workload: { target: centre.workload, theta: -0.55, phi: 1.1, radius: 14 },
    data: { target: centre.data, theta: -0.9, phi: 1.12, radius: 13 },
    detection: { target: centre.detection.clone().setY(6), theta: 0.9, phi: 1.12, radius: 24 },
    evidence: { target: centre.evidence, theta: 0.3, phi: 1.12, radius: 13 },
    overview: { target: new Vector3(0, 1, 4), theta: 0.5, phi: 0.95, radius: 44 },
  };
  // every other place is looked at from in front of it: its own +z, a little above
  for (const [id, g] of Object.entries(OUT)) {
    if (VIEW[id]) continue;
    const bridge = id.startsWith("network:"), local = bridge ? new Vector3(0, 2.2, R.moatOut + 0.4) : new Vector3(0, 1.8, 0);
    // a bridge is seen from the town side (outside it is the wall); everything else from its own front
    const p = g.localToWorld(local.clone()), f = g.localToWorld(local.clone().add(new Vector3(0, 0, bridge ? -1 : 1))).sub(p);
    VIEW[id] = { target: p, theta: Math.atan2(f.x, f.z), phi: bridge ? 0.95 : 1.12, radius: (bridge ? 9 : id.startsWith("civic:clouds") ? 10 : 8) * (innerWidth < innerHeight * 0.8 ? 1.6 : 1) };   // a narrow screen steps back to keep the whole front in view
  }
  for (const [d, g] of [["workload", town.factory.g], ["data", town.bank.g], ["evidence", town.court.g]]) {
    const p = g.localToWorld(new Vector3(0, 2.2, 1.5)), f = g.localToWorld(new Vector3(0, 2.2, 2.5)).sub(p);
    VIEW[d] = { target: p, theta: Math.atan2(f.x, f.z), phi: 1.05, radius: 15 };
  }
  { const tp = town.tower.g.position; VIEW.detection = { target: new Vector3(tp.x, 5, tp.z), theta: Math.atan2(-tp.x, -tp.z), phi: 1.08, radius: 22 }; }
  if (innerWidth < innerHeight * 0.8) for (const d of ["workload", "data", "detection", "evidence"]) VIEW[d].radius *= 1.5;   // a narrow screen steps back
  VIEW["civic:clouds"] = { target: new Vector3(0, 9.6, -20.5), theta: 0, phi: 1.32, radius: innerWidth < innerHeight * 0.8 ? 16 : 12 };   // the banners on the north tower, seen from inside the town
  for (const q of P.quarters || []) {
    const c = new Vector3(); for (const id of q.places) c.add(new Box3().setFromObject(OUT[id]).getCenter(new Vector3())); c.divideScalar(q.places.length).setY(1.6);
    VIEW["quarter:" + q.id] = { target: c, theta: Math.atan2(-c.x, -c.z), phi: 1.0, radius: (narrowScreen() ? 19 : 13) };
  }
  if (OUT["def:keep"]) { const g = OUT["def:keep"], p = g.localToWorld(new Vector3(0, 3.6, 0)), f = g.localToWorld(new Vector3(0, 3.6, 1)).sub(p); VIEW["def:keep"] = { target: p, theta: Math.atan2(f.x, f.z), phi: 1.08, radius: narrowScreen() ? 19 : 13 }; }
  if (OUT["def:barbican"]) VIEW["def:barbican"] = { target: OUT["def:barbican"].position.clone().setY(2.4), theta: 0.35, phi: 1.05, radius: narrowScreen() ? 21 : 15 };
  if (OUT["def:seals"]) VIEW["def:seals"] = { target: OUT["def:seals"].position.clone().setY(1.4), theta: -0.55, phi: 1.0, radius: narrowScreen() ? 10 : 7 };
  if (OUT["def:search"]) VIEW["def:search"] = { target: OUT["def:search"].position.clone().setY(1.0), theta: 3.25, phi: 0.95, radius: narrowScreen() ? 10 : 7 };
  if (OUT["def:horse"]) VIEW["def:horse"] = { target: OUT["def:horse"].position.clone().setY(1.8), theta: 0.5, phi: 1.1, radius: narrowScreen() ? 13 : 9 };
  if (OUT["def:rings"]) VIEW["def:rings"] = { target: new Vector3(0, 1.6, 9.0), theta: 0.12, phi: 0.82, radius: narrowScreen() ? 24 : 17 };
  for (const [id, th, ph, r] of [["def:inspector", 0.15, 0.55, 8], ["def:well", 0.3, 0.85, 8], ["def:walls", -0.55, 0.95, 7]]) if (OUT[id]) { const g = OUT[id], p = g.localToWorld(new Vector3(0, 1.2, 0)), f = g.localToWorld(new Vector3(0, 1.2, 1)).sub(p); VIEW[id] = { target: p, theta: Math.atan2(f.x, f.z) + th, phi: ph, radius: narrowScreen() ? r * 1.5 : r }; }
  if (OUT["def:stores"]) { VIEW["def:stores"] = { target: new Vector3(-17.3, 1.2, 10.0), theta: Math.atan2(17.3, -10.0) - 0.9, phi: 0.5, radius: narrowScreen() ? 17 : 12 }; }
  if (OUT["def:beacons"]) VIEW["def:beacons"] = { target: new Vector3(-62, 6, -36), theta: Math.atan2(62, 36), phi: 1.22, radius: narrowScreen() ? 62 : 46 };
  VIEW["data:0"] = { target: town.bank.g.localToWorld(new Vector3(0, 2, 1.8)), theta: VIEW.data.theta, phi: 1.12, radius: 10 };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const src = (id) => { const s = data.sources[id]; return s.url && s.released !== false ? `<a class="tag" href="${s.url}" rel="noopener">${esc(s.label)}</a>` : `<span class="tag">${esc(s.label)}</span>`; };
  // where it happened, from the kind of its source: practice is a real job, a repository is a lab
  const where = (id) => { const k = data.sources[id].kind, unrel = data.sources[id].released === false;
    const w = k === "practice" ? "real job" : k === "repo" ? "lab" : "not stated";
    return `<span class="where w-${w.replace(" ", "-")}">${w}${unrel ? " · not yet published" : ""}</span>`; };
  const label = (d, i) => P.items[d][i].label;
  const showBtn = (id) => `<button type="button" class="chip" data-go="${id}">Show me</button>`;
  const backBtn = (d) => `<button type="button" class="go" data-go="${d}">Back to ${esc(NAMES[d].replace(/^The /, "the "))}</button>`;
  const stat = (i) => data.subject.stats[i];
  const COUNTED = { "workload:0": [2, "boxes in the yard, one for each microservice"], "data:3": [3, "lit screens on the shelves, one for each device"] };
  const counted = (i, what) => { const s = stat(i), n = P.civic.concat(P.items.workload, P.items.data).find((x) => x.count && x.count.stat === i).count.n;
    return `<p class="count"><b>${esc(s.figure)}</b> ${esc(s.label)}. <span>Count them: ${n} ${esc(what)}.${s.figure.endsWith("+") ? ` The figure is ${esc(s.figure)}, so the city shows ${n}, not more.` : ""}</span></p>`; };

  // ---------------------------------------------------------------- the fortified city: a defence, what it did, where it comes from, its cloud equivalent, my proof
  const defsAt = (place) => DEF.defences.filter((x) => x.at === place);
  const proofLi = (ref) => { const [d, i] = ref.split(":"), w = L[d].work[+i]; return `<li><b>${esc(label(d, +i))}.</b> ${esc(w.text)}<br>${where(w.src)} ${src(w.src)} ${showBtn(ref)}</li>`; };
  function defPanel(id) {
    const x = DEFS[id], built = x.state === "built";
    const go = x.at.startsWith("fort:") ? "" : `<p><button type="button" class="go" data-go="${x.at}">Go to ${esc(NAMES[x.at].replace(/^The /, "the "))}</button></p>`;
    return { k: built ? "A defence · built and manned · my work" : "A defence · known, not built by me yet", h: x.name, html:
      `<table class="nums def"><tbody><tr><th>What it did</th><td>${esc(x.did)}</td></tr><tr><th>Where it comes from</th><td>${esc(x.origin.text)} <a href="${x.origin.url}" rel="noopener">source</a></td></tr>` +
      `<tr><th>The cloud equivalent</th><td>${esc(x.cloud)}</td></tr></tbody></table>` +
      (built ? `<h3>My proof</h3><ul class="items">${x.proof.map(proofLi).join("")}</ul>` : `<p class="soon">Not built by me yet. It is drawn as an outline at the edge of town, with no promise attached.</p>`) +
      go + `<p class="sw-help">${esc(DEF.honesty)}</p><p><button type="button" class="go ghost" data-panel="defences">All the defences</button></p>` };
  }
  function defencesPanel() {
    const li = (x) => `<li><b>${esc(x.name)}.</b> ${esc(x.cloud)} <button type="button" class="chip" data-go="${x.at.startsWith("fort:") ? "def:" + x.id : x.at}"${x.at.startsWith("fort:") ? "" : ` data-def="${x.id}"`}>Show me</button></li>`;
    const known = DEF.defences.filter((x) => x.state === "known");
    return { k: "The fortified city", h: "The defences", html: `<p class="honest">${esc(DEF.honesty)}</p>` +
      `<p>${BUILT.length} built and manned, each linked to my work · ${known.length} known, not built by me yet.</p><p><button type="button" class="go" data-tour>Take the 60-second tour</button></p>` +
      `<h3>Built and manned</h3><ul class="items">${BUILT.map(li).join("")}</ul><h3>Known, not built by me yet</h3><ul class="items">${known.map(li).join("")}</ul>` };
  }
  function panelFor(id) {
    const [d, sub] = id.split(":");
    if (id === "defences") return defencesPanel();
    if (d === "def") return defPanel(sub);
    if (id === "raids") return raidsPanel();
    if (id === "raid:result") return resultPanel(lastResult);
    if (d === "quarter") return quarterPanel(sub);
    if (d === "civic") return civicPanel(sub);
    if (d === "open") { const o = data.poam[P.open[+sub].poam];
      return { k: "Under scaffolding · not finished", h: o.id, html: `<p class="stmt">${esc(o.item)}</p><p class="soon">This is an open item: it is listed in the profile as not finished, and is shown here as not finished.</p><p>${where(o.src)} ${src(o.src)}</p><p><button type="button" class="go" data-go="civic:open">All the open items</button></p>` }; }
    const lay = L[d], n = ORDER.indexOf(d) + 1;
    if (sub != null) {
      const w = lay.work[+sub], sm = SHOW.show[id], c = COUNTED[id];
      const ev = sm.evidence.length ? `<ul class="ev">${sm.evidence.map((e) => `<li><a href="${e.url}" rel="noopener">${esc(e.text)}</a></li>`).join("")}</ul>` : `<p class="none">No public artifact.</p>`;
      return { k: `${NAMES[d]} · ${lay.title}`, h: label(d, +sub),
        html: `<p class="meta">${where(w.src)} ${src(w.src)}</p>` +
          (sm.problem ? `<h3>The problem</h3><p>${esc(sm.problem)}</p>` : "") +
          `<h3>What I did</h3><p class="stmt">${esc(w.text)}</p>` + (PLAIN[id] ? `<p class="plain">${esc(PLAIN[id])}</p>` : "") +
          `<h3>The result</h3><p>${esc(sm.result)}</p>` + (c ? counted(c[0], c[1]) : "") +
          `<h3>The evidence</h3>${ev}<h3>The limits</h3><p>${esc(sm.limits)}</p>${backBtn(d)}` };
    }
    const items = lay.work.map((w, i) => [w, i]).sort((a, b) => forRole(d, b[1]) - forRole(d, a[1])).map(([w, i]) => `<li${forRole(d, i) ? ' class="for-role"' : ""}><b>${esc(label(d, i))}.</b> ${esc(w.text)}<br>${where(w.src)} ${src(w.src)} ${showBtn(d + ":" + i)}</li>`).join("");
    const extra = d === "workload" ? counted(2, COUNTED["workload:0"][1]) + `<p><a class="go" href="${HERE("../hall/")}">Go inside: the factory hall</a></p>` : d === "data" ? counted(3, COUNTED["data:3"][1]) : d === "evidence" ? numbersHtml() : "";
    const here = defsAt(d).map((x) => `<p class="def-here">The defence here: <button type="button" class="chip" data-panel="def:${x.id}">${esc(x.name)}</button> ${esc(x.cloud)}</p>`).join("");
    return { k: `District ${n} of 6 · ${lay.title} · ${lay.question}`, h: NAMES[d],
      html: here + `<p class="stmt">${esc(lay.statement)}</p><p class="plain">${esc(PLAIN[d])}</p><p>${esc(lay.scene)} ${where(lay.scene_src)} ${src(lay.scene_src)}</p><ul class="items">${items}</ul><p class="tools">${esc(lay.tools.join(" · "))}</p>${extra}` };
  }
  // ---------------------------------------------------------------- red team, blue team: the switchboard, the five break-ins, the repairs
  const sw = Object.fromEntries(RAIDS.switches.map((l) => [l, true]));
  let raidPick = RAIDS.raids[0].id, lastResult = null;
  const placeName = (ref) => { const [d, i] = ref.split(":"); return label(d, +i); };
  const MARK = { recorded: "recorded", "real rule": "real rule", model: "model" };
  const markTag = (m) => `<span class="mark m-${m.replace(" ", "-")}">${MARK[m]}</span>`;
  function raidsPanel() {
    raids.prefer(raidPick);
    const raid = RAIDS.raids.find((r) => r.id === raidPick), route = new Set(raid.steps.map((s) => s.layer));
    return { k: "Attack and defend", h: "Try a break-in", html:
      `<p class="honest">${esc(RAIDS.honesty)}</p>` +
      `<h3>1 · Choose the attack</h3><div class="attacks" role="group" aria-label="The attack">${RAIDS.raids.map((r) => `<button type="button" class="att" data-raid="${r.id}" aria-pressed="${r.id === raidPick}"><b>${esc(r.title)}</b><span>${esc(r.plain)}</span></button>`).join("")}</div>` +
      `<h3>2 · The switchboard: one switch per layer</h3><p class="sw-help">Everything is on. Switch a layer off and run it again: he gets further, and you see what would have been lost. Detection and Evidence do not block him: they raise the alarm and keep the proof.</p>` +
      `<ul class="switches">${RAIDS.switches.map((l) => `<li><button type="button" class="sw" data-sw="${l}" aria-pressed="${sw[l]}"><span class="knob" aria-hidden="true"></span><b>${esc(L[l].title)}</b><span>${esc(NAMES[l])}${route.has(l) ? "" : " · this attack does not pass here"}</span><i>${sw[l] ? "on" : "off"}</i></button></li>`).join("")}</ul>` +
      `<p><button type="button" class="go wide" data-run>Run the break-in</button></p>` +
      `<h3>The route of this attack</h3><ol class="route">${raid.steps.map((s) => `<li><b>${esc(L[s.layer].title)}</b> · ${esc(placeName(s.ref))} ${markTag(s.mark)}</li>`).join("")}</ol>` +
      repairsHtml() };
  }
  function repairsHtml() {
    const R = SHOW.repairs, gaps = R.open.reduce((t, x) => t + x.gaps, 0);
    return `<h3>Defend: the repairs</h3><p>I attack my own tools too. So far ${gaps} gaps have been found in ${R.open.length} of them, and each has a fix with its own test, waiting for review. Each gap is described here once its fix is accepted into the tool.</p>` +
      `<ul class="items">${R.open.map((x) => `<li>${esc(x.repo)}: ${x.gaps} gap${x.gaps > 1 ? "s" : ""}, fix waiting for review</li>`).join("")}${R.merged.map((x) => `<li>${esc(x.repo)}: ${x.gaps} gap${x.gaps > 1 ? "s" : ""}, fixed</li>`).join("")}</ul>`;
  }
  const DID = { stopped: "stopped him", through: "let him through", seen: "saw him: an alert is raised", unseen: "did not see him", recorded: "wrote it down", unrecorded: "kept no record" };
  function resultPanel(res) {
    if (!res) return raidsPanel();
    const n = res.raid.steps.length, at = res.stopped ? res.raid.steps.indexOf(res.stopped) + 1 : 0;
    const head = res.stopped ? `Stopped at step ${at} of ${n}: ${placeName(res.stopped.ref)}, in the ${L[res.stopped.layer].title.toLowerCase()} layer.` : `Nothing on this route stopped him. What would have been lost: ${res.raid.prize}`;
    const rows = res.log.map((x, i) => { const s = x.st, src = s.ref.split(":"), w = L[src[0]].work[+src[1]];
      const ev = s.evidence ? `${res.sw[s.layer] ? "" : "with the layer on: "}<a href="${s.evidence.url}" rel="noopener">${esc(s.evidence.text)}</a>` : "";
      const said = s.mark === "real rule" && x.rule ? `<br><small>${res.sw[s.layer] ? "The rule said" : "The rule, run anyway, said"}: ${esc(x.rule.said)}${res.sw[s.layer] ? "" : ". The layer was switched off, so its answer was not used."}</small>` : "";
      return `<tr><th scope="row">${i + 1} · ${esc(L[s.layer].title)} <small>switch ${res.sw[s.layer] ? "on" : "off"}</small></th><td>${esc(placeName(s.ref))} ${DID[x.outcome] || ""}. ${(res.sw[s.layer] ? markTag(s.mark) : markTag("model"))}${said}<br><small>${ev}${ev ? " · " : ""}where I did this: ${where(w.src)} ${src_(w.src)}</small></td></tr>`; }).join("");
    return { k: `After action · ${res.raid.title}`, h: res.stopped ? "Stopped" : "It got through", html:
      `<p class="stmt">${esc(head)}</p>` + ((res.stopped ? res.lost : res.lost.filter((x) => x !== res.raid.prize)).length ? `<p class="lost">Lost on the way: ${(res.stopped ? res.lost : res.lost.filter((x) => x !== res.raid.prize)).map(esc).join(" ")}</p>` : "") +
      `<p class="aa-line">Switches: ${RAIDS.switches.map((l) => `${esc(L[l].title)} ${res.sw[l] ? "on" : "off"}`).join(" · ")}</p>` +
      `<table class="nums aa"><tbody>${rows}</tbody></table><p class="sw-help">${markTag("recorded")} shown in my lab's records · ${markTag("real rule")} my tool's own rule, run in your browser · ${markTag("model")} an illustration, not a test</p>` +
      `<p><button type="button" class="go" data-run>Run it again</button> <button type="button" class="go ghost" data-panel="raids">Change the switches</button></p>` };
  }
  function quarterPanel(qid) {
    const q = P.quarters.find((x) => x.id === qid);
    const items = q.places.map((id) => { const [d, i] = id.split(":"), w = L[d].work[+i];
      return `<li><b>${esc(label(d, +i))}.</b> ${esc(w.text)}<br><span class="tag">${esc(L[d].title)} layer · ${esc(NAMES[d])}</span> ${where(w.src)} ${src(w.src)} ${showBtn(id)}</li>`; }).join("");
    return { k: "A quarter of the city", h: q.label, html: `<p class="stmt">${esc(q.plain)}</p><ul class="items">${items}</ul>` +
      `<p><button type="button" class="go" data-raid-go="prompt">Try a break-in: a poisoned instruction to an AI</button></p>` +
      `<p><a class="go ghost" href="${HERE("../")}">Try to beat my machines</a></p>` };
  }
  const src_ = (id) => src(id);
  function numbersHtml() {
    return `<h3>Numbers you can check</h3><table class="nums"><tbody>${SHOW.numbers.map((x) => `<tr><th>${esc(x.what)}</th><td><a href="${x.link}" rel="noopener">${esc(x.value)}</a><br><small>${esc(x.how)}</small></td></tr>`).join("")}</tbody></table>` +
      `<h3>Tests, re-run on ${esc(SHOW.run_on)}</h3><table class="nums"><tbody>${SHOW.tests.map((t) => `<tr><th>${esc(data.sources[t.src].label)}</th><td>${esc(t.result)}<br><small><a href="${t.url}" rel="noopener">commit ${t.commit.slice(0, 7)}</a> · ${esc(t.command)}</small></td></tr>`).join("")}</tbody></table>`;
  }
  function civicPanel(id) {
    const c = P.civic.find((x) => x.id === id);
    if (id === "open") return { k: "Around town", h: "Unfinished work", html: `<p>${["No", "One", "Two", "Three", "Four", "Five"][data.poam.length] ?? data.poam.length} buildings are under scaffolding. Each is an item the profile lists as not finished.</p><ul class="items">${data.poam.map((o, i) => `<li><b>${esc(o.id)}.</b> ${esc(o.item)}<br>${where(o.src)} ${src(o.src)} <button type="button" class="chip" data-go="open:${i}">Show me</button></li>`).join("")}</ul>` };
    const k = "Around town";
    if (id === "townhall") return { k, h: c.label, html: `<p>Leadership, as the profile records it.</p><ul class="items">${data.leadership.map((x) => `<li>${esc(x.text)}<br>${where(x.src)} ${src(x.src)}</li>`).join("")}</ul>` };
    if (id === "history") return { k, h: c.label, html: `<p>Four eras, newest first.</p><ol class="items eras">${data.timeline.map((t) => `<li><b>${esc(t.from)} – ${esc(t.to)}</b><br>${esc(t.title)}. ${esc(t.scope)}</li>`).join("")}</ol>${counted(0, "lamps by the door, one for each year")}` };
    if (id === "school") { const e = data.subject.education; return { k, h: c.label, html: `<p class="stmt">${esc(e.name)}</p><p>${esc(e.detail)}</p>` }; }
    if (id === "post") { const x = data.subject.contact; return { k, h: c.label, html: `<p>${esc(data.subject.location)}</p><p><a class="go" href="${esc(x.linkedin)}" rel="noopener">${esc(x.linkedin.replace("https://www.", ""))}</a></p><p><a class="go" href="${esc(x.github)}" rel="noopener">${esc(x.github.replace("https://", ""))}</a></p>` }; }
    if (id === "news") return { k, h: c.label, html: `<p>Field notes: what was built, what broke and what was fixed, written as it happened.</p><p><a class="go" href="${HERE("../../journal/")}">Read the field notes</a></p>` };
    if (id === "clouds") return { k, h: c.label, html: counted(1, "banners on the north tower, one for each cloud, named in plain text") };
  }
  function openPanel(id, redraw = false) {
    const p = panelFor(id), keep = redraw && h.panel === id ? { top: $("panel").scrollTop, focus: document.activeElement?.dataset } : null;
    $("p-k").textContent = p.k; $("p-h").textContent = p.h; $("p-body").innerHTML = p.html; $("panel").scrollTop = keep ? keep.top : 0;
    $("panel").hidden = false; body.classList.add("panel-open"); $("cap").hidden = true; $("places").hidden = true; $("hint").hidden = true;
    h.panel = id;
    if (keep?.focus) { const k = Object.entries(keep.focus)[0]; const el = k && $("p-body").querySelector(`[data-${k[0].replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${k[1]}"]`); if (el) { el.focus({ preventScroll: true }); return; } }
    $("panel").focus({ preventScroll: true });
  }
  function closePanel() { $("panel").hidden = true; body.classList.remove("panel-open"); h.panel = null; }
  $("panel-x").addEventListener("click", () => { closePanel(); flyTo("overview"); });
  $("p-body").addEventListener("click", (e) => {
    const r = e.target.closest("[data-raid]"); if (r) { raidPick = r.dataset.raid; openPanel("raids", true); fx.tap(); return; }
    const s = e.target.closest("[data-sw]"); if (s) { const l = s.dataset.sw; sw[l] = !sw[l]; openPanel("raids", true); fx.lamp(sw[l]); A.caption(`the ${L[l].title.toLowerCase()} switch is ${sw[l] ? "on" : "off"}`); return; }
    if (e.target.closest("[data-run]")) { startRaid(); return; }
    const pn = e.target.closest("[data-panel]"); if (pn) { openPanel(pn.dataset.panel); return; }
    if (e.target.closest("[data-tour]")) { startTour(); return; }
    const df = e.target.closest("[data-def]"); if (df) { const x = DEFS[df.dataset.def]; flyTo(x.at, false); later(1.6, () => openPanel("def:" + x.id)); return; }
    const rg = e.target.closest("[data-raid-go]"); if (rg) { raidPick = rg.dataset.raidGo; openPanel("raids"); return; }
    const g = e.target.closest("[data-go]"); if (g) { const id = g.dataset.go; if (id === "civic:open") openPanel(id); else flyTo(id, true); return; }
    const d = e.target.closest("[data-doc]"); if (d) { e.preventDefault(); toDocument(); history.replaceState(null, "", "#" + d.dataset.doc); document.getElementById(d.dataset.doc)?.scrollIntoView(); }
  });
  // the places list: every district and every civic building, one tap away, by touch or keyboard
  const pl = $("pl-list");
  const group = (t) => { const li = document.createElement("li"); li.className = "pl-g"; li.textContent = t; pl.append(li); };
  const entry = (id, name, sub) => { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.dataset.go = id; b.innerHTML = `${esc(name)}<span>${esc(sub)}</span>`; li.append(b); pl.append(li); };
  const district = (d) => entry(d, NAMES[d], `${L[d].title} · ${L[d].question}`);
  if (ROLE) { group(`Lit for ${FOCUS.label}`); LIT.forEach(district); group("The other districts"); ORDER.filter((d) => !LIT.includes(d)).forEach(district); }
  else { group("The six districts"); ORDER.forEach(district); }
  group("Around town");
  for (const c of P.civic) entry("civic:" + c.id, c.label, c.sub);
  entry("civic:open", "Unfinished work", `${data.poam.length} open items, under scaffolding`);
  group("The fortified city");
  entry("defences", "The defences", `${BUILT.length} built and manned, ${DEF.defences.length - BUILT.length} known, not built by me yet`);
  entry("tour", "Take the tour", "60 seconds, the defences that are my work");
  group("Attack and defend");
  entry("raids", "Try a break-in", "pick an attack, switch layers off, see what gets through");
  for (const q of P.quarters || []) entry("quarter:" + q.id, q.label, q.sub);
  entry("overview", "The whole city", "Back to where you started");
  const link = (href, t) => { const li = document.createElement("li"); li.innerHTML = `<a class="go wide" href="${href}">${esc(t)}</a>`; pl.append(li); };
  link(HERE("../hall/"), "The factory hall: defend the line");
  link(HERE("../../breach/"), "Try to breach the lab: recorded evidence");
  group("The same city, for one role");
  for (const f of Object.values(data.focus)) if (f !== FOCUS) link(HERE("../../" + (f.path ? f.path + "/" : "")), f.path ? f.label : "Every role (home)");
  pl.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (!b) return; $("places").hidden = true; if (b.dataset.go === "tour") { startTour(); return; } if (b.dataset.go === "civic:open" || b.dataset.go === "raids" || b.dataset.go === "defences") { if (mode === "opening") endOpening(true); openPanel(b.dataset.go); return; } flyTo(b.dataset.go, b.dataset.go !== "overview"); });
  $("places-b").addEventListener("click", () => { const p = $("places"); p.hidden = !p.hidden; if (!p.hidden) { closePanel(); p.querySelector("button").focus(); } poke(); });
  $("contact-b").addEventListener("click", () => { wake(); flyTo("civic:post", true); });
  $("raid-b").addEventListener("click", () => { wake(); if (mode === "opening") endOpening(true); if (mode === "raid") return; $("places").hidden = true; openPanel("raids"); poke(); });
  $("places-x").addEventListener("click", () => { $("places").hidden = true; $("places-b").focus(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("places").hidden) { $("places").hidden = true; $("places-b").focus(); } else if (!$("panel").hidden) closePanel(); } poke(); });

  // a close view must see its building: try a few heights, distances and angles, and keep the first with a clear line
  const clear = new Set(["overview", "identity", "network", "def:inspector", "def:walls", "def:stores", "def:rings", "def:beacons", "def:seals", "def:search"]);   // views set by hand
  // blockers are boxes, not meshes: every building, landmark and house, so the search costs a few hundred box tests, not a frame
  const blockers = [];
  for (const [id, g] of Object.entries(OUT)) if (id !== "def:rings" && id !== "def:beacons") blockers.push({ id, g, box: new Box3().setFromObject(g) });   // a ring of wall or a chain of hills is no box
  for (const g of [town.factory.g, town.bank.g, town.court.g, town.gate.g]) blockers.push({ g, box: new Box3().setFromObject(g) });
  for (const l of town.houses.lots) { const r = Math.max(l.w, l.d) * 0.6; blockers.push({ box: new Box3(new Vector3(l.x - r, 0, l.z - r), new Vector3(l.x + r, l.h + l.w * 0.9, l.z + r)) }); }
  const LAND = { workload: town.factory.g, data: town.bank.g, detection: town.tower.g, evidence: town.court.g };
  function clearView(id) {
    if (clear.has(id) || !(OUT[id] || LAND[id])) return; clear.add(id);
    const v = VIEW[id], own = OUT[id] || LAND[id], cp = new Vector3(), dir = new Vector3(), hit = new Vector3(), rc = new Ray();
    for (const phi of [v.phi, 1.0, 0.86, 0.72, 0.6]) for (const dr of [0, 1.5, 3.5]) for (const dt of [0, 0.3, -0.3, 0.6, -0.6]) {
      const c = { target: v.target, theta: v.theta + dt, phi, radius: v.radius + dr }; orbitPose(cp, _a, c, false);
      dir.copy(cp).sub(v.target); const dist = dir.length(); dir.normalize(); rc.set(v.target.clone().addScaledVector(dir, 0.8), dir);
      if (!blockers.some((b) => b.g !== own && rc.intersectBox(b.box, hit) && hit.distanceTo(rc.origin) < dist - 0.8)) { Object.assign(v, { theta: c.theta, phi, radius: c.radius }); return; }
    }
  }
  function flyTo(id, open = false) {
    clearView(id);
    const v = VIEW[id]; if (!v) return;
    if (mode === "opening") endOpening(true);
    if (id === "def:beacons") town.fort.beacons?.light(1.4);   // the chain is shown doing what it is for
    if (mode === "raid") endRaid(false);
    flyView(v, open ? id : null);
  }
  function flyView(v, open = null) {
    const from = { target: cam.target.clone(), theta: cam.theta, phi: cam.phi, radius: cam.radius };
    // the shorter way round
    let th = v.theta; while (th - from.theta > Math.PI) th -= Math.PI * 2; while (th - from.theta < -Math.PI) th += Math.PI * 2;
    const dist = from.target.distanceTo(v.target) + Math.abs(from.radius - v.radius);
    cam.fly = { t: 0, dur: MathUtils.clamp(0.9 + dist * 0.025, 1.0, 2.0), from, to: { ...v, theta: th }, open, lift: Math.min(8, dist * 0.12) };
    if (!open) closePanel();
    fx.whoosh(); poke();
  }

  // ---------------------------------------------------------------- input: drag to look, pinch to zoom, two fingers to turn; a tap picks a building
  const ptrs = new Map(); let downAt = null, moved = 0;
  const ray = new Raycaster(), ndc = new Vector2();
  const ripple = (x, y) => { const r = document.createElement("div"); r.className = "ripple"; r.style.left = x + "px"; r.style.top = y + "px"; body.append(r); setTimeout(() => r.remove(), 520); };
  let firstTap = false;
  // opening the sound device can take a quarter of a second, so the tap is answered on screen first; a browser that
  // wants a fresh gesture to unlock sound (Safari) gets it from the next tap
  const wake = () => { if (!firstTap) { firstTap = true; requestAnimationFrame(() => setTimeout(audioStart, 0)); addEventListener("pointerup", () => A.ctx?.state === "suspended" && A.ctx.resume(), { passive: true }); } };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); poke(); wake();
    if (ptrs.size === 1) { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = 0; ripple(e.clientX, e.clientY); fx.tap(); }
    if (mode === "tour") endTour();
  });
  let pinch = null;
  canvas.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); poke();
    if (mode !== "explore") return;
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
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (mode === "explore") { cam.tRadius = MathUtils.clamp(cam.tRadius * Math.exp(e.deltaY * 0.0012), 6, 70); cam.fly = null; } poke(); }, { passive: false });
  for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, (e) => e.preventDefault());
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
    if (k) { cam.tTheta += k[0]; cam.tPhi = MathUtils.clamp(cam.tPhi + k[1], 0.35, 1.38); e.preventDefault(); }
    if (e.key === "+" || e.key === "=") cam.tRadius = Math.max(6, cam.tRadius * 0.85); if (e.key === "-") cam.tRadius = Math.min(70, cam.tRadius * 1.15);
  });
  function placeOf(o) { while (o) { if (o.userData.place) return o.userData.place; o = o.parent; } return null; }
  function pick(x, y) {
    if (mode !== "explore") return;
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
  $("skip-b").addEventListener("click", () => { wake(); if (mode === "raid") endRaid(false); else if (mode === "tour") endTour(); else endOpening(true); });
  $("tour-b").addEventListener("click", () => { wake(); if (mode === "tour") endTour(); else startTour(); });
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
  // the tour: sixty seconds, the built defences only, each with its cloud equivalent in one line
  let tour = null;
  const tourStops = () => BUILT.map((x) => ({ x, v: VIEW["def:" + x.id] || VIEW[x.at] })).filter((s) => s.v);
  function startTour() {
    if (mode === "opening") endOpening(true); if (mode === "raid") endRaid(false);
    closePanel(); $("places").hidden = true; $("hint").hidden = true;
    const stops = tourStops(); tour = { stops, i: -1, t: 0, each: 60 / stops.length };
    mode = "tour"; body.classList.add("touring"); $("cap").hidden = false; $("capm").textContent = DEF.honesty; $("capm").hidden = false;
    $("skip-b").textContent = "End the tour"; $("skip-b").hidden = false; $("replay-b").hidden = true; body.classList.add("raiding");
    h.tour = true; poke(); wake();
  }
  function endTour() {
    if (mode !== "tour") return;
    mode = "explore"; tour = null; h.tour = false; body.classList.remove("raiding", "touring");
    $("capm").hidden = true; $("skip-b").hidden = true; $("skip-b").textContent = "Skip"; $("replay-b").hidden = false;
    caption(-2); for (const id of ["capk", "capt", "caps"]) $(id).textContent = "";
    flyTo("overview"); poke();
  }
  function tourStep(dt) {
    tour.t += dt; const i = Math.floor(tour.t / tour.each);
    if (i >= tour.stops.length) { endTour(); return; }
    if (i !== tour.i) { tour.i = i; const s = tour.stops[i]; clearView(s.x.at.startsWith("fort:") ? "def:" + s.x.id : s.x.at); flyView(s.v); if (s.x.id === "beacons") town.fort.beacons?.light(1.4);
      capShown = -4; const c = { capk: `Defence ${i + 1} of ${tour.stops.length} · built and manned · my work`, capt: s.x.name, caps: s.x.cloud };
      for (const [id, v] of Object.entries(c)) { const el = $(id); el.textContent = v; el.classList.remove("fade"); void el.offsetWidth; el.classList.add("fade"); } }
  }
  let lastShot = null, shake = 0, raidCap = "";
  const _sw = new Vector3();
  function startRaid() {
    if (mode === "opening") endOpening(true);
    closePanel(); $("places").hidden = true; $("hint").hidden = true;
    mode = "raid"; raids.start(raidPick, sw); lastShot = null; raidCap = "";
    $("cap").hidden = false; $("capm").textContent = RAIDS.honesty; $("capm").hidden = false;
    $("skip-b").textContent = "Stop the break-in"; $("skip-b").hidden = false; $("replay-b").hidden = true; $("raid-b").hidden = true; body.classList.add("raiding");
    h.raid = raidPick; poke(); wake();
  }
  function endRaid(show) {
    if (mode !== "raid") return;
    const res = raids.run?.result; raids.stop(); mode = "explore"; shake = 0; h.raid = null;
    $("capm").hidden = true; $("skip-b").hidden = true; $("skip-b").textContent = "Skip"; $("replay-b").hidden = false; $("raid-b").hidden = false; body.classList.remove("raiding");
    caption(-2); for (const id of ["capk", "capt", "caps"]) $(id).textContent = "";
    if (show && res) { lastResult = res; h.result = res; openPanel("raid:result"); }
    poke();
  }
  function raidCaption() {
    const c = raids.caption(); if (!c) return;
    const key = c.k + "|" + c.t + "|" + c.s; if (key === raidCap) return;
    const fresh = !raidCap.startsWith(c.k + "|" + c.t); raidCap = key; capShown = -3;
    for (const [id, v] of [["capk", c.k], ["capt", c.t], ["caps", c.s]]) { const el = $(id); if (el.textContent === v) continue; el.textContent = v; el.classList.remove("fade"); if (fresh || id === "caps") { void el.offsetWidth; el.classList.add("fade"); } }
  }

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
      if (mode === "tour") tourStep(dt);
      {   // the searchlight sweeps the town all night; a break-in's watchtower step takes it over
        const tw = town.tower, a = clockT * 0.16, off = tw.spot.userData.dayOff; _sw.set(Math.sin(a) * 11 - 3, 0, Math.cos(a) * 11 - 1);
        tw.head.lookAt(_sw); tw.spot.intensity = off ? 0 : 420; tw.beam.material.opacity = 0.085; tw.pool.position.set(_sw.x, 0.06, _sw.z); tw.pool.material.opacity = off ? 0 : 0.28; }
      if (mode === "raid") {
        const r = raids.update(dt);
        if (r && r.shot !== lastShot) { lastShot = r.shot; flyView(r.shot); }
        shake = r ? r.shake : 0; raidCaption();
        if (raids.run?.done) endRaid(true);
      } else if (mode !== "tour") { afterT = Math.min(opening.dur + 6, afterT + dt); opening.update(afterT, dt); }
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
      if (shake > 0.002) { camera.position.x += Math.sin(clockT * 61) * shake; camera.position.y += Math.sin(clockT * 47 + 1) * shake * 0.8; }   // a stop lands with weight
    }
    if (clockT > sndCapUntil) $("capsnd").textContent = "";
    { const sheet = h.panel || !$("places").hidden, k = 1 - Math.exp(-7 * dt);
      const want = camera.aspect < 0.8 ? (sheet ? 0.3 : 0.12) : 0, wantX = camera.aspect >= 0.8 && innerWidth >= 900 && sheet ? 222 : 0;
      if (Math.abs(want - offNow) > 0.002 || Math.abs(wantX - offX) > 0.5) { offNow += (want - offNow) * k; offX += (wantX - offX) * k; applyOffset(); } }
    { const t = _a, cp = camera.position; rim.target.position.copy(t); rim.position.set(t.x + (t.x - cp.x), t.y + 14, t.z + (t.z - cp.z)); rim.intensity = 1.5 * (rim.userData.k || 0); }
    key.intensity = (mode === "opening" || mode === "raid") && intruder.g.visible ? 30 : 0;
    if (key.intensity) { const ip = intruder.g.position; key.target.position.set(ip.x, ip.y + 0.9, ip.z); key.position.set(ip.x + (camera.position.x - ip.x) * 0.25, ip.y + 6, ip.z + (camera.position.z - ip.z) * 0.25); }
    // the town lives: water, smoke, flags; the guard watches whatever matters; walkers go round
    town.update(clockT);
    const watch = mode === "opening" && intruder.g.visible && intruder.g.position.distanceTo(guard.g.position) < 14 ? intruder.g.position : camera.position;
    const toW = Math.atan2(watch.x - guard.g.position.x, watch.z - guard.g.position.z) - guard.g.rotation.y;
    guard.set("look", MathUtils.clamp(Math.atan2(Math.sin(toW), Math.cos(toW)), -1.0, 1.0), 3);
    guard.set("raiseR", mode === "opening" && openT > opening.marks.slam + 0.35 && openT < opening.marks.climb + 0.8 ? 0.85 : 0, 5);
    guard.update(dt, clockT); clerk.update(dt, clockT); if (intruder.g.visible || mode !== "explore") intruder.update(dt, clockT);
    for (const w of walkers) { const a = w.lap.a0 + clockT * w.lap.v; const x = Math.sin(a) * w.lap.r, z = Math.cos(a) * w.lap.r; w.place(x, z, a + (w.lap.v > 0 ? Math.PI / 2 : -Math.PI / 2), dt); w.update(dt, clockT); }
    // each district sounds different: mix the beds by distance
    const cp = camera.position, near = (p, r) => Math.max(0, 1 - cp.distanceTo(p) / r);
    if (A.ctx) mix({ night: 0.9 * (hourNow < 5 || hourNow > 20 ? 1 : 0.4), gate: near(centre.identity, 18), water: near(centre.network, 16), factory: near(centre.workload, 14), vault: near(centre.data, 10), tower: near(centre.detection, 20), archive: near(centre.evidence, 10) });
    crickets(hourNow < 5 || hourNow > 20 ? 1 : 0);
    (Qual.shadows || (shadowTick = (shadowTick + 1) % 4) || (renderer.shadowMap.needsUpdate = true), renderer.render(scene, camera));
    if (!h.firstFrame) { h.firstFrame = true; $("still").classList.add("gone"); }
  }

  // ---------------------------------------------------------------- start
  // compile every shader now, behind the still, so no building stalls a frame the first time it comes into view
  renderer.compile(scene, camera);
  body.classList.remove("boot"); $("skip-b").textContent = "Skip"; $("cap").hidden = false;
  if ((store.get(SEEN) && !Q.has("opening")) || window.__skipEarly) { mode = "opening"; endOpening(false); dawn = { t: 0, from: localHour(), to: Q.has("hour") ? +Q.get("hour") : localHour() }; }
  else startOpening();
  h.ready = true;
  Object.assign(h, {
    frame: (dt) => frame(dt), mode: () => mode, openT: () => openT, dur: opening.dur, marks: opening.marks, renderer, scene, camera, fps: () => fps,
    api: { raid: (id, switches) => { raidPick = id; Object.assign(sw, switches || {}); startRaid(); }, raidState: () => ({ mode, run: raids.run && { i: raids.run.i, t: raids.run.t, done: raids.run.done }, result: lastResult && { stopped: lastResult.stopped?.ref || null, lost: lastResult.lost, log: lastResult.log.map((x) => [x.st.ref, x.outcome, x.rule?.said || null]) } }), stopRaid: () => endRaid(false),
      skip: () => endOpening(true), replay: startOpening, tour: startTour, tourState: () => tour && { i: tour.i, n: tour.stops.length, ids: tour.stops.map((s) => s.x.id) }, fly: (id, open = true) => flyTo(id, open), pick, panel: () => h.panel, places: () => $("places-b").click(), sound: (on) => setOn(on), counts: () => town.dist.counts, views: () => Object.keys(VIEW), info: () => ({ running, mode, cam: [cam.theta, cam.phi, cam.radius].map((v) => +v.toFixed(3)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: Qual.ratio, shadows: Qual.shadows }) },
  });
  if (!CAPTURE) poke();
}
