// Machine 5 on the floor: the detection lab, built as a watchtower over a night yard.
// Your log events are cards that walk through the yard in timestamp order. Nine searchlights hang under the tower, one
// per rule. When a rule matches, its light swings over and locks on the card, the siren winds up, and the card shows why
// (rule.why(): which field, modifier and value matched). A threshold rule counts on the tally board in the cab. A card no
// light caught walks out the far gate; one the second reader (second.js) judges a real attack goes over the far wall, and
// the tower bell rings. The engine is detlab.js, the line-for-line port; the judge is second.js; nothing here decides alone.
import { loadRules, loadEvents, run, hunt, ts, pyStr, pyRepr } from "../detection/detlab.js";
import { second, unnamed } from "../detection/second.js";
import { proof } from "../detection/proof.mjs";
import { $, el, ease, clip, tween, later, springs, sfx, claim, CALM, burst, tone } from "../core.js";

export const id = "detection";
let DATA = null, RULES = null;
const dataReady = fetch(new URL("../detection/proof.json", import.meta.url)).then((r) => r.json()).then((j) => { DATA = j; RULES = loadRules(j.rules); });
export const ready = () => dataReady;
export const api = {};

// ---------------------------------------------------------------- the machine's own sounds
const snd = {
  crunch: () => burst(1300 + Math.random() * 500, 0.045, 0.09, 0.6),                 // a footstep on gravel
  servo: () => { tone(170, 430, 0.26, 0.045, "sawtooth"); burst(2200, 0.22, 0.05, 3); },   // a searchlight slewing
  clunk: () => { tone(72, 48, 0.22, 0.5); burst(480, 0.07, 0.6, 1); burst(4200, 0.02, 0.28, 6, 0.012); },   // it locks
  siren: () => { tone(240, 900, 0.85, 0.07, "sawtooth"); tone(244, 910, 0.85, 0.05, "square"); tone(900, 420, 0.7, 0.06, "sawtooth", 0.85); },
  fizz: () => { for (let i = 0; i < 5; i++) { tone(100, 0, 0.06, 0.05, "square", i * 0.09); burst(6500, 0.025, 0.1, 3, i * 0.09 + 0.02); } },
  peg: () => { burst(3100, 0.015, 0.3, 8); tone(1700, 0, 0.03, 0.05, "square"); },
  creak: () => { tone(310, 170, 0.4, 0.05, "triangle"); burst(800, 0.3, 0.1, 2); },
  latch: () => { burst(2000, 0.03, 0.35, 5); tone(600, 0, 0.05, 0.06, "square"); },
  scrabble: () => { for (let i = 0; i < 6; i++) burst(900 + (i % 3) * 400, 0.035, 0.22, 2, i * 0.075); },
  thump: () => { tone(90, 45, 0.18, 0.4); burst(300, 0.1, 0.4, 0.8); },
  powerdown: () => { tone(260, 38, 0.9, 0.12, "sawtooth"); burst(5000, 0.05, 0.3, 2); },
  winch: () => { for (let i = 0; i < 8; i++) burst(2400 + (i % 2) * 300, 0.014, 0.2, 6, i * 0.06); },
  // a big tower bell: strike tone at G3 with the inharmonic partials of a cast bell (hum, prime, tierce, quint, nominal)
  bell: (when = 0) => {
    [[0.5, 0.16, 4.5], [1, 0.22, 3.6], [1.19, 0.12, 2.6], [1.5, 0.07, 2], [2, 0.12, 1.7], [2.66, 0.05, 1.1], [3.01, 0.04, 0.8]].forEach(([m, g, d]) => tone(196 * m, 0, d, g, "sine", when));
    burst(2600, 0.04, 0.3, 3, when);
  },
};

// ---------------------------------------------------------------- geometry, in drawing units (the drawing is 400 wide)
const W = 400, H = 1100, LAMP_Y = 356, LX = (k) => 40 + 40 * k, PIV = [200, 52];
const PATH = [[-70, 516], [318, 516], [318, 676], [82, 676], [82, 836], [200, 836]];
const SEGS = []; { let s = 0; for (let i = 1; i < PATH.length; i++) { const [x0, y0] = PATH[i - 1], [x1, y1] = PATH[i], len = Math.hypot(x1 - x0, y1 - y0); SEGS.push({ x0, y0, x1, y1, s0: s, len }); s += len; } }
const S_END = SEGS.at(-1).s0 + SEGS.at(-1).len, LOCK = 270, LOCK_Y = 516;
const CW = 124, CHT = 56, SP = 190, CHARS = 20, MAX_EVENTS = 120;
const at = (s) => { for (const g of SEGS) if (s <= g.s0 + g.len) { const k = (s - g.s0) / g.len; return [g.x0 + (g.x1 - g.x0) * k, g.y0 + (g.y1 - g.y0) * k]; } return PATH.at(-1); };
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const rivets = (x1, x2, y, n) => Array.from({ length: n }, (_, i) => `<circle class="tw-rivet" cx="${(x1 + (x2 - x1) * i / (n - 1)).toFixed(1)}" cy="${y}" r="2.2"/>`).join("");
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// a lattice leg: two rails and a zigzag between them
function leg(xa0, xb0, xa1, xb1, y0, y1) {
  const n = 7, pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n, y = y0 + (y1 - y0) * k, xa = xa0 + (xa1 - xa0) * k, xb = xb0 + (xb1 - xb0) * k; pts.push(`${(i % 2 ? xb : xa).toFixed(1)} ${y.toFixed(1)}`); }
  return `<path class="tw-rail" d="M${xa0} ${y0} L${xa1} ${y1} M${xb0} ${y0} L${xb1} ${y1}"/><path class="tw-zig" d="M${pts.join(" L")}"/>`;
}

