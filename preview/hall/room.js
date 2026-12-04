// One room of the hall: the shared envelope, the room's own machine and operator, a shift of real cases, a result card.
// The room module (rooms/<id>.js) builds its machine and says what the visitor does there; the verdict always comes
// from that tool's line-for-line port. Everything runs on this device. Nothing typed or done here is sent anywhere.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, PointLight, Vector3, Vector2, Raycaster,
  ACESFilmicToneMapping, PCFSoftShadowMap, MathUtils,
} from "../vendor/three-0.187.0/three.module.js";
import { $, el, step, tween, later, CAPTURE, CALM, Q, S, sfx, profile, claim } from "../core.js";
import { buildShell } from "./shell.js";
import { makeOperator } from "./operator.js";
import { FONT } from "./kit.js";

export const ORDER = ["firewall", "guardrail", "scanner", "auditor", "detection", "zerotrust", "receipts"];
const h = { ready: null, api: {}, frame: null, state: null };
window.__h = h;
const fail = (why) => { $("fallback").hidden = false; $("fb-why").textContent = why; for (const id of ["intro", "desk", "view", "result"]) $(id).hidden = true; };

// the whole hall's tally lives only in this tab (sessionStorage), for the final card
export const tally = {
  get: () => { try { return JSON.parse(sessionStorage.getItem("hall.tally") || "{}"); } catch { return {}; } },
  put: (id, v) => { try { const t = tally.get(); t[id] = v; sessionStorage.setItem("hall.tally", JSON.stringify(t)); } catch {} },
};

export async function runRoom(room) {
  const hasGL = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
  if (!hasGL || Q.has("doc")) return fail(hasGL ? "You asked for the document view." : "This browser has no WebGL, which the 3D hall needs.");
  try { await boot(room); } catch (e) { console.error(e); fail("This room failed to start on this device."); }
}

