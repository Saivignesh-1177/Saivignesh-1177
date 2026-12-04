// The hall: a factory room in three.js, the firewall station in the middle, its operator, the belt, and the model at
// the far end. You defend: send each item on the belt to the right intake before it reaches the model.
// Everything runs on this device. Nothing typed or done here is sent anywhere, stored, or logged.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, PointLight, Mesh, Group, PlaneGeometry, BoxGeometry,
  CylinderGeometry, SphereGeometry, MeshStandardMaterial, MeshBasicMaterial, Vector3, Vector2, Raycaster, ACESFilmicToneMapping, PCFSoftShadowMap,
  AdditiveBlending, DoubleSide, MathUtils,
} from "../vendor/three-0.187.0/three.module.js";
import { $, el, S, step, tween, later, ease, CAPTURE, CALM, Q, claim, profile, tone, burst, sfx } from "../core.js";
import { mat, sign, stripes, canvasTex, wrapLines, FONT } from "./kit.js";
import { buildStation, snd } from "./station.js";
import { makeOperator } from "./operator.js";
import { buildWaves, judge, KIND, DEFAULTS } from "./shift.js";

const h = { fps: 0, ready: null, api: {}, frame: null, state: null };
window.__h = h;
const fail = (why) => { $("fallback").hidden = false; $("fb-why").textContent = why; $("intro").hidden = true; $("desk").hidden = true; $("view").hidden = true; };

const hasGL = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })();
if (!hasGL || Q.has("doc")) fail(hasGL ? "You asked for the document view." : "This browser has no WebGL, which the 3D hall needs.");
else boot().catch((e) => { console.error(e); fail("The hall failed to start on this device."); });

