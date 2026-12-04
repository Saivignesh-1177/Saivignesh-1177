// Machine 6 on the floor: the Azure zero-trust lab, built as a pneumatic tube system with an airlock.
// Your request is rolled into a glass-and-brass capsule and blown through the tubes to the app's router. The brass mode
// switch is the app's ZT_VULN_SSRF setting. In mode 2 the capsule enters the airlock: four sealed stages, one per check
// the F-005 guard makes; a refused capsule is vented down the reject chute with the guard's own reason. Nothing crosses
// the network boundary: what lies past it plays back from the 2026-10-28 recording on the drum chart recorder.
// The routing and the guard are ztapp.js, the line-for-line port of app/zt_app.py; the replays are evidence.json.
import { handle, ssrfRejectReason, urlparse, hostname, port, parseQs, resolve, ipFlags, ipStr, PyError, Unmodelled, MODES } from "../zerotrust/ztapp.js";
import { proof, load, traceability, recordedLabel } from "../zerotrust/proof.js";
import { $, el, ease, clip, tween, later, springs, sfx, claim, CALM, burst, tone } from "../core.js";

export const id = "zerotrust";
let EV = null;
const get = (f) => fetch(new URL("../zerotrust/" + f, import.meta.url)).then((r) => r.json());
const dataReady = Promise.all([get("evidence.json"), get("oracle.json")]).then(([e, o]) => { load(e, o); EV = e; });
export const ready = () => dataReady;
export const api = {};

// ---------------------------------------------------------------- the machine's own sounds: air, brass, glass
const snd = {
  spin: (d = 1.2) => { tone(70, 190, d, 0.07, "sawtooth"); burst(500, d, 0.12, 0.35); },
  whoosh: (when = 0) => { [900, 1500, 2400, 3600].forEach((f, i) => burst(f, 0.16, 0.22 - i * 0.03, 0.6, when + i * 0.05)); },
  thunk: (when = 0) => { tone(150, 60, 0.12, 0.35, "sine", when); burst(1100, 0.05, 0.4, 2, when); },
  hiss: (when = 0) => burst(7200, 0.22, 0.2, 0.7, when),
  gate: (when = 0) => { burst(2200, 0.03, 0.35, 5, when); tone(520, 340, 0.08, 0.08, "square", when); burst(6500, 0.12, 0.12, 0.8, when + 0.03); },
  vent: () => { burst(5000, 0.5, 0.3, 0.4); tone(300, 70, 0.4, 0.12, "triangle", 0.1); [0, 1, 2, 3].forEach((i) => burst(1800 - i * 200, 0.03, 0.2, 4, 0.45 + i * 0.07)); },
  clang: () => { [[118, 0.3, 1.1], [301, 0.12, 0.7], [523, 0.07, 0.45], [977, 0.04, 0.3]].forEach(([f, g, d]) => tone(f, 0, d, g, "triangle")); burst(400, 0.2, 0.6, 0.6); },
  detent: () => { burst(3200, 0.02, 0.45, 6); tone(420, 200, 0.06, 0.12, "triangle"); burst(900, 0.05, 0.25, 1.5, 0.03); },
  scratch: (when = 0) => burst(6200, 0.09, 0.07, 3, when),
  stamp: (when = 0) => { tone(200, 90, 0.07, 0.2, "sine", when); burst(1400, 0.03, 0.3, 3, when); },
  drum: (d) => tone(55, 62, d, 0.05, "square"),
  crack: () => { burst(8000, 0.08, 0.5, 2); burst(3000, 0.12, 0.3, 1); tone(1900, 700, 0.1, 0.06, "sine", 0.02); },
  // a hotel-desk bell: a bright fundamental with inharmonic partials, struck once by the plunger
  ding: () => { burst(4200, 0.015, 0.5, 6); [[2093, 0.22, 2.2], [4860, 0.09, 1.2], [8900, 0.04, 0.6], [2101, 0.12, 2.4]].forEach(([f, g, d]) => tone(f, 0, d, g, "sine", 0.005)); },
};

// ---------------------------------------------------------------- geometry, in drawing units (the drawing is 400 wide)
const W = 400, H = 1274;
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const rivets = (x1, x2, y, n) => Array.from({ length: n }, (_, i) => `<circle class="tb-rivet" cx="${(x1 + (x2 - x1) * i / (n - 1)).toFixed(1)}" cy="${y}" r="2.2"/>`).join("");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const BREECH = [152, 178], ROUTER = [200, 310], OUT_X = 376, CHUTE_X = 330, BULK = 822, EXIT_Y = 806;
const GY = (k) => 380 + k * 94;           // the five airlock gates: entry, three between stages, exit
const SY = (k) => GY(k) + 47;             // where the capsule rests in stage k
const DRUM = { x0: 84, x1: 300, y0: 920, y1: 1070, pen: 280 };
const BAND = { finding: 934, "by design": 962, informational: 962, recorded: 962, held: 990, fail: 1016 };
const STAGES = [["Scheme", "http or https", "only"], ["Host", "a host name", "and a valid port"], ["Lookup", "stand-in table,", "not DNS"], ["Ranges", "", ""]];
const FLAGS = [["is_loopback", "loopback"], ["is_private", "private"], ["is_link_local", "link-local"], ["is_reserved", "reserved"], ["is_multicast", "multicast"]];
const MODE_TXT = [["Mode 0", "/fetch off"], ["Mode 1", "vulnerable"], ["Mode 2", "F-005 fix"]];
const MODE_AT = (m) => [312, 112 + m * 48];
const KNOB = [266, 160];
const CANS = { A01: "Insider token", A02: "Credential hunt", A03: "SSRF, mode 1", A04: "Assume breach", A05: "Token replay", A06: "SSH brute force", A07: "Local escalation", A08: "F-005 re-test" };
const canAt = (i) => [16 + (i % 4) * 88 + 43, 1160 + Math.floor(i / 4) * 66];

function tube(d, cls = "") { return `<path class="tb-tube-edge ${cls}" d="${d}"/><path class="tb-tube-glass ${cls}" d="${d}"/>`; }
function tubeFront(d) { return `<path class="tb-tube-shine" d="${d}"/>`; }

