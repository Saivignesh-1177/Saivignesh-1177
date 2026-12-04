// Small shared pieces: materials, text on canvas, and a hazard stripe. A copy of hall/kit.js, so the city loads nothing from the hall.
import { CanvasTexture, SRGBColorSpace, Mesh, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, RepeatWrapping, LinearMipmapLinearFilter } from "../vendor/three-0.187.0/three.module.js";

export const mat = (color, rough = 0.7, metal = 0, extra = {}) => new MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
export const FONT = { mono: '"Plex Mono", ui-monospace, Menlo, monospace', sans: '"Plex Sans", system-ui, sans-serif' };

export function canvasTex(w, h, draw, { repeat = null } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); draw(x, w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.minFilter = LinearMipmapLinearFilter;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(...repeat); }
  t.userData.canvas = c; t.userData.ctx = x; return t;
}
// a flat sign: text on a coloured plate, sized in world units
export function sign(text, { w = 1, h = 0.25, bg = "#1C1B19", fg = "#F6EFDC", font = FONT.sans, weight = 600, px = 64, lit = false, align = "center", sub = null } = {}) {
  const W = 1024, H = Math.round(1024 * h / w);
  const tex = canvasTex(W, H, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = fg; x.textBaseline = "middle"; x.textAlign = align;
    let size = px; x.font = `${weight} ${size}px ${font}`;
    while (x.measureText(text).width > W * 0.9 && size > 10) { size -= 2; x.font = `${weight} ${size}px ${font}`; }
    const tx = align === "center" ? W / 2 : W * 0.05;
    x.fillText(text, tx, sub ? H * 0.38 : H / 2);
    if (sub) { x.globalAlpha = 0.8; x.font = `400 ${Math.round(size * 0.55)}px ${FONT.mono}`; x.fillText(sub, tx, H * 0.74); }
  });
  const m = lit ? new MeshBasicMaterial({ map: tex, toneMapped: false }) : new MeshStandardMaterial({ map: tex, roughness: 0.6 });
  return new Mesh(new PlaneGeometry(w, h), m);
}
export function stripes(repeatX = 4) {
  return canvasTex(128, 32, (x) => { x.fillStyle = "#F4B400"; x.fillRect(0, 0, 128, 32); x.fillStyle = "#16130F";
    for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); } }, { repeat: [repeatX, 1] });
}
export function wrapLines(ctx, text, maxW) {
  const out = []; let line = "";
  for (const word of text.split(/(\s+)/)) {
    if (ctx.measureText(line + word).width > maxW && line.trim()) { out.push(line.trimEnd()); line = word.trimStart(); }
    else line += word;
    while (ctx.measureText(line).width > maxW) { let i = line.length; while (i > 1 && ctx.measureText(line.slice(0, i)).width > maxW) i--; out.push(line.slice(0, i)); line = line.slice(i); }
  }
  if (line.trim()) out.push(line.trimEnd());
  return out;
}