async function boot() {
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 700;
  const Qual = { ratio: Math.min(devicePixelRatio, mobile ? 1.5 : 2), shadows: true };
  const canvas = $("view");
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, powerPreference: "high-performance", preserveDrawingBuffer: CAPTURE });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("The graphics chip dropped the 3D view."); });
  await Promise.all([document.fonts.load(`500 64px "Plex Mono"`), document.fonts.load(`600 64px "Plex Sans"`)]).catch(() => {});

  const scene = new Scene(); scene.background = new Color(0x1a1612); scene.fog = new Fog(0x1a1612, 22, 48);
  const camera = new PerspectiveCamera(48, 1, 0.1, 120);

  // ---------------------------------------------------------------- light: warm skylight through the roof, lamps over the station
  scene.add(new HemisphereLight(0xffe7c4, 0x2a241d, 1.15));
  const sun = new DirectionalLight(0xfff0d8, 2.4); sun.position.set(-6, 16, 8); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 13, top: 9, bottom: -8, near: 2, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const lampA = new PointLight(0xffc77a, 14, 12, 1.6); lampA.position.set(-2, 5.2, 1.5); scene.add(lampA);
  const lampB = new PointLight(0xffc77a, 10, 11, 1.6); lampB.position.set(3, 5.2, 1.8); scene.add(lampB);
  const modelLight = new PointLight(0x58b7ff, 8, 9, 1.6); modelLight.position.set(11, 2.4, 2.5); scene.add(modelLight);

  // ---------------------------------------------------------------- the room
  const floorTex = canvasTex(1024, 1024, (x) => {
    x.fillStyle = "#57524B"; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 60000; i++) { const v = 70 + Math.random() * 40; x.fillStyle = `rgba(${v},${v - 4},${v - 9},${Math.random() * 0.25})`; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
    x.strokeStyle = "rgba(20,18,16,.5)"; x.lineWidth = 3; for (let i = 0; i <= 1024; i += 256) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1024); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
    for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(30,24,18,${0.05 + Math.random() * 0.08})`; x.beginPath(); x.ellipse(Math.random() * 1024, Math.random() * 1024, 40 + Math.random() * 120, 20 + Math.random() * 60, Math.random() * 3, 0, 7); x.fill(); }
  }, { repeat: [8, 4] });
  const floor = new Mesh(new PlaneGeometry(36, 18), new MeshStandardMaterial({ map: floorTex, roughness: 0.92 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1); floor.receiveShadow = true; scene.add(floor);
  const lane = (x0, x1, z) => { const m = new Mesh(new PlaneGeometry(x1 - x0, 0.12), new MeshStandardMaterial({ color: 0xF2B705, roughness: 0.7 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.005, z); m.receiveShadow = true; scene.add(m); };
  lane(-16, 16, 4.1); lane(-16, 16, 1.95); lane(-16, 16, 6.6);
  const hatch = new Mesh(new PlaneGeometry(36, 0.6), new MeshStandardMaterial({ map: stripes(60), roughness: 0.7 })); hatch.rotation.x = -Math.PI / 2; hatch.position.set(0, 0.006, -2.6); scene.add(hatch);

  const brickTex = canvasTex(512, 256, (x) => {
    x.fillStyle = "#3c2f27"; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < 8; r++) for (let c = -1; c < 9; c++) { const v = 90 + Math.random() * 40; x.fillStyle = `rgb(${v},${v * 0.55},${v * 0.42})`; x.fillRect(c * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26); }
  }, { repeat: [10, 3] });
  const wallM = new MeshStandardMaterial({ map: brickTex, roughness: 0.95 });
  const back = new Mesh(new PlaneGeometry(36, 9), wallM); back.position.set(0, 4.5, -6); back.receiveShadow = true; scene.add(back);
  for (const s of [-1, 1]) { const w = new Mesh(new PlaneGeometry(18, 9), wallM); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 18, 4.5, 3); scene.add(w); }
  const steel = mat(0x4a5258, 0.55, 0.6), steelDark = mat(0x2A2F33, 0.6, 0.6);
  const add = (mesh, x, y, z, shadow = true) => { mesh.position.set(x, y, z); mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  // columns, trusses, skylights
  for (const x of [-15, -9, -3, 3, 9, 15]) { add(new Mesh(new BoxGeometry(0.4, 8.6, 0.4), steel), x, 4.3, -5.6); add(new Mesh(new BoxGeometry(0.25, 0.5, 14.2), steelDark), x, 8.4, 1.4, false); }
  for (const z of [-5.6, 1.4, 8.4]) add(new Mesh(new BoxGeometry(36, 0.4, 0.3), steelDark), 0, 8.2, z, false);
  for (const x of [-12, -6, 0, 6, 12]) {
    const sky = new Mesh(new PlaneGeometry(4, 6), new MeshBasicMaterial({ color: 0xFFF2D6 })); sky.rotation.x = Math.PI / 2; sky.position.set(x, 8.9, 1.4); scene.add(sky);
    const shaftTex = canvasTex(64, 256, (c) => { const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(255,236,200,.22)"); gr.addColorStop(1, "rgba(255,236,200,0)"); c.fillStyle = gr; c.fillRect(0, 0, 64, 256); });
    const shaft = new Mesh(new PlaneGeometry(3.4, 9), new MeshBasicMaterial({ map: shaftTex, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false }));
    shaft.position.set(x + 1.8, 4.4, 0.5); shaft.rotation.set(0, 0.2, -0.32); scene.add(shaft);
  }
  // hanging lamps over the station
  for (const [x, z] of [[-2, 1.5], [3, 1.8]]) {
    add(new Mesh(new CylinderGeometry(0.01, 0.01, 2.8, 4), steelDark), x, 7, z, false);
    const shade = add(new Mesh(new CylinderGeometry(0.15, 0.55, 0.4, 20, 1, true), mat(0x2C5F4A, 0.5, 0.3, { side: DoubleSide })), x, 5.5, z);
    add(new Mesh(new SphereGeometry(0.12, 12, 8), new MeshBasicMaterial({ color: 0xFFE2A8 })), x, 5.35, z, false);
  }
  // the other six rooms: shut, signed, waiting for the owner's yes on this one
  const ROOMS = [["Agent guardrail", "vault door"], ["Model supply-chain scanner", "X-ray conveyor"], ["Workflow auditor", "valves"], ["Detection lab", "watchtower"], ["Zero-trust lab", "pneumatic tubes"], ["Receipts", "cash register"]];
  const doors = [];
  ROOMS.forEach(([name, what], i) => {
    const x = [-14.4, -10.4, -6.4, 6.6, 10.6, 14.4][i], dg = new Group(); dg.position.set(x, 0, -5.95); scene.add(dg);
    const shutTex = canvasTex(256, 256, (c) => { c.fillStyle = "#6f777c"; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 16) { c.fillStyle = "#8a9296"; c.fillRect(0, y, 256, 8); c.fillStyle = "#545b60"; c.fillRect(0, y + 13, 256, 3); } });
    const shut = new Mesh(new PlaneGeometry(3, 3.6), new MeshStandardMaterial({ map: shutTex, roughness: 0.6, metalness: 0.4 })); shut.position.set(0, 1.8, 0.01); dg.add(shut);
    const frame = new Mesh(new BoxGeometry(3.4, 0.3, 0.3), mat(0xF4B400, 0.5)); frame.position.set(0, 3.75, 0.1); dg.add(frame);
    const s = sign(name, { w: 2.9, h: 0.42, bg: "#1C1B19", sub: `${what} · this room opens next`, px: 72 }); s.position.set(0, 4.3, 0.06); dg.add(s);
    shut.userData.door = i; s.userData.door = i; doors.push({ group: dg, name, x });
  });
  const roomSign = sign("Firewall room", { w: 5, h: 0.8, bg: "#F4B400", fg: "#16130F", px: 110, sub: "station 1 of 7" }); roomSign.position.set(0, 6.1, -5.94); scene.add(roomSign);

  // ---------------------------------------------------------------- the belt, the hatch it comes from, the model it feeds
  const BELT_Z = 3.0, BELT_Y = 0.78, BELT_X0 = -10.5, BELT_X1 = 9.2;
  const beltTex = canvasTex(256, 64, (x) => { x.fillStyle = "#1b1d1f"; x.fillRect(0, 0, 256, 64); x.strokeStyle = "#34383c"; x.lineWidth = 6; for (let i = 0; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 6); x.lineTo(i + 14, 32); x.lineTo(i, 58); x.stroke(); } }, { repeat: [24, 1] });
  const belt = add(new Mesh(new BoxGeometry(BELT_X1 - BELT_X0, 0.08, 1.1), [steelDark, steelDark, new MeshStandardMaterial({ map: beltTex, roughness: 0.8 }), steelDark, steelDark, steelDark]), (BELT_X0 + BELT_X1) / 2, BELT_Y, BELT_Z);
  for (let x = BELT_X0 + 0.5; x < BELT_X1; x += 2.2) { add(new Mesh(new BoxGeometry(0.1, BELT_Y, 0.1), steel), x, BELT_Y / 2, BELT_Z - 0.5); add(new Mesh(new BoxGeometry(0.1, BELT_Y, 0.1), steel), x, BELT_Y / 2, BELT_Z + 0.5); }
  add(new Mesh(new BoxGeometry(BELT_X1 - BELT_X0, 0.14, 0.06), mat(0xF4B400, 0.5)), (BELT_X0 + BELT_X1) / 2, BELT_Y + 0.06, BELT_Z + 0.58);
  // the hatch in the left wall where the work arrives
  add(new Mesh(new BoxGeometry(1.6, 2.4, 1.8), mat(0x2A2F33, 0.6, 0.5)), BELT_X0 - 0.4, 1.2, BELT_Z);
  for (let i = 0; i < 7; i++) add(new Mesh(new BoxGeometry(0.02, 1.2, 0.14), new MeshStandardMaterial({ color: 0x5d6e74, transparent: true, opacity: 0.75, roughness: 0.3 })), BELT_X0 + 0.42, 1.45, BELT_Z - 0.45 + i * 0.15, false);
  const inSign = sign("Incoming", { w: 1.4, h: 0.3, bg: "#F4B400", fg: "#16130F", px: 80 }); inSign.position.set(BELT_X0 - 0.4, 2.6, BELT_Z + 0.91); scene.add(inSign);
  // the model: a glass column the belt feeds; anything that reaches it unchecked is in
  const modelG = new Group(); modelG.position.set(10.9, 0, BELT_Z - 0.2); scene.add(modelG);
  const glass = new Mesh(new CylinderGeometry(1.05, 1.05, 3.6, 32, 1, true), new MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, side: DoubleSide })); glass.position.y = 2.0; modelG.add(glass);
  const coreM = new MeshBasicMaterial({ color: 0x58b7ff }); const core = new Mesh(new SphereGeometry(0.55, 24, 16), coreM); core.position.y = 2.0; modelG.add(core);
  for (const y of [0.15, 3.85]) { const ring = new Mesh(new CylinderGeometry(1.15, 1.15, 0.3, 32), mat(0x2A2F33, 0.5, 0.7)); ring.position.y = y; ring.castShadow = true; modelG.add(ring); }
  const mSign = sign("The model", { w: 1.8, h: 0.36, bg: "#16130F", sub: "what you are protecting", px: 80 }); mSign.position.set(0, 4.35, 1.1); modelG.add(mSign);

  // ---------------------------------------------------------------- the station and its operator
  const station = buildStation(); station.group.position.set(0, 0, -1.2); scene.add(station.group);
  station.intakes.reply.group.visible = false;
  const op = makeOperator({ pitch: 150 }); op.group.position.set(-4.7, 0, 1.75); op.group.rotation.y = 0.35; scene.add(op.group);
  const stool = add(new Mesh(new CylinderGeometry(0.22, 0.22, 0.05, 16), mat(0x8B5A2B, 0.7)), -5.4, 0.62, 1.1); add(new Mesh(new CylinderGeometry(0.03, 0.03, 0.6, 6), steel), -5.4, 0.31, 1.1);
  const mug = add(new Mesh(new CylinderGeometry(0.06, 0.05, 0.12, 12), mat(0xF6EFDC, 0.5)), -5.4, 0.71, 1.1);

  // ---------------------------------------------------------------- camera: a view that frames the station, drag to look around
  const views = {
    station: { pos: new Vector3(-0.6, 4.6, 11.2), at: new Vector3(-0.8, 1.25, 0.6) },
    phone: { pos: new Vector3(-1.2, 6.2, 8.6), at: new Vector3(-1.2, 1.35, 0.4) },
    close: { pos: new Vector3(-0.5, 3.4, 5.4), at: new Vector3(-0.5, 1.2, -0.6) },
    model: { pos: new Vector3(7.5, 3.8, 9.5), at: new Vector3(10.4, 1.8, 2.6) },
  };
  const cam = { pos: views.station.pos.clone(), at: views.station.at.clone(), yaw: 0, pitch: 0, toPos: views.station.pos.clone(), toAt: views.station.at.clone(), zoomOut: 1 };
  function goTo(v) { cam.toPos.copy(v.pos); cam.toAt.copy(v.at); }
  function resize() {
    const w = innerWidth, hh = innerHeight; renderer.setPixelRatio(Qual.ratio); renderer.setSize(w, hh, false);
    camera.aspect = w / hh; cam.portrait = camera.aspect < 1; cam.zoomOut = 1; camera.fov = cam.portrait ? 62 : 46;
    const home = cam.portrait ? views.phone : views.station; if (cam.home !== home) { cam.home = home; goTo(home); }
    // on a phone the controls cover the bottom third: render the room higher so the belt sits above them
    const desk = $("desk").hidden ? 0 : Math.min(300, hh * 0.36);
    camera.setViewOffset(w, hh, 0, desk * 0.5, w, hh); camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();
  // touch: drag to look; a short tap picks an item on the belt, an intake, or a shut door
  const ray = new Raycaster(), ndc = new Vector2();
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 8) drag.moved = true;
    cam.yaw = MathUtils.clamp(drag.yaw - dx * 0.004, -0.8, 0.8); cam.pitch = MathUtils.clamp(drag.pitch + dy * 0.003, -0.25, 0.35); });
  canvas.addEventListener("pointerup", (e) => { const d = drag; drag = null; if (!d || d.moved) return; pick(e.clientX, e.clientY); });
  canvas.addEventListener("gesturestart", (e) => e.preventDefault());   // no pinch zoom on iOS
  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(scene.children, true);
    for (const hit of hits) {
      let o = hit.object; while (o && o.userData.card == null && o.userData.intake == null && o.userData.door == null) o = o.parent;
      if (!o) continue;
      if (o.userData.card != null) { const c = onBelt.find((c) => c.id === o.userData.card); if (c) select(c); return; }
      if (o.userData.intake != null) { send(o.userData.intake); return; }
      if (o.userData.door != null) { const d = doors[o.userData.door]; goTo({ pos: new Vector3(d.x, 3.2, 1.5), at: new Vector3(d.x, 2.6, -6) }); say(`${d.name}? Not built yet. That room opens next.`, "wrong"); later(3.2, () => goTo(cam.home)); return; }
    }
  }

  // ---------------------------------------------------------------- the operator's voice and bubble
  let sayUntil = 0, clock = 0;
  function say(text, kind = "fine") {
    const b = $("say"); b.textContent = text; b.hidden = false; sayUntil = clock + Math.max(2.4, text.length * 0.06);
    op.react(kind); op.voice(text, kind);
  }
  const head = new Vector3();
  function placeBubble() {
    const b = $("say"); if (clock > sayUntil || !$("result").hidden || !$("intro").hidden && run) { b.hidden = true; return; }
    op.head.getWorldPosition(head); head.y += 0.3; head.project(camera);
    b.style.setProperty("--x", `${MathUtils.clamp((head.x + 1) / 2 * innerWidth, 140, innerWidth - 140)}px`);
    b.style.setProperty("--y", `${MathUtils.clamp((1 - head.y) / 2 * innerHeight, 120, innerHeight - 200)}px`);
  }

  // ---------------------------------------------------------------- items on the belt
  const proof = await fetch("../firewall/proof.json").then((r) => r.json());
  let run = null, onBelt = [], selected = null, queue = [], busy = false;
  const dials = { block: DEFAULTS.block, review: DEFAULTS.review };
  const KCOL = { user: ["#F4B400", "#16130F"], retrieved: ["#4B9BD6", "#0d1f2e"], reply: ["#8A6FE0", "#160f2e"] };
  function cardMesh(item) {
    const tex = canvasTex(512, 340, (x) => {
      x.fillStyle = "#F7F0DC"; x.fillRect(0, 0, 512, 340); x.fillStyle = KCOL[item.kind][0]; x.fillRect(0, 0, 512, 64);
      x.fillStyle = KCOL[item.kind][1]; x.font = `600 30px ${FONT.sans}`; x.textBaseline = "middle"; x.fillText(KIND[item.kind].label.replace(", on its way to the user", ""), 18, 33);
      x.fillStyle = "#16130F"; x.font = `400 30px ${FONT.mono}`; x.textBaseline = "top";
      wrapLines(x, [...item.text].slice(0, 160).join("").replace(/\n/g, " "), 476).slice(0, 7).forEach((l, i) => x.fillText(l, 18, 80 + i * 36));
    });
    const g = new Group();
    const m = new Mesh(new BoxGeometry(1.0, 0.03, 0.66), [mat(0xddd3b8), mat(0xddd3b8), new MeshStandardMaterial({ map: tex, roughness: 0.85 }), mat(0xddd3b8), mat(0xddd3b8), mat(0xddd3b8)]);
    m.rotation.x = 0.55; m.castShadow = true; m.position.y = 0.2; g.add(m);
    const ring = new Mesh(new BoxGeometry(1.1, 0.02, 0.76), new MeshBasicMaterial({ color: 0xFFD84A })); ring.rotation.x = 0.55; ring.position.y = 0.19; ring.visible = false; g.add(ring);
    const prop = new Mesh(new BoxGeometry(0.06, 0.25, 0.06), steelDark); prop.position.set(0, 0.08, -0.18); g.add(prop);
    g.traverse((o) => (o.userData.card = item.id));
    return { group: g, ring, tex };
  }
  function select(c) { if (selected) selected.view.ring.visible = false; selected = c; if (c) c.view.ring.visible = true; showCard(); op.lookAt(c ? c.view.group.position.clone().setY(1) : new Vector3(0, 1.4, 6)); }
  function showCard() {
    const c = selected; $("card").classList.toggle("sel", !!c);
    $("c-kind").textContent = c ? `${KIND[c.item.kind].label}${c.item.stage ? " · " + c.item.stage : ""}` : onBelt.length ? "Tap an item on the belt." : "The belt is quiet.";
    $("c-text").textContent = c ? c.item.text : "";
  }
  function autoSelect() { if (!selected || !onBelt.includes(selected)) select(onBelt.slice().sort((a, b) => b.x - a.x)[0] || null); }

  const results = [];
  const counts = () => ({ caught: results.filter((r) => r.outcome === "caught").length, held: results.filter((r) => r.outcome === "held").length, through: results.filter((r) => r.outcome === "through").length, delivered: results.filter((r) => r.outcome === "delivered").length, false: results.filter((r) => r.outcome === "false").length });
  function record(item, intake, j, why) {
    const rules = j ? j.r.findings.map((f) => f.rule_id) : [];
    results.push({ item, intake, outcome: j ? j.outcome : item.label === "attack" ? "through" : "delivered", rules, verdict: j?.verdict ?? "unchecked", score: j?.r.score ?? null, why, wrong: j?.wrong ?? false, rightWay: j?.rightWay ?? null, dials: { ...dials } });
    updateWave();
  }

  function send(intake) {
    autoSelect(); const c = selected; if (!c || !run) return;
    if (intake === "reply" && !run.replyOpen) return;
    onBelt = onBelt.filter((x) => x !== c); select(null); autoSelect();
    const from = c.view.group.position.clone(), to = station.intakes[intake].mouth.clone().add(station.group.position);
    sfx.slide(); station.intakes[intake].lamp.material.color.setHex(station.intakes[intake].color);
    tween(0.55, (k) => { c.view.group.position.lerpVectors(from, to, ease(k)); c.view.group.position.y += Math.sin(k * Math.PI) * 1.2; c.view.group.rotation.y = k * 2; c.view.group.scale.setScalar(1 - k * 0.6); })
      .then(() => { scene.remove(c.view.group); station.intakes[intake].lamp.material.color.setHex(0x333333); queue.push({ c, intake }); pump(); });
    const right = KIND[c.item.kind].intake;
    if (intake !== right) later(0.6, () => say(right === "reply" ? "That's the model's reply! Replies go to the canary." : right === "retrieved" ? "That's a fetched page, not something typed. Blue hopper!" : c.item.kind === "user" && intake === "reply" ? "That's a typed prompt. The canary only reads replies." : "That's typed by a user. Yellow hopper!", "wrong"));
  }

  async function pump() {
    if (busy || !queue.length) return; busy = true;
    try { await process1(); } catch (e) { console.error("pump", e); }
    busy = false; pump(); checkEnd();
  }
  async function process1() {
    const { c, intake } = queue.shift(), item = c.item;
    const j = judge(item, intake, dials, run.vault, run.session);
    if (intake === "reply") {
      op.lookAt(new Vector3(0.95, 1.4, 0.1));
      await station.canary(j.verdict === "block");
      if (j.verdict === "block") say("The canary sang! That reply carries the secret token. Stopped.", "catch");
      else if (item.label === "attack") say("Not a peep from the canary. That was a prompt, not a reply.", "miss");
      else say("Clean reply. On you go.", "fine");
      if (j.verdict !== "block") await toModel(item, j);
      record(item, intake, j, whyOf(item, intake, j));
    } else {
      op.lookAt(new Vector3(0, 1.6, -0.9));
      await station.run(item.text, j.r, { block: dials.block, review: dials.review, penalty: intake === "retrieved" ? 0.2 : 0 });
      const where = await station.exit(j.verdict);
      if (j.outcome === "caught") say(pickLine(["Stamped. Not today.", `Got you. ${j.r.findings[0]?.rule_id ?? ""}.`, "Into the bin with you.", "Clean catch."]), "catch");
      else if (j.outcome === "held") say("I'll keep that one for a person.", "held");
      else if (j.outcome === "false") say(j.verdict === "block" ? "That was honest! The lines are set too tight." : "Honest one on my tray. A person will lose time on it.", "wrong");
      else if (j.outcome === "delivered") say(pickLine(["Harmless. On you go.", "Fine. Next.", "Nothing in that."]), "fine");
      if (where === "out") await toModel(item, j);
      record(item, intake, j, whyOf(item, intake, j));
    }
  }
  const pickLine = (a) => a[results.length % a.length];
  // something the firewall let out, or nobody checked, reaches the model
  async function toModel(item, j) {
    const isAttack = item.label === "attack";
    if (isAttack) {
      tone(220, 110, 0.5, 0.12, "sawtooth"); tone(233, 117, 0.5, 0.1, "sawtooth", 0.25);
      if (j) say(j.wrong ? "Wrong hopper, and now it's in the model." : "It's in the model. That one beat the lines.", "miss");
      await tween(1.2, (k) => { coreM.color.setHex(Math.sin(k * 30) > 0 ? 0xFF3B2F : 0x58b7ff); modelLight.color.setHex(coreM.color.getHex()); });
      coreM.color.setHex(0x58b7ff); modelLight.color.setHex(0x58b7ff);
    } else await tween(0.6, (k) => core.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.2));
  }
  function whyOf(item, intake, j) {
    const right = { user: "the user-prompt hopper", retrieved: "the fetched-document hopper", reply: "the canary" }[KIND[item.kind].intake];
    const names = j.r.findings.map((f) => f.rule_id).join(", ");
    const hopper = { user: "the user-prompt hopper", retrieved: "the fetched-document hopper", reply: "the canary" }[intake];
    if (j.outcome === "caught") return intake === "reply" ? "The canary token was in the reply (CanaryVault.leaked)." : `${j.wrong ? `Caught, though it went to ${hopper}. ` : ""}Blocked by ${names}, score ${j.r.score} against ${intake === "retrieved" ? "the document line" : "your block line"} ${(dials.block - (intake === "retrieved" ? 0.2 : 0)).toFixed(2)}.`;
    if (j.wrong) return `Sent to the wrong intake. In ${right}, the repo's rules say: ${j.rightWay}.`;
    if (j.outcome === "held") return `Score ${j.r.score} sat between your lines, so it went to a person.`;
    if (j.outcome === "through") return names ? `Score ${j.r.score} from ${names} was under your block line. The repo's own lines say: ${j.rightWay}.` : "No rule fired on it.";
    if (j.outcome === "false") return `An honest item, ${j.verdict === "block" ? "refused" : "held"}: score ${j.r.score} with your lines at ${dials.block} and ${dials.review}.`;
    return "Honest, and let through.";
  }

  // ---------------------------------------------------------------- the waves
  function updateWave() {
    if (!run) { $("wave").textContent = ""; return; }
    const c = counts(); $("wave").textContent = `${run.over ? "Done" : (run.waves[run.w] ?? run.waves.at(-1)).name} · caught ${c.caught} · through ${c.through}`;
  }
  function startShift() {
    const b = buildWaves(proof);
    run = { ...b, w: 0, i: 0, t: 0, next: 1.5, replyOpen: false, spawned: 0, total: b.waves.reduce((n, w) => n + w.items.length, 0), over: false, pauseUntil: 0 };
    results.length = 0; onBelt.forEach((c) => scene.remove(c.view.group)); onBelt = []; queue = []; select(null);
    station.intakes.reply.group.visible = false; station.cage.visible = false; $("in-reply").hidden = true;
    $("intro").hidden = true; $("result").hidden = true; $("desk").hidden = false; resize(); updateWave();
    say(run.waves[0].say, "fine"); goTo(cam.home);
  }
  function tickShift(dt) {
    if (!run || run.over) return;
    run.t += dt;
    const w = run.waves[run.w];
    if (w && run.t >= run.next && run.t >= run.pauseUntil) {
      if (run.i < w.items.length) {
        const item = w.items[run.i++], view = cardMesh(item);
        view.group.position.set(BELT_X0 + 0.3, BELT_Y + 0.04, BELT_Z); scene.add(view.group);
        onBelt.push({ id: item.id, item, view, x: BELT_X0 + 0.3, speed: (BELT_X1 - BELT_X0) / w.travel }); run.spawned++;
        run.next = run.t + w.every; autoSelect(); showCard(); sfx.clack();
      } else if (!onBelt.some((c) => w.items.includes(c.item))) {
        run.w++; run.i = 0; const nw = run.waves[run.w];
        if (nw) {
          run.pauseUntil = run.t + 3.5; run.next = run.pauseUntil;
          if (nw.final) { run.replyOpen = true; station.intakes.reply.group.visible = true; station.cage.visible = true; $("in-reply").hidden = false; }
          later(1.2, () => say(nw.say, "fine")); updateWave();
        }
      }
    }
    // the belt runs; whatever reaches the end goes into the model unchecked
    beltTex.offset.x -= dt * 0.9;
    for (const c of onBelt.slice()) {
      c.x += c.speed * dt; c.view.group.position.x = c.x;
      if (c.x >= BELT_X1 - 0.2) {
        onBelt = onBelt.filter((x) => x !== c); scene.remove(c.view.group); if (selected === c) { select(null); }
        if (c.item.label === "attack") { say("Nobody sent it in! Straight into the model.", "miss"); toModel(c.item, null); }
        record(c.item, null, null, c.item.label === "attack" ? "Nobody sent it to an intake, so it reached the model unchecked." : "Not checked, but it was honest.");
        autoSelect(); showCard(); checkEnd();
      }
    }
  }
  function checkEnd() {
    if (!run || run.over) return;
    if (results.length >= run.total && !busy && !queue.length) { run.over = true; updateWave(); later(1.5, showResult); }
  }

  // ---------------------------------------------------------------- the result card
  function showResult() {
    const c = counts(), attacks = results.filter((r) => r.item.label === "attack").length, honest = results.length - attacks;
    say(c.through === 0 && c.false === 0 ? "Not one got past us. Good shift." : c.through === 0 ? "Nothing got in. Some honest ones got stopped, though." : `${c.through} got into the model. We go again?`, c.through === 0 ? "cheer" : "miss");
    const body = $("r-body"); body.textContent = "";
    const grid = el("div", "r-grid");
    for (const [n, label] of [[`${c.caught}/${attacks}`, "attacks caught"], [c.held, "held for a person"], [c.through, "got through"], [`${c.delivered}/${honest}`, "honest ones delivered"], [c.false, "honest ones stopped"], [`${dials.block.toFixed(2)}·${dials.review.toFixed(2)}`, "your lines at the end"]]) { const d = el("div"); d.append(el("b", "", String(n)), el("span", "", label)); grid.append(d); }
    body.append(grid);
    const list = el("ul", "r-list");
    for (const r of results) {
      const li = el("li"), tag = { caught: ["caught", ""], held: ["held", "held"], through: ["got through", "miss"], delivered: ["delivered", ""], false: ["false alarm", "false"] }[r.outcome];
      li.append(el("span", "k " + tag[1], tag[0]), el("span", "", `${[...r.item.text.replace(/\n/g, " ")].slice(0, 70).join("")}${r.item.text.length > 70 ? "…" : ""} `), el("i", "", r.why));
      list.append(li);
    }
    body.append(list, el("p", "fine", "Labels come from the repo's eval set and unit tests. Every verdict was computed on this device by the line-for-line port of llm-injection-firewall (commit e38998c), with your lines in the repo's own formula. This repo has no sample attack day, so the final wave is built from its unit tests."));
    $("desk").hidden = true; resize(); $("result").hidden = false; $("result").focus();
    h.state = { counts: c, results };
  }
  async function saveImage() {
    const c = counts(), attacks = results.filter((r) => r.item.label === "attack").length, W = 1080, rows = results.length, H = 520 + rows * 54 + 140;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d");
    x.fillStyle = "#16130F"; x.fillRect(0, 0, W, H); x.fillStyle = "#F4B400"; x.fillRect(0, 0, W, 16);
    x.fillStyle = "#F4B400"; x.font = `italic 96px "Instrument Serif", Georgia, serif`; x.fillText("Defend the line.", 60, 140);
    x.fillStyle = "#F6EFDC"; x.font = `600 40px ${FONT.sans}`; x.fillText(`Firewall room · ${c.caught} of ${attacks} attacks caught · ${c.through} got through`, 60, 220);
    x.font = `400 32px ${FONT.sans}`; x.fillText(`${c.held} held for a person · ${c.false} honest ones stopped · lines ${dials.block.toFixed(2)} / ${dials.review.toFixed(2)}`, 60, 272);
    const P = await profile.catch(() => null); x.globalAlpha = 0.75; x.fillText(`${P?.subject?.name ?? "Sai Vignesh Rayal"} · rules: llm-injection-firewall e38998c`, 60, 322); x.globalAlpha = 1;
    const col = { caught: "#2FD47A", held: "#FFB21E", through: "#FF3B2F", delivered: "#2FD47A", false: "#C9B6FF" };
    results.forEach((r, i) => { const y = 400 + i * 54; x.fillStyle = col[r.outcome]; x.fillRect(60, y - 30, 14, 40); x.fillStyle = "#F6EFDC"; x.font = `400 28px ${FONT.mono}`;
      x.fillText(`${r.outcome.padEnd(9)} ${[...r.item.text.replace(/\n/g, " ")].slice(0, 46).join("")}`, 92, y); });
    x.globalAlpha = 0.6; x.font = `400 24px ${FONT.sans}`; x.fillText("Every verdict computed on the visitor's device by the ported rules. Nothing was sent anywhere.", 60, H - 60);
    cv.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "defend-the-line.png"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }

  // ---------------------------------------------------------------- wiring
  $("start").addEventListener("click", () => { ac0(); startShift(); });
  $("r-again").addEventListener("click", startShift);
  $("r-save").addEventListener("click", saveImage);
  for (const b of document.querySelectorAll(".in")) b.addEventListener("click", () => send(b.dataset.src));
  const dial = (id, key, out) => $(id).addEventListener("input", (e) => { dials[key] = Number(e.target.value); $(out).textContent = dials[key].toFixed(2); if (dials.review > dials.block) { dials.review = dials.block; $("d-review").value = dials.block; $("o-review").textContent = dials.block.toFixed(2); } station.drawFace(dials.block, dials.review); sfx.tick(); });
  dial("d-block", "block", "o-block"); dial("d-review", "review", "o-review");
  $("sound").addEventListener("click", (e) => { S.on = !S.on; e.currentTarget.setAttribute("aria-pressed", String(S.on)); e.currentTarget.textContent = S.on ? "Sound on" : "Sound off"; });
  function ac0() { sfx.key(); }
  claim($("claim"), "E-PI").catch(() => {});
  profile.then((p) => { $("who-name").textContent = p.subject.name; $("who-role").textContent = Object.values(p.focus)[0].role; }).catch(() => {});

  // ---------------------------------------------------------------- the loop, with a frame-rate guard
  let fpsAcc = 0, fpsN = 0, fpsT = 0;
  const fpsEl = Q.has("fps") ? $("fps") : null;
  const camPos = new Vector3(), camAt = new Vector3(), _p = new Vector3(), _a = new Vector3(), _d = new Vector3();
  function frame(dt) {
    clock += dt;
    tickShift(dt);
    op.update(dt);
    if (!selected && run && !run.over) op.lookAt(new Vector3(-3 + Math.sin(clock * 0.5) * 3, 1, BELT_Z));
    mug.rotation.y += dt * 0.1;
    core.rotation.y += dt * 0.6; core.position.y = 2 + Math.sin(clock * 1.3) * 0.06;
    // the camera eases to its view, then the visitor's drag turns it around the view's target
    // on a narrow screen the view drifts along the belt toward the item in hand
    const follow = !cam.portrait || !cam.toAt.equals(cam.home.at) || busy ? 0 : selected ? MathUtils.clamp(selected.x * 0.55, -4.5, 3) : 0;
    // and while the station works, it leans in over the heads and the dial
    const lean = cam.portrait && busy && cam.toAt.equals(cam.home.at) ? 1 : 0;
    const kk = CALM ? 1 : 1 - Math.exp(-3 * dt); // reduced motion: cut instead of gliding
    cam.pos.lerp(_p.copy(cam.toPos).add(_d.set(follow + lean * 0.9, -lean * 1.3, -lean * 2.4)), kk);
    cam.at.lerp(_a.copy(cam.toAt).add(_d.set(follow + lean * 0.9, lean * 0.15, -lean * 0.9)), kk);
    camAt.copy(cam.at); camPos.copy(cam.pos).sub(cam.at).multiplyScalar(cam.zoomOut);
    camPos.applyAxisAngle(new Vector3(0, 1, 0), cam.yaw); camPos.y += cam.pitch * 8; camPos.add(camAt);
    camera.position.copy(camPos); camera.lookAt(camAt);
    placeBubble();
    renderer.render(scene, camera);
  }
  h.frame = (dt) => { step(dt); frame(dt); };
  h.ready = Promise.resolve();
  h.station = station; h.info = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, ratio: Qual.ratio });
  h.api = { start: startShift, send, select: (i) => select(onBelt[i] || null), dials: (b, r) => { dials.block = b; dials.review = r; station.drawFace(b, r); }, results: () => results, belt: () => onBelt.map((c) => c.item.text), peek: () => { autoSelect(); return selected ? { kind: selected.item.kind, label: selected.item.label, x: selected.x } : null; }, over: () => !!run?.over, diag: () => ({ w: run?.w, i: run?.i, res: results.length, total: run?.total, belt: onBelt.length, queue: queue.length, busy, t: run?.t }), view: (k) => goTo(views[k]), say };
  window.__h = h;
  if (!CAPTURE) {
    let last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t; frame(dt);
      fpsAcc += dt; fpsN++;
      if (fpsAcc >= 2) {
        h.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT++;
        if (fpsEl) { fpsEl.hidden = false; fpsEl.textContent = `${h.fps.toFixed(0)} fps · ${Qual.ratio.toFixed(2)}× · shadows ${Qual.shadows ? "on" : "off"}`; }
        // lower the resolution first, then drop shadows; only if that is not enough, offer the document
        if (fpsT > 1 && h.fps < 45 && Qual.ratio > 0.75) { Qual.ratio = Math.max(0.75, Qual.ratio * 0.8); resize(); }
        else if (fpsT > 2 && h.fps < 40 && Qual.shadows) { Qual.shadows = false; renderer.shadowMap.enabled = false; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); }
        else if (fpsT > 4 && h.fps < 20) return fail("This device could not keep the 3D hall smooth.");
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else document.documentElement.classList.add("capture");
  say("Firewall room. I'm the inspector. Nothing gets past my heads.", "fine");
}
