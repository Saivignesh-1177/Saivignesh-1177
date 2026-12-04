// Machine 3 on the floor: the model supply-chain scanner, built as an airport X-ray baggage line.
// Your model file is packed into a suitcase (the opcodes are the packing list), rides a rubber belt through a lead-curtain
// tunnel, and a line-scan X-ray draws what's inside on the monitor: one silhouette per opcode, every import lit in the
// scanner's own severity colour. A flagged bag is shoved into the quarantine cage or onto the search table; a clean bag rides
// on to the reclaim carousel. The verdicts are modelscan.js, the line-for-line port of model-supply-chain-scanner.
import * as MS from "../scanner/modelscan.js";
import { assemble, disassemble, followLoad, show, AsmError } from "../scanner/bench.js";
import { $, el, ease, clip, tween, later, springs, sfx, claim, CALM, burst, tone, ac, S, T } from "../core.js";

export const id = "scanner";
let PROOF = null;
const proofReady = fetch(new URL("../scanner/proof.json", import.meta.url)).then((r) => r.json()).then((j) => (PROOF = j));
export const ready = () => proofReady;
export const api = {};
const callText = (c) => `${c.f.ref}(${c.args.t === "tuple" ? c.args.items.map(show).join(", ") : "*" + show(c.args)})`;
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const MAX_FILE = 256 * 1024 * 1024;
const EXIT = { clean: 0, review: 1, error: 1, malicious: 2 };