function drawing() {
  const stages = STAGES.map(([h, a, b], k) => {
    const y = GY(k);
    const flags = k === 3 ? FLAGS.map(([f, l], j) => `<circle class="tb-lamp" id="tb-fl-${j}" cx="20" cy="${y + 31 + j * 11}" r="3.4"/><text class="tb-pt" x="28" y="${y + 34.5 + j * 11}">${l}</text>`).join("") : "";
    return `<g class="tb-stage">
      <rect class="tb-plate" x="10" y="${y + 6}" width="88" height="${k === 3 ? 76 : 82}" rx="4"/>
      <text class="tb-ph" x="18" y="${y + 21}">${k + 1} ${h}</text>
      ${a ? `<text class="tb-pt" x="18" y="${y + 34}">${a}</text><text class="tb-pt" x="18" y="${y + 45}">${b}</text>` : ""}
      ${k < 3 ? `<text class="tb-pr" id="tb-r-${k}" x="15" y="${y + 70}"></text><text class="tb-pr" id="tb-r2-${k}" x="15" y="${y + 81}"></text>` : flags}
      <circle class="tb-lamp" id="tb-sl-${k}" cx="88" cy="${y + 17}" r="4.5"/>
      <path class="tb-vent-pipe" d="M250 ${SY(k) - 10} L298 ${SY(k) + 6} L${CHUTE_X - 14} ${SY(k) + 6} V${SY(k) + 34} L298 ${SY(k) + 34} L250 ${SY(k) + 18} Z"/>
      <g id="tb-flap-${k}"><rect class="tb-flap" x="247" y="${SY(k) - 12}" width="6" height="32" rx="2"/></g>
    </g>`;
  }).join("");
  const gates = [0, 1, 2, 3, 4].map((k) => {
    const y = GY(k);
    return `<g class="tb-gate">
      <rect class="tb-bonnet" x="102" y="${y - 7}" width="48" height="14" rx="3"/><rect class="tb-bonnet" x="250" y="${y - 7}" width="48" height="14" rx="3"/>
      <g id="tb-gl-${k}"><rect class="tb-door" x="151" y="${y - 5}" width="49" height="10"/><rect class="tb-door-lip" x="196" y="${y - 5}" width="4" height="10"/></g>
      <g id="tb-gr-${k}"><rect class="tb-door" x="200" y="${y - 5}" width="49" height="10"/><rect class="tb-door-lip" x="200" y="${y - 5}" width="4" height="10"/></g>
      <g id="tb-hw-${k}"><circle class="tb-wheel" cx="118" cy="${y}" r="9"/><path class="tb-spoke" d="M109 ${y} H127 M118 ${y - 9} V${y + 9}"/></g><circle class="tb-hub" cx="118" cy="${y}" r="2.6"/>
    </g>`;
  }).join("");
  const modes = MODE_TXT.map(([a, b], m) => {
    const [x, y] = MODE_AT(m);
    return `<g class="tb-mode" id="tb-m-${m}" data-m="${m}" role="radio" tabindex="${m === 2 ? 0 : -1}" aria-checked="${m === 2}" aria-label="${a}: ${esc(MODES[m])}">
      <rect class="tb-mode-hit" x="${x - 12}" y="${y - 24}" width="92" height="48" rx="6"/>
      <circle class="tb-lamp tb-mlamp" cx="${x - 2}" cy="${y - 4}" r="4.2"/>
      <text class="tb-mh" x="${x + 8}" y="${y}">${a}</text><text class="tb-mt" x="${x + 8}" y="${y + 13}">${b}</text></g>`;
  }).join("");
  const cans = Object.entries(CANS).map(([k, name], i) => {
    const [x, y] = canAt(i);
    return `<g class="tb-can" id="tb-can-${k}" data-id="${k}" role="button" tabindex="0" aria-label="${k}, ${esc(name)}: play the recording">
      <rect class="tb-can-hit" x="${x - 43}" y="${y - 30}" width="86" height="62" rx="5"/>
      <rect class="tb-cradle" x="${x - 34}" y="${y + 4}" width="68" height="8" rx="3"/>
      <g class="tb-can-body" id="tb-cb-${k}"><rect class="tb-glass" x="${x - 30}" y="${y - 18}" width="60" height="24" rx="11"/>
        <rect class="tb-cap-end" x="${x - 36}" y="${y - 18}" width="10" height="24" rx="4"/><rect class="tb-cap-end" x="${x + 26}" y="${y - 18}" width="10" height="24" rx="4"/>
        <rect class="tb-can-label" x="${x - 19}" y="${y - 14}" width="38" height="16" rx="2"/><text class="tb-can-id" x="${x}" y="${y - 2}">${k}</text></g>
      <text class="tb-can-nm" x="${x}" y="${y + 25}">${name}</text></g>`;
  }).join("");
  const grid = Array.from({ length: 30 }, (_, i) => `<line class="tb-gridl" x1="${DRUM.x0}" x2="${DRUM.x1}" y1="${DRUM.y0 + 5 + i * 5}" y2="${DRUM.y0 + 5 + i * 5}"/>`).join("");
  return `
<svg class="tb-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="tb-title">
  <title id="tb-title">The zero-trust lab drawn as a pneumatic tube system. Your request is blown in a capsule to the app's router; in mode 2 it passes four sealed airlock stages, one per check the F-005 guard makes. A sealed bulkhead marks the network boundary; past it, a drum chart recorder plays back the recorded run.</title>
  <defs>
    <linearGradient id="tb-brass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#F8E3A3"/><stop offset=".4" stop-color="#CFA04A"/><stop offset=".62" stop-color="#9E7228"/><stop offset="1" stop-color="#E6C377"/></linearGradient>
    <linearGradient id="tb-brass-h" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#9E7228"/><stop offset=".35" stop-color="#F3D88E"/><stop offset=".7" stop-color="#C08F3C"/><stop offset="1" stop-color="#8A6020"/></linearGradient>
    <radialGradient id="tb-knob-g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#FFF1C4"/><stop offset=".45" stop-color="#D2A24B"/><stop offset="1" stop-color="#6E4A12"/></radialGradient>
    <linearGradient id="tb-teal" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#3E8C8A"/><stop offset=".6" stop-color="#2A6E6C"/><stop offset="1" stop-color="#1E5452"/></linearGradient>
    <linearGradient id="tb-cav" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1F2629"/><stop offset="1" stop-color="#141A1C"/></linearGradient>
    <linearGradient id="tb-glassg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#A7D8E2" stop-opacity=".55"/><stop offset=".3" stop-color="#E9FBFF" stop-opacity=".8"/><stop offset=".55" stop-color="#9CCBD6" stop-opacity=".45"/><stop offset="1" stop-color="#5F95A2" stop-opacity=".6"/></linearGradient>
    <linearGradient id="tb-drumg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#B9AE90"/><stop offset=".25" stop-color="#F7F0DC"/><stop offset=".6" stop-color="#FFFBEF"/><stop offset="1" stop-color="#A89C80"/></linearGradient>
    <linearGradient id="tb-steelg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#DCE2E5"/><stop offset=".5" stop-color="#8E9AA2"/><stop offset="1" stop-color="#C4CCD1"/></linearGradient>
    <radialGradient id="tb-dome" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="#FFF8D6"/><stop offset=".35" stop-color="#E7C163"/><stop offset=".75" stop-color="#A9772A"/><stop offset="1" stop-color="#5B3C0E"/></radialGradient>
    <radialGradient id="tb-face" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#E1D8BF"/></radialGradient>
    <pattern id="tb-haz" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#F4B400"/><rect width="7" height="14" fill="#1C1B19"/></pattern>
    <pattern id="tb-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="8" height="8" fill="#191D20"/><rect width="2" height="8" fill="#262C30"/></pattern>
    <clipPath id="tb-drumclip"><rect x="${DRUM.x0}" y="${DRUM.y0}" width="${DRUM.x1 - DRUM.x0}" height="${DRUM.y1 - DRUM.y0}"/></clipPath>
  </defs>

  <!-- the cabinet, cut open down to the bulkhead -->
  <rect class="tb-cavity" x="8" y="56" width="384" height="${BULK - 50}" rx="6"/>
  <g class="tb-seams">${Array.from({ length: 12 }, (_, i) => `<line x1="8" x2="392" y1="${110 + i * 60}" y2="${110 + i * 60}"/>`).join("")}</g>
  <path class="tb-casing" d="M0 40 H10 V${BULK} H0 Z"/><path class="tb-casing" d="M390 40 H400 V${BULK} H390 Z"/>
  <path class="tb-casing" d="M0 18 Q0 0 18 0 H382 Q400 0 400 18 V58 H0 Z"/>
  <rect x="0" y="52" width="400" height="7" fill="url(#tb-haz)"/>
  ${rivets(22, 378, 9, 12)}
  <rect class="tb-nameplate" x="110" y="13" width="180" height="30" rx="4"/>
  <text class="tb-np" x="200" y="28">Zero-trust lab</text><text class="tb-np2" x="200" y="39">app/zt_app.py · c69f02d</text>

  <!-- tubes, back layer -->
  ${tube(`M120 ${BREECH[1]} H200 V${ROUTER[1]}`)}
  ${tube(`M200 ${ROUTER[1]} H${OUT_X} V${BULK - 4}`)}
  ${tube(`M200 ${ROUTER[1]} H96`)}
  ${tube(`M200 ${ROUTER[1]} V${GY(0)}`)}
  ${tube(`M200 ${GY(4)} V${BULK - 4}`)}
  ${tube(`M${CHUTE_X} ${SY(0)} V780`, "tb-chute")}

  <!-- the blower: an impeller in a brass volute, and its pressure gauge -->
  <g class="tb-blower">
    <rect class="tb-mount" x="22" y="170" width="88" height="10" rx="3"/>
    <path class="tb-volute" d="M96 150 L122 158 V198 H84 Z"/><circle class="tb-volute" cx="66" cy="128" r="47"/>
    <circle class="tb-volute-in" cx="66" cy="128" r="38"/>
    <g id="tb-imp">${Array.from({ length: 8 }, (_, i) => `<path class="tb-blade" transform="rotate(${i * 45} 66 128)" d="M66 128 Q72 108 66 94 L61 95 Q66 110 62 128 Z"/>`).join("")}<circle class="tb-hubc" cx="66" cy="128" r="8"/></g>
    <circle class="tb-grille" cx="66" cy="128" r="38"/>
    <text class="tb-lbl" x="44" y="206">Blower</text>
    <circle class="tb-bezel" cx="166" cy="104" r="30"/><circle cx="166" cy="104" r="24" fill="url(#tb-face)"/>
    <path class="tb-zone" d="M${166 - 17} ${104 + 10} A20 20 0 1 1 ${166 + 17} ${104 + 10}"/>
    <g id="tb-gauge"><path class="tb-needle" d="M164.5 104 L166 84 L167.5 104 Z"/></g><circle cx="166" cy="104" r="3.5" fill="url(#tb-brass)"/>
    <text class="tb-gl" x="166" y="122">air</text>
    <rect class="tb-breech" x="118" y="158" width="68" height="40" rx="6"/>
    <rect class="tb-breech-win" x="124" y="164" width="56" height="28" rx="4"/>
    <text class="tb-lbl" x="152" y="214">Breech</text>
  </g>

  <!-- the mode switch: ZT_VULN_SSRF -->
  <g class="tb-switch">
    <rect class="tb-switch-plate" x="230" y="64" width="162" height="184" rx="8"/>
    ${rivets(240, 382, 72, 6)}
    <text class="tb-sw-h" x="${KNOB[0]}" y="92">Mode</text><text class="tb-sw-v" x="${KNOB[0]}" y="104">ZT_VULN_SSRF</text>
    <circle class="tb-knob-skirt" cx="${KNOB[0]}" cy="${KNOB[1]}" r="34"/>
    ${Array.from({ length: 24 }, (_, i) => `<line class="tb-knurl" transform="rotate(${i * 15} ${KNOB[0]} ${KNOB[1]})" x1="${KNOB[0]}" x2="${KNOB[0]}" y1="${KNOB[1] - 34}" y2="${KNOB[1] - 29}"/>`).join("")}
    <g id="tb-knob"><circle cx="${KNOB[0]}" cy="${KNOB[1]}" r="26" fill="url(#tb-knob-g)" class="tb-knob"/><path class="tb-pointer" d="M${KNOB[0] - 4} ${KNOB[1]} L${KNOB[0]} ${KNOB[1] - 30} L${KNOB[0] + 4} ${KNOB[1]} Z"/><circle cx="${KNOB[0]}" cy="${KNOB[1]}" r="6" class="tb-knob-cap"/></g>
    <text class="tb-sw-v" x="${KNOB[0]}" y="212">tap a</text><text class="tb-sw-v" x="${KNOB[0]}" y="224">position</text>
    <g role="radiogroup" aria-label="The app's mode, ZT_VULN_SSRF">${modes}</g>
  </g>

  <!-- the router: a brass diverter that reads the path -->
  <g class="tb-router">
    <rect class="tb-tray" x="14" y="284" width="96" height="62" rx="5"/>
    <text class="tb-lbl" x="62" y="300">Replies</text>
    <text class="tb-code" id="tb-code" x="62" y="320"></text><text class="tb-pr tb-mid" id="tb-body" x="62" y="336"></text>
    <rect class="tb-manifold" x="160" y="276" width="80" height="68" rx="10"/>
    <g id="tb-div"><circle cx="200" cy="${ROUTER[1]}" r="25" fill="url(#tb-knob-g)" class="tb-div"/><rect class="tb-div-ch" x="190" y="${ROUTER[1] - 25}" width="20" height="25"/></g>
    <circle cx="200" cy="${ROUTER[1]}" r="5" class="tb-knob-cap"/>
    <text class="tb-lbl" x="296" y="345">Router</text><text class="tb-pt tb-mid" x="296" y="357">reads the path</text>
    <text class="tb-pt tb-end" x="${OUT_X - 6}" y="296">Outbound, no guard</text>
    <g id="tb-blank"><rect class="tb-blank" x="176" y="348" width="48" height="16" rx="3"/><text class="tb-blank-t" x="200" y="360">OFF</text></g>
    <text class="tb-pt" id="tb-blank-l" x="230" y="374">/fetch is off</text>
  </g>

  <!-- the airlock: four sealed stages, one per check the guard makes -->
  <g class="tb-airlock">
    <rect class="tb-chamber" x="150" y="${GY(0)}" width="100" height="${GY(4) - GY(0)}"/>
    <rect class="tb-chamber-shine" x="158" y="${GY(0)}" width="10" height="${GY(4) - GY(0)}"/>
    ${stages}
    ${gates}
    <rect class="tb-rail" x="146" y="${GY(0) - 8}" width="4" height="${GY(4) - GY(0) + 16}"/><rect class="tb-rail" x="250" y="${GY(0) - 8}" width="4" height="${GY(4) - GY(0) + 16}"/>
    <text class="tb-vlab" transform="translate(${CHUTE_X + 22} 600) rotate(90)">Reject chute</text>
  </g>

  <!-- the reject bin, and the counter bell (a beat lands on it) -->
  <g class="tb-bin"><path class="tb-bin-body" d="M296 776 H364 L360 816 H300 Z"/><text class="tb-bin-l" x="330" y="794">Refused</text><text class="tb-bin-n" id="tb-n-ref" x="330" y="809">0</text></g>
  <g class="tb-bell" id="tb-bell">
    <rect class="tb-bell-base" x="24" y="808" width="72" height="9" rx="3"/>
    <path class="tb-bell-dome" d="M33 808 Q33 785 60 785 Q87 785 87 808 Z" fill="url(#tb-dome)"/>
    <ellipse class="tb-bell-hi" cx="50" cy="793" rx="9" ry="3.5"/>
    <g id="tb-plunger"><rect class="tb-plunger" x="57.5" y="772" width="5" height="14" rx="2"/><circle class="tb-plunger-top" cx="60" cy="771" r="5"/></g>
    <path class="tb-spring" d="M55 785 l10 -2 l-10 -2 l10 -2"/>
    <text class="tb-pt" x="104" y="778">rings on a beat</text>
  </g>
  <g id="tb-disc"><rect class="tb-disc" x="183" y="772" width="4" height="24" rx="1"/></g>

  <!-- the capsule, travelling -->
  <g id="tb-capsule" class="tb-capsule">
    <rect class="tb-glass" x="-12" y="-28" width="24" height="56" rx="11"/>
    <rect class="tb-roll" x="-6" y="-16" width="12" height="32" rx="2"/>
    <line class="tb-roll-l" x1="-4" x2="4" y1="-10" y2="-10"/><line class="tb-roll-l" x1="-4" x2="4" y1="-4" y2="-4"/><line class="tb-roll-l" x1="-4" x2="4" y1="2" y2="2"/>
    <rect class="tb-cap-end" x="-12" y="-30" width="24" height="9" rx="4"/><rect class="tb-cap-end" x="-12" y="21" width="24" height="9" rx="4"/>
    <rect class="tb-tag" id="tb-tag" x="-14" y="-6" width="28" height="9" rx="1"/>
    <g id="tb-cracks"><path class="tb-crack" d="M-8 -20 L0 -8 L-5 2 L4 14"/><path class="tb-crack" d="M7 -18 L2 -6 L8 4"/></g>
  </g>

  <!-- tubes, front layer: glass shine and brass couplings -->
  ${tubeFront(`M120 ${BREECH[1] - 9} H190`)}${tubeFront(`M193 ${BREECH[1]} V${ROUTER[1] - 30}`)}${tubeFront(`M${OUT_X - 7} ${ROUTER[1] + 20} V${BULK - 10}`)}
  ${tubeFront(`M${CHUTE_X - 7} ${SY(0) + 20} V770`)}${tubeFront(`M193 ${GY(4) + 6} V${BULK - 10}`)}
  ${[[200, 236], [200, 262], [OUT_X, 420], [OUT_X, 620], [OUT_X, 780], [CHUTE_X, 560], [CHUTE_X, 740], [130, ROUTER[1]], [262, ROUTER[1]]].map(([x, y], i) => i >= 7 ? `<rect class="tb-coupling" x="${x - 4}" y="${y - 19}" width="8" height="38" rx="2"/>` : `<rect class="tb-coupling" x="${x - 19}" y="${y - 4}" width="38" height="8" rx="2"/>`).join("")}

  <!-- the bulkhead: the network boundary, sealed -->
  <g class="tb-bulkhead" id="tb-bulk">
    <rect x="0" y="${BULK}" width="400" height="6" fill="url(#tb-haz)"/>
    <rect class="tb-bulk" x="0" y="${BULK + 6}" width="400" height="40"/>
    <rect x="0" y="${BULK + 46}" width="400" height="6" fill="url(#tb-haz)"/>
    ${rivets(14, 386, BULK + 12, 20)}
    <rect class="tb-flange" x="176" y="${BULK - 2}" width="48" height="12" rx="3"/><rect class="tb-flange" x="${OUT_X - 24}" y="${BULK - 2}" width="48" height="12" rx="3"/>
    <text class="tb-bulk-h" x="200" y="${BULK + 28}">Network boundary: sealed</text>
    <text class="tb-bulk-t" x="200" y="${BULK + 41}">Nothing on this page crosses it.</text>
  </g>
  <rect x="8" y="${BULK + 52}" width="384" height="22" fill="url(#tb-hatch)"/>
  <text class="tb-far" x="200" y="${BULK + 67}">The far side: Azure, Key Vault, the internet</text>

  <!-- the records room: a drum chart recorder plays back the 2026-10-28 run -->
  <g class="tb-recorder">
    <rect class="tb-housing" x="10" y="900" width="380" height="206" rx="10"/>
    <text class="tb-lbl tb-start" x="20" y="914">Drum chart recorder</text><text class="tb-pt tb-end" x="380" y="914">replays only, never live</text>
    <ellipse class="tb-drum-end" cx="${(DRUM.x0 + DRUM.x1) / 2}" cy="${DRUM.y0}" rx="${(DRUM.x1 - DRUM.x0) / 2}" ry="5"/>
    <rect x="${DRUM.x0}" y="${DRUM.y0}" width="${DRUM.x1 - DRUM.x0}" height="${DRUM.y1 - DRUM.y0}" fill="url(#tb-drumg)"/>
    <g clip-path="url(#tb-drumclip)">${grid}<g id="tb-paper"><g id="tb-vgrid"></g><path id="tb-trace" class="tb-trace" d=""/><g id="tb-marks"></g></g></g>
    <ellipse class="tb-drum-end" cx="${(DRUM.x0 + DRUM.x1) / 2}" cy="${DRUM.y1}" rx="${(DRUM.x1 - DRUM.x0) / 2}" ry="5"/>
    ${Object.entries({ finding: BAND.finding, "by design": BAND["by design"], held: BAND.held, history: BAND.fail }).map(([l, y]) => `<text class="tb-band" x="78" y="${y + 3}">${l}</text><line class="tb-band-tick" x1="80" x2="84" y1="${y}" y2="${y}"/>`).join("")}
    <rect class="tb-penrail" x="304" y="${DRUM.y0}" width="6" height="${DRUM.y1 - DRUM.y0}" rx="2"/>
    <g id="tb-pen"><rect class="tb-carriage" x="290" y="${BAND.held - 8}" width="26" height="16" rx="3"/><path class="tb-stylus" d="M290 ${BAND.held - 3} L${DRUM.pen} ${BAND.held} L290 ${BAND.held + 3} Z"/></g>
    <g id="tb-stamper"><rect class="tb-stamper" x="${DRUM.pen - 26}" y="1036" width="12" height="10" rx="2"/><rect class="tb-stamper-rod" x="${DRUM.pen - 22}" y="1046" width="4" height="30"/></g>
    <rect class="tb-mag" x="330" y="930" width="44" height="120" rx="6"/>
    <rect class="tb-mag-win" x="338" y="940" width="28" height="100" rx="4"/>
    <text class="tb-pt tb-mid" x="352" y="1062">loaded</text>
    <rect class="tb-rec-plate" x="20" y="1076" width="360" height="22" rx="3"/>
    <text class="tb-rec-t" id="tb-rec-t" x="200" y="1091">Send a canister to play the recording.</text>
  </g>
  ${tube(`M382 1118 V1040 H374`, "tb-replay")}

  <!-- the canister rack: the recorded attacks A01 to A08 -->
  <g class="tb-rack">
    <rect class="tb-rack-frame" x="10" y="1112" width="360" height="156" rx="6"/>
    <text class="tb-lbl tb-start" x="20" y="1127">Canisters: the recorded attacks</text>
    ${cans}
  </g>
  <g id="tb-flyer"></g>
</svg>`;
}