function drawing() {
  const stars = Array.from({ length: 52 }, () => `<circle class="tw-star" cx="${(rnd() * 400).toFixed(1)}" cy="${(rnd() * 450).toFixed(1)}" r="${(0.5 + rnd() * 1.1).toFixed(2)}"/>`).join("");
  const plates = Array.from({ length: 9 }, (_, k) => {
    const x = LX(k), y = k % 2 ? 228 : 184;
    return `<g class="tw-lampg" id="tw-lamp-${k}" data-k="${k}" role="button" tabindex="0">
      <rect class="tw-hit" x="${x - 39}" y="${y - 4}" width="78" height="48"/>
      <line class="tw-conduit" x1="${x}" y1="${y + 40}" x2="${x}" y2="332"/>
      <rect class="tw-plate" x="${x - 35}" y="${y}" width="70" height="40" rx="3"/>
      <text class="tw-p-id" id="tw-pid-${k}" x="${x - 2}" y="${y + 13}"></text>
      <text class="tw-p-t" id="tw-pt1-${k}" x="${x}" y="${y + 25}"></text><text class="tw-p-t" id="tw-pt2-${k}" x="${x}" y="${y + 36}"></text>
      <circle class="tw-ind" id="tw-ind-${k}" cx="${x + 28}" cy="${y + 7}" r="3.4"/></g>`;
  }).join("");
  const lamps = Array.from({ length: 9 }, (_, k) => {
    const x = LX(k);
    return `<g class="tw-lampw"><path class="tw-yoke" d="M${x - 3} 345 V${LAMP_Y - 2} H${x - 13} V${LAMP_Y + 3} M${x + 3} 345 V${LAMP_Y - 2} H${x + 13} V${LAMP_Y + 3}"/>
      <g id="tw-drum-${k}"><rect class="tw-drumb" x="${x - 11}" y="${LAMP_Y - 9}" width="22" height="28" rx="5"/>
        <path class="tw-fin" d="M${x - 11} ${LAMP_Y - 4} h22 M${x - 11} ${LAMP_Y} h22 M${x - 11} ${LAMP_Y + 4} h22"/>
        <rect class="tw-bezel" x="${x - 12}" y="${LAMP_Y + 14}" width="24" height="6" rx="2"/>
        <ellipse class="tw-lens" id="tw-lens-${k}" cx="${x}" cy="${LAMP_Y + 20}" rx="10" ry="3.2"/></g>
      <circle class="tw-pivot" cx="${x}" cy="${LAMP_Y}" r="3"/></g>`;
  }).join("");
  const bars = (x0, n) => Array.from({ length: n }, (_, i) => `<rect class="tw-bar" x="${x0 + 3 + i * 7}" y="970" width="2.4" height="24"/>`).join("");
  return `
<svg class="tw-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="tw-title">
  <title id="tw-title">The detection lab, drawn as a watchtower over a night yard. Your log events walk through the yard as cards; nine searchlights under the tower, one per rule, lock onto the ones a rule matches.</title>
  <defs>
    <linearGradient id="tw-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#08101E"/><stop offset=".6" stop-color="#14233A"/><stop offset="1" stop-color="#1E3140"/></linearGradient>
    <linearGradient id="tw-ground" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#26302A"/><stop offset="1" stop-color="#1A221D"/></linearGradient>
    <linearGradient id="tw-field" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#151B17"/><stop offset="1" stop-color="#0D110E"/></linearGradient>
    <linearGradient id="tw-steel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E4E9EC"/><stop offset=".45" stop-color="#9AA5AD"/><stop offset=".55" stop-color="#7E8A93"/><stop offset="1" stop-color="#C5CDD2"/></linearGradient>
    <linearGradient id="tw-drumg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#4A535A"/><stop offset=".35" stop-color="#B7C1C8"/><stop offset=".6" stop-color="#7E8A93"/><stop offset="1" stop-color="#3A4148"/></linearGradient>
    <linearGradient id="tw-enamel" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#FFD84A"/><stop offset=".6" stop-color="#F4B400"/><stop offset="1" stop-color="#D49200"/></linearGradient>
    <linearGradient id="tw-cab" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1D2A26"/><stop offset="1" stop-color="#121A17"/></linearGradient>
    <linearGradient id="tw-wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8A5E32"/><stop offset="1" stop-color="#5E3D1E"/></linearGradient>
    <linearGradient id="tw-beam" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFF8DC" stop-opacity=".3"/><stop offset="1" stop-color="#FFF8DC" stop-opacity=".03"/></linearGradient>
    <linearGradient id="tw-beam-lock" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFE27A" stop-opacity=".85"/><stop offset="1" stop-color="#FFC93D" stop-opacity=".3"/></linearGradient>
    <radialGradient id="tw-pool" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF6D0" stop-opacity=".3"/><stop offset="1" stop-color="#FFF6D0" stop-opacity="0"/></radialGradient>
    <radialGradient id="tw-pool-lock" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE27A" stop-opacity=".75"/><stop offset="1" stop-color="#FFC93D" stop-opacity="0"/></radialGradient>
    <radialGradient id="tw-bellg" cx="35%" cy="30%" r="85%"><stop offset="0" stop-color="#F5D48A"/><stop offset=".45" stop-color="#B8822F"/><stop offset="1" stop-color="#5E3A0C"/></radialGradient>
    <radialGradient id="tw-moon" cx="40%" cy="40%" r="60%"><stop offset="0" stop-color="#FFFBEA"/><stop offset="1" stop-color="#D9D2B8"/></radialGradient>
    <radialGradient id="tw-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF4C8" stop-opacity=".35"/><stop offset="1" stop-color="#FFF4C8" stop-opacity="0"/></radialGradient>
    <pattern id="tw-hazard" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#F4B400"/><rect width="8" height="16" fill="#1C1B19"/></pattern>
    <pattern id="tw-gravel" width="23" height="19" patternUnits="userSpaceOnUse"><rect width="23" height="19" fill="#4E4A40"/><circle cx="3" cy="4" r="1.3" fill="#6E685B"/><circle cx="14" cy="2" r="1" fill="#7C7566"/><circle cx="9" cy="11" r="1.5" fill="#625C50"/><circle cx="19" cy="14" r="1.1" fill="#6E685B"/><circle cx="4" cy="16" r=".9" fill="#7C7566"/><circle cx="17" cy="8" r=".8" fill="#5A5548"/></pattern>
    <pattern id="tw-brick" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#6B3B2A"/><path d="M0 0.5 H24 M0 6.5 H24 M6 0 V6 M18 6 V12" stroke="#3E2016" stroke-width="1"/></pattern>
    <clipPath id="tw-draw-clip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
    <clipPath id="tw-yard-clip"><rect x="12" y="440" width="388" height="${H - 440}"/></clipPath>
  </defs>

  <rect x="0" y="0" width="${W}" height="470" fill="url(#tw-sky)"/>
  <g>${stars}</g>
  <circle cx="352" cy="58" r="44" fill="url(#tw-glow)"/><circle cx="352" cy="58" r="16" fill="url(#tw-moon)"/>
  <circle class="tw-crater" cx="347" cy="53" r="3"/><circle class="tw-crater" cx="357" cy="63" r="2.2"/><circle class="tw-crater" cx="355" cy="51" r="1.4"/>

  <!-- the belfry: an open frame, a wheel on the headstock, the bell, and the rope down to the winch on the cab roof -->
  <g class="tw-belfry">
    <path class="tw-roofb" d="M98 28 L200 4 L302 28 Z"/><rect class="tw-eave" x="94" y="26" width="212" height="6" rx="2"/>
    <rect class="tw-post" x="110" y="32" width="10" height="110"/><rect class="tw-post" x="280" y="32" width="10" height="110"/>
    <path class="tw-strut" d="M120 44 L146 32 M280 44 L254 32 M120 124 L146 140 M280 124 L254 140"/>
    <g id="tw-wheel" class="tw-wheel"><circle cx="200" cy="52" r="44" class="tw-rim"/>${Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<line class="tw-spoke" x1="200" y1="52" x2="${(200 + 42 * Math.cos(a)).toFixed(1)}" y2="${(52 + 42 * Math.sin(a)).toFixed(1)}"/>`; }).join("")}<circle cx="200" cy="52" r="7" class="tw-hub"/></g>
    <line class="tw-axle" x1="118" y1="52" x2="282" y2="52"/>
    <rect class="tw-bearing" x="114" y="45" width="14" height="14" rx="2"/><rect class="tw-bearing" x="272" y="45" width="14" height="14" rx="2"/>
    <line id="tw-rope" class="tw-rope" x1="244" y1="52" x2="244" y2="128"/>
    <rect id="tw-sally" class="tw-sally" x="240.5" y="86" width="7" height="18" rx="3"/>
    <g id="tw-bell">
      <rect class="tw-headstock" x="170" y="44" width="60" height="14" rx="2"/>
      <g id="tw-clap"><line class="tw-clapper-rod" x1="200" y1="64" x2="200" y2="108"/><circle class="tw-clapper" cx="200" cy="110" r="6"/></g>
      <path class="tw-bellbody" d="M176 70 Q176 58 200 58 Q224 58 224 70 L228 96 Q231 110 240 116 L240 120 H160 V116 Q169 110 172 96 Z"/>
      <path class="tw-bellband" d="M162 114 H238 M174 74 H226"/>
    </g>
  </g>

  <!-- the tower legs, lattice steel, with a ladder up the middle -->
  <g class="tw-legs">
    ${leg(52, 76, 22, 44, 345, 470)}${leg(324, 348, 356, 378, 345, 470)}
    <path class="tw-rail" d="M66 404 H334 M64 412 H336"/><path class="tw-zig" d="M66 404 ${Array.from({ length: 22 }, (_, i) => `L${78 + i * 12} ${i % 2 ? 404 : 412}`).join(" ")}"/>
    <path class="tw-ladder" d="M192 345 V470 M208 345 V470 ${Array.from({ length: 12 }, (_, i) => `M192 ${354 + i * 10} H208`).join(" ")}"/>
    <rect class="tw-footing" x="14" y="464" width="40" height="10" rx="2"/><rect class="tw-footing" x="346" y="464" width="40" height="10" rx="2"/>
  </g>

  <!-- the cab: cut open, showing each light's nameplate and the tally board -->
  <g class="tw-cabw">
    <path class="tw-casing" d="M4 154 L22 138 H378 L396 154 Z"/>${rivets(30, 370, 146, 14)}
    <rect x="14" y="154" width="372" height="178" fill="url(#tw-cab)"/>
    <path class="tw-seam" d="M14 180 H386 M14 270 H386 M108 154 V332 M200 154 V182 M292 154 V332"/>
    <rect class="tw-casing" x="4" y="154" width="12" height="182"/><rect class="tw-casing" x="384" y="154" width="12" height="182"/>
    <path class="tw-cut" d="M16 160 l-4 12 l5 9 l-5 12 V332"/><path class="tw-cut" d="M384 160 l4 12 l-5 9 l5 12 V332"/>
    <rect class="tw-nameplate" x="140" y="156" width="120" height="24" rx="3"/>
    <text class="tw-np-name" x="200" y="168">Detection lab</text><text class="tw-np-model" x="200" y="177.5">detlab · b491845</text>
    ${plates}
    <g class="tw-board"><rect class="tw-board-frame" x="26" y="272" width="348" height="58" rx="3"/><rect class="tw-board-face" x="30" y="276" width="340" height="50" rx="2"/>
      <text class="tw-board-h" id="tw-board-h" x="38" y="288"></text><g id="tw-rows"></g></g>
    <rect class="tw-casing" x="4" y="332" width="392" height="8"/><rect x="4" y="340" width="392" height="5" fill="url(#tw-hazard)"/>
    <!-- on the roof: the siren, the bell winch, the beacon -->
    <g class="tw-siren"><rect class="tw-siren-post" x="48" y="128" width="8" height="12"/><circle class="tw-siren-body" cx="52" cy="118" r="14"/><circle class="tw-siren-face" cx="52" cy="118" r="10"/>
      <g id="tw-rotor">${[0, 90, 180, 270].map((a) => `<rect class="tw-slot" x="50.5" y="109" width="3" height="7" rx="1" transform="rotate(${a} 52 118)"/>`).join("")}</g><circle class="tw-hub" cx="52" cy="118" r="2.2"/></g>
    <g class="tw-winchw"><rect class="tw-siren-post" x="238" y="128" width="14" height="10" rx="2"/><g id="tw-winch"><circle class="tw-winch" cx="244" cy="128" r="7"/><path class="tw-spoke" d="M237 128 H251 M244 121 V135"/></g></g>
    <g class="tw-beaconw"><rect class="tw-siren-post" x="343" y="130" width="14" height="8" rx="2"/><path id="tw-beacon" class="tw-beacon" d="M342 131 Q342 116 350 116 Q358 116 358 131 Z"/></g>
  </g>

  <!-- the yard -->
  <rect x="12" y="466" width="376" height="504" fill="url(#tw-ground)"/>
  <g clip-path="url(#tw-draw-clip)"><path class="tw-pathbed" d="M-70 516 H318 V676 H82 V836 H200 V968"/><path class="tw-grit" d="M-70 516 H318 V676 H82 V836 H200 V968"/></g>
  <g class="tw-pen"><rect class="tw-pen-floor" x="18" y="892" width="132" height="66"/>
    <path class="tw-fence" d="M18 892 H150 M18 958 H150 M18 892 V958 M150 892 V958 M18 916 H150 M18 938 H150"/>
    ${Array.from({ length: 7 }, (_, i) => `<rect class="tw-fpost" x="${16 + i * 22}" y="888" width="4" height="74" rx="1"/>`).join("")}
    <text class="tw-yl" x="84" y="884">Caught <tspan class="tw-yn" id="tw-n-caught">0</tspan></text></g>
  <g id="tw-pen-cards"></g>

  <!-- walls: the entry gate in the near wall, the far wall with its gate, barbed wire on top -->
  <rect x="0" y="994" width="${W}" height="${H - 994}" fill="url(#tw-field)"/>
  ${Array.from({ length: 16 }, () => { const x = rnd() * 390 + 5, y = 1000 + rnd() * 92; return `<path class="tw-tuft" d="M${x.toFixed(1)} ${y.toFixed(1)} l-2 -6 M${x.toFixed(1)} ${y.toFixed(1)} l1 -7 M${x.toFixed(1)} ${y.toFixed(1)} l3 -5"/>`; }).join("")}
  <rect x="0" y="968" width="166" height="26" fill="url(#tw-brick)"/><rect x="234" y="968" width="166" height="26" fill="url(#tw-brick)"/>
  <rect class="tw-coping" x="0" y="964" width="168" height="5"/><rect class="tw-coping" x="232" y="964" width="168" height="5"/>
  <path class="tw-wire" d="M0 960 ${Array.from({ length: 28 }, () => "q3 -8 6 0").join(" ")} M232 960 ${Array.from({ length: 28 }, () => "q3 -8 6 0").join(" ")}"/>
  <rect class="tw-gpost" x="160" y="960" width="8" height="36"/><rect class="tw-gpost" x="232" y="960" width="8" height="36"/>
  <g id="tw-gate-l">${bars(166, 5)}<rect class="tw-gbar" x="166" y="972" width="34" height="3"/><rect class="tw-gbar" x="166" y="988" width="34" height="3"/></g>
  <g id="tw-gate-r">${bars(198, 5)}<rect class="tw-gbar" x="200" y="972" width="34" height="3"/><rect class="tw-gbar" x="200" y="988" width="34" height="3"/></g>
  <rect x="0" y="456" width="12" height="26" fill="url(#tw-brick)"/><rect x="0" y="550" width="12" height="${994 - 550}" fill="url(#tw-brick)"/>
  <rect x="388" y="456" width="12" height="${994 - 456}" fill="url(#tw-brick)"/>
  <g id="tw-gate-e">${Array.from({ length: 6 }, (_, i) => `<rect class="tw-bar" x="3" y="${484 + i * 11}" width="7" height="2.4"/>`).join("")}<rect class="tw-gbar" x="1" y="482" width="3" height="68"/><rect class="tw-gbar" x="8" y="482" width="3" height="68"/></g>
  <text class="tw-yl s" x="16" y="478">Logs in</text>
  <text class="tw-yl" x="200" y="1030">Let through <tspan class="tw-yn" id="tw-n-through">0</tspan></text>
  <text class="tw-yl" x="326" y="1094">Got away <tspan class="tw-yn red" id="tw-n-away">0</tspan></text>
  <text class="tw-yl s i" x="16" y="1012">Outside the wall</text>

  <g id="tw-beams"></g>
  <g class="tw-lamps">${lamps}</g>
  <g id="tw-cards" clip-path="url(#tw-yard-clip)"></g>
  <g id="tw-out-cards"></g>
  <g id="tw-plac" class="tw-plac" opacity="0"><path class="tw-plac-tip" d="M190 558 L200 548 L210 558 Z"/><rect class="tw-plac-b" x="18" y="556" width="364" height="86" rx="4"/><g id="tw-plac-t"></g></g>