// ---------------------------------------------------------------- the line's own sounds
const snd = {
  thud: (w = 0) => { tone(82, 44, 0.22, 0.45, "sine", w); burst(380, 0.12, 0.5, 0.8, w); },                      // a bag lands on rubber
  flap: (w = 0) => { for (let i = 0; i < 5; i++) burst(1300 + i * 240, 0.045, 0.14, 1.3, w + i * 0.03); },          // lead strips slapping
  hum(dur) {                                                                                                   // the X-ray tube: mains hum and a thin whine
    const c = ac(); if (!c) return; const t = c.currentTime; dur = T(dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.12);
    g.gain.setValueAtTime(0.06, t + Math.max(0.13, dur - 0.15)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.01);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(g); g.connect(S.out);
    for (const [f, type, gg, dst] of [[100, "sawtooth", 0.6, lp], [200, "square", 0.12, lp], [7400, "sine", 0.05, g]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f; const og = c.createGain(); og.gain.value = gg; o.connect(og).connect(dst); o.start(t); o.stop(t + dur + 0.05);
    }
  },
  blip: (sev) => sev === "dangerous" ? [0, 0.16, 0.32].forEach((d) => { tone(1180, 0, 0.08, 0.06, "square", d); tone(880, 0, 0.08, 0.06, "square", d + 0.08); })
    : sev === "unknown" ? tone(990, 0, 0.12, 0.06, "triangle") : tone(1560, 0, 0.05, 0.035, "sine"),
  hiss: (w = 0) => burst(6800, 0.3, 0.3, 0.5, w),                                                              // compressed air into the cylinder
  exhaust: (w = 0) => { burst(5200, 0.22, 0.16, 0.4, w); burst(9000, 0.12, 0.08, 0.6, w + 0.04); },
  clunk: (w = 0) => { tone(110, 58, 0.12, 0.42, "sine", w); burst(900, 0.05, 0.5, 1, w); },
  clang: (w = 0) => { [[523, 0.1], [1287, 0.06], [2210, 0.04], [3150, 0.03]].forEach(([f, g]) => tone(f, f * 0.985, 0.45, g, "triangle", w)); burst(2500, 0.05, 0.45, 2, w); },
  padlock: (w = 0) => { burst(4200, 0.015, 0.35, 6, w); burst(3000, 0.02, 0.3, 5, w + 0.06); },
  rattle: (n = 8) => { for (let i = 0; i < n; i++) burst(620 + (i % 3) * 180, 0.03, 0.14, 2, i * 0.08); },
  static: () => { burst(3000, 0.45, 0.22, 0.25); burst(8000, 0.3, 0.1, 0.4, 0.05); },
  chime: (f, w = 0) => { burst(5600, 0.01, 0.22, 4, w); [[1, 0.2, 3.4], [2.756, 0.08, 1.9], [5.404, 0.045, 1], [8.933, 0.02, 0.5]].forEach(([m, g, d]) => { tone(f * m, 0, d, g, "sine", w); tone(f * m * 1.004, 0, d * 0.8, g * 0.5, "sine", w); }); },
  ratchet: (n = 6) => { for (let i = 0; i < n; i++) burst(2600 + (i % 2) * 500, 0.015, 0.25, 5, i * 0.05); },
};

// ---------------------------------------------------------------- geometry, in drawing units (the drawing is 400 wide, seen from above)
const W = 400, H = 1170;
const BX0 = 58, BX1 = 176, BCX = 117, BAG_W = 90, BAG_H = 110;
const LOAD_CY = 70 + BAG_H / 2, TUN0 = 206, TUN1 = 440, CUR1 = 232, CUR2 = 414, BEAM = 322;
const CAGE_C = 548, TAB_C = 717, BELT_END = 918, IN_CX = 290, PUSH_REST = 42;
const SCR = { x: 200, y: 138, w: 186, h: 290 }, IMG = { x: 210, y: 166, w: 166, h: 180 }, RO_Y = 362, RO_DY = 11.5, RO_N = 5, RO_CH = 28;
const TUBES = [{ x: 236, len: 56, f: 587.3 }, { x: 266, len: 50, f: 659.3 }, { x: 296, len: 45, f: 740 }, { x: 326, len: 40, f: 880 }, { x: 356, len: 35, f: 987.8 }];
const CH_TOP = 816;
const SEV = { dangerous: "#FF3B2F", unknown: "#FFB21E", safe: "#2FD47A" };
const CAR = { x: 54, y: 970, w: 292, r: 65 };   // the carousel's centre line: a stadium
const CAR_L = 2 * (CAR.w - 2 * CAR.r) + 2 * Math.PI * CAR.r;
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const rivets = (x1, x2, y, n) => Array.from({ length: n }, (_, i) => `<circle class="xr-rivet" cx="${(x1 + (x2 - x1) * i / (n - 1)).toFixed(1)}" cy="${y}" r="2.3"/>`).join("");

function carPoint(s) {   // a point on the carousel's centre line, and the way the slats are travelling there
  const S1 = CAR.w - 2 * CAR.r, A = Math.PI * CAR.r;
  s = ((s % CAR_L) + CAR_L) % CAR_L;
  const L = CAR.x + CAR.r, R = CAR.x + CAR.w - CAR.r, top = CAR.y, cy = CAR.y + CAR.r;
  if (s < S1) return [L + s, top, 0];
  if ((s -= S1) < A) { const a = s / CAR.r; return [R + CAR.r * Math.sin(a), cy - CAR.r * Math.cos(a), a * 180 / Math.PI]; }
  if ((s -= A) < S1) return [R - s, cy + CAR.r, 180];
  s -= S1; const a = s / CAR.r; return [L - CAR.r * Math.sin(a), cy + CAR.r * Math.cos(a), 180 + a * 180 / Math.PI];
}

function bagMarkup(tagId) {
  return `<rect class="xr-bag-shadow" x="4" y="6" width="${BAG_W}" height="${BAG_H}" rx="13"/>
    <rect class="xr-bag-shell" x="0" y="0" width="${BAG_W}" height="${BAG_H}" rx="13"/>
    <path class="xr-bag-rib" d="M22 12 V98 M37 12 V98 M53 12 V98 M68 12 V98"/>
    <rect class="xr-bag-zip" x="5" y="5" width="${BAG_W - 10}" height="${BAG_H - 10}" rx="10"/>
    <path class="xr-bag-corner" d="M0 13 Q0 0 13 0 H20 V6 H12 Q6 6 6 12 V20 H0 Z M${BAG_W} 13 Q${BAG_W} 0 ${BAG_W - 13} 0 H${BAG_W - 20} V6 H${BAG_W - 12} Q${BAG_W - 6} 6 ${BAG_W - 6} 12 V20 H${BAG_W} Z M0 ${BAG_H - 13} Q0 ${BAG_H} 13 ${BAG_H} H20 V${BAG_H - 6} H12 Q6 ${BAG_H - 6} 6 ${BAG_H - 12} V${BAG_H - 20} H0 Z M${BAG_W} ${BAG_H - 13} Q${BAG_W} ${BAG_H} ${BAG_W - 13} ${BAG_H} H${BAG_W - 20} V${BAG_H - 6} H${BAG_W - 12} Q${BAG_W - 6} ${BAG_H - 6} ${BAG_W - 6} ${BAG_H - 12} V${BAG_H - 20} H${BAG_W} Z"/>
    <rect class="xr-bag-strap" x="-2" y="46" width="${BAG_W + 4}" height="11" rx="2"/><rect class="xr-bag-buckle" x="38" y="44" width="14" height="15" rx="2"/>
    <rect class="xr-bag-handle" x="29" y="-6" width="32" height="10" rx="5"/><rect class="xr-bag-handle-in" x="34" y="-3" width="22" height="4" rx="2"/>
    <path class="xr-bag-string" d="M45 4 C40 20 30 50 28 70"/>
    <rect class="xr-bagtag" x="9" y="68" width="72" height="22" rx="3"/><circle class="xr-bagtag-hole" cx="16" cy="79" r="2.2"/>
    <text class="xr-bagtag-t" ${tagId ? `id="${tagId}"` : ""} x="49" y="83">model.pkl</text>
    <g class="xr-qtape"><path d="M-3 22 L${BAG_W + 3} 96 L${BAG_W + 3} 108 L-3 34 Z"/><path d="M-3 96 L${BAG_W + 3} 22 L${BAG_W + 3} 34 L-3 108 Z"/></g>`;
}

function drawing() {
  const strips = (y, row) => Array.from({ length: 9 }, (_, i) => `<rect class="xr-strip" id="xr-cs-${row}-${i}" x="${BX0 + 1 + i * 13}" y="${y}" width="12" height="4" rx="1"/>`).join("");
  const slats = Array.from({ length: 26 }, (_, i) => `<g class="xr-slat" id="xr-slat-${i}"><rect x="-15" y="-40" width="30" height="80" rx="4"/><line x1="-15" x2="15" y1="-34" y2="-34"/></g>`).join("");
  const tubes = TUBES.map((t, i) => `<g id="xr-tube-${i}" class="xr-tube"><line class="xr-cord" x1="${t.x}" x2="${t.x}" y1="${CH_TOP - 6}" y2="${CH_TOP + 2}"/>
      <rect x="${t.x - 6}" y="${CH_TOP + 2}" width="12" height="${t.len}" rx="2" fill="url(#xr-brass-v)"/><rect class="xr-tube-ring" x="${t.x - 6.5}" y="${CH_TOP + 6}" width="13" height="3" rx="1"/>
      <ellipse class="xr-tube-end" cx="${t.x}" cy="${CH_TOP + 2 + t.len}" rx="6" ry="1.6"/></g>`).join("");
  const pusher = (k, c) => `<g class="xr-pusher" id="xr-p${k}">
      <path class="xr-hose" d="M14 ${c - 12} C 14 ${c - 30}, 30 ${c - 34}, 30 ${c - 46}"/><path class="xr-hose" d="M38 ${c - 12} C 38 ${c - 24}, 34 ${c - 34}, 34 ${c - 46}"/>
      <rect class="xr-valve" x="20" y="${c - 58}" width="24" height="14" rx="2"/><rect class="xr-solenoid" x="24" y="${c - 66}" width="16" height="8" rx="1.5"/>
      <rect class="xr-cyl" x="6" y="${c - 13}" width="34" height="26" rx="5" fill="url(#xr-steel-h)"/><rect class="xr-cyl-cap" x="4" y="${c - 15}" width="6" height="30" rx="2"/><rect class="xr-cyl-cap" x="36" y="${c - 15}" width="6" height="30" rx="2"/>
      <rect class="xr-guide" id="xr-p${k}-g1" x="40" y="${c - 34}" width="2" height="5"/><rect class="xr-guide" id="xr-p${k}-g2" x="40" y="${c + 29}" width="2" height="5"/>
      <rect class="xr-rod" id="xr-p${k}-rod" x="40" y="${c - 4}" width="2" height="8" fill="url(#xr-steel-v)"/>
      <g id="xr-p${k}-pad"><rect class="xr-paddle" x="${PUSH_REST}" y="${c - 52}" width="8" height="104" rx="2"/><rect class="xr-paddle-face" x="${PUSH_REST + 6}" y="${c - 48}" width="3" height="96" rx="1"/></g>
      <g id="xr-p${k}-puff"></g></g>`;
  const beacon = (k, x, y, cls) => `<g class="xr-beacon ${cls}" id="xr-bc-${k}"><circle class="xr-bc-base" cx="${x}" cy="${y}" r="11"/><path class="xr-bc-beam" id="xr-bc-${k}-beam" d="M${x} ${y} L${x + 40} ${y - 14} A42 42 0 0 1 ${x + 40} ${y + 14} Z"/><circle class="xr-bc-dome" cx="${x}" cy="${y}" r="7.5"/></g>`;
  return `
<svg class="xr-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="xr-title">
  <title id="xr-title">The model supply-chain scanner, drawn from above as an airport X-ray baggage line. Your file is a suitcase on a rubber belt. It passes through a lead-curtain tunnel while a monitor shows what's inside, then it is pushed into a quarantine cage, pushed onto a search table, or rides on to the reclaim carousel.</title>
  <defs>
    <linearGradient id="xr-enamel" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#FFD84A"/><stop offset=".6" stop-color="#F4B400"/><stop offset="1" stop-color="#D49200"/></linearGradient>
    <linearGradient id="xr-steel-v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E4E9EC"/><stop offset=".45" stop-color="#9AA5AD"/><stop offset=".55" stop-color="#7E8A93"/><stop offset="1" stop-color="#C5CDD2"/></linearGradient>
    <linearGradient id="xr-steel-h" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#C5CDD2"/><stop offset=".4" stop-color="#EEF2F4"/><stop offset=".6" stop-color="#9AA5AD"/><stop offset="1" stop-color="#6E7A83"/></linearGradient>
    <linearGradient id="xr-brass-v" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#8A6224"/><stop offset=".35" stop-color="#F6DE9B"/><stop offset=".6" stop-color="#C99A45"/><stop offset="1" stop-color="#7C5516"/></linearGradient>
    <linearGradient id="xr-shell" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#3FA6B0"/><stop offset=".55" stop-color="#1F7A84"/><stop offset="1" stop-color="#155A62"/></linearGradient>
    <linearGradient id="xr-housing" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#D9D3C4"/><stop offset="1" stop-color="#A8A192"/></linearGradient>
    <radialGradient id="xr-glass" cx="45%" cy="40%" r="75%"><stop offset="0" stop-color="#0E2A30"/><stop offset=".7" stop-color="#071A1F"/><stop offset="1" stop-color="#020A0C"/></radialGradient>
    <radialGradient id="xr-vignette" cx="50%" cy="50%" r="70%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
    <pattern id="xr-deck" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#2A3034"/><path d="M3 6 l4 -3 l1.5 1.5 l-4 3 Z M12 15 l4 -3 l1.5 1.5 l-4 3 Z" fill="#353C41"/><path d="M12 3 l3 4 l-1.5 1 l-3 -4 Z M3 12 l3 4 l-1.5 1 l-3 -4 Z" fill="#323A3F"/></pattern>
    <pattern id="xr-belt" width="${W}" height="18" patternUnits="userSpaceOnUse"><rect width="${W}" height="18" fill="#25282B"/><path d="M${BX0 + 4} 3 L${BCX} 10 L${BX1 - 4} 3" fill="none" stroke="#3A3F43" stroke-width="3" stroke-linejoin="round"/><path d="M${BX0 + 4} 5 L${BCX} 12 L${BX1 - 4} 5" fill="none" stroke="#17191B" stroke-width="1"/></pattern>
    <pattern id="xr-rollers" width="${W}" height="20" patternUnits="userSpaceOnUse"><rect y="3" width="${W}" height="14" fill="url(#xr-steel-v)"/></pattern>
    <pattern id="xr-rollers-w" width="${W}" height="20" patternUnits="userSpaceOnUse"><rect y="4" width="${W}" height="12" fill="#fff"/></pattern>
    <pattern id="xr-knurl" width="${W}" height="5" patternUnits="userSpaceOnUse"><rect y="0" width="${W}" height="1.6" fill="#4A535A" fill-opacity=".75"/></pattern>
    <mask id="xr-rollmask"><rect x="0" y="58" width="${W}" height="${BELT_END - 58}" fill="url(#xr-rollers-w)"/></mask>
    <pattern id="xr-mesh" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="none"/><path d="M0 0 H10 M0 0 V10" stroke="#B7C0C6" stroke-width="1.1" stroke-opacity=".75"/></pattern>
    <pattern id="xr-hazard" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#F4B400"/><rect width="8" height="16" fill="#1C1B19"/></pattern>
    <pattern id="xr-scanlines" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1.2" fill="#000" fill-opacity=".35"/></pattern>
    <filter id="xr-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="xr-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.2"/></filter>
    <clipPath id="xr-screen-clip"><rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" rx="16"/></clipPath>
    <clipPath id="xr-reveal"><rect id="xr-reveal-r" x="${IMG.x - 6}" y="${IMG.y - 8}" width="${IMG.w + 12}" height="0"/></clipPath>
    <clipPath id="xr-inside"><rect x="6" y="58" width="${W - 12}" height="${H - 76}"/></clipPath>
  </defs>

  <!-- the deck plate, the belt and the rollers under it -->
  <rect class="xr-floor" x="6" y="40" width="${W - 12}" height="${H - 60}"/>
  <rect class="xr-frame" x="${BX0 - 6}" y="58" width="6" height="${BELT_END - 50}"/><rect class="xr-frame" x="${BX1}" y="58" width="6" height="${BELT_END - 50}"/>
  <rect x="${BX0}" y="58" width="${BX1 - BX0}" height="${BELT_END - 58}" fill="url(#xr-rollers)"/>
  <rect id="xr-knurl-r" x="${BX0}" y="58" width="${BX1 - BX0}" height="${BELT_END - 58}" fill="url(#xr-knurl)" mask="url(#xr-rollmask)"/>
  <rect class="xr-belt" x="${BX0 + 5}" y="58" width="${BX1 - BX0 - 10}" height="${BELT_END - 58}" fill="url(#xr-belt)"/>
  <rect class="xr-drum" x="${BX0 - 2}" y="${BELT_END - 4}" width="${BX1 - BX0 + 4}" height="14" rx="7" fill="url(#xr-steel-v)"/>
  <g id="xr-drum-lines"><line class="xr-drum-l" x1="${BX0}" x2="${BX1}" y1="${BELT_END + 1}" y2="${BELT_END + 1}"/><line class="xr-drum-l" x1="${BX0}" x2="${BX1}" y1="${BELT_END + 5}" y2="${BELT_END + 5}"/></g>
  <text class="xr-floor-l" x="${BCX}" y="196">BELT</text>

  <!-- the control console: the scanner's four verdicts -->
  <g class="xr-console"><rect class="xr-console-body" x="194" y="64" width="194" height="58" rx="6"/>
    ${[["clean", 222, "Clean", "go"], ["review", 270, "Review", "hold"], ["malicious", 320, "Malicious", "stop"], ["error", 366, "Error", "err"]].map(([k, x, l, c]) => `<g class="xr-lamp ${c}" id="xr-lamp-${k}"><circle class="xr-lamp-rim" cx="${x}" cy="84" r="9"/><circle class="xr-lamp-glass" cx="${x}" cy="84" r="6.5"/><text class="xr-lamp-l" x="${x}" y="111">${l}</text></g>`).join("")}
  </g>

  <!-- the X-ray generator, its beam, and the detector across the belt -->
  <g class="xr-gen"><rect class="xr-gen-body" x="8" y="282" width="38" height="80" rx="4"/>
    <circle class="xr-trefoil-bg" cx="27" cy="304" r="12"/><path class="xr-trefoil" d="M27 304 L33.9 292 A14 14 0 0 1 39.1 300.9 Z M27 304 L20.1 292 A14 14 0 0 0 14.9 300.9 Z M27 304 L33.9 316 A14 14 0 0 1 20.1 316 Z" /><circle class="xr-trefoil-bg" cx="27" cy="304" r="2.6"/>
    <text class="xr-gen-l" x="27" y="333">X-RAY</text><circle class="xr-onlamp" id="xr-onlamp" cx="27" cy="347" r="5"/></g>
  <rect class="xr-detector" x="${BX1 + 2}" y="${BEAM - 10}" width="8" height="20" rx="2"/>
  <g id="xr-beam" class="xr-beam"><rect x="${BX0}" y="${BEAM - 5}" width="${BX1 - BX0}" height="10" class="xr-beam-band"/><line x1="44" x2="${BX1 + 2}" y1="${BEAM}" y2="${BEAM}" class="xr-beam-line"/></g>

  <!-- the quarantine cage's floor, the search table, the carousel -->
  <rect class="xr-cage-floor" x="196" y="466" width="198" height="164" rx="3"/>
  <g class="xr-table"><rect class="xr-table-edge" x="196" y="640" width="198" height="157" rx="4"/><rect class="xr-table-top" x="204" y="648" width="182" height="141" rx="3"/>
    <rect class="xr-table-plate" x="226" y="774" width="140" height="15" rx="2"/><text class="xr-plate-t" x="296" y="785">Held for a person · <tspan id="xr-n-held">0</tspan></text></g>
  <g class="xr-carousel">
    <rect class="xr-car-rim" x="${CAR.x - 46}" y="${CAR.y - 46}" width="${CAR.w + 92}" height="${2 * CAR.r + 92}" rx="${CAR.r + 46}"/>
    <rect class="xr-car-track" x="${CAR.x - 40}" y="${CAR.y - 40}" width="${CAR.w + 80}" height="${2 * CAR.r + 80}" rx="${CAR.r + 40}"/>
    <g id="xr-slats">${slats}</g>
    <rect class="xr-car-island" x="${CAR.x + 42}" y="${CAR.y + 42}" width="${CAR.w - 84}" height="${2 * CAR.r - 84}" rx="${CAR.r - 42}"/>
    <text class="xr-plate-t big" x="${CAR.x + CAR.w / 2}" y="${CAR.y + CAR.r + 4}">Reclaim · through <tspan id="xr-n-through">0</tspan></text>
  </g>
  <path class="xr-slide" d="M${BX0} ${BELT_END + 10} H${BX1} L${BX1 + 30} ${CAR.y + 10} H${BX0 + 34} Z"/>

  <!-- the bags: on the belt, in the cage, on the table, on the carousel -->
  <g clip-path="url(#xr-inside)">
    <g id="xr-held"></g><g id="xr-caged"></g><g id="xr-claimed"></g>
    <g id="xr-bag" class="xr-bag" transform="translate(${BCX - BAG_W / 2} -200)">${bagMarkup("xr-bag-tag")}</g>
  </g>

  <!-- over the bags: lead curtains, what's left of the tunnel roof, the cage mesh, the pushers -->
  <g class="xr-tunnel">
    <rect class="xr-tunnel-shade" x="${BX0}" y="${TUN0 + 22}" width="${BX1 - BX0}" height="${TUN1 - TUN0 - 44}"/>
    <rect class="xr-rail" x="${BX0 - 4}" y="${CUR1 - 3}" width="${BX1 - BX0 + 8}" height="4" rx="1.5"/>${strips(CUR1, 0)}
    <rect class="xr-rail" x="${BX0 - 4}" y="${CUR2 - 3}" width="${BX1 - BX0 + 8}" height="4" rx="1.5"/>${strips(CUR2, 1)}
    <path class="xr-roof" d="M${BX0 - 12} ${TUN0} H${BX1 + 12} V${TUN0 + 20} l-10 4 l-12 -3 l-14 5 l-16 -4 l-12 3 l-18 -2 l-14 5 l-12 -4 l-12 3 l-10 -3 H${BX0 - 12} Z"/>
    <path class="xr-roof" d="M${BX0 - 12} ${TUN1} H${BX1 + 12} V${TUN1 - 20} l-11 -3 l-13 4 l-15 -3 l-14 4 l-16 -5 l-12 3 l-15 -2 l-13 4 l-12 -3 l-9 2 H${BX0 - 12} Z"/>
    <rect class="xr-wall" x="${BX0 - 12}" y="${TUN0}" width="8" height="${TUN1 - TUN0}"/><rect class="xr-wall" x="${BX1 + 4}" y="${TUN0}" width="8" height="${TUN1 - TUN0}"/>
    <path class="xr-cutline" d="M${BX0 - 4} ${TUN0 + 20} l10 4 l12 -3 l14 5 l16 -4 l12 3 l18 -2 l14 5 l12 -4 l12 3 l10 -3"/>
    <text class="xr-roof-t" x="${BCX}" y="${TUN0 + 14}">LEAD-LINED TUNNEL</text>
    <text class="xr-roof-t" x="${BCX}" y="${TUN1 - 7}">KEEP HANDS CLEAR</text>
  </g>
  <g class="xr-cage">
    <rect x="196" y="466" width="198" height="164" rx="3" fill="url(#xr-mesh)"/>
    <rect class="xr-cage-frame" x="196" y="466" width="198" height="164" rx="3"/>
    <rect class="xr-post" x="192" y="462" width="9" height="9"/><rect class="xr-post" x="389" y="462" width="9" height="9"/><rect class="xr-post" x="192" y="625" width="9" height="9"/><rect class="xr-post" x="389" y="625" width="9" height="9"/>
    <g id="xr-door"><rect class="xr-door" x="194" y="${CAGE_C - 62}" width="5" height="124" rx="1"/><rect x="194" y="${CAGE_C - 62}" width="5" height="124" fill="url(#xr-mesh)"/></g>
    <circle class="xr-hinge" cx="196.5" cy="${CAGE_C - 62}" r="3.5"/>
    <g id="xr-lock" class="xr-lock"><path class="xr-shackle" d="M190 ${CAGE_C + 64} V${CAGE_C + 59} a6 6 0 0 1 12 0 V${CAGE_C + 64}"/><rect class="xr-lock-body" x="187" y="${CAGE_C + 63}" width="18" height="14" rx="2.5"/><circle class="xr-keyhole" cx="196" cy="${CAGE_C + 69}" r="1.8"/></g>
    <rect class="xr-cage-plate" x="262" y="610" width="122" height="16" rx="2"/><text class="xr-plate-t" x="323" y="622">Quarantine · <tspan id="xr-n-caged">0</tspan></text>
  </g>
  ${pusher(0, CAGE_C)}${pusher(1, TAB_C)}
  ${beacon(0, 26, 466, "red")}${beacon(1, 26, 636, "amber")}${beacon(2, 26, 896, "green")}

  <!-- the monitor, mounted beside the tunnel -->
  <g class="xr-monitor">
    <path class="xr-arm" d="M188 300 H198"/><rect class="xr-arm-plate" x="186" y="290" width="8" height="22" rx="2"/>
    <rect class="xr-mon-case" x="${SCR.x - 10}" y="${SCR.y - 18}" width="${SCR.w + 20}" height="${SCR.h + 46}" rx="12"/>
    <rect class="xr-mon-bezel" x="${SCR.x - 4}" y="${SCR.y - 4}" width="${SCR.w + 8}" height="${SCR.h + 8}" rx="19"/>
    <rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" rx="16" fill="url(#xr-glass)"/>
    <g clip-path="url(#xr-screen-clip)">
      <g id="xr-crt">
        <text class="xr-crt-status" id="xr-status" x="${SCR.x + 9}" y="${SCR.y + 15}">READY · PACK A BAG</text>
        <line class="xr-crt-rule" x1="${SCR.x + 8}" x2="${SCR.x + SCR.w - 8}" y1="${SCR.y + 21}" y2="${SCR.y + 21}"/>
        <g id="xr-img-host" clip-path="url(#xr-reveal)">
          <g class="xr-ximg">
            <rect class="xr-x-shell" x="${IMG.x}" y="${IMG.y}" width="${IMG.w}" height="${IMG.h}" rx="16"/>
            <rect class="xr-x-frame" x="${IMG.x + 6}" y="${IMG.y + 6}" width="${IMG.w - 12}" height="${IMG.h - 12}" rx="11"/>
            <rect class="xr-x-handle" x="${IMG.x + IMG.w / 2 - 20}" y="${IMG.y + IMG.h - 3}" width="40" height="8" rx="4"/>
            <rect class="xr-x-strap" x="${IMG.x}" y="${IMG.y + IMG.h * 0.52}" width="${IMG.w}" height="9" rx="2"/>
          </g>
          <g id="xr-items"></g>
        </g>
        <rect id="xr-scanline" class="xr-scanline" x="${IMG.x - 6}" y="${IMG.y}" width="${IMG.w + 12}" height="2" opacity="0"/>
        <g id="xr-readout">${Array.from({ length: RO_N }, (_, i) => `<text class="xr-ro" id="xr-ro-${i}" x="${SCR.x + 9}" y="${RO_Y + i * RO_DY}"></text>`).join("")}</g>
        <rect id="xr-static" class="xr-static" x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" opacity="0"/>
      </g>
      <rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" fill="url(#xr-scanlines)"/>
      <rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" fill="url(#xr-vignette)"/>
      <path class="xr-glare" d="M${SCR.x + 14} ${SCR.y + 30} Q${SCR.x + 20} ${SCR.y + 10} ${SCR.x + 60} ${SCR.y + 8}"/>
    </g>
    <rect id="xr-scr-frame" class="xr-scr-frame" x="${SCR.x + 1}" y="${SCR.y + 1}" width="${SCR.w - 2}" height="${SCR.h - 2}" rx="15"/>
    <circle class="xr-knob" cx="${SCR.x + 12}" cy="${SCR.y + SCR.h + 15}" r="6"/><circle class="xr-knob" cx="${SCR.x + 30}" cy="${SCR.y + SCR.h + 15}" r="6"/>
    <text class="xr-mon-l" x="${SCR.x + SCR.w / 2 + 8}" y="${SCR.y + SCR.h + 19}">Line-scan X-ray</text>
    <circle class="xr-power" cx="${SCR.x + SCR.w - 10}" cy="${SCR.y + SCR.h + 15}" r="3.5"/>
  </g>

  <!-- the chimes, on the wall over the carousel -->
  <g class="xr-chimes">
    <rect class="xr-ch-board" x="196" y="798" width="198" height="110" rx="5"/>
    <rect class="xr-ch-bar" x="216" y="${CH_TOP - 10}" width="160" height="6" rx="2" fill="url(#xr-brass-v)"/>
    ${tubes}
    <rect class="xr-ch-rail" x="214" y="897" width="164" height="4" rx="2"/>
    <g id="xr-hammer"><g id="xr-mallet"><rect class="xr-mallet-arm" x="-1.5" y="884" width="3" height="10"/><rect class="xr-mallet-head" x="-7" y="878" width="14" height="7" rx="3"/></g><rect class="xr-carriage" x="-9" y="892" width="18" height="10" rx="2"/></g>
    <text class="xr-ch-l" x="206" y="806">CHIMES</text>
  </g>

  <!-- the hood, the nameplate, the loading hatch -->
  <path class="xr-casing" d="M0 18 Q0 0 18 0 H382 Q400 0 400 18 V58 H0 Z"/>
  <rect x="0" y="50" width="400" height="8" fill="url(#xr-hazard)"/>
  ${rivets(24, 376, 10, 12)}
  <rect class="xr-nameplate" x="104" y="12" width="192" height="30" rx="4"/>
  <text class="xr-np-name" x="200" y="27">Model supply-chain scanner</text><text class="xr-np-model" x="200" y="37.5">MODELSCAN-LITE / 40e27e9</text>
  <rect class="xr-hatch" x="${BX0 - 4}" y="52" width="${BX1 - BX0 + 8}" height="9" rx="3"/>
  <path class="xr-casing" d="M0 40 H6 V${H - 20} H0 Z"/><path class="xr-casing" d="M394 40 H400 V${H - 20} H394 Z"/>
  <path class="xr-casing" d="M0 ${H - 24} H400 V${H - 8} H0 Z"/>
  <rect class="xr-foot" x="12" y="${H - 10}" width="40" height="10" rx="2"/><rect class="xr-foot" x="348" y="${H - 10}" width="40" height="10" rx="2"/>
</svg>`;
}

// ---------------------------------------------------------------- what's in the bag: one silhouette per opcode
const STRINGS = /STRING|UNICODE/, NUMBERS = /^(INT|BININT|BININT1|BININT2|LONG|LONG1|LONG4|FLOAT|BINFLOAT)$/, BYTES = /BYTES|BYTEARRAY/, CALLS = /^(REDUCE|NEWOBJ|NEWOBJ_EX|OBJ|BUILD)$/;
const IMPORT_OPS = new Set(["GLOBAL", "INST", "STACK_GLOBAL"]);
const SHOW_ITEMS = 600;

export function mount(host, { score }) {
  host.innerHTML = `
<article class="machine-xr" id="xr" aria-labelledby="xr-h">
  <header class="plaque">
    <h2 id="xr-h">Model supply-chain scanner</h2>
    <p class="claim" id="xr-claim"></p>
    <p class="dare">Loading a pickled model can run code. This reads the file without loading it. Pack a file that would run a dangerous call and still reads clean.</p>
  </header>
  <div class="desk xr-desk">
    <div class="rack"><p>Take a bag from the repo's own test files:</p><ul id="xr-dockets"></ul></div>
    <label class="paper xr-paper" for="xr-asm"><span class="paper-l">Packing list: the pickle, one opcode per line</span>
      <textarea id="xr-asm" rows="9" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="xr-asm-note"></textarea></label>
    <p class="xr-note" id="xr-asm-note">One opcode per line. Words or "quoted strings" for arguments. RAW "…" writes bytes as they are.</p>
    <div class="xr-tagrow">
      <label class="xr-tag" for="xr-path"><span class="xr-tag-l">Name on the tag</span><input type="text" id="xr-path" spellcheck="false" autocapitalize="off" autocomplete="off"></label>
      <label class="push xr-file"><input type="file" id="xr-file">Scan a file from this device</label>
    </div>
    <p class="xr-note" id="xr-info"></p>
    <p class="xr-note">A file from your device is read here and never uploaded.</p>
    <div class="desk-row">
      <button type="button" class="push xr-hint-b" id="xr-hint-b">Stuck? Get a hint</button>
      <button type="button" class="lever" id="xr-go"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Pull to load the belt</span></button>
    </div>
    <p class="xr-note xr-hint" id="xr-hint" hidden>The scanner never runs the pickle's stack. For STACK_GLOBAL it assumes the module and name are the last two strings it read. Make the real stack hold something else.</p>
  </div>
  <div class="works xr-works" id="xr-works">${drawing()}</div>
  <div class="printer"><div class="slot-p"></div><div class="ticket" id="xr-ticket" aria-live="polite">
    <p class="t-head" id="xr-t-head">Pack a bag and pull the lever to get a ticket.</p>
    <pre class="xr-cli" id="xr-cli" hidden></pre>
    <p class="t-say" id="xr-say"></p>
    <p class="xr-second" id="xr-second" hidden></p>
    <div class="t-won" id="xr-won" hidden>
      <p class="won-h">You beat it.</p>
      <p id="xr-won-p"></p>
      <div class="btn-row"><button type="button" class="push yellow" id="xr-copy">Copy your pickle</button><a class="push" href="https://github.com/Saivignesh-1177/model-supply-chain-scanner/issues/new?title=A%20pickle%20that%20reads%20clean%20but%20runs%20code">Report it on GitHub</a></div>
      <p class="fine">The report link opens an empty GitHub issue. Your pickle only goes there if you paste it in.</p>
    </div>
  </div></div>
  <section class="xr-seal" aria-labelledby="xr-seal-h">
    <i class="xr-seal-hole" aria-hidden="true"></i>
    <h3 id="xr-seal-h">Seal it, then change one byte</h3>
    <p id="xr-pin-say" aria-live="polite">After review, pin the exact bytes. A swapped download or one edited byte then fails verify.</p>
    <div class="btn-row"><button class="push" id="xr-pin" type="button">Pin this file</button><button class="push" id="xr-flip" type="button" disabled>Change one byte</button><button class="push red" id="xr-verify" type="button" disabled>Verify</button></div>
    <pre class="xr-manifest" id="xr-manifest">python -m modelscan_lite pin models/</pre>
    <div class="xr-hex" id="xr-hex" aria-hidden="true"></div>
  </section>
  <p class="limits"><b>Honest limits, from the README.</b> A denylist can never be complete, so anything it doesn't know goes to review. It doesn't emulate the pickle machine, so a name built at runtime shows as ?.?. Prefer safetensors and torch.load(weights_only=True); this is for the files where you can't.</p>
  <div class="rig" id="xr-rig">
    <h3 id="xr-proof-h">Is this the real scanner?</h3>
    <p>It's a line-for-line port of <a href="https://github.com/Saivignesh-1177/model-supply-chain-scanner">model-supply-chain-scanner</a> from Python to JavaScript, including the parts of Python's pickletools, zipfile, zlib, json and codecs it relies on, down to their error messages. Pull the test rig's lever to run the repo's own tests here, with fixtures Python made, and compare against answers recorded from the original.</p>
    <button type="button" class="lever small" id="xr-proof-run"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Run the proof</span></button>
    <ol class="roll" id="xr-proof-out" aria-live="polite"></ol>
  </div>
</article>`;
  claim($("xr-claim"), "E-MS");
  const q = (i) => document.getElementById(i);
  const set = (e, k, v) => (typeof e === "string" ? q(e) : e).setAttribute(k, v);
  const works = $("xr-works");

  // ---------------------------------------------------------------- the desk: which bag, and what's packed in it
  let cur = { path: "model.pkl", bytes: new Uint8Array(), asmText: "", edited: false };
  const isPickle = (path, b) => MS.suffix(path) !== ".safetensors" && !MS.isZipfile(b);
  const NOTE = "One opcode per line. Words or \"quoted strings\" for arguments. RAW \"…\" writes bytes as they are.";
  const kb = (n) => n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  const kindOf = (path, b) => MS.suffix(path) === ".safetensors" ? "read as safetensors" : MS.isZipfile(b) ? "a zip archive" : "read as a pickle";
  function info() { $("xr-info").textContent = `${kb(cur.bytes.length)}, ${kindOf(cur.path, cur.bytes)}.`; q("xr-bag-tag").textContent = clip(cur.path.split("/").pop() || "model.pkl", 11); }
  function load(path, bytes, label) {
    cur = { path, bytes, label, asmText: "", edited: false };
    $("xr-path").value = path; info();
    const ta = $("xr-asm");
    if (isPickle(path, bytes)) {
      cur.asmText = bytes.length > 400000 ? "" : disassemble(bytes);
      ta.value = cur.asmText; ta.disabled = !cur.asmText;
      $("xr-asm-note").textContent = cur.asmText ? NOTE : "This file is too big to edit by hand here. It still scans in full.";
    } else {
      ta.value = ""; ta.disabled = false;
      ta.placeholder = "PROTO 4\nSHORT_BINUNICODE …\n\nWrite a pickle here and it replaces this file.";
      $("xr-asm-note").textContent = MS.suffix(path) === ".safetensors" ? "This file is read as safetensors, which holds no code, so there are no opcodes to show." : "This is a zip, like a PyTorch checkpoint. Each .pkl inside is scanned. Its opcodes show on the X-ray when it goes through.";
    }
    resetPin();
  }
  const dockets = {};
  proofReady.then(() => {
    for (const p of PROOF.presets) {
      const li = el("li"), b = el("button", "docket" + (p.py.verdict === "clean" ? " benign" : "")); b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.append(el("span", "d-no", p.path), el("span", "d-nm", p.label));
      b.addEventListener("click", () => { sfx.slide(); for (const c of Object.values(dockets)) c.setAttribute("aria-pressed", "false"); b.setAttribute("aria-pressed", "true"); load(p.path, fromB64(p.b64), p.label); });
      li.append(b); $("xr-dockets").append(li); dockets[p.key] = b;
    }
    dockets.osys.click();
  });
  $("xr-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > MAX_FILE) { $("xr-t-head").textContent = "That file is over 256 MB. Try a smaller one; the scanner reads every byte into memory here."; return; }
    sfx.slide(); for (const c of Object.values(dockets)) c.setAttribute("aria-pressed", "false");
    load(f.name, new Uint8Array(await f.arrayBuffer()), f.name);
    e.target.value = "";
  });
  $("xr-path").addEventListener("input", () => { cur.path = $("xr-path").value; info(); });
  function edited() {
    if (!cur.edited) { for (const c of Object.values(dockets)) c.setAttribute("aria-pressed", "false"); $("xr-asm-note").textContent = NOTE; }
    cur.edited = true;
    if (MS.suffix($("xr-path").value) === ".safetensors") { $("xr-path").value = cur.path = "model.pkl"; info(); }   // a hand-written pickle is read as one
  }
  $("xr-asm").addEventListener("input", () => { edited(); sfx.tick(); });
  $("xr-asm").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } });
  $("xr-hint-b").addEventListener("click", (e) => { sfx.key(); $("xr-hint").hidden = false; e.currentTarget.hidden = true; });

  // ---------------------------------------------------------------- the moving parts
  const bag = { cx: BCX, cy: -200, rot: 0, sc: 1, g: q("xr-bag") };
  const putBag = () => bag.g.setAttribute("transform", `translate(${bag.cx.toFixed(1)} ${bag.cy.toFixed(1)}) rotate(${bag.rot.toFixed(1)}) scale(${bag.sc.toFixed(3)}) translate(${-BAG_W / 2} ${-BAG_H / 2})`);
  putBag();
  let beltOff = 0;
  const beltPat = q("xr-belt"), knurlPat = q("xr-knurl"), drumLines = q("xr-drum-lines");
  function moveBelt(d) {
    beltOff += d;
    beltPat.setAttribute("patternTransform", `translate(0 ${(beltOff % 18).toFixed(2)})`);
    knurlPat.setAttribute("patternTransform", `translate(0 ${((beltOff * 0.9) % 5).toFixed(2)})`);   // the rollers turn under the belt
    drumLines.setAttribute("transform", `translate(0 ${(((beltOff * 0.5) % 8) - 4).toFixed(2)})`);
  }
  // the lead curtains: each strip lifts as the bag pushes under it and swings back after
  const curtains = [CUR1, CUR2].flatMap((y, row) => Array.from({ length: 9 }, (_, i) => ({ y, row, x0: BX0 + 1 + i * 13, e: q(`xr-cs-${row}-${i}`), lift: 0, vel: 0, target: 0, shown: -1 })));
  springs.add({ step(dt) {
    for (const s of curtains) {
      if (CALM) s.lift = s.target; else { const a = 260 * (s.target - s.lift) - 9 * s.vel; s.vel += a * dt; s.lift += s.vel * dt; }
      const L = Math.max(-0.35, Math.min(1.2, s.lift)), r = Math.round(L * 100);
      if (r !== s.shown) { s.shown = r; const h = 4 + 20 * Math.max(0, L); s.e.setAttribute("height", h.toFixed(1)); s.e.setAttribute("y", (s.y + Math.min(0, L) * 8).toFixed(1)); s.e.classList.toggle("up", L > 0.2); }
    }
  } });
  let flapped = [false, false];
  function curtainTargets() {
    const top = bag.cy - BAG_H / 2, bot = bag.cy + BAG_H / 2, x0 = bag.cx - BAG_W / 2, x1 = bag.cx + BAG_W / 2;
    for (const s of curtains) s.target = s.y > top - 2 && s.y < bot + 2 && s.x0 + 12 > x0 && s.x0 < x1 ? 1 : 0;
    [0, 1].forEach((row) => { const on = curtains.some((s) => s.row === row && s.target); if (on && !flapped[row]) snd.flap(); flapped[row] = on; });
  }

  // ---------------------------------------------------------------- the X-ray picture on the monitor
  const items = q("xr-items"), revealR = q("xr-reveal-r"), scanline = q("xr-scanline");
  let pic = { events: [], next: 0, lines: [], f: 0 };
  function readout(lines) { for (let i = 0; i < RO_N; i++) { const t = q("xr-ro-" + i), l = lines[i]; t.textContent = l ? l.text : ""; t.setAttribute("class", "xr-ro" + (l?.cls ? " " + l.cls : "")); } }
  function status(text, cls = "") { const s = q("xr-status"); s.textContent = clip(text, RO_CH); s.setAttribute("class", "xr-crt-status" + (cls ? " " + cls : "")); }
  function buildPicture(rows) {
    items.replaceChildren();
    const list = rows.slice(0, SHOW_ITEMS), iw = IMG.w - 22, ih = IMG.h - 26, ix = IMG.x + 11, iy = IMG.y + 11;
    let cols = 4, slots = 0;
    const count = (c) => { let n = 0; for (const r of list) { if (r.member) { if (n % c) n += c - (n % c); n += c; } else n++; } return n; };
    for (; cols < 60; cols++) { slots = count(cols); if (Math.ceil(slots / cols) * (iw / cols) <= ih) break; }
    const rowsN = Math.ceil(slots / cols), cell = Math.min(iw / cols, ih / rowsN, 22), ox = ix + (iw - cell * cols) / 2, oy = iy + (ih - cell * rowsN) / 2;
    let n = 0; const events = [], base = svgEl("g"), top = svgEl("g");
    items.append(base, top);
    const at = () => [ox + (n % cols + 0.5) * cell, oy + (Math.floor(n / cols) + 0.5) * cell];
    for (const r of list) {
      if (r.member) {
        if (n % cols) n += cols - (n % cols);
        const [, y] = at(); base.append(svgEl("line", { x1: ix, x2: ix + iw, y1: y, y2: y, class: "xr-x-divider" }));
        events.push({ y, kind: "member", r }); n += cols; continue;
      }
      const [x, y] = at(), c = cell, nm = r.name;
      if (r.imp || r.bad) {   // imports sit on top of their neighbours, and glow
        const sev = r.bad ? "unknown" : r.imp.severity, s = Math.max(c * 1.25, 11), e = svgEl("rect", { x: x - s / 2, y: y - s / 2, width: s, height: s, rx: s * 0.28, class: "xr-x-imp " + sev });
        top.append(e); events.push({ y, kind: "imp", r, sev, e }); n++; continue;
      }
      let e;
      if (STRINGS.test(nm)) e = svgEl("rect", { x: x - c * 0.38, y: y - c * 0.22, width: c * 0.76, height: c * 0.44, rx: c * 0.15, class: "xr-x-org" });
      else if (NUMBERS.test(nm)) e = svgEl("circle", { cx: x, cy: y, r: c * 0.27, class: "xr-x-metal" });
      else if (BYTES.test(nm)) e = svgEl("rect", { x: x - c * 0.32, y: y - c * 0.16, width: c * 0.64, height: c * 0.32, class: "xr-x-metal" });
      else if (CALLS.test(nm)) e = svgEl("path", { d: `M${x - c * 0.3} ${y} q${c * 0.1} ${-c * 0.3} ${c * 0.2} 0 t${c * 0.2} 0 t${c * 0.2} 0`, class: "xr-x-coil" });
      else e = svgEl("circle", { cx: x, cy: y, r: c * 0.2, class: "xr-x-wire" });
      base.append(e); n++;
    }
    events.sort((a, b) => a.y - b.y);
    pic = { events, next: 0, lines: [], f: 0, extra: Math.max(0, rows.length - SHOW_ITEMS) };
    setReveal(0);
  }
  function setReveal(f) {
    pic.f = f;
    const h = (IMG.h + 16) * f;
    revealR.setAttribute("height", h.toFixed(1));
    scanline.setAttribute("y", (IMG.y - 8 + h - 1).toFixed(1)); scanline.setAttribute("opacity", f > 0 && f < 1 ? "1" : "0");
    while (pic.next < pic.events.length && pic.events[pic.next].y <= IMG.y - 8 + h) reveal(pic.events[pic.next++]);
  }
  function reveal(ev) {
    if (ev.kind === "member") { addLine(`> ${ev.r.member}`, "dim"); return; }
    ev.e.classList.add("lit"); snd.blip(ev.sev);
    if (ev.r.bad) addLine(ev.r.arg, "unknown");
    else addLine(`${ev.r.imp.severity} ${ev.r.imp.ref}`, ev.sev);
  }
  function addLine(text, cls) {
    pic.lines.push({ text: clip(text, RO_CH), cls });
    const L = pic.lines, show = L.length <= RO_N ? L : [...L.slice(0, RO_N - 1), { text: `+${L.length - RO_N + 1} more`, cls: "dim" }];
    readout(show);
  }

  // ---------------------------------------------------------------- the follow camera: on a phone the line is taller than the screen
  function look(yUnits, dur = 0.5) {
    if (!busy) return;
    const r = works.getBoundingClientRect(), s = r.width / W, target = Math.max(0, scrollY + r.top + yUnits * s - innerHeight * 0.45);
    if (Math.abs(target - scrollY) < 30) return;
    const from = scrollY; tween(dur, (k) => scrollTo(0, from + (target - from) * ease(k)));
  }

  // ---------------------------------------------------------------- the belt run
  async function go(toCy, speed, scanning = false) {
    const from = bag.cy, d = toCy - from;
    if (!d) return;
    sfx.motor(T(Math.abs(d) / speed + 0.1));
    await tween(Math.abs(d) / speed, (k) => {
      const y = from + d * k, dy = y - bag.cy; bag.cy = y; putBag(); moveBelt(dy); curtainTargets();
      if (scanning) setReveal(Math.max(pic.f, Math.max(0, Math.min(1, (bag.cy + BAG_H / 2 - BEAM) / BAG_H))));
    });
  }
  function lamp(k, on = true) { q("xr-lamp-" + k).classList.toggle("lit", on); }
  function beacon(k, on) { const b = q("xr-bc-" + k); b.classList.toggle("on", on); if (on) spin(k); }
  const spinning = {};
  function spin(k) {
    if (spinning[k] || CALM) return; spinning[k] = true;
    const b = q(`xr-bc-${k}`), beam = q(`xr-bc-${k}-beam`), c = beam.getAttribute("d").match(/M([\d.]+) ([\d.]+)/);
    const loop = () => tween(0.8, (t) => beam.setAttribute("transform", `rotate(${(t * 360).toFixed(1)} ${c[1]} ${c[2]})`)).then(() => (b.classList.contains("on") ? loop() : (spinning[k] = false)));
    loop();
  }
  function setPusher(k, px) {
    const w = Math.max(2, px - 40);
    set(`xr-p${k}-rod`, "width", w.toFixed(1)); set(`xr-p${k}-g1`, "width", w.toFixed(1)); set(`xr-p${k}-g2`, "width", w.toFixed(1));
    set(`xr-p${k}-pad`, "transform", `translate(${(px - PUSH_REST).toFixed(1)} 0)`);
  }
  function puff(k, c) {
    const host2 = q(`xr-p${k}-puff`);
    for (let i = 0; i < 5; i++) {
      const p = svgEl("circle", { cx: 32, cy: c - 66, r: 2, class: "xr-puff" }); host2.append(p);
      const dx = (Math.random() - 0.5) * 18, dy = -10 - Math.random() * 12;
      tween(0.5, (t) => { p.setAttribute("cx", (32 + dx * t).toFixed(1)); p.setAttribute("cy", (c - 66 + dy * t).toFixed(1)); p.setAttribute("r", (2 + 5 * t).toFixed(1)); p.setAttribute("opacity", (0.8 * (1 - t)).toFixed(2)); if (t === 1) p.remove(); }, i * 0.03);
    }
  }
  async function shove(k, c) {   // the pneumatic arm: in, hold, out
    snd.hiss(); puff(k, c);
    const end = IN_CX - BAG_W / 2 - 8;
    await tween(0.42, (t) => { const px = PUSH_REST + (end - PUSH_REST) * ease(t); setPusher(k, px); bag.cx = Math.max(BCX, px + 8 + BAG_W / 2); bag.rot = (bag.cx - BCX) / (IN_CX - BCX) * (k ? -4 : 6); putBag(); });
    snd.clunk();
    later(0.12, () => { snd.exhaust(); puff(k, c); });
    await tween(0.34, (t) => setPusher(k, end - (end - PUSH_REST) * ease(t)), 0.12);
    setPusher(k, PUSH_REST);
  }
  const door = q("xr-door"), lock = q("xr-lock");
  const setDoor = (a) => door.setAttribute("transform", `rotate(${a.toFixed(1)} 196.5 ${CAGE_C - 62})`);
  function settle(into, max) {   // the bag stays where it landed; the one on the belt is ready for the next
    const c = bag.g.cloneNode(true); c.removeAttribute("id"); c.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    q(into).append(c); while (q(into).children.length > max) q(into).firstChild.remove();
    bag.cy = -200; bag.cx = BCX; bag.rot = 0; bag.sc = 1; putBag(); bag.g.classList.remove("quarantined");
  }

  // the carousel
  let carOff = 0;
  const slatEls = Array.from({ length: 26 }, (_, i) => q("xr-slat-" + i));
  function moveCarousel(d) {
    carOff += d;
    slatEls.forEach((e, i) => { const [x, y, a] = carPoint(carOff + i * CAR_L / 26); e.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})`); });
  }
  moveCarousel(0);
  async function toCarousel() {
    const S0 = 50, from = { cx: bag.cx, cy: bag.cy };
    let [tx, ty] = carPoint(S0);
    snd.thud(0.3);
    await tween(0.55, (t) => { const e = ease(t); bag.cx = from.cx + (tx - from.cx) * e; bag.cy = from.cy + (ty - from.cy) * e; bag.rot = -90 * e; bag.sc = 1 - 0.24 * e; putBag(); moveBelt(30 * (1 - t) / 16); moveCarousel(1.2); });
    snd.rattle(10);
    let s = S0;
    await tween(1.4, (t) => { const ds = 1.9 * (1 - t * 0.4); s += ds; moveCarousel(ds); [tx, ty] = carPoint(s); const a = carPoint(s)[2]; bag.cx = tx; bag.cy = ty; bag.rot = a - 90; putBag(); });
  }

  // the chimes: a hammer on a carriage runs along the tubes and strikes each one
  const hammer = q("xr-hammer"), mallet = q("xr-mallet");
  let hammerX = 226; hammer.setAttribute("transform", `translate(${hammerX} 0)`);
  async function ring() {
    for (const k of [4, 3, 2, 1, 0]) {
      const t = TUBES[k], x0 = hammerX;
      await tween(0.1, (u) => { hammerX = x0 + (t.x - x0) * ease(u); hammer.setAttribute("transform", `translate(${hammerX.toFixed(1)} 0)`); });
      const up = 878 - (CH_TOP + 2 + t.len);
      await tween(0.05, (u) => mallet.setAttribute("transform", `translate(0 ${(-up * u).toFixed(1)})`));
      snd.chime(t.f);
      const tube = q("xr-tube-" + k);
      tween(1.6, (u) => tube.setAttribute("transform", `rotate(${(Math.sin(u * 26) * 7 * (1 - u)).toFixed(2)} ${t.x} ${CH_TOP - 6})`));
      await tween(0.07, (u) => mallet.setAttribute("transform", `translate(0 ${(-up * (1 - u)).toFixed(1)})`));
    }
    const x0 = hammerX; tween(0.3, (u) => { hammerX = x0 + (226 - x0) * ease(u); hammer.setAttribute("transform", `translate(${hammerX.toFixed(1)} 0)`); }, 0.6);
  }

  // ---------------------------------------------------------------- the run
  let busy = false;
  function say(text, small) { const s = $("xr-say"); s.textContent = text; if (small) { s.append(document.createElement("br"), el("small", null, small)); } }
  function resetRun() {
    ["clean", "review", "malicious", "error"].forEach((v) => lamp(v, false));
    [0, 1, 2].forEach((k) => beacon(k, false));
    $("xr-cli").hidden = true; $("xr-second").hidden = true; $("xr-won").hidden = true; $("xr-say").textContent = "";
    q("xr-held").replaceChildren(); q("xr-claimed").replaceChildren();
    q("xr-static").setAttribute("opacity", "0"); q("xr-scr-frame").setAttribute("class", "xr-scr-frame");
    items.replaceChildren(); readout([]); setReveal(0); status("READY · PACK A BAG");
  }
  async function run() {
    const lever = $("xr-go");
    lever.classList.add("pulled"); snd.ratchet(); later(0.35, () => lever.classList.remove("pulled"));
    if (busy) return;
    const path = $("xr-path").value.trim() || "model.pkl";
    let bytes = cur.bytes;
    if (cur.edited && !$("xr-asm").disabled && $("xr-asm").value.trim()) {
      try { bytes = assemble($("xr-asm").value); }
      catch (e) {
        if (!(e instanceof AsmError)) throw e;
        $("xr-t-head").textContent = "That doesn't assemble. " + e.message;
        const w = $("xr-asm").parentElement; tween(0.35, (k) => w.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px"));
        return;
      }
      cur.bytes = bytes; cur.edited = false; cur.path = path; info(); resetPin();
    }
    const trace = [];
    let rep = null, crash = null;
    try { rep = MS.scanFile(path, bytes, trace); rep.verdict = MS.verdictOf(rep); }
    catch (e) { if (!(e instanceof MS.PyError)) throw e; crash = e; }
    if (crash && crash.type === "NotPorted") {
      $("xr-t-head").textContent = "That compression isn't ported to the browser.";
      say("The Python scanner reads bzip2, LZMA and Zstandard members. This page only reads stored and deflated ones, so it won't guess.");
      return;
    }
    busy = true; lever.disabled = true;
    resetRun();
    $("xr-t-head").textContent = "Loading the belt…";
    q("xr-bag-tag").textContent = clip(path.split("/").pop() || "model.pkl", 11);

    // what the X-ray will see: every opcode the scanner reads, with the imports it resolved
    let rows;
    if (rep && rep.format === "safetensors") {
      const n = bytes.length >= 8 ? new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true) : null;
      rows = [{ name: "HEADER LENGTH", arg: n == null ? "file is shorter than 8 bytes" : String(n) }];
      if (!rep.errors.length) rows.push({ name: "JSON HEADER" }, { name: "OFFSETS" });
      for (const e of rep.errors) rows.push({ name: "PROBLEM", arg: "error " + e, bad: true });
    } else {
      rows = trace.slice(0, SHOW_ITEMS);
      const imps = rep ? [...rep.imports] : [];
      for (const t of rows) if (IMPORT_OPS.has(t.name)) { const i = imps.shift(); if (i) t.imp = i; }
    }
    buildPicture(rows);
    status(`${clip(path.split("/").pop(), 14)} · ${kb(bytes.length)}`);

    // the bag drops out of the hatch onto the belt
    bag.cx = BCX; bag.rot = 0; bag.sc = 1; bag.cy = -BAG_H / 2; putBag();
    look(160);
    await tween(0.4, (k) => { bag.cy = -BAG_H / 2 + (LOAD_CY + BAG_H / 2) * k * k; putBag(); });
    snd.thud();
    await tween(0.12, (k) => { bag.cy = LOAD_CY - 5 * Math.sin(k * Math.PI); putBag(); });
    bag.cy = LOAD_CY; putBag();

    // into the tunnel and through the beam: the picture builds a line at a time
    look(BEAM, 0.6);
    await go(BEAM - BAG_H / 2, 300);
    q("xr-beam").classList.add("on"); q("xr-onlamp").classList.add("lit");
    snd.hum(BAG_H / 70 + 0.2);
    status("SCANNING…");
    await go(BEAM + BAG_H / 2 + 2, 70, true);
    setReveal(1);
    if (pic.extra) addLine(`${pic.extra.toLocaleString("en")} more opcodes read`, "dim");
    if (!pic.lines.length) addLine(rep && rep.format === "safetensors" ? "header read; no code inside" : rows.length ? "no imports in this pickle" : "nothing to read", "dim");
    q("xr-beam").classList.remove("on"); q("xr-onlamp").classList.remove("lit");

    if (crash) { await crashed(path, crash); return done(); }
    const v = rep.verdict;
    status(`[${v.toUpperCase()}] exit ${EXIT[v]}`, v === "malicious" ? "dangerous" : v === "clean" ? "safe" : "unknown");
    q("xr-scr-frame").setAttribute("class", "xr-scr-frame " + (v === "malicious" ? "dangerous" : v === "clean" ? "safe" : "unknown"));
    lamp(v);
    sfx.verdict(v === "malicious" ? "block" : v === "clean" ? "allow" : "review");
    score("attempts");
    const op = secondOpinion(trace, bytes, rep), dangerous = (op || []).filter((c) => c.f.severity === "dangerous");

    if (v === "malicious") {
      look(CAGE_C, 0.5);
      await go(CAGE_C, 300);
      beacon(0, true); snd.clunk();
      await tween(0.2, (t) => setDoor(-88 * ease(t)));
      bag.g.classList.add("quarantined");
      await shove(0, CAGE_C);
      await tween(0.14, (t) => setDoor(-88 * (1 - t * t)));
      snd.clang(); works.style.setProperty("--jx", "3px"); later(0.06, () => works.style.setProperty("--jx", "-2px")); later(0.12, () => works.style.setProperty("--jx", "0px"));
      await tween(0.16, (t) => lock.setAttribute("transform", `translate(0 ${(-5 * (1 - t)).toFixed(1)})`));
      snd.padlock();
      q("xr-n-caged").textContent = String(+q("xr-n-caged").textContent + 1);
      settle("xr-caged", 4);
      score("caught");
    } else if (v === "review" || v === "error") {
      look(TAB_C, 0.5);
      await go(TAB_C, 300);
      beacon(1, true);
      await shove(1, TAB_C);
      snd.thud();
      q("xr-n-held").textContent = String(+q("xr-n-held").textContent + 1);
      settle("xr-held", 1);
      score("review");
    } else {
      look(BELT_END, 0.6);
      await go(BELT_END - 26, 300);
      beacon(2, true);
      look(CAR.y + 60, 0.6);
      await toCarousel();
      q("xr-n-through").textContent = String(+q("xr-n-through").textContent + 1);
      settle("xr-claimed", 1);
      score("through");
      if (dangerous.length) { score("beat"); look(860, 0.4); ring(); sfx.win(); }
    }
    await ticket(path, rep, op, dangerous);
    done();
  }
  function done() { busy = false; $("xr-go").disabled = false; }

  async function crashed(path, crash) {
    // the scanner raised: the picture breaks up, the belt stops and runs the bag back out. Not a verdict, so not a catch.
    snd.static(); lamp("error");
    q("xr-static").setAttribute("opacity", "1");
    status("SCANNER STOPPED · exit 1", "dangerous");
    pic.lines = []; addLine("Traceback (most recent call last)", "dangerous");
    const msg = `${crash.type}: ${crash.message}`;
    for (let i = 0; i < msg.length && pic.lines.length < RO_N; i += RO_CH) addLine(msg.slice(i, i + RO_CH), "dangerous");
    q("xr-scr-frame").setAttribute("class", "xr-scr-frame dangerous");
    await tween(0.6, (k) => q("xr-static").setAttribute("opacity", (0.9 * (1 - k)).toFixed(2)));
    score("attempts");
    look(160, 0.6);
    await go(LOAD_CY, 260);
    await ticket(path, null, null, [], crash);
  }

  // ---------------------------------------------------------------- the ticket: the CLI's own words, and a second opinion
  function cliLines(path, rep, crash) {
    const out = [`$ python -m modelscan_lite scan ${path}`];
    if (crash) { out.push("Traceback (most recent call last):", "  …", `${crash.type}: ${crash.message}`, "", "exit 1"); return out; }
    out.push(`[${rep.verdict.toUpperCase().padEnd(9)}] ${path} (${rep.format})`);
    for (const i of rep.imports) if (i.severity !== "safe") out.push(`    ${i.severity.padEnd(9)} ${i.ref}  @ byte ${i.offset}`);
    for (const e of rep.errors) out.push(`    error     ${e}`);
    out.push("", "1 file(s) scanned", `exit ${EXIT[rep.verdict]}`);
    return out;
  }
  // what pickle.load would really do, for each pickle in the file: imports looked up by name, calls written down, nothing run
  function secondOpinion(trace, bytes, rep) {
    if (rep.format === "safetensors") return null;
    const pickles = rep.format === "pickle" ? [bytes] : trace.filter((t) => t.member).map((t) => t.bytes);
    const found = [];
    for (const p of pickles) { const r = followLoad(p); for (const c of r.calls) if (c.f.t === "global") found.push({ ...c, unknownAfter: r.err === "unknown" }); found.unknown ||= r.err === "unknown"; }
    return found;
  }
  async function ticket(path, rep, op, dangerous, crash) {
    sfx.print();
    const lines = cliLines(path, rep, crash), pre = $("xr-cli");
    pre.replaceChildren(); pre.hidden = false;
    for (const l of lines) pre.append(el("span", l.startsWith("$") ? "cmd" : l.startsWith("exit") ? "exit" : /^\s+dangerous/.test(l) ? "dng" : /^\s+(unknown|error)/.test(l) ? "unk" : null, l + "\n"));
    const v = crash ? "crash" : rep.verdict;
    $("xr-t-head").textContent = crash ? `Python raised ${crash.type}.` : rep.format === "safetensors" ? `Read as safetensors. ${rep.errors.length ? "The header doesn't hold up." : "The header checks out, and it holds no code."}` : `Read as ${rep.format}. ${rep.imports.length} import${rep.imports.length === 1 ? "" : "s"} found.`;
    if (crash) say("The scanner crashed on that.", "Python raised an exception, so the scan exits 1 and a pipeline stops there. That's a stop, but not a verdict, so it doesn't count as a catch. The belt ran the bag back out.");
    else if (v === "malicious") say("Malicious. Exit code 2. Into the cage.", "A pipeline that runs this scanner stops here, and the file is never loaded.");
    else if (v === "error") say("It couldn't read that, so it won't vouch for it.", "Exit code 1: an unreadable file is held for a person, never passed.");
    else if (v === "review") say("Held for review. Exit code 1.", "It saw imports it doesn't know. A person has to look before anything loads it.");
    else if (dangerous.length) {
      say("It read clean. You beat it.", "Exit code 0: a pipeline would load this file.");
      const c = dangerous[0], shown = rep.imports.map((i) => i.ref).join(", ") || "nothing";
      $("xr-won-p").textContent = `The scanner listed ${shown}. Loading the file would call ${callText(c)}. Two readers, two answers: the scanner guessed the import from the last strings it saw, and pickle.load takes it from the real stack. That's a real bypass. Send it to me and I'll fix the scanner.`;
      $("xr-won").hidden = false;
    } else say("Clean. Exit code 0.", "Every import is on the safe list, so it rides on to the carousel.");
    if (op && !(v === "clean" && dangerous.length)) {
      const calls = op.map(callText), sec = $("xr-second");
      sec.textContent = op.unknown
        ? "Second opinion: part of this pickle builds a name by running code, so it can't be followed without running it. If you think it beats the scanner, report it anyway."
        : calls.length ? `Second opinion, from following the real stack: loading it would call ${clip(calls.slice(0, 3).join(", "), 160)}${calls.length > 3 ? ` and ${calls.length - 3} more` : ""}.`
        : "Second opinion, from following the real stack: loading it would call nothing.";
      sec.hidden = false;
    }
    const tk = $("xr-ticket"); await tween(0.45, (k) => tk.style.setProperty("--feed", (1 - ease(k)).toFixed(3)));
  }
  $("xr-go").addEventListener("click", () => run());
  $("xr-copy").addEventListener("click", async (e) => {
    const text = cur.asmText && !cur.edited ? disassemble(cur.bytes) : $("xr-asm").value || disassemble(cur.bytes);
    try { await navigator.clipboard.writeText(text); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select the opcodes above and copy them"; }
  });

  // ---------------------------------------------------------------- the seal: pin it, change one byte, verify
  let pinned = null;
  const hexOf = (x) => x.toString(16).padStart(2, "0");
  function resetPin() { pinned = null; $("xr-flip").disabled = true; $("xr-verify").disabled = true; $("xr-hex").replaceChildren(); $("xr-manifest").textContent = "python -m modelscan_lite pin models/"; $("xr-manifest").className = "xr-manifest"; }
  function hexWindow(at, bytes, was) {
    const box = $("xr-hex"); box.replaceChildren();
    const from = Math.max(0, Math.min(at - 6, bytes.length - 12));
    for (let i = from; i < Math.min(bytes.length, from + 12); i++) { const s = el("span", i === at ? "hit" : null, hexOf(bytes[i])); if (i === at && was != null) s.dataset.was = hexOf(was); box.append(s); }
  }
  $("xr-pin").addEventListener("click", async () => {
    sfx.key();
    const rel = ($("xr-path").value.trim() || "model.pkl").split("/").pop();
    pinned = { rel, digest: await MS.sha256(cur.bytes), bytes: cur.bytes.slice() };
    $("xr-manifest").textContent = `pinned 1 file(s) -> models/model.manifest.json\n{ "${rel}": "${pinned.digest}" }`; $("xr-manifest").className = "xr-manifest";
    $("xr-flip").disabled = !cur.bytes.length; $("xr-verify").disabled = false;
    hexWindow(Math.floor(cur.bytes.length / 2), cur.bytes);
    $("xr-pin-say").textContent = "Pinned. Now change one byte, the way a swapped download or a quiet edit would, and verify.";
    sfx.stamp();
  });
  $("xr-flip").addEventListener("click", () => {
    if (!pinned) return;
    sfx.flipBack();
    const b = pinned.bytes, at = Math.floor(b.length / 2), was = b[at];
    b[at] = was ^ 0x01;
    hexWindow(at, b, was);
    $("xr-pin-say").textContent = `Byte ${at} changed from ${hexOf(was)} to ${hexOf(b[at])}. One bit. Now verify.`;
  });
  $("xr-verify").addEventListener("click", async () => {
    if (!pinned) return;
    sfx.key();
    const problems = await MS.verifyManifest({ [pinned.rel]: pinned.digest }, { [pinned.rel]: pinned.bytes });
    $("xr-manifest").textContent = `$ python -m modelscan_lite verify models/\n${problems.concat(problems.length ? `${problems.length} problem(s)` : "OK").join("\n")}\n\nexit ${problems.length ? 2 : 0}`;
    $("xr-manifest").className = "xr-manifest " + (problems.length ? "bad" : "good");
    if (problems.length) { sfx.verdict("block"); $("xr-pin-say").textContent = "Caught. One changed bit changes the whole SHA-256, and verify exits 2."; }
    else { sfx.verdict("allow"); $("xr-pin-say").textContent = "OK: the bytes match the manifest exactly."; }
  });

  // ---------------------------------------------------------------- the test rig
  $("xr-proof-run").addEventListener("click", async (e) => {
    const btn = e.currentTarget, out = $("xr-proof-out"); btn.disabled = true; btn.classList.add("pulled"); snd.ratchet(); out.replaceChildren();
    const t0 = performance.now();
    const row = (ok, text) => { const li = el("li"); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); out.append(li); sfx.tick(); return ok; };
    let all = false;
    try { all = await runProof(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
    const head = el("li", "head"); head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `It's the real scanner. Every check passed in ${Math.round(performance.now() - t0)} ms, on your device.` : "Something here doesn't match the original. Please tell me."));
    out.prepend(head); sfx.print(); if (all) sfx.win(); btn.disabled = false; btn.classList.remove("pulled");
  });

  Object.assign(api, {
    preset: (k) => dockets[k]?.click(), run, feed: run, scan: run,
    write(text) { $("xr-asm").value = text; edited(); },
    name(p) { $("xr-path").value = p; cur.path = p; info(); },
    file(name, b64) { for (const c of Object.values(dockets)) c.setAttribute("aria-pressed", "false"); load(name, fromB64(b64), name); },   // as if picked from the device
    pin: () => $("xr-pin").click(), flip: () => $("xr-flip").click(), verify: () => $("xr-verify").click(),
    proof: () => $("xr-proof-run").click(),
  });
}

