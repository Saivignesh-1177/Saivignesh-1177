// The room around a machine: concrete floor, brick walls, steel columns, skylights with dusty shafts, lamps over the
// station. The same envelope as the firewall room (hall.js), so every room reads as part of one hall.
// shortcut: hall.js still builds its own copy of this envelope; fold it in here if the firewall room is rebuilt.
import { Mesh, Group, PlaneGeometry, BoxGeometry, CylinderGeometry, SphereGeometry, MeshStandardMaterial, MeshBasicMaterial, AdditiveBlending, DoubleSide } from "../vendor/three-0.187.0/three.module.js";
import { mat, sign, stripes, canvasTex } from "./kit.js";

export function buildShell(scene, { name, sub, wall = "#3c2f27", floorTint = "#57524B", lampAt = [[-2, 1.5], [3, 1.8]], shade = 0x2C5F4A }) {
  const add = (mesh, x, y, z, shadow = true) => { mesh.position.set(x, y, z); mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  const floorTex = canvasTex(1024, 1024, (x) => {
    x.fillStyle = floorTint; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 60000; i++) { const v = 70 + Math.random() * 40; x.fillStyle = `rgba(${v},${v - 4},${v - 9},${Math.random() * 0.25})`; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
    x.strokeStyle = "rgba(20,18,16,.5)"; x.lineWidth = 3; for (let i = 0; i <= 1024; i += 256) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1024); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
    for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(30,24,18,${0.05 + Math.random() * 0.08})`; x.beginPath(); x.ellipse(Math.random() * 1024, Math.random() * 1024, 40 + Math.random() * 120, 20 + Math.random() * 60, Math.random() * 3, 0, 7); x.fill(); }
  }, { repeat: [8, 4] });
  const floor = new Mesh(new PlaneGeometry(36, 18), new MeshStandardMaterial({ map: floorTex, roughness: 0.92 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1); floor.receiveShadow = true; scene.add(floor);
  const lane = (x0, x1, z) => { const m = new Mesh(new PlaneGeometry(x1 - x0, 0.12), new MeshStandardMaterial({ color: 0xF2B705, roughness: 0.7 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.005, z); m.receiveShadow = true; scene.add(m); };
  lane(-16, 16, 4.1); lane(-16, 16, 6.6);
  const hatch = new Mesh(new PlaneGeometry(36, 0.6), new MeshStandardMaterial({ map: stripes(60), roughness: 0.7 })); hatch.rotation.x = -Math.PI / 2; hatch.position.set(0, 0.006, -2.6); scene.add(hatch);
  const brickTex = canvasTex(512, 256, (x) => {
    x.fillStyle = wall; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < 8; r++) for (let c = -1; c < 9; c++) { const v = 90 + Math.random() * 40; x.fillStyle = `rgb(${v},${v * 0.55},${v * 0.42})`; x.fillRect(c * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26); }
  }, { repeat: [10, 3] });
  const wallM = new MeshStandardMaterial({ map: brickTex, roughness: 0.95 });
  const back = new Mesh(new PlaneGeometry(36, 9), wallM); back.position.set(0, 4.5, -6); back.receiveShadow = true; scene.add(back);
  for (const s of [-1, 1]) { const w = new Mesh(new PlaneGeometry(18, 9), wallM); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 18, 4.5, 3); scene.add(w); }
  const steel = mat(0x4a5258, 0.55, 0.6), steelDark = mat(0x2A2F33, 0.6, 0.6);
  for (const x of [-15, -9, -3, 3, 9, 15]) { add(new Mesh(new BoxGeometry(0.4, 8.6, 0.4), steel), x, 4.3, -5.6); add(new Mesh(new BoxGeometry(0.25, 0.5, 14.2), steelDark), x, 8.4, 1.4, false); }
  for (const z of [-5.6, 1.4, 8.4]) add(new Mesh(new BoxGeometry(36, 0.4, 0.3), steelDark), 0, 8.2, z, false);
  const shaftTex = canvasTex(64, 256, (c) => { const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(255,236,200,.22)"); gr.addColorStop(1, "rgba(255,236,200,0)"); c.fillStyle = gr; c.fillRect(0, 0, 64, 256); });
  const shafts = [];
  for (const x of [-12, -6, 0, 6, 12]) {
    const sky = new Mesh(new PlaneGeometry(4, 6), new MeshBasicMaterial({ color: 0xFFF2D6 })); sky.rotation.x = Math.PI / 2; sky.position.set(x, 8.9, 1.4); scene.add(sky);
    const shaft = new Mesh(new PlaneGeometry(3.4, 9), new MeshBasicMaterial({ map: shaftTex, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false }));
    shaft.position.set(x + 1.8, 4.4, 0.5); shaft.rotation.set(0, 0.2, -0.32); scene.add(shaft); shafts.push(shaft);
  }
  for (const [x, z] of lampAt) {
    add(new Mesh(new CylinderGeometry(0.01, 0.01, 2.8, 4), steelDark), x, 7, z, false);
    add(new Mesh(new CylinderGeometry(0.15, 0.55, 0.4, 20, 1, true), mat(shade, 0.5, 0.3, { side: DoubleSide })), x, 5.5, z);
    add(new Mesh(new SphereGeometry(0.12, 12, 8), new MeshBasicMaterial({ color: 0xFFE2A8 })), x, 5.35, z, false);
  }
  const roomSign = sign(name, { w: 5, h: 0.8, bg: "#F4B400", fg: "#16130F", px: 110, sub }); roomSign.position.set(0, 6.1, -5.94); scene.add(roomSign);
  // dust in the light shafts drifts: a slow shimmer so the room never looks frozen
  return { add, steel, steelDark, update: (t) => shafts.forEach((s, i) => (s.material.opacity = 0.85 + Math.sin(t * 0.4 + i * 1.7) * 0.15)) };
}