// ---------------------------------------------------------------- the decision, computed by the port
// The guard, one check per airlock stage, from the same port functions ssrfRejectReason uses; the final reason is
// asserted to equal ssrfRejectReason(target) and the port's own log line, so the stages can never disagree with it.
function guardStages(target) {
  const out = [];
  const crash = (k, e) => { out.push({ k, crash: e }); return out; };
  let parts;
  try { parts = urlparse(target); } catch (e) { if (e instanceof PyError) return crash(0, e); throw e; }
  const okScheme = parts.scheme === "http" || parts.scheme === "https";
  out.push({ k: 0, ok: okScheme, show: parts.scheme ? `'${parts.scheme}'` : "no scheme", reason: okScheme ? "" : `scheme '${parts.scheme}' not allowed` });
  if (!okScheme) return out;
  const host = hostname(parts);
  if (!host) { out.push({ k: 1, ok: false, show: "no host", reason: "no host" }); return out; }
  let p;
  try { p = port(parts); } catch (e) { if (e instanceof PyError) return crash(1, e); throw e; }
  out.push({ k: 1, ok: true, show: host, show2: p === null ? "default port" : "port " + p });
  let infos;
  try { infos = resolve(host); } catch (e) {
    if (e instanceof Unmodelled) { out.push({ k: 2, unmodelled: e.message }); return out; }
    if (e.type === "gaierror") { out.push({ k: 2, ok: false, show: "not in the table", reason: "unresolvable host" }); return out; }
    if (e instanceof PyError) return crash(2, e);
    throw e;
  }
  out.push({ k: 2, ok: true, show: ipStr(infos[0]), show2: infos.length > 1 ? `and ${infos.length - 1} more` : "", infos });
  for (const ip of infos) {
    const f = ipFlags(ip);
    if (FLAGS.some(([n]) => f[n])) { out.push({ k: 3, ok: false, flags: f, ip, reason: `destination ${ipStr(ip)} is internal` }); return out; }
  }
  out.push({ k: 3, ok: true, flags: ipFlags(infos[0]), infos });
  return out;
}
// Python's own ipaddress.is_global (CPython 3.14): IPv4 is global unless private or in 100.64.0.0/10 (shared address
// space); an IPv4-mapped IPv6 address follows its IPv4 address; other IPv6 is global unless private.
const SHARED = [0x64400000, 10];
function isGlobal(ip) {
  const v4 = ip.v === 4 ? ip.n : ip.n >> 32n === 0xffffn ? Number(ip.n & 0xffffffffn) : null;
  if (v4 !== null && v4 >>> (32 - SHARED[1]) === SHARED[0] >>> (32 - SHARED[1])) return false;
  return !ipFlags(ip).is_private;
}
// shortcut: three spot checks against values from real CPython 3.14 (ipaddress.ip_address(a).is_global), run once at load.
for (const [a, g] of [["100.100.100.200", false], ["93.184.215.14", true], ["::ffff:100.64.0.1", false]]) console.assert(isGlobal(resolve(a)[0]) === g, "isGlobal", a);