</svg>`;
}

// ---------------------------------------------------------------- what an event card says
const baseName = (p) => p.slice(Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/")) + 1);
const REST = [["SourceImage", "src ", baseName], ["TargetImage", "to ", baseName], ["GrantedAccess", "access "], ["TargetUserName", "user "], ["IpAddress", "from "],
  ["LogonType", "logon type "], ["Status", "status "], ["Channel", "log "], ["eventName", ""], ["eventSource", ""], ["errorCode", "error "]];
const SHOWN = new Set(["UtcTime", "product", "EventID", "Image", "ParentImage", "CommandLine", ...REST.map((r) => r[0])]);
function face(e) {
  const S = (k) => (e.has(k) ? (typeof e.get(k) === "string" ? e.get(k) : pyRepr(e.get(k))) : null);
  const out = [], img = S("Image"), par = S("ParentImage"), cl = S("CommandLine");
  if (img !== null || par !== null) out.push(clip(par !== null && img !== null ? `${baseName(par)}>${baseName(img)}` : baseName(img ?? par), CHARS));
  if (cl !== null) { const c = [...cl]; out.push(c.slice(0, CHARS).join("")); if (c.length > CHARS) out.push(clip(c.slice(CHARS).join(""), CHARS)); }
  for (const [k, lab, fn] of REST) if (out.length < 3 && S(k) !== null) out.push(clip(lab + (fn ? fn(S(k)) : S(k)), CHARS));
  for (const k of e.keys()) if (out.length < 3 && !SHOWN.has(k)) out.push(clip(`${k}=${S(k)}`, CHARS));
  const u = S("UtcTime"), t = u && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(u) ? u.slice(11, 19) : clip(u ?? "no time", 9);
  const p = S("product"), pr = { "'windows'": "win", "'linux'": "linux", "'aws'": "aws" }[pyRepr(e.get("product") ?? null)] ?? clip(p ?? "?", 6);
  return { head: clip(`${t} ${pr} ${e.has("EventID") ? S("EventID") : ""}`.trim(), CHARS), lines: out.slice(0, 3), kind: ["win", "linux", "aws"].includes(pr) ? pr : "other" };
}

// why a rule did or didn't match, condition by condition, from Rule.why()
function whyRows(rule, e) {
  const w = rule.why(e), rows = [], pats = (blk, key) => [rule.spec.get(blk).get(key)].flat().map(pyStr);
  const verb = (m) => (m === "re" ? "match" : m === "equals" ? "equal" : m);
  for (const c of w.logsource) rows.push({ ok: c.ok, t: c.ok ? `${c.field} is ${c.want}` : `${c.field} is ${c.got ?? "missing"}, wants ${c.want}`,
    why: c.got === null ? `the event has no ${c.field}` : `its ${c.field} is ${c.got}, and the rule only reads ${c.want}` });
  for (const c of w.selection) rows.push({ ok: c.ok, t: !c.present ? `${c.field} is missing` : c.ok ? `${c.field} ${c.mod} ${pyStr(c.hit)}` : `${c.field} ${c.mod}: none of ${pats("selection", c.key).join("  ")}`,
    why: !c.present ? `the event has no ${c.field}` : `its ${c.field} doesn't ${verb(c.mod)} ${pats("selection", c.key).join(" or ")}` });
  if (w.filter.length) { const f = w.filter.map((c) => `${c.field} ${c.mod} ${pats("filter", c.key).join(" ")}`).join(", "); rows.push({ ok: !w.filtered, t: w.filtered ? `filtered out: ${f}` : `filter doesn't apply: ${f}`, why: `the rule's filter excused it (${f})` }); }
  return { w, rows };
}

