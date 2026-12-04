// Life in the city at night: the watch walking the wall walk with lanterns, and carts on the roads and lanes outside,
// seen only as their small lights. Everything is a few instanced meshes and two point clouds, moved by the town's clock.
import { InstancedMesh, Object3D, CylinderGeometry, SphereGeometry, ConeGeometry, BufferGeometry, BufferAttribute, Points, PointsMaterial, AdditiveBlending } from "../vendor/three-0.187.0/three.module.js";
import { mat } from "./kit.js";
import { M, T, R } from "./town.js";

const TAU = Math.PI * 2;
const tri = (x) => 1 - Math.abs((((x % 2) + 2) % 2) - 1);   // 0 → 1 → 0, for walking a stretch and back

export function buildLife(root, hamlets, gap = 0.16) {
  // ---------------------------------------------------------------- the watch on the wall walk: each one walks a stretch and turns back
  const N = 6, o = new Object3D(), walkR = R.wall - 0.2, walkY = 3.9;
  const body = new InstancedMesh(new CylinderGeometry(0.16, 0.22, 1.1, 8), mat(0x26324a, 0.8), N);
  const head = new InstancedMesh(new SphereGeometry(0.12, 10, 8), mat(0xC69C7A, 0.7), N);
  const helm = new InstancedMesh(new ConeGeometry(0.15, 0.2, 8), M.steel, N);
  const watch = Array.from({ length: N }, (_, i) => {
    const span = (TAU - 2 * gap) / N, a0 = gap + 0.05 + i * span;   // each keeps to his own stretch of wall, between two towers
    return { a0, a1: a0 + span - 0.1, ph: i * 0.37, v: 0.022 + 0.006 * (i % 3) };
  });
  const lampP = new Float32Array(N * 3), lampG = new BufferGeometry().setAttribute("position", new BufferAttribute(lampP, 3));
  const lamps = new Points(lampG, new PointsMaterial({ map: T.glow, color: 0xFFB45A, size: 1.7, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false }));
  for (const m of [body, head, helm, lamps]) { m.raycast = () => {}; m.frustumCulled = false; root.add(m); }

  // ---------------------------------------------------------------- the roads: the approach road, the lanes to the hamlets, the lane round the walls
  const paths = [
    (u) => [0.8, 31 + u * 68], (u) => [-0.8, 99 - u * 68],
    ...hamlets.map(([a, r]) => (u) => { const p0 = [Math.sin(a) * 23.5, Math.cos(a) * 23.5], c = [Math.sin(a + 0.15) * r * 0.6, Math.cos(a + 0.15) * r * 0.6], p1 = [Math.sin(a) * r, Math.cos(a) * r];
      return [0, 1].map((k) => (1 - u) * (1 - u) * p0[k] + 2 * u * (1 - u) * c[k] + u * u * p1[k]); }),
    (u) => [Math.sin(u * TAU) * 34, Math.cos(u * TAU) * 34],
  ];
  const carts = [];
  paths.forEach((p, k) => { const n = k < 2 ? 4 : k === paths.length - 1 ? 7 : 2; for (let j = 0; j < n; j++) carts.push({ p, ph: j / n + k * 0.13, v: (k === paths.length - 1 ? 0.006 : 0.018) * (0.8 + 0.4 * ((j * 7 + k) % 5) / 5), ring: k === paths.length - 1 }); });
  const cartP = new Float32Array(carts.length * 3), cartG = new BufferGeometry().setAttribute("position", new BufferAttribute(cartP, 3));
  const cartM = new PointsMaterial({ map: T.glow, color: 0xFFB866, size: 2.2, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, fog: false });
  const traffic = new Points(cartG, cartM); traffic.raycast = () => {}; traffic.frustumCulled = false; root.add(traffic);

  function update(t, night) {
    watch.forEach((w, i) => {
      const u = tri(t * w.v + w.ph), a = w.a0 + (w.a1 - w.a0) * u, dir = Math.sign(Math.cos(Math.PI * (t * w.v + w.ph))) || 1;
      const x = Math.sin(a) * walkR, z = Math.cos(a) * walkR, bob = Math.abs(Math.sin(t * 5 + i)) * 0.03;
      o.rotation.set(0, a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2), 0);
      o.position.set(x, walkY + 0.55 + bob, z); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
      o.position.set(x, walkY + 1.22 + bob, z); o.updateMatrix(); head.setMatrixAt(i, o.matrix);
      o.position.set(x, walkY + 1.38 + bob, z); o.updateMatrix(); helm.setMatrixAt(i, o.matrix);
      lampP.set([x - Math.sin(a) * 0.25, walkY + 0.75, z - Math.cos(a) * 0.25], i * 3);
    });
    for (const m of [body, head, helm]) m.instanceMatrix.needsUpdate = true;
    lampG.attributes.position.needsUpdate = true; lamps.visible = night > 0.2; lamps.material.opacity = 0.8 * night;
    traffic.visible = night > 0.2;
    if (traffic.visible) {
      carts.forEach((c, i) => { const u = c.ring ? (t * c.v + c.ph) % 1 : tri(t * c.v + c.ph); const [x, z] = c.p(u); cartP.set([x, 0.55, z], i * 3); });
      cartG.attributes.position.needsUpdate = true; cartM.opacity = 0.85 * night;
    }
  }
  return { update, count: { watch: N, carts: carts.length } };
}