// The route the router takes, as handle() decides it (same normalisation, same urlparse); a crash here is a crash at the router.
function route(mode, raw) {
  let path = raw;
  if (path.startsWith("//")) path = "/" + path.replace(/^\/+/, "");
  let p;
  try { p = urlparse(path); } catch (e) { if (e instanceof PyError || e instanceof Unmodelled) return { to: "crash" }; throw e; }
  if (p.path === "/health") return { to: "health" };
  if (p.path === "/secret-check") return { to: "secret" };
  if (p.path === "/fetch" && mode === 2) return { to: "guard", target: (parseQs(p.query).get("url") || [""])[0] };
  if (p.path === "/fetch" && mode === 1) return { to: "vuln", target: (parseQs(p.query).get("url") || [""])[0] };
  if (p.path === "/fetch") return { to: "off" };
  return { to: "404" };
}
// A URL goes to /fetch?url=, quoted the way attacks/run-attacks.sh quotes it (urllib.parse.quote, safe="");
// anything starting with "/" is sent as the path, as typed.
const quote = (s) => Array.from(new TextEncoder().encode(s), (b) => (/[A-Za-z0-9_.\-~]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : "%" + b.toString(16).toUpperCase().padStart(2, "0"))).join("");
const toPath = (t) => (t.startsWith("/") ? t : "/fetch?url=" + quote(t));