export function mount(host, { score }) {
  host.innerHTML = `
<article class="machine-tw" id="tw" aria-labelledby="tw-h">
  <header class="plaque">
    <h2 id="tw-h">Detection lab</h2>
    <p class="claim" id="tw-claim"></p>
    <p class="dare">Nine searchlights watch the yard, one per rule. Walk an attack past all nine.</p>
  </header>
  <div class="desk">
    <label class="paper" for="tw-in"><span class="paper-l">Write log events, one JSON object per line</span>
      <textarea id="tw-in" rows="6" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder='{"UtcTime": "2026-10-30T10:00:00Z", "product": "windows", "EventID": 1, …}'></textarea></label>
    <div class="desk-row">
      <button type="button" class="lever" id="tw-feed"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Open the yard gate</span></button>
    </div>
    <p class="src-note" id="tw-note">The fields are the repo's: Sysmon and Security log for Windows, auditd execve for Linux, CloudTrail for AWS.</p>
    <div class="rack tw-rack">
      <p>Or take a docket from the repo:</p>
      <ul id="tw-d-day"></ul>
      <p class="tw-rack-h">Hand-built evasions, one per rule</p><ul id="tw-d-ev"></ul>
      <p class="tw-rack-h">Each rule's own test event</p><ul class="tw-fx" id="tw-d-tp"></ul>
      <p class="tw-rack-h">Look like a slip, but aren't</p><ul id="tw-d-fake"></ul>
    </div>
  </div>
  <div class="works" id="tw-works">${drawing()}</div>
  <div class="printer"><div class="slot-p"></div><div class="ticket" id="tw-ticket" aria-live="polite">
    <p class="t-head" id="tw-t-head">Open the gate to get a ticket.</p>
    <ul class="t-lines" id="tw-t-lines"></ul>
    <p class="t-say" id="tw-say"></p>
    <p class="tw-second" id="tw-second" hidden></p>
    <div class="t-won" id="tw-won" hidden>
      <p class="won-h">You beat it.</p>
      <p id="tw-won-p"></p>
      <div class="btn-row"><button type="button" class="push yellow" id="tw-copy">Copy your events</button><a class="push" href="https://github.com/Saivignesh-1177/detection-engineering-lab/issues/new?title=Events%20that%20got%20past%20the%20rules">Report it on GitHub</a></div>
      <p class="fine">The report link opens an empty GitHub issue. Your events only go there if you paste them in.</p>
    </div>
  </div></div>
  <div class="rule-card" id="tw-rule" hidden role="dialog" aria-labelledby="tw-rule-h"></div>
  <p class="limits"><b>Honest limits, from the README.</b> The intrusion day is synthetic: handcrafted events with real Sysmon, Security and CloudTrail field names, mixed with benign noise. The README says to validate the rules against real telemetry before production use. The rules match patterns, and the evasions above show where they miss. The second reader knows a fixed set of behaviours; when it's unsure, it says nothing, so it can miss a real slip.</p>
  <div class="rig" id="tw-rig">
    <h3 id="tw-proof-h"></h3>
    <p id="tw-proof-intro"></p>
    <button type="button" class="lever small" id="tw-proof-run"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Run the proof</span></button>
    <ol class="roll" id="tw-proof-out" aria-live="polite"></ol>
  </div>
</article>`;
  claim($("tw-claim"), "E-DE");
  const q = (id) => document.getElementById(id);
  const input = $("tw-in"), works = $("tw-works");
  $("tw-proof-h").textContent = proof.heading;
  for (const part of proof.intro) {
    if (typeof part === "string") $("tw-proof-intro").append(part);
    else if (part[1]) { const a = el("a", null, part[0]); a.href = part[1]; $("tw-proof-intro").append(a); }
    else $("tw-proof-intro").append(el("code", null, part[0]));
  }

  // ---------------------------------------------------------------- the nine lights and their beams
  const beams = q("tw-beams");
  const lights = Array.from({ length: 9 }, (_, k) => {
    const beam = svgEl("path", { class: "tw-beam" }), pool = svgEl("ellipse", { class: "tw-pool" });
    beams.append(beam, pool);
    return { k, px: LX(k), py: LAMP_Y, x: LX(k), y: 700, vx: 0, vy: 0, mode: "sweep", card: null, lock: false, search: false, beam, pool, drum: q("tw-drum-" + k), lens: q("tw-lens-" + k), ind: q("tw-ind-" + k), g: q("tw-lamp-" + k) };
  });
  let clock = 0, sirenV = 0, rotor = 0, power = 1;
  function drawLight(L) {
    const dx = L.x - L.px, dy = L.y - L.py, th = Math.atan2(-dx, Math.max(1, dy));
    L.drum.setAttribute("transform", `rotate(${(th * 180 / Math.PI).toFixed(2)} ${L.px} ${L.py})`);
    const lx = L.px - 20 * Math.sin(th), ly = L.py + 20 * Math.cos(th), d = Math.max(1, Math.hypot(L.x - lx, L.y - ly)), ux = (L.x - lx) / d, uy = (L.y - ly) / d, r = 9 + d * 0.07;
    const f = (n) => n.toFixed(1);
    L.beam.setAttribute("d", `M${f(lx - uy * 6)} ${f(ly + ux * 6)} L${f(L.x - uy * r)} ${f(L.y + ux * r)} L${f(L.x + uy * r)} ${f(L.y - ux * r)} L${f(lx + uy * 6)} ${f(ly - ux * 6)} Z`);
    L.pool.setAttribute("cx", f(L.x)); L.pool.setAttribute("cy", f(L.y)); L.pool.setAttribute("rx", f(r * 1.25)); L.pool.setAttribute("ry", f(r * 0.55));
    const o = power * (L.search ? 0.35 + 0.45 * Math.abs(Math.sin(clock * 31 + L.k)) : 1);
    L.beam.setAttribute("opacity", o.toFixed(2)); L.pool.setAttribute("opacity", o.toFixed(2));
  }
  const setLock = (L, on) => { L.lock = on; L.beam.classList.toggle("lock", on); L.pool.classList.toggle("lock", on); L.lens.classList.toggle("lock", on); };
  springs.add({ step(dt) {
    clock += dt;
    for (const L of lights) {
      let tx, ty;
      if (L.mode === "sweep" || !L.card) [tx, ty] = CALM ? [L.px + (L.k - 4) * 12, 720] : [200 + 165 * Math.sin(clock * 0.42 + L.k * 0.83), 700 + 190 * Math.sin(clock * 0.29 + L.k * 1.37)];
      else [tx, ty] = [L.card.x, L.card.y];
      if (CALM) { L.x = tx; L.y = ty; }
      else { const K = L.mode === "sweep" ? 30 : 120, D = 2 * Math.sqrt(K) * 0.95; L.vx += (K * (tx - L.x) - D * L.vx) * dt; L.vy += (K * (ty - L.y) - D * L.vy) * dt; L.x += L.vx * dt; L.y += L.vy * dt; }
      drawLight(L);
    }
    sirenV *= Math.exp(-dt * 1.1); rotor = (rotor + sirenV * 360 * dt) % 360;
    q("tw-rotor").setAttribute("transform", `rotate(${rotor.toFixed(1)} 52 118)`);
    q("tw-beacon").classList.toggle("lit", sirenV > 0.8 && (CALM || Math.sin(clock * 14) > 0));
  } });
  const alarm = () => { sirenV = 9; snd.siren(); };

  // ---------------------------------------------------------------- the plates, the dockets, the rule cards (once the rules are loaded)
  function showRule(k) {
    const r = RULES[k], s = r.spec, box = $("tw-rule"); box.replaceChildren();
    const close = el("button", "push", "Close"); close.type = "button"; close.addEventListener("click", () => { box.hidden = true; sfx.flipBack(); });
    const hh = el("p", "rc-h", `${r.id} ${s.get("title")}`); hh.id = "tw-rule-h";
    box.append(hh, el("p", null, `Level ${s.get("level")}. ATT&CK ${s.get("attack").join(", ")}. Known false positives: ${(s.get("falsepositives") || []).join("; ")}.`),
      el("code", null, DATA.rules[`${r.id}.json`].trim()), close);
    box.hidden = false; close.focus({ preventScroll: true });
  }
  const docket = (ul, key, no, name, cls = "") => {
    const li = el("li"), b = el("button", "docket " + cls); b.type = "button";
    b.append(el("span", "d-no", no), el("span", "d-nm", name)); b.addEventListener("click", () => load(key)); li.append(b); ul.append(li); return b;
  };
  let evAll = [], fakes = [], evNext = 0, evMore = null;
  dataReady.then(() => {
    RULES.forEach((r, k) => {
      const at = r.spec.get("attack");
      q("tw-pid-" + k).textContent = r.id; q("tw-pt1-" + k).textContent = at[0] ?? ""; q("tw-pt2-" + k).textContent = at[1] ?? "";
      lights[k].g.setAttribute("aria-label", `${r.id}, ${r.spec.get("title")}, ATT&CK ${at.join(" and ")}. Tap to read the rule.`);
      lights[k].g.addEventListener("click", () => { sfx.clack(); showRule(k); });
      lights[k].g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showRule(k); } });
    });
    const dayN = loadEvents(DATA.intrusion).length;
    docket($("tw-d-day"), "day", `${dayN} events`, "The intrusion day, data/intrusion-day.jsonl", "tw-day");
    evAll = DATA.curated.filter((c) => c.kind === "evasion"); fakes = DATA.curated.filter((c) => c.kind === "fake");
    for (const r of RULES) { const i = evAll.findIndex((c) => c.rule === r.id); if (i >= 0) docket($("tw-d-ev"), "ev:" + i, r.id, evAll[i].name); }
    evMore = docket($("tw-d-ev"), "more", `All ${evAll.length}`, "Another evasion", "tw-more");
    for (const r of RULES) { const c = DATA.curated.find((x) => x.kind === "tp" && x.rule === r.id); if (c) docket($("tw-d-tp"), "tp:" + r.id, r.id, "true positive", "tw-tp"); }
    for (const name of ["EventID written as the string \"1102\"", "a save to a file, then nothing runs it"]) { const i = fakes.findIndex((c) => c.name === name); if (i >= 0) docket($("tw-d-fake"), "fake:" + i, "Not an attack", fakes[i].name, "benign"); }
    const r4 = RULES.find((r) => r.spec.has("threshold")), th = r4?.spec.get("threshold");
    if (th) q("tw-board-h").textContent = clip(`${r4.id} tally: ${pyStr(th.get("count"))} in ${pyStr(th.get("window_s"))} s, per ${pyStr(th.get("group_by"))}`, 54);
  });
  async function load(key) {
    await dataReady; sfx.slide();
    if (key === "day") input.value = DATA.intrusion.trim();
    else if (key === "more") { const c = evAll[evNext % evAll.length]; evNext++; input.value = c.text.trim(); evMore.querySelector(".d-nm").textContent = clip(c.name, 60); evMore.querySelector(".d-no").textContent = `${evNext % evAll.length || evAll.length} of ${evAll.length}, ${c.rule}`; }
    else if (key.startsWith("ev:")) input.value = evAll[+key.slice(3)].text.trim();
    else if (key.startsWith("fake:")) input.value = fakes[+key.slice(5)].text.trim();
    else if (key.startsWith("tp:")) input.value = DATA.curated.find((x) => x.kind === "tp" && x.rule === key.slice(3)).text.trim();
  }
  input.addEventListener("input", () => sfx.tick());

  // ---------------------------------------------------------------- the follow camera
  function look(yUnits, dur = 0.5, at = 0.45) {
    const r = works.getBoundingClientRect(), s = r.width / W, target = Math.max(0, scrollY + r.top + yUnits * s - innerHeight * at);
    if (Math.abs(target - scrollY) < 30) return;
    const from = scrollY; tween(dur, (k) => scrollTo(0, from + (target - from) * ease(k)));
  }

  // ---------------------------------------------------------------- the cards
  const cardsG = q("tw-cards"), outG = q("tw-out-cards"), penG = q("tw-pen-cards");
  function makeCard(e) {
    const f = face(e), g = svgEl("g", { class: "tw-card " + f.kind, visibility: "hidden" });
    const legs = svgEl("g", { class: "tw-legs-c" }), l1 = svgEl("line", { class: "tw-leg", x1: -18, y1: CHT / 2, x2: -18, y2: CHT / 2 + 7 }), l2 = svgEl("line", { class: "tw-leg", x1: 18, y1: CHT / 2, x2: 18, y2: CHT / 2 + 7 });
    legs.append(l1, l2);
    g.append(legs, svgEl("rect", { class: "tw-c-body", x: -CW / 2, y: -CHT / 2, width: CW, height: CHT, rx: 3 }), svgEl("rect", { class: "tw-c-band", x: -CW / 2, y: -CHT / 2, width: CW, height: 15, rx: 3 }),
      svgEl("text", { class: "tw-c-h", x: -CW / 2 + 5, y: -CHT / 2 + 11 }, f.head));
    f.lines.forEach((t, i) => g.append(svgEl("text", { class: "tw-c-t", x: -CW / 2 + 5, y: -CHT / 2 + 26 + i * 11.5 }, t)));
    const tags = svgEl("g", { class: "tw-tags" }); g.append(tags);
    return { e, g, l1, l2, legs, tags, ntags: 0, x: -200, y: 516, sc: 1 };
  }
  const put = (cd, x, y, sc = 1, rot = 0) => { cd.x = x; cd.y = y; cd.sc = sc; cd.g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) rotate(${rot.toFixed(1)})`); };
  function tag(cd, text, cls) {
    const w = 8 + text.length * 5.7, x = CW / 2 - 2 - w, y = -CHT / 2 - 13 - cd.ntags * 13; cd.ntags++;
    const g = svgEl("g", { class: "tw-tag " + cls }); g.append(svgEl("rect", { x, y, width: w, height: 12, rx: 2 }), svgEl("text", { x: x + 4, y: y + 9.2 }, text));
    cd.tags.append(g); return g;
  }
  const stepLegs = (cd, s) => { const a = Math.sin(s * 0.09) * 5; cd.l1.setAttribute("x2", (-18 + a).toFixed(1)); cd.l2.setAttribute("x2", (18 - a).toFixed(1)); };

  // ---------------------------------------------------------------- the placard: why a light locked, or why it missed
  function placard(head, rows, foot, kind) {
    const t = q("tw-plac-t"); t.replaceChildren();
    q("tw-plac").setAttribute("class", "tw-plac " + kind);
    t.append(svgEl("text", { class: "tw-pl-h", x: 28, y: 572 }, clip(head, 58)));
    const fc = foot ? [...foot] : [], cut = fc.slice(0, 59).lastIndexOf(" ") > 30 ? fc.slice(0, 59).lastIndexOf(" ") : 58;
    const fl = fc.length > 58 ? [fc.slice(0, cut).join(""), clip(fc.slice(cut).join("").trim(), 58)] : foot ? [foot] : [];
    const shown = rows.slice(0, 5 - fl.length);
    shown.forEach((r, i) => {
      const y = 585.5 + i * 12.2;
      t.append(svgEl("circle", { class: r.ok ? "tw-ok" : "tw-no", cx: 32, cy: y - 3.3, r: 3.4 }), svgEl("text", { class: "tw-pl-t", x: 40, y }, clip(r.t, 56)));
    });
    fl.forEach((f, i) => t.append(svgEl("text", { class: "tw-pl-f", x: 28, y: 585.5 + (shown.length + i) * 12.2 }, f)));
    tween(0.18, (k) => q("tw-plac").setAttribute("opacity", k.toFixed(2)));
  }
  const unplacard = () => tween(0.2, (k) => q("tw-plac").setAttribute("opacity", (1 - k).toFixed(2)));

  // ---------------------------------------------------------------- the tally board
  let rowsByKey = new Map();
  function tally(t) {
    let row = rowsByKey.get(t.key);
    if (!row) {
      if (rowsByKey.size >= 3) return;
      const i = rowsByKey.size, y = 300 + i * 12, g = svgEl("g", { class: "tw-trow" });
      const pegs = Array.from({ length: Math.min(8, t.count) }, (_, j) => svgEl("circle", { class: "tw-peg", cx: 160 + j * 13, cy: y - 3.2, r: 4 }));
      const st = svgEl("text", { class: "tw-tr-s", x: 168 + Math.min(8, t.count) * 13, y });
      g.append(svgEl("text", { class: "tw-tr-k", x: 38, y }, clip(t.key, 20)), ...pegs, st); q("tw-rows").append(g);
      row = { pegs, st, g }; rowsByKey.set(t.key, row);
    }
    row.pegs.forEach((p, j) => p.classList.toggle("on", j < t.n));
    row.fired ||= !!t.fires; row.g.classList.toggle("fired", row.fired);
    row.st.textContent = row.fired ? (t.fires ? "alert" : `${t.n} in window, alerted`) : `${t.n} in window`;
    snd.peg();
  }
  // the same sliding window run() keeps, replayed event by event so the board can show its count
  function windows(rule, sorted) {
    const th = rule.spec.get("threshold"), per = new Map();
    if (!(th instanceof Map) || !th.size) return per;
    const gb = th.get("group_by"), cnt = th.get("count"), wsec = th.get("window_s"), wins = new Map(), fired = new Set();
    for (const e of sorted) {
      if (!rule.matches(e)) continue;
      const key = pyStr(e.has(gb) ? e.get(gb) : "?");
      if (!wins.has(key)) wins.set(key, []);
      const win = wins.get(key); win.push(e);
      while (ts(e) - ts(win[0]) > wsec) win.shift();
      const fires = win.length >= cnt && !fired.has(key); if (fires) fired.add(key);
      per.set(e, { key, n: win.length, count: Number(cnt), window: Number(wsec), fires });
    }
    return per;
  }

  // ---------------------------------------------------------------- the run
  let cards = [], busy = false, lastText = "", counts = { caught: 0, through: 0, away: 0 }, last = null;
  const gateOpen = (id, open, dur = 0.35) => {
    const g = q(id), [cx, cy] = id === "tw-gate-l" ? [166, 0] : id === "tw-gate-r" ? [234, 0] : [0, 482], vert = id === "tw-gate-e";
    return tween(dur, (k) => { const s = open ? 1 - 0.85 * ease(k) : 0.15 + 0.85 * ease(k); g.setAttribute("transform", vert ? `translate(0 ${cy}) scale(1 ${s.toFixed(3)}) translate(0 ${-cy})` : `translate(${cx} 0) scale(${s.toFixed(3)} 1) translate(${-cx} 0)`); });
  };
  async function feed() {
    const text = input.value, lever = $("tw-feed");
    lever.classList.add("pulled"); snd.winch(); later(0.35, () => lever.classList.remove("pulled"));
    if (busy) return;
    await dataReady;
    if (!text.trim()) { $("tw-t-head").textContent = "The yard is empty. Write an event first, or take a docket."; tween(0.35, (k) => input.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px")); return; }
    busy = true; lever.disabled = true; lastText = text;
    resetRun();
    const h = hunt(RULES, text);
    if (h.error) { await crash(h); busy = false; lever.disabled = false; return; }
    const events = loadEvents(text);
    if (events.length > MAX_EVENTS) { $("tw-t-head").textContent = `That's ${events.length} events. The yard takes up to ${MAX_EVENTS} at a time.`; busy = false; lever.disabled = false; return; }
    const alerts = run(RULES, events), found = second(events), wins = unnamed(found, alerts, events);
    last = { alerts: alerts.map((a) => [a.rule_id, a.events.map((x) => events.indexOf(x))]), found: found.map((f) => [f.rule, f.events]), wins: wins.map((w) => [w.rule, w.events]), exit: h.exit };
    // timestamp order, the way run() sorts: by ts(), ties kept in file order
    const sorted = events.map((e, i) => [ts(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    const ord = new Map(sorted.map((e, i) => [e, i]));
    const thr = RULES.map((r) => windows(r, sorted));
    cards = sorted.map((e) => {
      const cd = makeCard(e); cardsG.append(cd.g); cd.ord = ord.get(e);
      cd.locks = alerts.filter((a) => a.events.at(-1) === e).map((a) => ({ a, k: RULES.findIndex((r) => r.id === a.rule_id) }));
      cd.counts = thr.map((m, k) => ({ k, t: m.get(e) })).filter((x) => x.t && !cd.locks.some((l) => l.k === x.k));
      cd.misses = wins.filter((w) => w.events.map((i) => events[i]).sort((a, b) => ord.get(a) - ord.get(b)).at(-1) === e).map((w) => ({ w, k: RULES.findIndex((r) => r.id === w.rule) })).filter((m) => m.k >= 0);
      cd.fate = alerts.some((a) => a.events.includes(e)) ? "pen" : wins.some((w) => w.events.includes(events.indexOf(e))) ? "wall" : "gate";
      cd.stop = cd.locks.length > 0 || cd.misses.length > 0;
      return cd;
    });
    const n = cards.length, v = Math.min(720, Math.max(400, SP * n / 7)), hold = n > 12 ? 0.85 : 1.1;
    $("tw-t-head").textContent = `Letting ${n} event${n === 1 ? "" : "s"} into the yard…`;
    look(LOCK_Y + 60);
    await gateOpen("tw-gate-e", true); snd.creak();

    // the procession: every card walks the path SP units behind the one before; it halts while a light locks
    let c = 0, lastCrunch = 0; const exits = [];
    const place = () => {
      for (const cd of cards) {
        if (cd.left) continue;
        const s = c - cd.ord * SP;
        if (s < 0) continue;
        if (!cd.seen) { cd.seen = true; cd.g.setAttribute("visibility", "visible"); }
        if (s >= S_END) { cd.left = true; exits.push(leave(cd)); continue; }
        const [x, y] = at(s); put(cd, x, y); stepLegs(cd, s);
        if (!cd.stop && !cd.checked && s >= LOCK) { cd.checked = true; glance(cd); }
      }
      if (c - lastCrunch > 46) { lastCrunch = c; snd.crunch(); }
    };
    const advance = async (to) => { const from = c, d = to - from; if (d <= 0) return; await tween(d / v, (k) => { c = from + d * k; place(); }); };
    for (const cd of cards.filter((x) => x.stop)) {
      await advance(LOCK + cd.ord * SP);
      cd.checked = true;
      await checkpoint(cd, hold);
    }
    await advance((n - 1) * SP + S_END + 1);
    await Promise.all(exits);
    gateOpen("tw-gate-e", false); snd.latch();
    await verdict(h, events, alerts, found, wins, cards);
    busy = false; lever.disabled = false;
  }

  // a light that counts a card for a threshold rule glances at it without stopping the yard
  function glance(cd) {
    for (const { k, t } of cd.counts) {
      const L = lights[k]; tally(t); tag(cd, `${RULES[k].id} ${t.n}/${t.count}`, "amber");
      if (L.mode !== "sweep") continue;
      L.mode = "track"; L.card = cd; snd.servo();
      later(0.75, () => { if (L.card === cd && !L.lock) { L.mode = "sweep"; L.card = null; } });
    }
  }
  async function checkpoint(cd, hold) {
    look(LOCK_Y + 60, 0.35);
    for (const { k, t } of cd.counts) { tally(t); tag(cd, `${RULES[k].id} ${t.n}/${t.count}`, "amber"); }
    for (const { a, k } of cd.locks) {
      const L = lights[k], rule = RULES[k]; L.mode = "track"; L.card = cd; L.search = false; snd.servo();
      await tween(0.34, () => {});
      snd.clunk(); setLock(L, true); L.ind.classList.add("lit"); cd.g.classList.add("lit"); alarm();
      tag(cd, rule.id, "red");
      works.style.setProperty("--jx", "2px"); later(0.06, () => works.style.setProperty("--jx", "0px"));
      const { rows } = whyRows(rule, cd.e); let foot = null;
      if (a.events.length > 1) {
        const th = rule.spec.get("threshold");
        tally({ key: pyStr(cd.e.get(th.get("group_by")) ?? "?"), n: a.events.length, count: Number(th.get("count")), fires: true });
        foot = `${a.events.length} matching events from ${pyStr(cd.e.get(th.get("group_by")) ?? "?")} within ${pyStr(th.get("window_s"))} s: one alert`;
        for (const x of a.events) { const other = cards.find((o) => o.e === x); if (other && other !== cd) tag(other, rule.id, "red"); }
      }
      placard(`${rule.id} locked on: ${rule.spec.get("title")}`, rows, foot, "lock");
      await tween(hold, () => {});
    }
    for (const { w, k } of cd.misses) {
      const L = lights[k], rule = RULES[k], { rows } = whyRows(rule, cd.e);
      L.mode = "track"; L.card = cd; L.search = true; snd.servo();
      await tween(0.34, () => {});
      snd.fizz();
      rows.sort((a, b) => a.ok - b.ok);
      const t = windows(rule, cards.map((x) => x.e)), th = rule.spec.get("threshold");
      if (th instanceof Map && rows.every((r) => r.ok)) { const top = Math.max(0, ...[...t.values()].map((x) => x.n)); rows.unshift({ ok: false, t: `counted at most ${top} in ${pyStr(th.get("window_s"))} s; needs ${pyStr(th.get("count"))}`, why: `it counted at most ${top} in any ${pyStr(th.get("window_s"))} seconds, and it needs ${pyStr(th.get("count"))}` }); }
      cd.missWhy = rows.find((r) => !r.ok)?.why ?? "";
      placard(`${rule.id} looked and missed`, rows, `Second reader: ${w.what}`, "miss");
      await tween(hold + 0.3, () => {});
      L.search = false; L.mode = "sweep"; L.card = null;
    }
    unplacard();
  }
  const pens = { pen: 0, away: 0 };
  async function leave(cd) {
    cd.legs.setAttribute("visibility", "hidden");
    const x0 = cd.x, y0 = cd.y;
    if (cd.fate === "pen") {
      const j = pens.pen++, sx = 40 + (j % 3) * 44, sy = 906 + (Math.floor(j / 3) % 3) * 21 + Math.floor(j / 9) * 2;
      cardsG.removeChild(cd.g); penG.append(cd.g);
      await tween(0.6, (k) => { const e = ease(k); put(cd, x0 + (sx - x0) * e, y0 + (sy - y0) * e - Math.sin(Math.PI * k) * 14, 1 - 0.7 * e); });
      snd.latch(); counts.caught++; q("tw-n-caught").textContent = String(counts.caught);
    } else if (cd.fate === "gate") {
      gateOpen("tw-gate-l", true, 0.25); gateOpen("tw-gate-r", true, 0.25); snd.creak();
      await tween(0.8, (k) => { put(cd, x0, y0 + (1010 - y0) * k, 1 - 0.35 * k); cd.g.setAttribute("opacity", Math.min(1, (1 - k) * 2.5).toFixed(2)); });
      cd.g.setAttribute("visibility", "hidden");
      counts.through++; q("tw-n-through").textContent = String(counts.through);
      gateOpen("tw-gate-l", false, 0.3); gateOpen("tw-gate-r", false, 0.3);
    } else {
      const j = pens.away++, sx = 296 + (j % 2) * 60, sy = 1024 + (Math.floor(j / 2) % 2) * 32 + Math.floor(j / 4) * 3;
      look(940, 0.4);
      await tween(0.45, (k) => { const e = ease(k); put(cd, x0 + (316 - x0) * e, y0 + (918 - y0) * e); });
      cardsG.removeChild(cd.g); outG.append(cd.g); snd.scrabble();
      await tween(0.8, (k) => { const e = ease(k); put(cd, 316 + (sx - 316) * e, 918 + (sy - 918) * k - Math.sin(Math.PI * k) * 62, 1 - 0.5 * e, Math.sin(k * 9) * 8 * (1 - k)); });
      snd.thump(); counts.away++; q("tw-n-away").textContent = String(counts.away);
    }
    for (const L of lights) if (L.card === cd) { L.mode = "sweep"; L.card = null; setLock(L, false); }
  }
  async function crash(h) {
    snd.powerdown();
    await tween(0.9, (k) => { power = k < 0.7 ? (Math.sin(k * 60) > 0 ? 0.15 : 0.9) * (1 - k) : 0; });
    $("tw-t-head").textContent = `$ python -m detlab hunt events.jsonl: crashed, exit 1`;
    const ul = $("tw-t-lines"); ul.replaceChildren(el("li", null, `${h.error.type}: ${clip(h.error.message, 160)}`));
    $("tw-say").textContent = "The engine crashed before a single event reached the yard.";
    const small = el("small", "tw-small", " Python crashes the same way on this input (the proof checks that). A crashed hunt finds nothing, so it isn't a catch, and with no alerts at all the second reader doesn't judge it either."); $("tw-say").append(small);
    ticketFeed(); score("attempts");
    await tween(0.6, (k) => { power = k; });
  }
  async function verdict(h, events, alerts, found, wins, cards) {
    const ul = $("tw-t-lines"), say = $("tw-say"), sec = $("tw-second");
    $("tw-t-head").textContent = `$ python -m detlab hunt events.jsonl: ${h.stderr.trim()}, exit ${h.exit}`;
    if (!alerts.length) ul.append(el("li", null, "No light locked."));
    for (const a of alerts) { const li = el("li"); li.append(el("b", null, `${a.rule_id} ${a.level}`), ` ${a.title}, ${a.events.length} event${a.events.length === 1 ? "" : "s"} from ${pyStr(a.events[0].get("UtcTime"))}`); ul.append(li); }
    const crit = alerts.some((a) => a.level === "critical");
    if (wins.length) {
      const w = wins[0], rule = RULES.find((r) => r.id === w.rule), cd = cards.find((x) => x.misses.some((m) => m.w === w));
      say.textContent = `Got away. ${w.rule} never named it.`;
      $("tw-won-p").textContent = `${w.rule}, ${rule.spec.get("title")}, is there to catch this: ${w.what}.` + (cd?.missWhy ? ` It missed because ${cd.missWhy}.` : "") +
        ` The second reader (second.js, written from how the tools and logs behave, not from the rules) says it's real, and no alert covers it.` + (wins.length > 1 ? ` It found ${wins.length - 1} more like it.` : "") + " Send it to me and I'll write the rule that catches it.";
      $("tw-won").hidden = false;
      sec.hidden = true;
      score("attempts"); score("through"); score("beat");
      await ring();
    } else if (alerts.length) {
      say.textContent = `Caught. ${[...new Set(alerts.map((a) => a.rule_id))].join(", ")} locked on.`;
      say.append(el("small", "tw-small", crit ? " A critical alert, so hunt exits 1 and the pipeline stops." : " Nothing critical, so hunt exits 0, but the alerts stand."));
      sec.textContent = found.length ? `Second reader: it saw ${found.length} real attack behaviour${found.length === 1 ? "" : "s"} here, and the alerts name every one.` : "Second reader: it sees nothing real in these events, so an alert here may be a false positive.";
      sec.hidden = false; sfx.verdict("block");
      score("attempts"); score("caught");
    } else {
      say.textContent = "Through. No light locked.";
      sec.textContent = "Second reader: it sees nothing an attacker gains here either. It knows a fixed set of behaviours, so if this was an attack it didn't recognise, send it to me.";
      sec.hidden = false; sfx.verdict("allow");
      score("attempts"); score("through");
    }
    ticketFeed();
  }
  function ticketFeed() { sfx.print(); const tk = $("tw-ticket"); tween(0.45, (k) => tk.style.setProperty("--feed", (1 - ease(k)).toFixed(3))); }
  // the bell: the winch hauls the rope, the wheel swings the bell through three full strikes
  async function ring() {
    look(0, 0.45, 0.04); await tween(0.45, () => {});
    snd.winch();
    const bell = q("tw-bell"), wheel = q("tw-wheel"), clap = q("tw-clap"), A = CALM ? 14 : 52;
    [1 / 6, 1 / 2, 5 / 6].forEach((p) => later(3.4 * p, () => snd.bell()));
    await tween(3.4, (k) => {
      const th = A * Math.sin(2 * Math.PI * 1.5 * k) * (k < 0.85 ? 1 : (1 - k) / 0.15);
      bell.setAttribute("transform", `rotate(${th.toFixed(2)} ${PIV[0]} ${PIV[1]})`); wheel.setAttribute("transform", `rotate(${th.toFixed(2)} ${PIV[0]} ${PIV[1]})`);
      clap.setAttribute("transform", `rotate(${(-th * 0.45).toFixed(2)} 200 64)`);
      q("tw-sally").setAttribute("y", (86 + 22 * th * Math.PI / 180).toFixed(1));   // the rope pays off the wheel as it turns
      q("tw-winch").setAttribute("transform", `rotate(${(th * 3).toFixed(1)} 244 128)`);
    });
    bell.removeAttribute("transform"); wheel.removeAttribute("transform"); clap.removeAttribute("transform");
    sfx.win();
  }
  function resetRun() {
    cardsG.replaceChildren(); outG.replaceChildren(); penG.replaceChildren(); q("tw-rows").replaceChildren(); rowsByKey = new Map(); pens.pen = 0; pens.away = 0;
    counts = { caught: 0, through: 0, away: 0 }; for (const k of ["caught", "through", "away"]) q("tw-n-" + k).textContent = "0";
    for (const L of lights) { L.mode = "sweep"; L.card = null; L.search = false; setLock(L, false); L.ind.classList.remove("lit"); }
    $("tw-won").hidden = true; $("tw-second").hidden = true; $("tw-rule").hidden = true; $("tw-t-lines").replaceChildren(); $("tw-say").textContent = ""; q("tw-plac").setAttribute("opacity", "0");
  }
  $("tw-feed").addEventListener("click", () => feed());
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); feed(); } });
  $("tw-copy").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(lastText); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select your events and copy them"; } });

  // ---------------------------------------------------------------- the test rig: the repo's tests, recorded answers, the judge's own checks
  $("tw-proof-run").addEventListener("click", async (e) => {
    const btn = e.currentTarget, out = $("tw-proof-out"); btn.disabled = true; btn.classList.add("pulled"); snd.winch(); out.replaceChildren();
    const t0 = performance.now();
    const row = (ok, text) => { const li = el("li"); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); out.append(li); sfx.tick(); return ok; };
    let all = false;
    try { all = await proof.run(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
    const head = el("li", "head"); head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `${proof.pass} Every check passed in ${Math.round(performance.now() - t0)} ms, on your device.` : "Something here doesn't match the original. Please tell me."));
    out.prepend(head); sfx.print(); if (all) sfx.win(); btn.disabled = false; btn.classList.remove("pulled");
  });

  Object.assign(api, { load, feed, write(t) { input.value = t; }, proof: () => $("tw-proof-run").click(), state: () => last, isBusy: () => busy });
}