async function boot(room) {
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
  scene.add(new HemisphereLight(0xffe7c4, 0x2a241d, 1.15));
  const sun = new DirectionalLight(0xfff0d8, 2.4); sun.position.set(-6, 16, 8); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 13, top: 9, bottom: -8, near: 2, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const lamp = new PointLight(0xffd9a0, 18, 12, 1.6); lamp.position.set(0, 4.6, 2); scene.add(lamp);

  const n = ORDER.indexOf(room.id) + 1;
  const shell = buildShell(scene, { name: room.title, sub: `station ${n} of 7 · ${room.repo}`, ...(room.shell || {}) });
  const data = await room.load();
  const ctx = { scene, camera, shell, mobile, data, say: (...a) => say(...a), look: (v) => op.lookAt(v), tween, later, sfx };
  const machine = room.build(ctx);
  const op = makeOperator(room.look); op.group.position.set(...room.opAt); op.group.rotation.y = room.opYaw ?? 0.35; scene.add(op.group);
  ctx.op = op;

  // ---------------------------------------------------------------- camera: eases to a view; drag turns it gently around that view
  const views = machine.views;
  const cam = { pos: views.wide.pos.clone(), at: views.wide.at.clone(), toPos: views.wide.pos.clone(), toAt: views.wide.at.clone(), yaw: 0, pitch: 0 };
  ctx.goTo = (v) => { cam.toPos.copy(v.pos); cam.toAt.copy(v.at); };
  ctx.home = () => ctx.goTo(cam.portrait ? views.phone : views.wide);
  function resize() {
    const w = innerWidth, hh = innerHeight; renderer.setPixelRatio(Qual.ratio); renderer.setSize(w, hh, false);
    camera.aspect = w / hh; const was = cam.portrait; cam.portrait = camera.aspect < 1; camera.fov = cam.portrait ? 62 : 46;
    if (was !== cam.portrait) ctx.home();
    const desk = $("desk").hidden ? 0 : Math.min(320, hh * 0.38);
    camera.setViewOffset(w, hh, 0, cam.portrait ? desk * 0.5 : 0, w, hh); camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();
  const ray = new Raycaster(), ndc = new Vector2();
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 8) drag.moved = true;
    cam.yaw = MathUtils.clamp(drag.yaw - dx * 0.004, -0.7, 0.7); cam.pitch = MathUtils.clamp(drag.pitch + dy * 0.003, -0.25, 0.35); });
  canvas.addEventListener("pointerup", (e) => { const d = drag; drag = null; if (!d || d.moved) return; pick(e.clientX, e.clientY); });
  canvas.addEventListener("gesturestart", (e) => e.preventDefault());
  // a tap on something in the room that stands for a choice counts as pressing that choice
  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    for (const hit of ray.intersectObjects(scene.children, true)) {
      let o = hit.object; while (o && o.userData.choice == null) o = o.parent;
      if (o && choose(o.userData.choice)) return;
    }
  }

  // ---------------------------------------------------------------- the operator's voice and bubble
  let sayUntil = 0, clock = 0;
  function say(text, kind = "fine") { const b = $("say"); b.textContent = text; b.hidden = false; sayUntil = clock + Math.max(2.6, text.length * 0.06); op.react(kind); op.voice(text, kind); }
  const head = new Vector3();
  function placeBubble() {
    const b = $("say"); if (clock > sayUntil || !$("result").hidden) { b.hidden = true; return; }
    op.head.getWorldPosition(head); head.y += 0.3; head.project(camera);
    b.style.setProperty("--x", `${MathUtils.clamp((head.x + 1) / 2 * innerWidth, 140, innerWidth - 140)}px`);
    b.style.setProperty("--y", `${MathUtils.clamp((1 - head.y) / 2 * innerHeight, 120, innerHeight - 220)}px`);
  }

  // ---------------------------------------------------------------- the shift: one case at a time
  // a case the machine settles alone plays out while you watch; a case it hands to you waits for your choice
  let run = null, waiting = null;
  const results = [];
  function setChoices(list, guide) {
    const box = $("choices"); box.textContent = "";
    for (const c of list) {
      const b = el("button", "in" + (guide && guide.right === c.id ? " right" : ""), c.label); b.type = "button"; b.dataset.choice = c.id; if (c.tone) b.dataset.tone = c.tone;
      b.addEventListener("click", () => choose(c.id)); box.append(b);
    }
    $("guide").hidden = !guide; $("guide").textContent = guide ? guide.text : "";
  }
  function choose(id) {
    if (!waiting || !waiting.choices.some((c) => c.id === id)) return false;
    const w = waiting; waiting = null; sfx.key(); setChoices([]); w.resolve(id); return true;
  }
  const ask = (choices, guide) => new Promise((resolve) => { waiting = { choices, resolve }; setChoices(choices, guide); });
  function showCase(item, i, total) {
    $("c-kind").textContent = `${item.kind}${total ? ` · ${i + 1} of ${total}` : ""}`;
    $("c-text").textContent = item.text;
    $("card").classList.add("sel");
  }
  async function startShift() {
    const items = room.items(data);
    run = { items, i: 0, over: false };
    results.length = 0; $("intro").hidden = true; $("result").hidden = true; $("desk").hidden = false; resize(); updateWave();
    say(room.hello, "fine"); await later(1.6, () => {});
    for (run.i = 0; run.i < items.length; run.i++) {
      const item = items[run.i], guided = run.i < 2;
      showCase(item, run.i, items.length); updateWave();
      const shown = await machine.present(item, { guided });             // the machine takes the case: its own motion
      let choice = null;
      if (shown.choices) choice = await ask(shown.choices, guided ? item.guide && { text: item.guide, right: item.right } : null);
      const j = room.judge(item, choice, data);                          // the port decides; the room only explains
      await machine.play(item, choice, j);
      say(j.line, j.mood);
      results.push({ item, choice, ...j }); updateWave();
      await later(j.pause ?? 1.4, () => {});
    }
    run.over = true; updateWave(); later(0.8, showResult);
  }
  const count = (o) => results.filter((r) => r.outcome === o).length;
  function updateWave() {
    if (!run) { $("wave").textContent = ""; return; }
    $("wave").textContent = run.over ? `Done · stopped ${count("caught")} · got through ${count("through")}` : `Case ${Math.min(run.i + 1, run.items.length)} of ${run.items.length} · stopped ${count("caught")} · got through ${count("through")}`;
  }

  // ---------------------------------------------------------------- the result card
  function showResult() {
    const attacks = results.filter((r) => r.item.label === "attack").length, honest = results.length - attacks;
    const c = { caught: count("caught"), through: count("through"), delivered: count("delivered"), false: count("false") };
    say(c.through === 0 && c.false === 0 ? room.cheer : c.through === 0 ? "Nothing got past. Some honest ones were stopped, though." : `${c.through} got past us. Again?`, c.through === 0 ? "cheer" : "miss");
    tally.put(room.id, { title: room.title, ...c, attacks, honest, at: Date.now() });
    const body = $("r-body"); body.textContent = "";
    const grid = el("div", "r-grid");
    for (const [v, label] of [[`${c.caught}/${attacks}`, "attacks stopped"], [c.through, "got through"], [`${c.delivered}/${honest}`, "honest ones let through"], [c.false, "honest ones stopped"]]) { const d = el("div"); d.append(el("b", "", String(v)), el("span", "", label)); grid.append(d); }
    body.append(grid);
    const list = el("ul", "r-list");
    for (const r of results) {
      const tag = { caught: ["stopped", ""], through: ["got through", "miss"], delivered: ["let through", ""], false: ["false alarm", "false"] }[r.outcome];
      const li = el("li"); li.append(el("span", "k " + tag[1], tag[0]), el("span", "", `${r.item.short} `), el("i", "", r.why)); list.append(li);
    }
    body.append(list, el("p", "fine", room.footnote));
    const next = ORDER[ORDER.indexOf(room.id) + 1];
    $("r-next").href = next ? `./?room=${next}` : "./?room=final"; $("r-next").textContent = next ? "Next room" : "The final wave";
    $("desk").hidden = true; resize(); $("result").hidden = false; $("result").focus();
    h.state = { counts: c, results };
  }
  async function saveImage() {
    const c = h.state.counts, W = 1080, rows = results.length, H = 480 + rows * 54 + 120;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d");
    x.fillStyle = "#16130F"; x.fillRect(0, 0, W, H); x.fillStyle = "#F4B400"; x.fillRect(0, 0, W, 16);
    x.font = `italic 88px "Instrument Serif", Georgia, serif`; x.fillText(room.title + ".", 60, 136);
    x.fillStyle = "#F6EFDC"; x.font = `600 38px ${FONT.sans}`; x.fillText(`${c.caught} stopped · ${c.through} got through · ${c.false} honest ones stopped`, 60, 214);
    const P = await profile.catch(() => null); x.globalAlpha = 0.75; x.font = `400 30px ${FONT.sans}`; x.fillText(`${P?.subject?.name ?? "Sai Vignesh Rayal"} · rules: ${room.repo} ${room.commit}`, 60, 266); x.globalAlpha = 1;
    const col = { caught: "#2FD47A", through: "#FF3B2F", delivered: "#2FD47A", false: "#C9B6FF" };
    results.forEach((r, i) => { const y = 350 + i * 54; x.fillStyle = col[r.outcome]; x.fillRect(60, y - 30, 14, 40); x.fillStyle = "#F6EFDC"; x.font = `400 28px ${FONT.mono}`; x.fillText(`${r.outcome.padEnd(9)} ${[...r.item.short].slice(0, 46).join("")}`, 92, y); });
    x.globalAlpha = 0.6; x.font = `400 24px ${FONT.sans}`; x.fillText("Every verdict computed on the visitor's device by the ported rules. Nothing was sent anywhere.", 60, H - 50);
    cv.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `hall-${room.id}.png`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }

  // ---------------------------------------------------------------- wiring
  document.title = `${room.title} · the hall · Sai Vignesh Rayal`;
  $("intro-h").textContent = room.title + ".";
  $("intro-p").textContent = room.sentence;
  $("intro-how").textContent = room.how;
  $("intro-fine").textContent = room.fine;
  $("start").addEventListener("click", () => { sfx.key(); startShift(); });
  $("r-again").addEventListener("click", startShift);
  $("r-save").addEventListener("click", saveImage);
  $("sound").addEventListener("click", (e) => { S.on = !S.on; e.currentTarget.setAttribute("aria-pressed", String(S.on)); e.currentTarget.textContent = S.on ? "Sound on" : "Sound off"; });
  claim($("claim"), room.src).catch(() => {});
  profile.then((p) => { $("who-name").textContent = p.subject.name; $("who-role").textContent = Object.values(p.focus)[0].role; }).catch(() => {});

  // ---------------------------------------------------------------- the loop, with a frame-rate guard
  let fpsAcc = 0, fpsN = 0, fpsT = 0, shadowTick = 0;
  const _p = new Vector3(), _a = new Vector3(), up = new Vector3(0, 1, 0);
  function frame(dt) {
    clock += dt; step(dt);
    op.update(dt); shell.update(clock); machine.update(dt, clock);
    if (!waiting && !run) op.lookAt(_a.set(Math.sin(clock * 0.4) * 3, 1.2, 4));
    const kk = CALM ? 1 : 1 - Math.exp(-3 * dt);
    cam.pos.lerp(cam.toPos, kk); cam.at.lerp(cam.toAt, kk);
    _p.copy(cam.pos).sub(cam.at).applyAxisAngle(up, cam.yaw); _p.y += cam.pitch * 8; _p.add(cam.at);
    camera.position.copy(_p); camera.lookAt(cam.at);
    placeBubble();
    if (!Qual.shadows) { shadowTick = (shadowTick + 1) % 4; renderer.shadowMap.needsUpdate = shadowTick === 0; }
    renderer.render(scene, camera);
  }
  h.frame = frame;
  h.api = { start: startShift, choose, waiting: () => waiting && waiting.choices.map((c) => c.id), results: () => results, over: () => !!run?.over, say, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: Qual.ratio, shadows: Qual.shadows }) };
  h.ready = true;
  if (!CAPTURE) {
    let last = performance.now(), raf = 0;
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t; frame(dt);
      fpsAcc += dt; fpsN++;
      if (fpsAcc >= 2) {
        h.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT++;
        if (Q.has("fps")) { $("fps").hidden = false; $("fps").textContent = `${h.fps.toFixed(0)} fps · ${Qual.ratio.toFixed(2)}×`; }
        // lower the resolution first, then redraw shadows less often (switching them off would recompile every shader)
        if (fpsT > 1 && h.fps < 45 && Qual.ratio > 0.75) { Qual.ratio = Math.max(0.75, Qual.ratio * 0.8); resize(); }
        else if (fpsT > 2 && h.fps < 40 && Qual.shadows) { Qual.shadows = false; renderer.shadowMap.autoUpdate = false; }
        else if (fpsT > 4 && h.fps < 20) return fail("This device could not keep the 3D hall smooth.");
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(loop); } });
  } else document.documentElement.classList.add("capture");
  say(room.hello0 ?? room.hello, "fine");
}