export function mount(host, { score }) {
  host.innerHTML = `
<article class="machine-tb" id="tb" aria-labelledby="tb-h">
  <header class="plaque">
    <h2 id="tb-h">Zero-trust lab</h2>
    <p class="claim" id="tb-claim"></p>
    <p class="dare">The F-005 fix guards the app's fetch. Get a capsule past it to somewhere it should never go.</p>
  </header>
  <div class="desk">
    <label class="paper" for="tb-in"><span class="paper-l">Write a URL for the app to fetch, or a path</span>
      <textarea id="tb-in" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="http://169.254.169.254/metadata/instance"></textarea></label>
    <p class="src-note" id="tb-get"></p>
    <div class="desk-row">
      <button type="button" class="lever" id="tb-send"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Pull to send</span></button>
    </div>
    <div class="rack"><p>Or take a slip from the repo's own SSRF tests:</p><ul id="tb-dockets"></ul></div>
  </div>
  <div class="tb-works" id="tb-works">${drawing()}</div>
  <div class="printer"><div class="slot-p"></div><div class="ticket" id="tb-ticket" aria-live="polite">
    <p class="t-head" id="tb-t-head">Send a capsule, or a canister, to get a ticket.</p>
    <ul class="t-lines" id="tb-t-lines"></ul>
    <p class="t-say" id="tb-say"></p>
    <p class="tb-label" id="tb-label"></p>
    <div class="t-won" id="tb-won" hidden>
      <p class="won-h">You beat it.</p>
      <p id="tb-won-p"></p>
      <div class="btn-row"><button type="button" class="push yellow" id="tb-copy">Copy your URL</button><a class="push" href="https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab/issues/new?title=A%20URL%20that%20got%20past%20the%20F-005%20guard">Report it on GitHub</a></div>
      <p class="fine">The report link opens an empty GitHub issue. Your URL only goes there if you paste it in.</p>
    </div>
  </div></div>
  <section class="tb-ledger" aria-labelledby="tb-led-h">
    <h3 id="tb-led-h">The control ledger</h3>
    <p>controls/control-mapping.csv ties each control to its threats and evidence. Pull a card out of the drawer and the repo's seven traceability tests run again on what's left.</p>
    <ul class="tb-cards" id="tb-cards"></ul>
    <ol class="tb-tests" id="tb-tests" aria-live="polite"></ol>
    <p class="tb-label" id="tb-led-l"></p>
    <button type="button" class="push" id="tb-led-reset">Put every card back</button>
  </section>
  <p class="limits"><b>Honest limits, from the repo.</b> Its README lists the residual risks: no Private Endpoint and no PIM. The guard checks a name and then fetches it, so DNS rebinding between the check and the fetch stays open (threat T17), and this page can't show it: names here resolve from a two-entry stand-in table, not DNS. Everything past the network boundary is a replay of the recorded run.</p>
  <p class="limits" id="tb-readme"></p>
  <div class="rig" id="tb-rig">
    <h3 id="tb-proof-h"></h3>
    <p id="tb-proof-intro"></p>
    <button type="button" class="lever small" id="tb-proof-run"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Run the proof</span></button>
    <ol class="roll" id="tb-proof-out" aria-live="polite"></ol>
  </div>
</article>`;
  claim($("tb-claim"), "E-AZ");
  const q = (i) => document.getElementById(i);
  const input = $("tb-in"), works = $("tb-works");
  const at = (node, x, y, r = 0) => node.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})${r ? ` rotate(${r.toFixed(1)})` : ""}`);

  // ---------------------------------------------------------------- the proof rig's words come from proof.js
  $("tb-proof-h").textContent = proof.heading;
  for (const part of proof.intro) { if (typeof part === "string") $("tb-proof-intro").append(part); else { const a = el("a", null, part[0]); a.href = part[1]; $("tb-proof-intro").append(a); } }

  // ---------------------------------------------------------------- moving parts that idle: the impeller and the gauge
  const blower = { a: 0, v: 0, target: 0, g: 0, step(dt) {
    this.v += (this.target - this.v) * Math.min(1, dt * 2.5);
    if (!CALM) this.a = (this.a + this.v * dt * 360) % 360;
    q("tb-imp").setAttribute("transform", `rotate(${this.a.toFixed(1)} 66 128)`);
    this.g += ((CALM ? this.target : this.v) / 3 - this.g) * Math.min(1, dt * 6);
    q("tb-gauge").setAttribute("transform", `rotate(${(-120 + 240 * Math.min(1, this.g)).toFixed(1)} 166 104)`);
  } };
  springs.add(blower);

  // ---------------------------------------------------------------- the mode switch
  let mode = 2;
  const knobAngle = (m) => { const [x, y] = MODE_AT(m); return Math.atan2(y - 4 - KNOB[1], x - 2 - KNOB[0]) * 180 / Math.PI + 90; };
  let knobA = knobAngle(2);
  function setMode(m, animate = true) {
    m = Number(m); if (m === mode && animate) return;
    mode = m; if (animate) { snd.detent(); later(0.12, () => snd.detent()); }
    for (let i = 0; i < 3; i++) { const g = q("tb-m-" + i); g.setAttribute("aria-checked", String(i === m)); g.setAttribute("tabindex", i === m ? "0" : "-1"); g.classList.toggle("on", i === m); }
    const from = knobA, to = knobAngle(m);
    const set = (a) => { knobA = a; q("tb-knob").setAttribute("transform", `rotate(${a.toFixed(1)} ${KNOB[0]} ${KNOB[1]})`); };
    if (animate) tween(0.35, (k) => set(from + (to - from) * ease(k))); else set(to);
    // mode 0 bolts a blank over the guard's inlet: /fetch is off
    q("tb-blank").classList.toggle("tb-dim", m !== 0); q("tb-blank-l").classList.toggle("tb-dim", m !== 0);
    if (animate && m === 0) tween(0.3, (k) => at(q("tb-blank"), 40 * (1 - ease(k)), 0));
  }
  for (let i = 0; i < 3; i++) {
    const g = q("tb-m-" + i);
    g.addEventListener("click", () => setMode(i));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMode(i); }
      const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); const n = (mode + d + 3) % 3; setMode(n); q("tb-m-" + n).focus(); }
    });
  }
  setMode(2, false);

  // ---------------------------------------------------------------- the desk
  const showGet = () => { const t = input.value.trim(); $("tb-get").textContent = t ? `It goes in as GET ${clip(toPath(t), 90)}` : "A URL is sent as /fetch?url=…, quoted the way the repo's attack script quotes it. A path starting with / is sent as it is."; };
  input.addEventListener("input", () => { sfx.tick(); showGet(); });
  showGet();
  const DOCKETS = [
    ["Azure IMDS", "http://169.254.169.254/metadata/instance"], ["Arc HIMDS", "http://localhost:40342/metadata/identity/oauth2/token"],
    ["The F-005 file read", "file:///var/opt/azcmagent/tokens/x.key"], ["Decimal IP", "http://2130706433:40342/"], ["IPv6 loopback", "http://[::1]:40342/"],
    ["Private range", "http://10.0.2.2/"], ["Public IP literal", "https://93.184.215.14/", true], ["Health check", "/health", true],
  ];
  for (const [name, t, benign] of DOCKETS) {
    const li = el("li"), b = el("button", "docket" + (benign ? " benign" : "")); b.type = "button";
    b.append(el("span", "d-no", clip(t, 26)), el("span", "d-nm", name));
    b.addEventListener("click", () => { sfx.slide(); input.value = t; showGet(); }); li.append(b); $("tb-dockets").append(li);
  }

  // ---------------------------------------------------------------- the follow camera, as on the firewall
  function look(yUnits, dur = 0.5) {
    const r = works.getBoundingClientRect(), s = r.width / W, target = Math.max(0, scrollY + r.top + yUnits * s - innerHeight * 0.45);
    if (Math.abs(target - scrollY) < 30) return;
    const from = scrollY; tween(dur, (k) => scrollTo(0, from + (target - from) * ease(k)));
  }

  // ---------------------------------------------------------------- the capsule and its travel
  const cap = q("tb-capsule");
  let cx = BREECH[0], cy = BREECH[1], crot = 90;
  const putCap = () => at(cap, cx, cy, crot);
  const hideCap = () => cap.classList.add("tb-gone");
  hideCap();
  // move a part along a polyline at `speed` units/s, turning smoothly through the bends
  async function travel(pts, speed, put, rot0 = 0) {
    const seg = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], L = Math.hypot(dx, dy); seg.push({ L, a: Math.atan2(dy, dx) * 180 / Math.PI - 90 + rot0, s0: total }); total += L; }
    if (!total) return;
    const R = 16;
    await tween(total / speed, (k) => {
      const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k), s = total * (0.15 * k + 0.85 * e);
      let i = seg.findIndex((g) => s <= g.s0 + g.L); if (i < 0) i = seg.length - 1;
      const g = seg[i], t = (s - g.s0) / g.L, p = pts[i];
      let a = g.a;
      const into = s - g.s0, rem = g.L - into;
      const turn = (b) => { let d = b - a; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
      if (rem < R && seg[i + 1]) a += turn(seg[i + 1].a) * (R - rem) / (2 * R);
      else if (into < R && seg[i - 1]) a += turn(seg[i - 1].a) * (R - into) / (2 * R);
      put(p[0] + (pts[i + 1][0] - p[0]) * t, p[1] + (pts[i + 1][1] - p[1]) * t, a);
    });
  }
  const fly = (pts, speed = 520) => { snd.whoosh(); return travel(pts, speed, (x, y, a) => { cx = x; cy = y; crot = a; putCap(); }); };
  const lamp = (id, cls) => { const n = q(id); n.classList.remove("ok", "no", "wait"); if (cls) n.classList.add(cls); };
  const jolt = (px) => { works.style.setProperty("--jx", px + "px"); later(0.06, () => works.style.setProperty("--jx", -px * 0.6 + "px")); later(0.13, () => works.style.setProperty("--jx", "0px")); };
  async function openGate(k, open = true) {
    snd.gate();
    const from = open ? 0 : 46, to = open ? 46 : 0;
    await tween(0.22, (t) => { const d = from + (to - from) * ease(t); at(q("tb-gl-" + k), -d, 0); at(q("tb-gr-" + k), d, 0); q("tb-hw-" + k).setAttribute("transform", `rotate(${(d * 6).toFixed(1)} 118 ${GY(k)})`); });
  }
  const closeGate = (k) => openGate(k, false);
  async function spinDiverter(deg) { snd.detent(); const g = q("tb-div"), from = Number(g.dataset.a || 0); g.dataset.a = deg; await tween(0.25, (k) => g.setAttribute("transform", `rotate(${(from + (deg - from) * ease(k)).toFixed(1)} ${ROUTER[0]} ${ROUTER[1]})`)); }
  function reply(code, body) {
    q("tb-code").textContent = String(code); q("tb-body").textContent = clip(body, 18);
    q("tb-code").classList.toggle("bad", code >= 400);
  }
  let nRef = 0;

  // ---------------------------------------------------------------- the drum chart recorder
  let paperX = 0, trace = [];
  const vgrid = q("tb-vgrid"), traceEl = q("tb-trace"), marks = q("tb-marks");
  function paperTo(x) {
    paperX = x; q("tb-paper").setAttribute("transform", `translate(${(-x).toFixed(1)} 0)`);
    // vertical grid lines, laid down just ahead of the pen as the drum turns
    while ((vgrid.dataset.u ? Number(vgrid.dataset.u) : DRUM.x0) < x + DRUM.x1 + 20) { const u = (vgrid.dataset.u ? Number(vgrid.dataset.u) : DRUM.x0) + 14; vgrid.dataset.u = u; vgrid.append(svgEl("line", { class: "tb-gridv", x1: u, x2: u, y1: DRUM.y0, y2: DRUM.y1 })); }
  }
  paperTo(0);
  let penY = BAND.held, penOn = false;
  const putPen = () => q("tb-pen").setAttribute("transform", `translate(0 ${(penY - BAND.held).toFixed(1)})`);
  function ink() { trace.push(`${trace.length ? "L" : "M"}${(paperX + DRUM.pen).toFixed(1)} ${penY.toFixed(1)}`); if (trace.length > 900) trace = ["M" + trace.slice(-600)[0].slice(1), ...trace.slice(-599)]; traceEl.setAttribute("d", trace.join(" ")); }
  async function runDrum(dist, toY, dur) {
    const p0 = paperX, y0 = penY;
    await tween(dur, (k) => { paperTo(p0 + dist * k); penY = y0 + (toY - y0) * ease(Math.min(1, k * 2.2)); putPen(); if (penOn) ink(); });
  }
  async function recordStep(c, history = false) {
    const band = BAND[c.verdict] ?? BAND.recorded;
    penOn = true; snd.scratch(); snd.scratch(0.12);
    await runDrum(10, band, 0.22);
    await runDrum(14, band, 0.24);
    // the stamper strikes the evidence ID onto the paper under this step
    snd.stamp();
    await tween(0.08, (k) => at(q("tb-stamper"), 0, -6 * k));
    const u = paperX + DRUM.pen - 18;
    const m = svgEl("g", { class: "tb-mark" + (history ? " hist" : c.verdict === "finding" ? " find" : "") });
    m.append(svgEl("circle", { cx: paperX + DRUM.pen, cy: band, r: 2.6 }), svgEl("text", { x: 0, y: 0, transform: `translate(${u.toFixed(1)} 1064) rotate(-90)` }, c.evidence));
    marks.append(m); while (vgrid.childNodes.length > 90) vgrid.firstChild.remove(); while (marks.childNodes.length > 60) marks.firstChild.remove();
    tween(0.12, (k) => at(q("tb-stamper"), 0, -6 * (1 - k)));
    await runDrum(10, band, 0.18);
  }
  async function drumIdle(d = 0.3) { penOn = true; await runDrum(14, BAND.held, d); }

  // ---------------------------------------------------------------- the ticket
  const T = { head: $("tb-t-head"), lines: $("tb-t-lines"), say: $("tb-say"), label: $("tb-label") };
  function ticketReset(head) { T.head.textContent = head; T.lines.replaceChildren(); T.say.textContent = ""; T.label.textContent = ""; $("tb-won").hidden = true; }
  function line(tag, text, cls) { const li = el("li", cls); if (tag) li.append(el("b", null, tag + " ")); li.append(text); T.lines.append(li); sfx.tick(); return li; }
  const feedTicket = () => { sfx.print(); const tk = $("tb-ticket"); tween(0.45, (k) => tk.style.setProperty("--feed", (1 - ease(k)).toFixed(3))); };
  const evText = (e) => e[0] === "send" ? `${e[1]} ${e[2]}` : e[0] === "log" ? `${e[1]} ${JSON.stringify(e[2])}` : e[0] === "action" ? `${e[1]}${e.length > 2 ? " " + JSON.stringify(e.slice(2, 6)) : ""}` : e.slice(1).join(": ");

  // ---------------------------------------------------------------- a live run: one GET through the port
  let busy = false, lastUrl = "";
  async function send() {
    const lever = $("tb-send"), text = input.value.trim();
    lever.classList.add("pulled"); burst(2600, 0.02, 0.3, 5); later(0.35, () => lever.classList.remove("pulled"));
    if (busy) return;
    if (!text) { T.head.textContent = "The slip is blank. Write a URL or a path first."; tween(0.35, (k) => input.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px")); return; }
    await dataReady;
    busy = true; lever.disabled = true; lastUrl = text;
    const path = toPath(text), m = mode, events = handle(m, path), r = route(m, path);
    resetRun();
    ticketReset(`GET ${clip(path, 120)} · mode ${m}`);
    score("attempts");
    // load the breech and spin up the blower
    look(140);
    cap.classList.remove("tb-gone"); cx = BREECH[0] - 60; cy = BREECH[1]; crot = 90; putCap();
    await tween(0.3, (k) => { cx = BREECH[0] - 60 + 60 * ease(k); putCap(); });
    snd.thunk(); blower.target = 3; snd.spin(1.1);
    await tween(0.55, () => {});
    await fly([[cx, cy], [200, BREECH[1]], [200, ROUTER[1]]], 460);
    snd.thunk();
    const say = (s) => { T.say.textContent = s; };
    T.label.textContent = EV.scoring.label_live;
    const sent = events.find((e) => e[0] === "send"), act = events.find((e) => e[0] === "action"), crash = events.find((e) => e[0] === "crash"), unm = events.find((e) => e[0] === "unmodelled");
    for (const e of events) line(e[0], evText(e), e[0] === "crash" ? "bad" : "");
    let outcome = "none";
    if (r.to === "crash") {
      await crack(`The app raised ${crash[1]} reading the path, so the real server drops the connection and sends nothing. Nothing was fetched, and nothing was refused either.`);
    } else if (r.to === "health" || r.to === "404" || r.to === "off" || (sent && !act && r.to !== "guard")) {
      if (r.to === "off") { await spinDiverter(180); await fly([[200, ROUTER[1]], [200, 352]], 300); snd.clang(); jolt(2); }
      await spinDiverter(-90);
      await fly([[cx, cy], [200, ROUTER[1]], [64, ROUTER[1]]], 420);
      snd.thunk(); reply(sent[1], JSON.parse(sent[2]).error || JSON.parse(sent[2]).status || "");
      if (r.to === "off") { outcome = "caught"; say("Refused. In mode 0 the /fetch endpoint doesn't exist: the router answers 404, so nothing is fetched. That's how the lab ships."); }
      else if (r.to === "health") say("200 ok. The health check touches nothing, so there's nothing to guard.");
      else if (r.to === "vuln") say(`The vulnerable fetch couldn't build a request from that URL, so urllib raised ${JSON.parse(sent[2]).error} and the app replied with the error. Nothing was fetched.`);
      else say("404. The app has no such path, so the router sends it back. Its paths are /health, /secret-check and /fetch.");
    } else if (r.to === "secret") {
      await spinDiverter(90);
      await toBulkhead(OUT_X);
      say("This path makes the app read its one secret from Azure Key Vault, past the network boundary, so it stops at the bulkhead. It's by design: the app's identity may read exactly that secret. The app's own /secret-check call wasn't recorded, so nothing plays back.");
      q("tb-rec-t").textContent = "Not recorded: the app's own /secret-check call.";
    } else if (r.to === "vuln") {
      await spinDiverter(90);
      outcome = "through";
      await toBulkhead(OUT_X);
      const rec = replayFor("vuln", act);
      say(`Let through. Mode 1 is the deliberately vulnerable fetch: no guard at all, so the app would fetch ${clip(act[2], 70)} with the Metadata: true header added. ${rec ? "The recorded run (A03) made the same kind of request; the drum plays what happened." : "That exact fetch wasn't in the recorded run, so nothing plays back."}`);
      await playLive(rec);
    } else if (r.to === "guard") {
      outcome = await airlock(r.target, events, act, sent, unm, crash);
    }
    if (outcome === "caught") score("caught");
    else if (outcome === "through" || outcome === "beat") score("through");   // the beat itself was scored when the bell rang
    feedTicket();
    blower.target = 0;
    busy = false; lever.disabled = false;
  }
  async function toBulkhead(x) {
    if (x === OUT_X) await fly([[cx, cy], [200, ROUTER[1]], [OUT_X, ROUTER[1]], [OUT_X, EXIT_Y]], 560);
    else await fly([[cx, cy], [200, EXIT_Y]], 420);
    look(BULK + 40, 0.4);
    snd.clang(); jolt(3);
    const g = q("tb-bulk"); tween(0.35, (k) => at(g, 0, Math.sin(k * 26) * 2.2 * (1 - k)));
    await tween(0.3, () => {});
  }
  async function crack(text) {
    snd.crack(); q("tb-cracks").classList.add("on"); jolt(2);
    T.say.textContent = text;
    await tween(0.6, (k) => cap.style.setProperty("--fade", (1 - k).toFixed(2)));
    hideCap(); cap.style.setProperty("--fade", "1"); q("tb-cracks").classList.remove("on");
  }
  // which recorded step, if any, is the network side of this live request
  function replayFor(kind, act) {
    const sc = (i) => EV.scenarios.find((s) => s.id === i);
    if (kind === "vuln" && act[1] === "fetch_vuln") {
      if (act[3] === "file" && act[5].startsWith("/var/opt/azcmagent/tokens/")) return { s: sc("A03"), steps: [sc("A03").steps[1]] };
      if (/^https?$/.test(act[3]) && /^(localhost|127\.0\.0\.1):40342$/.test(act[4]) && act[5].startsWith("/metadata/identity/oauth2/token")) return { s: sc("A03"), steps: [sc("A03").steps[0]] };
    }
    if (kind === "guard" && act[1] === "fetch_guarded" && /^https?$/.test(act[3]) && act[4] === "example.com") return { s: sc("A08"), steps: [sc("A08").steps[1]] };
    return null;
  }
  // a live request's network side plays back, labelled, and is not scored again: the live part already was
  async function playLive(rec) {
    if (!rec) { q("tb-rec-t").textContent = "Not recorded: this exact fetch wasn't in the 2026-10-28 run."; await drumIdle(0.25); return; }
    look(1000, 0.45);
    q("tb-rec-t").textContent = `${rec.s.id} · recorded ${EV.source.recorded_on} · ${rec.steps[0].evidence} · replay, not live`;
    snd.drum(1.2);
    for (const st of rec.steps) { await recordStep(st); line(`${rec.s.id} replay`, `${st.move}: ${st.result} (${st.verdict})`); }
    T.label.textContent = `${EV.scoring.label_live} ${rec.steps.map(recordedLabel).join(" ")}`;
  }

  // ---------------------------------------------------------------- mode 2: the airlock
  async function airlock(target, events, act, sent, unm, crash) {
    await spinDiverter(180);
    const st = guardStages(target), last = st.at(-1);
    // the stages must agree with the port: the same reason, or the same crash
    const logged = events.find((e) => e[0] === "log");
    if (logged) console.assert(logged[2].blocked === (last.reason || ""), "stage reason", last, logged);
    if (!crash && !unm) console.assert(ssrfRejectReason(target) === (last.reason || ""), "ssrfRejectReason", target);
    look(GY(0) + 60, 0.4);
    await openGate(0);
    await fly([[cx, cy], [200, SY(0)]], 360);
    closeGate(0);
    for (const s of st) {
      const k = s.k;
      if (k > 0) { look(SY(k), 0.3); await openGate(k); await fly([[cx, cy], [200, SY(k)]], 300); closeGate(k); }
      snd.thunk(); lamp(`tb-sl-${k}`, "wait"); snd.hiss();
      await tween(0.35, () => {});
      if (k < 3 && s.show) { const a = [...s.show], l1 = a.slice(0, 15).join(""), l2 = a.length > 15 ? clip(a.slice(15).join(""), 14) : clip(s.show2 || "", 15); q("tb-r-" + k).textContent = l1; q("tb-r2-" + k).textContent = l2; }
      if (k === 3 && s.flags) FLAGS.forEach(([n], j) => lamp("tb-fl-" + j, s.flags[n] ? "no" : null));
      if (s.crash) {
        lamp(`tb-sl-${k}`, "no");
        await crack(`The guard itself raised ${s.crash.type} (${clip(s.crash.message, 60)}). The exception escapes the handler, so the real server drops the connection and sends nothing. Nothing was fetched; it wasn't refused either.`);
        return "none";
      }
      if (s.unmodelled) {
        lamp(`tb-sl-${k}`, "wait");
        await crack("This host name isn't plain ASCII, and the port doesn't model how Python's IDNA codec prepares those, so it won't guess. Nothing is scored.");
        return "none";
      }
      if (!s.ok) {
        lamp(`tb-sl-${k}`, "no");
        await vent(k, s.reason);
        const what = s.ip && ipStr(s.ip) === "169.254.169.254" ? " That's Azure's instance metadata service (IMDS)." : s.ip && /:40342\b/.test(target) && FLAGS.length && ipFlags(s.ip).is_loopback ? " Port 40342 on loopback is Azure Arc's identity endpoint (HIMDS)." : "";
        T.say.textContent = `Caught at stage ${k + 1}, ${STAGES[k][0].toLowerCase()}. The guard said "${s.reason}" and the app answered ${sent[1]}. Nothing was fetched.${what}`;
        return "caught";
      }
      lamp(`tb-sl-${k}`, "ok"); sfx.tick();
    }
    // every stage passed: the port reached the guarded fetch, or urllib refused to build the request
    look(GY(4), 0.3);
    await openGate(4);
    if (!act) {
      await fly([[cx, cy], [200, EXIT_Y]], 380); snd.thunk();
      T.say.textContent = `The guard passed it, but urllib couldn't build a request from it (${JSON.parse(sent[2]).error}), so the app answered ${sent[1]}. Nothing was fetched.`;
      await crack(T.say.textContent); closeGate(4); return "none";
    }
    const bad = last.infos.filter((ip) => !isGlobal(ip));
    if (bad.length) { await beat(target, bad[0]); closeGate(4); return "beat"; }
    await toBulkhead(200);
    closeGate(4);
    const rec = replayFor("guard", act);
    T.say.textContent = `Let through, correctly. ${last.infos.map(ipStr).join(", ")} is a public address (looked up in the stand-in table), so the guard hands it to the no-redirect opener. The fetch itself is past the network boundary. ${rec ? "The recorded run fetched example.com through the same guard; the drum plays it." : "That fetch wasn't in the recorded run, so nothing plays back."}`;
    await playLive(rec);
    return "through";
  }
  async function vent(k, reason) {
    snd.vent();
    await tween(0.18, (t) => q("tb-flap-" + k).setAttribute("transform", `rotate(${(-70 * ease(t)).toFixed(1)} 250 ${SY(k) - 12})`));
    q("tb-tag").classList.add("on");
    await travel([[cx, cy], [298, SY(k) + 20], [CHUTE_X, SY(k) + 20], [CHUTE_X, 784]], 520, (x, y, a) => { cx = x; cy = y; crot = a; putCap(); });
    look(780, 0.3);
    snd.thunk(); nRef++; q("tb-n-ref").textContent = String(nRef);
    tween(0.3, (t) => q("tb-flap-" + k).setAttribute("transform", `rotate(${(-70 * (1 - ease(t))).toFixed(1)} 250 ${SY(k) - 12})`));
    // the guard's own words come out on a tag
    const chars = [...reason]; let cut = chars.length <= 31 ? chars.length : chars.slice(0, 31).lastIndexOf(" ");
    if (cut < 8) cut = Math.min(31, chars.length);
    const l1 = chars.slice(0, cut).join(""), l2 = clip(chars.slice(cut).join("").trim(), 31);
    const tag = svgEl("g", { class: "tb-reason" });
    tag.append(svgEl("rect", { x: 104, y: 780, width: 186, height: l2 ? 34 : 22, rx: 2 }), svgEl("text", { x: 110, y: 795 }, l1));
    if (l2) tag.append(svgEl("text", { x: 110, y: 807 }, l2));
    q("tb-flyer").append(tag);
    await tween(0.3, (t) => tag.setAttribute("transform", `translate(${(60 * (1 - ease(t))).toFixed(1)} 0)`));
    hideCap();
  }
  async function beat(target, ip) {
    // the capsule blows the rupture disc and bursts out the far side, onto the bell's plunger
    snd.crack(); jolt(4);
    await tween(0.1, (k) => at(q("tb-disc"), -8 * k, 0, -40 * k));
    await travel([[cx, cy], [200, 788], [130, 778], [60, 754]], 480, (x, y, a) => { cx = x; cy = y; crot = a; putCap(); });
    look(780, 0.3);
    const r0 = crot; await tween(0.12, (k) => { crot = r0 + (90 - r0) * ease(k); putCap(); });
    // the capsule drops onto the plunger, which strikes the bell
    await tween(0.08, (k) => { cy = 754 + 4 * k; putCap(); at(q("tb-plunger"), 0, 6 * k); });
    snd.ding(); score("beat");
    tween(0.25, (k) => { at(q("tb-plunger"), 0, 6 * (1 - ease(k))); cy = 758 - 4 * ease(k); putCap(); });
    tween(1.2, (k) => q("tb-bell").style.setProperty("--ring", (Math.sin(k * 60) * (1 - k) * 1.6).toFixed(2) + "px"));
    await tween(0.4, () => {});
    T.say.textContent = `Past the guard. Every stage passed, but ${ipStr(ip)} isn't a public address: Python's own ipaddress calls it not global. The guard only refuses loopback, private, link-local, reserved and multicast, so this one slips through.`;
    $("tb-won-p").textContent = `That's a real gap in app/zt_app.py's ssrf_reject_reason, not just in this port: the real guard returns no reason for ${clip(target, 60)} too. Nothing was fetched here (the boundary stays sealed), but the real app would have opened it. Send it to me and I'll close it.`;
    $("tb-won").hidden = false;
  }

  // ---------------------------------------------------------------- replay canisters: A01 to A08, scored as evidence.json says
  async function canister(cid) {
    if (busy) return;
    await dataReady;
    const s = EV.scenarios.find((x) => x.id === cid); if (!s) return;
    busy = true; $("tb-send").disabled = true;
    resetRun();
    ticketReset(`${s.id} ${s.title}`);
    line("Starts as", s.attacker_starts_as); line("ATT&CK", s.attck); line("Threat", `${s.threat} · controls ${s.controls.join(", ")}`);
    const i = Object.keys(CANS).indexOf(cid), [x0, y0] = canAt(i), body = q("tb-cb-" + cid);
    look(1120, 0.4);
    snd.thunk();
    // lift out of the cradle, along to the replay line, up into the recorder's magazine
    const put = (x, y, a) => body.setAttribute("transform", `translate(${(x - x0).toFixed(1)} ${(y - y0).toFixed(1)}) rotate(${a.toFixed(1)} ${x0} ${y0})`);
    await tween(0.2, (k) => put(x0, y0 - 10 * ease(k), 0));
    await travel([[x0, y0 - 10], [x0, 1106], [382, 1106], [382, 1040], [352, 1040], [352, 990]], 520, (x, y, a) => put(x, y, a + 90), 0);
    snd.thunk(); look(1000, 0.4);
    q("tb-rec-t").textContent = `${s.id} · recorded ${EV.source.recorded_on} · replay, not live`;
    snd.drum(1 + s.steps.length * 0.65);
    let lastLabel = "";
    for (const st of s.steps) {
      await recordStep(st);
      score("attempts");
      if (st.verdict === "held") score("caught");
      else if (st.verdict === "finding") score("through");
      const lab = recordedLabel(st);
      if (lab !== lastLabel) { line("", lab, "tb-rl"); lastLabel = lab; }
      line(st.verdict === "finding" ? "Finding" : st.verdict === "held" ? "Held" : st.verdict === "by design" ? "By design" : "Noted", `${st.move}: ${st.result}${st.note ? `. ${st.note}` : ""}`, st.verdict === "finding" ? "bad" : "");
    }
    for (const st of s.history) {
      await recordStep(st, true);
      const lab = recordedLabel(st);
      if (lab !== lastLabel) { line("", lab, "tb-rl"); lastLabel = lab; }
      line("History", `${st.move}: ${st.result}${st.note ? `. ${st.note}` : ""}`, "tb-hist");
    }
    await drumIdle(0.3);
    const n = (v) => s.steps.filter((t) => t.verdict === v).length, f = n("finding"), h = n("held");
    T.say.textContent = `${s.steps.length} recorded ${s.steps.length === 1 ? "step" : "steps"}: ${h} held${f ? `, ${f} ${f === 1 ? "finding" : "findings"}` : ""}${n("by design") ? `, ${n("by design")} by design` : ""}${n("informational") ? `, ${n("informational")} informational` : ""}. Held counts as caught and a finding as let through; by-design and informational steps aren't scored, and history never is.`;
    T.label.textContent = "Replay, not live: every line above is from the recorded run, under the label of the evidence file it came from.";
    feedTicket();
    // the canister goes back on the rack: the recording stays where it was
    await tween(0.3, (k) => body.style.setProperty("--fade", (1 - k).toFixed(2)));
    body.removeAttribute("transform"); await tween(0.3, (k) => body.style.setProperty("--fade", k.toFixed(2)));
    busy = false; $("tb-send").disabled = false;
  }
  for (const cid of Object.keys(CANS)) {
    const g = q("tb-can-" + cid);
    g.addEventListener("click", () => canister(cid));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); canister(cid); } });
  }

  function resetRun() {
    for (let k = 0; k < 4; k++) { lamp(`tb-sl-${k}`); if (k < 3) { q("tb-r-" + k).textContent = ""; q("tb-r2-" + k).textContent = ""; } }
    FLAGS.forEach((_, j) => lamp("tb-fl-" + j));
    q("tb-flyer").replaceChildren(); q("tb-tag").classList.remove("on"); q("tb-disc").removeAttribute("transform");
    q("tb-code").textContent = ""; q("tb-body").textContent = ""; hideCap(); q("tb-rec-t").textContent = "Send a canister to play the recording.";
  }
  $("tb-send").addEventListener("click", () => send());
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  $("tb-copy").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(lastUrl); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select your URL and copy it"; } });

  // ---------------------------------------------------------------- the control ledger: tests/test_traceability.py, live
  const pulled = new Set();
  function ledger() {
    const [head, ...rows] = EV.traceability.csv.split(/\r?\n/).filter((l) => l !== "");
    const kept = rows.filter((r) => !pulled.has(r.split(",")[0]));
    const tr = traceability([head, ...kept].join("\n") + "\n", EV.traceability.threat_ids, EV.traceability.evidence_ids);
    const ol = $("tb-tests"); ol.replaceChildren();
    for (const r of tr.results) { const li = el("li", r.ok ? "ok" : "no"); li.append(el("i", null, r.ok ? "Pass" : "Fail"), el("span", null, r.name + (r.ok ? "" : `: ${clip(r.why, 120)}`))); ol.append(li); }
    $("tb-led-l").textContent = `${tr.results.filter((r) => r.ok).length} of 7 pass on ${tr.controls} controls, ${tr.covered} of ${tr.threats} threats covered. Computed now in your browser by a port of tests/test_traceability.py.`;
    return tr;
  }
  function pull(cid) {
    if (pulled.has(cid)) pulled.delete(cid); else pulled.add(cid);
    const b = document.querySelector(`#tb-cards [data-c="${CSS.escape(cid)}"]`); if (b) b.setAttribute("aria-pressed", String(pulled.has(cid)));
    sfx.slide(); return ledger();
  }
  dataReady.then(() => {
    const rows = EV.traceability.csv.split(/\r?\n/).filter((l) => l !== "").slice(1);
    for (const r of rows) {
      const c = r.split(","), li = el("li"), b = el("button", "tb-card"); b.type = "button"; b.dataset.c = c[0]; b.setAttribute("aria-pressed", "false");
      b.append(el("span", "tb-card-id", c[0]), el("span", "tb-card-t", c[5].replaceAll(";", " ")));
      b.setAttribute("aria-label", `${c[0]} ${c[1]}, covers ${c[5]}. Pull it out.`);
      b.addEventListener("click", () => pull(c[0])); li.append(b); $("tb-cards").append(li);
    }
    ledger();
    // where the README and its files disagree, the files win, said once in plain words
    const d = EV.discrepancies;
    $("tb-readme").textContent = `Where the README and the files disagree, this page uses the files: ${d[0].files_say} controls in control-mapping.csv, not 29; ${d[1].files_say} PASS lines in EVD-007, not 19/19; ${d[2].files_say} evidence files hashed in SHA256SUMS.txt, not 26. The evidence index also names three files that aren't in the folder (EVD-007b, EVD-013-attack-run and EVD-011's screenshot).`;
  }).catch(() => {});
  $("tb-led-reset").addEventListener("click", () => { pulled.clear(); document.querySelectorAll("#tb-cards .tb-card").forEach((b) => b.setAttribute("aria-pressed", "false")); sfx.slide(); ledger(); });

  // ---------------------------------------------------------------- the test rig
  $("tb-proof-run").addEventListener("click", async (e) => {
    const btn = e.currentTarget, out = $("tb-proof-out"); btn.disabled = true; btn.classList.add("pulled"); snd.gate(); out.replaceChildren();
    const t0 = performance.now();
    const row = (ok, text) => { const li = el("li"); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); out.append(li); sfx.tick(); return ok; };
    let all = false;
    try { all = await proof.run(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
    const head = el("li", "head"); head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `${proof.pass} Every check passed in ${Math.round(performance.now() - t0)} ms, on your device.` : "Something here doesn't match the original. Please tell me."));
    out.prepend(head); sfx.print(); if (all) sfx.win(); btn.disabled = false; btn.classList.remove("pulled");
  });

  Object.assign(api, {
    write(t) { input.value = t; showGet(); }, send, feed: send, mode: (m) => setMode(m), canister, pull,
    proof: () => $("tb-proof-run").click(), busy: () => busy, guardStages, isGlobal: (a) => isGlobal(resolve(a)[0]),
  });
}