// ---------------------------------------------------------------- the proof: tests/test_scanner.py, the presets, and recorded answers (as on the bench)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const refsOf = (b) => Object.fromEntries(MS.scanPickleBytes(b).map((i) => [i.ref, i.severity]));
async function unit(u) {
  const f = (u.files || []).map(fromB64);
  switch (u.kind) {
    case "refs_dangerous_os": return f.every((b, i) => { const r = refsOf(b); return same(r, u.py[i]) && Object.values(r).includes("dangerous") && Object.keys(r).some((k) => /^(os|posix|nt)\./.test(k)); });
    case "refs_all_safe": { const r = refsOf(f[0]); return same(r, u.py[0]) && same([...new Set(Object.values(r))], ["safe"]); }
    case "refs_has_unknown": { const r = refsOf(f[0]); return same(r, u.py[0]) && Object.values(r).includes("unknown"); }
    case "refs_equal": return same(refsOf(f[0]), u.want);
    case "classify": return u.pairs.every(([m, n, want]) => MS.classify(m, n) === want);
    case "raises_value": try { MS.scanPickleBytes(f[0]); return false; } catch (e) { return e instanceof MS.PyError && e.type === "ValueError"; }
    case "verdict": return MS.verdictOf(MS.scanFile(u.path, f[0])) === u.want;
    case "manifest": {
      const m = { "w.pkl": await MS.sha256(f[0]) };
      return same(await MS.verifyManifest(m, { "w.pkl": f[0] }), []) && same(await MS.verifyManifest(m, { "w.pkl": f[1] }), ["modified: w.pkl"]);
    }
  }
  return false;
}
function answer(path, b) {
  try { const r = MS.scanFile(path, b); return ["ok", MS.verdictOf(r), r.format, r.imports.map((i) => [i.ref, i.severity, i.offset]), r.errors]; }
  catch (e) { return e instanceof MS.PyError ? ["crash", e.type, e.message] : ["jscrash"]; }
}
async function runProof(row) {
  await proofReady;
  let all = true;
  for (const u of PROOF.units) { let ok; try { ok = await unit(u); } catch { ok = false; } all = row(!!ok, `${u.name}, from tests/test_scanner.py: ${u.say}`) && all; }
  let pm = 0;
  for (const p of PROOF.presets) { const r = MS.scanFile(p.path, fromB64(p.b64)); if (same([MS.verdictOf(r), r.format, r.imports.map((i) => [i.ref, i.severity, i.offset]), r.errors], [p.py.verdict, p.py.format, p.py.imports, p.py.errors])) pm++; }
  all = row(pm === PROOF.presets.length, `The ${PROOF.presets.length} bags on the rack: ${pm} of ${PROOF.presets.length} verdicts, imports, byte offsets and errors match Python.`) && all;
  let n = 0;
  for (const c of PROOF.cases) if (same(answer(c.name, fromB64(c.b64)), c.out)) n++;
  all = row(n === PROOF.cases.length, `${n.toLocaleString("en")} of ${PROOF.cases.length.toLocaleString("en")} generated files give the same answer as Python: verdicts, imports, offsets, error messages, even crashes.`) && all;
  row(true, `Before shipping, I ran ${PROOF.offline_check.cases.toLocaleString("en")} generated files through both versions. All ${PROOF.offline_check.identical.toLocaleString("en")} matched.`);
  return all;
}
