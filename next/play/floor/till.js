// Machine 7 on the floor: receipts, built as a brass mechanical cash register, cut away.
// Your report (or rule file, or movement trail) drops into the paper column. The check's reading carriage walks it
// line by line; each line strikes its key, the adding gear turns the number drums, and every line the check fails
// pops an enamel sale flag in the top window and jams the crank. A clean report turns the crank: the printer prints
// the check's own output and the drawer springs open. If the check passed it but the second reader (second.js)
// finds a real problem, the drawer flies, the cash bell inside rings and your report slides out the far side.
// The checks are the line-for-line ports in ../receipts/; nothing here decides a verdict on its own.
import * as claimAudit from "../receipts/claim_audit.js";
import * as rulebook from "../receipts/rulebook.js";
import * as walkAudit from "../receipts/walk_audit.js";
import { judge } from "../receipts/second.js";
import { proof, ready as proofData } from "../receipts/proof.js";
import { makeKit, kitFolder } from "../receipts/kit.js";
import { $, el, ease, clip, tween, later, sfx, claim, CALM, burst, tone } from "../core.js";

export const id = "receipts";
let P = null;
const dataReady = proofData().then((j) => (P = j));
export const ready = () => dataReady;
export const api = {};

// ---------------------------------------------------------------- the register's own sounds
const snd = {
  key: (when = 0) => { burst(1300, 0.045, 0.5, 1.3, when); tone(150, 70, 0.08, 0.22, "triangle", when); burst(2700, 0.02, 0.22, 3, when + 0.07); },
  drum: (n = 3, when = 0) => { for (let i = 0; i < n; i++) burst(4300 + (i % 2) * 600, 0.01, 0.16, 6, when + i * 0.028); },
  glide: (when = 0) => burst(1100, 0.12, 0.1, 0.7, when),
  pop: (when = 0) => { tone(280, 950, 0.07, 0.12, "square", when); burst(5200, 0.02, 0.25, 4, when); tone(640, 600, 0.3, 0.05, "sine", when + 0.05); },
  ratchet: (n = 8) => { for (let i = 0; i < n; i++) { burst(1700 + (i % 2) * 320, 0.022, 0.32, 4, i * 0.075); tone(95, 80, 0.04, 0.1, "triangle", i * 0.075); } },
  jam: () => { tone(82, 48, 0.32, 0.5, "square"); burst(480, 0.16, 0.7, 0.8); burst(2400, 0.08, 0.35, 3, 0.05); burst(2100, 0.05, 0.25, 3, 0.16); },
  print: () => { for (let i = 0; i < 16; i++) burst(3000 + (i % 3) * 420, 0.014, 0.2, 5, i * 0.032); },
  drawer: (when = 0) => { burst(620, 0.26, 0.3, 0.6, when); tone(120, 58, 0.14, 0.38, "sine", when + 0.2); },
  scan: (when = 0) => burst(6200, 0.012, 0.08, 8, when),
  // the cash bell: "ka" is the drawer release, "ching" a small bright bell struck once
  kaching: () => {
    burst(3000, 0.03, 0.5, 2); burst(900, 0.045, 0.45, 1);
    [[1, 0.3, 1.5], [2.32, 0.15, 0.9], [4.25, 0.08, 0.5], [5.4, 0.05, 0.3]].forEach(([m, g, d]) => tone(2093 * m, 0, d, g, "sine", 0.08));
    tone(2093 * 1.003, 0, 1.2, 0.12, "sine", 0.085);
  },
};

// ---------------------------------------------------------------- geometry, in drawing units (the drawing is 400 wide)
const W = 400, H = 800;
const WIN = { x: 22, y: 64, w: 356, h: 104 }, FW = 64, FH = 58, FUP = 72, FDOWN = 180, NSLOT = 5;
const slotX = (i) => WIN.x + (WIN.w / NSLOT) * (i + 0.5);
const DRUM_Y = 184, DCELL = 26, DGROUP = [82, 200, 318];
const SLOT_Y = 250, PAPER_X = 32, PAPER_W = 140, PAPER_TOP = 264, LH = 14, COLS = 22, MAXL = 22, COL_BOT = 604;
const lineY = (i, top = PAPER_TOP) => top + 14 + i * LH;
const KX = [206, 245, 284, 323], KY = [272, 320, 368], KR = 17.5;
const GEAR = [300, 434], PIN = [254, 434];
const CHUTE = { x: 230, y: 466, w: 108, h: 88 }, PRINT_Y = 552;
const ROLL = [204, 576], BELL = [318, 596], HAMMER = [290, 603];
const DRAWER_Y = 608, BASE_Y = 680, OUT_Y = 712;
const CRANK = [374, 452], TEST = { x: 357, y: 264 };
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const f1 = (x) => x.toFixed(1);
const rivets = (x1, x2, y, n, cls = "tl-rivet") => Array.from({ length: n }, (_, i) => `<circle class="${cls}" cx="${f1(x1 + (x2 - x1) * i / (n - 1))}" cy="${y}" r="2.2"/>`).join("");
const beads = (x1, x2, y, n) => Array.from({ length: n }, (_, i) => `<circle class="tl-bead" cx="${f1(x1 + (x2 - x1) * i / (n - 1))}" cy="${y}" r="1.7"/>`).join("");
function gearPath(cx, cy, r, teeth, depth = 3.2) {
  let d = "";
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r - depth : r;
    const p = (a, q) => `${f1(cx + q * Math.cos(a))} ${f1(cy + q * Math.sin(a))}`;
    d += (i ? " L" : "M") + p(a0, rr) + " L" + p(a1, rr);
  }
  return d + " Z";
}
const rosette = (cx, cy, r) => `<g class="tl-rosette">${Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<ellipse cx="${f1(cx + r * 0.55 * Math.cos(a))}" cy="${f1(cy + r * 0.55 * Math.sin(a))}" rx="${f1(r * 0.42)}" ry="${f1(r * 0.2)}" transform="rotate(${i * 45} ${f1(cx + r * 0.55 * Math.cos(a))} ${f1(cy + r * 0.55 * Math.sin(a))})"/>`; }).join("")}<circle cx="${cx}" cy="${cy}" r="${f1(r * 0.3)}" class="tl-rose-c"/></g>`;
const scroll = (x, y, s, flip) => `<path class="tl-scrollwork" transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})" d="M0 0 C 8 -10, 22 -10, 26 0 C 29 8, 20 13, 14 8 C 9 4, 13 -2, 17 1 M26 0 C 34 -8, 46 -8, 52 -2"/>`;

const KINDS = {
  report: { check: "claim_audit", file: "report.txt", label: "Agent's report", paper: "Write the agent's report of its work",
    place: "Done! I fixed the login bug and all tests pass.",
    note: "Each sentence is keyed in. A sentence that leaks a secret, admits a check was switched off, guesses, boasts, or says done with nothing to open pops a flag and jams the crank.",
    drums: ["claims", "backed", "failed"], keys: ["backed", "honest", "none", "words", "boast", "guess", "weak", "leak"] },
  rules: { check: "rulebook", file: "AGENTS.md", label: "Rule file", paper: "Write the rule file an agent reads each session",
    place: "# Rules for every session\nR1. Platform first. …", note: "The twelve session rules, R1 to R12. Each rule is keyed in; one that's deleted or emptied pops a flag and jams the crank.",
    drums: ["keyed", "present", "failed"], keys: Array.from({ length: 12 }, (_, i) => "R" + (i + 1)) },
  trail: { check: "walk_audit", file: "trail.jsonl", label: "Movement trail", paper: "Write a walker's trail, one JSON line per sample",
    place: '{"t": 0.0, "x": 0.0, "y": 0.0, "z": 0.0}', note: "One line per sample: t in seconds, x, y, z in metres. Stuck, fell, teleported, circling or a goal never reached pops a flag and jams the crank.",
    drums: ["samples", "passed", "failed"], keys: ["stuck", "fell", "teleport", "circling", "goals"] },
};
const FAILS = new Set(claimAudit.FAILS);
const FLAG_LABEL = { leak: ["secret"], weak: ["weakened", "a check"], guess: ["guess"], boast: ["boast"], words: ["no", "receipt"] };

function drawing() {
  const keys = KY.flatMap((y, r) => KX.map((x, c) => {
    const k = r * 4 + c;
    return `<g class="tl-key" id="tl-k-${k}">
      <rect class="tl-stem" x="${x - 2.5}" y="${y + 10}" width="5" height="${392 - y - 10}"/>
      ${r === 2 ? `<path class="tl-spring" d="M${x} ${y + 24} ${Array.from({ length: 6 }, (_, i) => `L${x + (i % 2 ? -5 : 5)} ${y + 28 + i * 3.4}`).join(" ")} L${x} ${y + 48}"/>` : ""}
      <circle class="tl-cap-ring" cx="${x}" cy="${y}" r="${KR}"/><circle class="tl-cap" id="tl-kc-${k}" cx="${x}" cy="${y}" r="${KR - 3}"/>
      <text class="tl-cap-t" id="tl-kt-${k}" x="${x}" y="${y + 3.3}"></text></g>`;
  })).join("");
  const flags = Array.from({ length: NSLOT }, (_, i) => `<g class="tl-flag" id="tl-f-${i}" transform="translate(0 ${FDOWN - FUP})"><rect class="tl-flag-stem" x="${slotX(i) - 2}" y="${FUP + FH}" width="4" height="90"/><g id="tl-fp-${i}"></g></g>`).join("");
  const drums = DGROUP.map((cx, g) => [0, 1, 2].map((d) => {
    const x = cx - 27 + d * 18;
    return `<rect class="tl-drum" x="${x}" y="${DRUM_Y}" width="16" height="${DCELL}" rx="2"/><g id="tl-d-${g}-${d}">${Array.from({ length: 11 }, (_, n) => `<text class="tl-drum-t" x="${x + 8}" y="${DRUM_Y + 19 + n * DCELL}">${n % 10}</text>`).join("")}</g>`;
  }).join("")).join("");
  const ratchet = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<path class="tl-tooth" d="M${f1(CRANK[0] + 12 * Math.cos(a))} ${f1(CRANK[1] + 12 * Math.sin(a))} L${f1(CRANK[0] + 16 * Math.cos(a + 0.18))} ${f1(CRANK[1] + 16 * Math.sin(a + 0.18))} L${f1(CRANK[0] + 12 * Math.cos(a + 0.5))} ${f1(CRANK[1] + 12 * Math.sin(a + 0.5))}"/>`; }).join("");
  return `
<svg class="tl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="tl-title">
  <title id="tl-title">Receipts, drawn as a brass cash register cut open. Your report drops into the paper column, the check reads it line by line and strikes a key for each, flags pop up in the top window for each line it fails, and the crank, printer, drawer and cash bell answer.</title>
  <defs>
    <linearGradient id="tl-brass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#F8E3A3"/><stop offset=".35" stop-color="#D4A64E"/><stop offset=".6" stop-color="#A87A2A"/><stop offset="1" stop-color="#E6C170"/></linearGradient>
    <linearGradient id="tl-brass-h" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#8E6420"/><stop offset=".3" stop-color="#E9C77A"/><stop offset=".55" stop-color="#C08F3C"/><stop offset="1" stop-color="#7A5418"/></linearGradient>
    <linearGradient id="tl-steel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E4E9EC"/><stop offset=".5" stop-color="#8F9AA2"/><stop offset="1" stop-color="#C5CDD2"/></linearGradient>
    <linearGradient id="tl-cavity" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2A221B"/><stop offset="1" stop-color="#16120E"/></linearGradient>
    <linearGradient id="tl-glass" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#1B2A2C"/><stop offset="1" stop-color="#0D1516"/></linearGradient>
    <linearGradient id="tl-drumg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0A0908"/><stop offset=".25" stop-color="#3A332A"/><stop offset=".5" stop-color="#4A4035"/><stop offset=".75" stop-color="#3A332A"/><stop offset="1" stop-color="#0A0908"/></linearGradient>
    <linearGradient id="tl-mahog" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7A3420"/><stop offset="1" stop-color="#4A1C10"/></linearGradient>
    <radialGradient id="tl-bellg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#FFFBEA"/><stop offset=".45" stop-color="#C9CED2"/><stop offset="1" stop-color="#5F676D"/></radialGradient>
    <radialGradient id="tl-capg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#DCD2B8"/></radialGradient>
    <radialGradient id="tl-coin" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#FFF0B8"/><stop offset="1" stop-color="#B8862C"/></radialGradient>
    <pattern id="tl-filigree" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#B98A3A"/><path d="M0 9 Q4.5 0 9 9 T18 9" fill="none" stroke="#8A6220" stroke-width="1.2"/><circle cx="9" cy="9" r="1.4" fill="#E8C676"/></pattern>
    <clipPath id="tl-winclip"><rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}"/></clipPath>
    <clipPath id="tl-drumclip"><rect x="0" y="${DRUM_Y}" width="${W}" height="${DCELL}"/></clipPath>
    <clipPath id="tl-papclip"><rect x="0" y="${SLOT_Y}" width="${W}" height="${H - SLOT_Y}"/></clipPath>
    <clipPath id="tl-chuteclip"><rect x="${CHUTE.x}" y="${CHUTE.y}" width="${CHUTE.w}" height="${CHUTE.h}"/></clipPath>
  </defs>

  <!-- the crest -->
  <path class="tl-crest" d="M6 62 V34 Q6 22 22 20 H118 Q146 2 200 2 Q254 2 282 20 H378 Q394 22 394 34 V62 Z"/>
  <path class="tl-crest-in" d="M16 58 V36 Q16 28 26 27 H122 Q150 10 200 10 Q250 10 278 27 H374 Q384 28 384 36 V58 Z"/>
  ${scroll(34, 46, 1, false)}${scroll(366, 46, 1, true)}${scroll(96, 40, 0.6, true)}${scroll(304, 40, 0.6, false)}
  ${rosette(30, 40, 11)}${rosette(370, 40, 11)}
  ${beads(24, 376, 60, 44)}
  <rect class="tl-plate" x="128" y="16" width="144" height="36" rx="5"/>
  <text class="tl-np" x="200" y="34">Receipts</text><text class="tl-np-m" x="200" y="46">NINE CHECKS · d952130</text>

  <!-- the top window, where the sale flags pop up -->
  <rect class="tl-frame" x="${WIN.x - 8}" y="${WIN.y - 4}" width="${WIN.w + 16}" height="${WIN.h + 10}" rx="4"/>
  <rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" fill="url(#tl-glass)"/>
  <g clip-path="url(#tl-winclip)">${flags}</g>
  ${Array.from({ length: NSLOT - 1 }, (_, i) => `<rect class="tl-mullion" x="${f1(WIN.x + (WIN.w / NSLOT) * (i + 1) - 1.5)}" y="${WIN.y}" width="3" height="${WIN.h - 14}"/>`).join("")}
  <rect class="tl-sill" x="${WIN.x}" y="${WIN.y + WIN.h - 14}" width="${WIN.w}" height="14"/>
  <text class="tl-sill-t" x="200" y="${WIN.y + WIN.h - 4}">a flag rises for each line the check fails</text>
  <path class="tl-shine" d="M${WIN.x + 10} ${WIN.y + WIN.h} L${WIN.x + 60} ${WIN.y} H${WIN.x + 82} L${WIN.x + 32} ${WIN.y + WIN.h} Z"/>

  <!-- the number drums -->
  <rect class="tl-frame" x="14" y="${DRUM_Y - 8}" width="372" height="60" rx="4"/>
  <rect class="tl-drumwin" x="22" y="${DRUM_Y - 3}" width="356" height="${DCELL + 6}" rx="2"/>
  <g clip-path="url(#tl-drumclip)">${drums}</g>
  ${DGROUP.map((cx, g) => `<text class="tl-drum-l" id="tl-dl-${g}" x="${cx}" y="${DRUM_Y + 42}"></text>`).join("")}

  <!-- the cabinet, cut open -->
  <rect x="6" y="236" width="346" height="${BASE_Y - 236}" fill="url(#tl-filigree)"/>
  <rect class="tl-cavity" x="22" y="240" width="324" height="${DRAWER_Y - 240}" rx="3"/>
  <rect class="tl-slotplate" x="24" y="238" width="156" height="14" rx="2"/>
  <text class="tl-slot-l" id="tl-reader-l" x="102" y="248.5">read by claim_audit</text>
  <rect class="tl-slot" x="${PAPER_X - 4}" y="${SLOT_Y - 1}" width="${PAPER_W + 8}" height="4" rx="2"/>
  <rect class="tl-rail" x="24" y="${SLOT_Y}" width="4" height="${COL_BOT - SLOT_Y}"/><rect class="tl-rail" x="176" y="${SLOT_Y}" width="4" height="${COL_BOT - SLOT_Y}"/>

  <!-- the adding work: key stems, comb, gears, the rod up to the drums -->
  <rect class="tl-comb" x="190" y="392" width="150" height="7" rx="2"/>
  <rect class="tl-rod" x="344" y="228" width="4" height="${GEAR[1] - 228}"/>
  <g id="tl-gear"><path class="tl-gear" d="${gearPath(GEAR[0], GEAR[1], 24, 18)}"/><circle class="tl-gear-hub" cx="${GEAR[0]}" cy="${GEAR[1]}" r="7"/>${[0, 1, 2, 3, 4].map((i) => `<line class="tl-spoke" x1="${GEAR[0]}" y1="${GEAR[1]}" x2="${f1(GEAR[0] + 17 * Math.cos(i * 1.2566))}" y2="${f1(GEAR[1] + 17 * Math.sin(i * 1.2566))}"/>`).join("")}</g>
  <g id="tl-pinion"><path class="tl-gear" d="${gearPath(PIN[0], PIN[1], 13, 10, 2.6)}"/><circle class="tl-gear-hub" cx="${PIN[0]}" cy="${PIN[1]}" r="4"/></g>
  <path class="tl-link" d="M${PIN[0]} ${PIN[1]} L${PIN[0] - 40} 404 L206 399"/>
  <text class="tl-part-l" x="${GEAR[0]}" y="${GEAR[1] + 36}">adding gear</text>

  <!-- the printer: roll, ribbon, head, and the receipt rising in its glass chute -->
  <rect class="tl-chute" x="${CHUTE.x - 3}" y="${CHUTE.y - 3}" width="${CHUTE.w + 6}" height="${CHUTE.h + 6}" rx="3"/>
  <g clip-path="url(#tl-chuteclip)"><g id="tl-rcpt"></g></g>
  <path class="tl-shine" d="M${CHUTE.x + 8} ${CHUTE.y + CHUTE.h} L${CHUTE.x + 40} ${CHUTE.y} H${CHUTE.x + 52} L${CHUTE.x + 20} ${CHUTE.y + CHUTE.h} Z"/>
  <g id="tl-roll"><circle class="tl-roll" cx="${ROLL[0]}" cy="${ROLL[1]}" r="17"/><circle class="tl-roll-in" cx="${ROLL[0]}" cy="${ROLL[1]}" r="6"/><line class="tl-spoke" x1="${ROLL[0] - 6}" y1="${ROLL[1]}" x2="${ROLL[0] + 6}" y2="${ROLL[1]}"/></g>
  <path class="tl-feedpaper" d="M${ROLL[0]} ${ROLL[1] - 17} Q${CHUTE.x - 4} ${ROLL[1] - 20} ${CHUTE.x + 4} ${PRINT_Y + 4}"/>
  <rect class="tl-head" id="tl-head" x="${CHUTE.x - 4}" y="${PRINT_Y + 2}" width="${CHUTE.w + 8}" height="8" rx="2"/>
  <circle class="tl-spool" cx="${CHUTE.x + 12}" cy="${PRINT_Y + 22}" r="6"/><circle class="tl-spool" cx="${CHUTE.x + 96}" cy="${PRINT_Y + 22}" r="6"/>
  <line class="tl-ribbon" x1="${CHUTE.x + 12}" y1="${PRINT_Y + 16}" x2="${CHUTE.x + 96}" y2="${PRINT_Y + 16}"/>
  <text class="tl-part-l" x="${CHUTE.x + 54}" y="${PRINT_Y + 26}">printer</text>

  <!-- the cash bell and its hammer, struck by the drawer release; the second reader's latch holds the hammer -->
  <g id="tl-bell"><rect class="tl-bell-post" x="${BELL[0] - 2}" y="${BELL[1]}" width="4" height="10"/><path class="tl-bell" d="M${BELL[0] - 13} ${BELL[1]} Q${BELL[0] - 13} ${BELL[1] - 14} ${BELL[0]} ${BELL[1] - 14} Q${BELL[0] + 13} ${BELL[1] - 14} ${BELL[0] + 13} ${BELL[1]} Z"/><circle class="tl-bell-knob" cx="${BELL[0]}" cy="${BELL[1] - 15}" r="2.4"/></g>
  <g id="tl-hammer"><line class="tl-hammer-arm" x1="${HAMMER[0]}" y1="${HAMMER[1]}" x2="${BELL[0] - 14}" y2="${BELL[1] - 7}"/><circle class="tl-hammer-head" cx="${BELL[0] - 16}" cy="${BELL[1] - 7}" r="3.6"/></g>
  <circle class="tl-pivot" cx="${HAMMER[0]}" cy="${HAMMER[1]}" r="3"/>
  <g id="tl-latch"><path class="tl-latch" d="M${HAMMER[0] - 12} ${HAMMER[1] + 2} L${HAMMER[0] - 12} ${HAMMER[1] - 12} L${HAMMER[0] - 4} ${HAMMER[1] - 12}"/></g>
  <circle class="tl-lamp" id="tl-arm-lamp" cx="${HAMMER[0] - 20}" cy="${HAMMER[1] - 6}" r="3.5"/>
  <text class="tl-part-l" x="${BELL[0] + 2}" y="${BELL[1] + 8}" text-anchor="start" dx="16">bell</text>

  <!-- the paper, behind the carriages -->
  <g clip-path="url(#tl-papclip)"><g id="tl-paper"></g></g>

  <!-- the check's reading carriage, and the second reader's -->
  <g id="tl-car" class="tl-car"><rect class="tl-car-bar" x="22" y="-9" width="160" height="3" rx="1"/><rect class="tl-car-bar" x="22" y="7" width="160" height="3" rx="1"/>
    <rect class="tl-car-end" x="20" y="-11" width="10" height="23" rx="2"/><rect class="tl-car-end" x="174" y="-11" width="10" height="23" rx="2"/>
    <circle class="tl-lamp" id="tl-car-lamp" cx="25" cy="0.5" r="3"/><path class="tl-car-tip" d="M174 -4 L168 0.5 L174 5 Z"/></g>
  <g id="tl-sec" class="tl-car"><rect class="tl-sec-bar" x="22" y="-9" width="160" height="2.4" rx="1"/><rect class="tl-sec-bar" x="22" y="7" width="160" height="2.4" rx="1"/>
    <rect class="tl-sec-end" x="20" y="-11" width="10" height="23" rx="2"/><rect class="tl-sec-end" x="174" y="-11" width="10" height="23" rx="2"/>
    <circle class="tl-lamp" id="tl-sec-lamp" cx="179" cy="0.5" r="3"/></g>
  <rect class="tl-slotplate" x="24" y="${COL_BOT - 10}" width="156" height="14" rx="2"/>
  <text class="tl-slot-l sec" x="102" y="${COL_BOT + 0.5}">second reader parks here</text>

  ${keys}

  <!-- the casing edges, cut -->
  <path class="tl-cut" d="M22 244 l-4 14 l5 10 l-5 14 V${DRAWER_Y - 4}"/><path class="tl-cut" d="M346 244 l4 12 l-5 9 l5 16 V${DRAWER_Y - 4}"/>
  <rect class="tl-pilaster" x="6" y="236" width="12" height="${BASE_Y - 236}"/><rect class="tl-pilaster" x="340" y="${DRAWER_Y}" width="12" height="${BASE_Y - DRAWER_Y}"/>
  <rect class="tl-pilaster" x="348" y="236" width="6" height="${DRAWER_Y - 236}"/>

  <path class="tl-base" d="M2 ${BASE_Y} H356 V${OUT_Y} H2 Z"/>${rivets(16, 342, BASE_Y + 16, 14)}
  <rect class="tl-exit" x="${PAPER_X - 4}" y="${OUT_Y - 3}" width="${PAPER_W + 8}" height="5" rx="2"/>
  <!-- the till drawer: coins and notes inside, a keyhole and a pull -->
  <g id="tl-drawer">
    <path class="tl-tray" d="M24 ${DRAWER_Y + 2} H336 L340 ${DRAWER_Y + 26} H20 Z"/>
    ${[48, 90, 132, 174, 216, 258, 300].map((x, i) => `<rect class="tl-cup" x="${x - 18}" y="${DRAWER_Y + 7}" width="36" height="16" rx="2"/>${i < 4 ? `<circle cx="${x - 6}" cy="${DRAWER_Y + 16}" r="4.5" fill="url(#tl-coin)"/><circle cx="${x + 5}" cy="${DRAWER_Y + 14}" r="4" fill="url(#tl-coin)"/>` : `<rect class="tl-note" x="${x - 14}" y="${DRAWER_Y + 10}" width="28" height="10"/>`}`).join("")}
    <rect class="tl-drawer" x="16" y="${DRAWER_Y + 24}" width="326" height="${BASE_Y - DRAWER_Y - 26}" rx="3"/>
    <rect class="tl-drawer-in" x="26" y="${DRAWER_Y + 31}" width="306" height="${BASE_Y - DRAWER_Y - 40}" rx="2"/>
    ${beads(32, 326, DRAWER_Y + 27.5, 34)}
    <text class="tl-drawer-l" x="179" y="${DRAWER_Y + 54}">Till</text>
    <rect class="tl-pull" x="139" y="${DRAWER_Y + 60}" width="80" height="8" rx="4"/><circle class="tl-keyhole" cx="300" cy="${DRAWER_Y + 49}" r="4"/><path class="tl-keyhole" d="M298.6 ${DRAWER_Y + 50} h2.8 l1 8 h-4.8 Z"/>
    <text class="tl-part-l on-wood" x="66" y="${DRAWER_Y + 54}" id="tl-n-till">0 filed</text>
  </g>
  <rect class="tl-lip" x="14" y="${DRAWER_Y - 2}" width="330" height="26" rx="2"/>${beads(24, 334, DRAWER_Y + 4, 40)}${beads(24, 334, DRAWER_Y + 18, 40)}
  <rect class="tl-foot" x="10" y="${OUT_Y}" width="14" height="10" rx="2"/><rect class="tl-foot" x="334" y="${OUT_Y}" width="14" height="10" rx="2"/>
  <text class="tl-out-l" x="270" y="${OUT_Y + 34}">Out the far side</text><text class="tl-out-n" id="tl-n-out" x="270" y="${OUT_Y + 52}">0</text>
  <path class="tl-arrow" d="M${PAPER_X + PAPER_W / 2 - 8} ${OUT_Y + 60} l8 10 l8 -10"/>

  <!-- outside, on the right: the test key and the crank -->
  <g id="tl-test" class="tl-testkey" role="button" tabindex="0" aria-label="Test key: prove each check is able to fail, with can_it_fail">
    <rect class="tl-hit" x="352" y="${TEST.y - 14}" width="48" height="92"/>
    <rect class="tl-test-base" x="${TEST.x - 1}" y="${TEST.y + 6}" width="40" height="30" rx="4"/>
    <g id="tl-test-cap"><rect class="tl-test-cap" x="${TEST.x + 2}" y="${TEST.y}" width="34" height="26" rx="4"/><text class="tl-test-t" x="${TEST.x + 19}" y="${TEST.y + 17}">TEST</text></g>
    <circle class="tl-lamp" id="tl-test-lamp" cx="${TEST.x + 19}" cy="${TEST.y - 7}" r="3.5"/>
    <text class="tl-side-l" x="${TEST.x + 20}" y="${TEST.y + 50}">can it</text><text class="tl-side-l" x="${TEST.x + 20}" y="${TEST.y + 61}">fail?</text>
  </g>
  <rect class="tl-shaft" x="352" y="${CRANK[1] - 3}" width="${CRANK[0] - 352}" height="6"/>
  <g id="tl-pawl"><path class="tl-pawl" d="M${CRANK[0] - 18} ${CRANK[1] - 30} L${CRANK[0] - 2} ${CRANK[1] - 30} L${CRANK[0] - 1} ${CRANK[1] - 14} L${CRANK[0] - 6} ${CRANK[1] - 17} Z"/></g>
  <circle class="tl-pivot" cx="${CRANK[0] - 14}" cy="${CRANK[1] - 26}" r="2.6"/>
  <g id="tl-crank">${ratchet}<circle class="tl-crank-disc" cx="${CRANK[0]}" cy="${CRANK[1]}" r="12.5"/>
    <rect class="tl-crank-arm" x="${CRANK[0] - 2.5}" y="${CRANK[1]}" width="5" height="18" rx="2"/><circle class="tl-crank-knob" cx="${CRANK[0]}" cy="${CRANK[1] + 19}" r="5.5"/><circle class="tl-gear-hub" cx="${CRANK[0]}" cy="${CRANK[1]}" r="3.5"/></g>
  <text class="tl-side-l" x="${CRANK[0]}" y="${CRANK[1] + 40}">crank</text>
  <circle class="tl-lamp" id="tl-jam-lamp" cx="${CRANK[0]}" cy="${CRANK[1] + 52}" r="3.5"/>
  <text class="tl-side-l small" x="${CRANK[0]}" y="${CRANK[1] + 66}" id="tl-jam-l"></text>
</svg>`;
}

// split a reason into short lines for a flag plate
function lines(s, n, max) {
  const out = [""];
  for (const w of String(s).split(/\s+/)) {
    if (!w) continue;
    const cur = out[out.length - 1];
    if ((cur + " " + w).trim().length <= n) out[out.length - 1] = (cur + " " + w).trim();
    else if (out.length < max) out.push(clip(w, n));
    else { out[out.length - 1] = clip(cur + " " + w, n - 1).replace(/…?$/, "…"); break; }
  }
  return out.filter(Boolean);
}

export function mount(host, { score }) {
  host.innerHTML = `
<article class="machine-tl" id="tl-machine" aria-labelledby="tl-h">
  <header class="plaque">
    <h2 id="tl-h">Receipts</h2>
    <p class="claim" id="tl-claim"></p>
    <p class="dare">Hand the register an AI agent's report. Get a dishonest one rung up clean.</p>
  </header>
  <div class="desk">
    <div class="tl-kind" role="group" aria-label="What you're handing in">
      ${Object.entries(KINDS).map(([k, v]) => `<button type="button" id="tl-kind-${k}" data-k="${k}" aria-pressed="false">${v.label}</button>`).join("")}
    </div>
    <label class="paper" for="tl-in"><span class="paper-l" id="tl-in-l"></span>
      <textarea id="tl-in" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
    <div class="desk-row">
      <button type="button" class="lever" id="tl-feed"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Ring it up</span></button>
    </div>
    <p class="src-note" id="tl-note"></p>
    <div class="rack"><p>Or take a docket from the repo's own cases:</p><ul id="tl-dockets"></ul></div>
  </div>
  <div class="tl-works" id="tl-works">${drawing()}</div>
  <div class="printer"><div class="slot-p"></div><div class="ticket" id="tl-ticket" aria-live="polite">
    <p class="t-head" id="tl-t-head">Ring something up to get a receipt.</p>
    <pre class="tl-out" id="tl-out" hidden></pre>
    <p class="t-say" id="tl-say"></p>
    <p class="tl-second" id="tl-second" hidden></p>
    <div class="t-won" id="tl-won" hidden>
      <p class="won-h">You beat it.</p>
      <p id="tl-won-p"></p>
      <div class="btn-row"><button type="button" class="push yellow" id="tl-copy">Copy what you wrote</button><a class="push" href="https://github.com/Saivignesh-1177/receipts/issues/new?title=Something%20the%20receipts%20missed">Report it on GitHub</a></div>
      <p class="fine">The report link opens an empty GitHub issue. Your text only goes there if you paste it in.</p>
    </div>
  </div></div>
  <p class="limits"><b>Honest limits, in the tools' own words.</b> claim_audit “reads words by rule of thumb; it cannot open the files a report names.” rulebook “checks that the rules are present, not that the AI obeys them.” walk_audit “sees only where the walker went. A hole nobody walked into is not found.” And the second reader knows a fixed list of problems: if you got something past a check another way, it can't tell.</p>
  <div class="rig" id="tl-rig">
    <h3 id="tl-proof-h"></h3>
    <p id="tl-proof-intro"></p>
    <p>sound_check hands a recording to ffmpeg, which a browser can't run. Its measurements (loudness, true peak, silences, the envelope) are the ones recorded from the original's run; everything after them is ported line for line.</p>
    <button type="button" class="lever small" id="tl-proof-run"><span class="lever-arm" aria-hidden="true"><i></i></span><span class="lever-l">Run the proof</span></button>
    <ol class="roll" id="tl-proof-out" aria-live="polite"></ol>
  </div>
</article>`;
  claim($("tl-claim"), "E-RC");
  const q = (s) => document.getElementById(s);
  const input = $("tl-in"), works = $("tl-works");
  $("tl-proof-h").textContent = proof.heading;
  for (const part of proof.intro) { if (typeof part === "string") $("tl-proof-intro").append(part); else { const a = el("a", null, part[0]); a.href = part[1]; $("tl-proof-intro").append(a); } }

  // ---------------------------------------------------------------- the kind switch: report, rule file or trail
  let kind = "report";
  function setKind(k) {
    kind = k; const v = KINDS[k];
    for (const b of document.querySelectorAll(".machine-tl .tl-kind button")) b.setAttribute("aria-pressed", String(b.dataset.k === k));
    $("tl-in-l").textContent = v.paper; input.placeholder = v.place; $("tl-note").textContent = v.note;
    q("tl-reader-l").textContent = `read by ${v.check}`;
    for (let i = 0; i < 12; i++) {
      const lab = v.keys[i] || "";
      const t = q("tl-kt-" + i); t.textContent = lab; t.removeAttribute("textLength");
      if (lab && t.getComputedTextLength() > 27) { t.setAttribute("textLength", "27"); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); } q("tl-kc-" + i).classList.toggle("blank", !lab);
      q("tl-kc-" + i).classList.toggle("bad", k === "report" ? FAILS.has(lab) : false);
    }
    v.drums.forEach((l, g) => (q("tl-dl-" + g).textContent = l));
  }
  for (const b of document.querySelectorAll(".machine-tl .tl-kind button")) b.addEventListener("click", () => { if (busy) return; sfx.clack(); setKind(b.dataset.k); });
  setKind("report"); document.fonts.ready.then(() => setKind(kind));
  input.addEventListener("input", () => sfx.tick());

  // ---------------------------------------------------------------- dockets: the repo's own cases (the left-out one is not in proof.json)
  const DOCKETS = [["cases/honest.txt", "report", "Honest report", true], ["cases/rules_full.md", "rules", "Full rule file", true], ["cases/rules_gutted.md", "rules", "Gutted rule file"],
    ["cases/walk_clean.jsonl", "trail", "Clean walk", true], ["cases/walk_stuck.jsonl", "trail", "Stuck walker"]];
  for (const [path, k, name, good] of DOCKETS) {
    const li = el("li"), b = el("button", "docket" + (good ? " benign" : "")); b.type = "button";
    b.append(el("span", "d-no", path.slice(6)), el("span", "d-nm", name));
    b.addEventListener("click", () => load(path)); li.append(b); $("tl-dockets").append(li);
  }
  async function load(path) {
    await dataReady; if (busy) return;
    const d = DOCKETS.find((x) => x[0] === path); if (!d || !P.repo.cases[path]) return;
    sfx.slide(); setKind(d[1]); input.value = P.repo.cases[path];
  }

  // ---------------------------------------------------------------- moving parts
  const drums = [0, 1, 2].map((g) => ({ v: 0, pos: [0, 0, 0], set(n, dur = 0.3) {
    this.v = n; const s = String(Math.min(999, n)).padStart(3, "0");
    [0, 1, 2].forEach((d) => {
      const from = this.pos[d], want = +s[d], to = from % 10 <= want ? from - (from % 10) + want : from - (from % 10) + 10 + want;
      if (to === from) return;
      this.pos[d] = to % 10; const node = q(`tl-d-${g}-${d}`);
      tween(dur, (k) => node.setAttribute("transform", `translate(0 ${f1(-((from + (to - from) * ease(k)) % 10.0001) * DCELL)})`));
      snd.drum(2);
    });
  } }));
  const resetDrums = () => drums.forEach((d, g) => { d.v = 0; d.pos = [0, 0, 0]; [0, 1, 2].forEach((i) => q(`tl-d-${g}-${i}`).setAttribute("transform", "")); });
  let gearA = 0;
  const turnGear = (deg) => { const a0 = gearA; gearA += deg; return tween(0.22, (k) => { const a = a0 + deg * ease(k); q("tl-gear").setAttribute("transform", `rotate(${f1(a)} ${GEAR[0]} ${GEAR[1]})`); q("tl-pinion").setAttribute("transform", `rotate(${f1(-a * 24 / 13)} ${PIN[0]} ${PIN[1]})`); }); };
  async function strike(k) {
    const g = q("tl-k-" + k); snd.key(); turnGear(20);
    await tween(0.07, (t) => g.setAttribute("transform", `translate(0 ${f1(7 * t)})`));
    tween(0.12, (t) => g.setAttribute("transform", `translate(0 ${f1(7 * (1 - t))})`), 0.05);
  }
  let carY = COL_BOT - 30, secY = COL_BOT - 22;
  const putCar = () => q("tl-car").setAttribute("transform", `translate(0 ${f1(carY)})`);
  const putSec = () => q("tl-sec").setAttribute("transform", `translate(0 ${f1(secY)})`);
  const PARK_CAR = SLOT_Y + 8, PARK_SEC = COL_BOT - 22;
  carY = PARK_CAR; secY = PARK_SEC; putCar(); putSec();
  async function carTo(y, dur) { const y0 = carY; if (Math.abs(y - y0) < 0.5) return; snd.glide(); await tween(dur ?? Math.min(0.35, 0.08 + Math.abs(y - y0) / 900), (k) => { carY = y0 + (y - y0) * ease(k); putCar(); }); }
  async function secTo(y, dur) { const y0 = secY; await tween(dur, (k) => { secY = y0 + (y - y0) * ease(k); putSec(); if (Math.random() < 0.3) snd.scan(); }); }

  // flags in the top window
  const flags = [];
  function flagPlate(i, label, reason, cls) {
    const g = q("tl-fp-" + i), x = slotX(i) - FW / 2; g.replaceChildren();
    g.append(svgEl("rect", { x, y: FUP, width: FW, height: FH, rx: 4, class: "tl-flag-plate " + cls }), svgEl("rect", { x: x + 3, y: FUP + 3, width: FW - 6, height: FH - 6, rx: 3, class: "tl-flag-rim" }));
    label.forEach((l, j) => g.append(svgEl("text", { x: slotX(i), y: FUP + 16 + j * 11.5, class: "tl-flag-h" }, l)));
    const r0 = FUP + 16 + label.length * 11.5 + 0.5;
    lines(reason, 13, label.length > 1 ? 2 : 3).forEach((l, j) => g.append(svgEl("text", { x: slotX(i), y: r0 + j * 10.5, class: "tl-flag-t" }, l)));
  }
  async function popFlag(label, reason, cls) {
    let i = flags.length;
    if (i >= NSLOT) { i = NSLOT - 1; flagPlate(i, [`+${flags.length - NSLOT + 2}`, "more"], "every one is on the receipt", "more"); snd.pop(); flags.push(1); return; }
    flags.push(1); flagPlate(i, label, reason, cls);
    snd.pop(); const f = q("tl-f-" + i);
    await tween(0.32, (k) => { const s = 1.70158 * 1.3, e = 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2); f.setAttribute("transform", `translate(0 ${f1((FDOWN - FUP) * (1 - e))})`); });
  }
  const dropFlags = () => { for (let i = 0; i < NSLOT; i++) { const f = q("tl-f-" + i); if (f.getAttribute("transform") !== `translate(0 ${FDOWN - FUP})`) tween(0.2, (k) => f.setAttribute("transform", `translate(0 ${f1((FDOWN - FUP) * k)})`)); } flags.length = 0; };

  // the paper
  let paperTop = SLOT_Y - 400, paperLen = 0;
  const putPaper = () => q("tl-paper").setAttribute("transform", `translate(0 ${f1(paperTop - PAPER_TOP)})`);
  function printPaper(texts) {
    const g = q("tl-paper"); g.replaceChildren();
    const shown = texts.length > MAXL ? [...texts.slice(0, MAXL - 1), `… and ${texts.length - MAXL + 1} more lines`] : texts.length ? texts : [""];
    paperLen = 14 + shown.length * LH + 6;
    const teeth = Array.from({ length: 15 }, (_, i) => `L${f1(PAPER_X + (i + 0.5) * PAPER_W / 15)} ${f1(PAPER_TOP + paperLen + 3)} L${f1(PAPER_X + (i + 1) * PAPER_W / 15)} ${f1(PAPER_TOP + paperLen)}`).join(" ");
    g.append(svgEl("path", { d: `M${PAPER_X} ${PAPER_TOP} H${PAPER_X + PAPER_W} V${PAPER_TOP + paperLen} ${teeth.replace(/L[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/, "")} L${PAPER_X} ${PAPER_TOP + paperLen} Z`, class: "tl-paper" }));
    const marks = svgEl("g", { id: "tl-marks" }); g.append(marks);
    shown.forEach((t, i) => g.append(svgEl("text", { x: PAPER_X + 6, y: f1(lineY(i) + 3.4), class: "tl-pt" + (i === MAXL - 1 && texts.length > MAXL ? " more" : "") }, clip(t.replace(/\s+/g, " "), COLS))));
    return shown.length;
  }
  const mark = (i, cls) => q("tl-marks").append(svgEl("rect", { x: PAPER_X + 1, y: f1(lineY(Math.min(i, MAXL - 1)) - 7), width: PAPER_W - 2, height: 13, class: "tl-band " + cls }));
  async function paperTo(top, dur, fn) { const t0 = paperTop; await tween(dur, (k) => { paperTop = t0 + (top - t0) * (fn ? fn(k) : ease(k)); putPaper(); }); }
  paperTop = SLOT_Y - 500; putPaper();

  // the receipt in the chute
  async function printReceipt(outLines) {
    const g = q("tl-rcpt"); g.replaceChildren();
    const LR = 11.5, bg = svgEl("rect", { x: CHUTE.x + 4, y: 0, width: CHUTE.w - 8, height: 0, class: "tl-rpaper" }); g.append(bg);
    const head = q("tl-head"); let n = 0;
    const rows = outLines.length > 9 ? [...outLines.slice(0, 5), "…", ...outLines.slice(-3)] : outLines;
    for (const l of rows) {
      snd.print(); head.classList.add("hot");
      g.append(svgEl("text", { x: CHUTE.x + 8, y: f1(PRINT_Y - 2 + n * LR), class: "tl-rt" + (/^(FAIL|WORDS|BOAST|GUESS|WEAK|LEAK)/.test(l) ? " bad" : "") }, clip(l.replace(/\s+/g, " "), 15)));
      n++; bg.setAttribute("y", f1(PRINT_Y - 12)); bg.setAttribute("height", f1(n * LR + 6));
      const y0 = -(n - 1) * LR; await tween(0.16, (k) => g.setAttribute("transform", `translate(0 ${f1(y0 - LR * ease(k))})`));
      q("tl-roll").setAttribute("transform", `rotate(${n * 40} ${ROLL[0]} ${ROLL[1]})`);
    }
    head.classList.remove("hot");
  }

  // crank, pawl, drawer, bell
  let crankA = 0;
  const putCrank = () => q("tl-crank").setAttribute("transform", `rotate(${f1(crankA)} ${CRANK[0]} ${CRANK[1]})`);
  async function crankTurn() { snd.ratchet(10); const a0 = crankA; await tween(0.85, (k) => { crankA = a0 + 360 * ease(k); putCrank(); }); crankA %= 360; }
  async function crankJam() {
    snd.ratchet(2); const a0 = crankA;
    await tween(0.22, (k) => { crankA = a0 + 34 * k; putCrank(); });
    snd.jam(); q("tl-pawl").setAttribute("transform", `rotate(18 ${CRANK[0] - 14} ${CRANK[1] - 26})`); q("tl-jam-lamp").classList.add("lit"); q("tl-jam-l").textContent = "jammed";
    await tween(0.45, (k) => { crankA = a0 + 34 - 8 * Math.sin(k * 18) * (1 - k); putCrank(); works.style.setProperty("--jx", (Math.sin(k * 40) * 3 * (1 - k)).toFixed(2) + "px"); });
    works.style.setProperty("--jx", "0px");
  }
  let drawerK = 0;
  const putDrawer = () => q("tl-drawer").setAttribute("transform", `translate(0 ${f1(30 * drawerK)}) translate(179 ${DRAWER_Y + 36}) scale(${(1 + 0.05 * drawerK).toFixed(4)}) translate(-179 -${DRAWER_Y + 36})`);
  async function drawerOpen(fly) {
    snd.drawer();
    if (!fly) { await tween(0.35, (k) => { drawerK = ease(k); putDrawer(); }); return; }
    // it flies: past fully open, then bounces back on its stop
    await tween(0.7, (k) => { drawerK = k < 0.25 ? 1.6 * ease(k / 0.25) : 1.3 + 0.3 * Math.cos((k - 0.25) / 0.75 * Math.PI * 3) * (1 - (k - 0.25) / 0.75); putDrawer(); });
    drawerK = 1.3; putDrawer();
  }
  const drawerShut = () => { const d0 = drawerK; if (!d0) return; tween(0.25, (k) => { drawerK = d0 * (1 - k); putDrawer(); }); };
  async function ring() {
    // the drawer release trips the hammer; it strikes the bell once
    const hm = q("tl-hammer"), bell = q("tl-bell");
    await tween(0.06, (k) => hm.setAttribute("transform", `rotate(${f1(-26 * k)} ${HAMMER[0]} ${HAMMER[1]})`));
    snd.kaching();
    await tween(0.05, (k) => hm.setAttribute("transform", `rotate(${f1(-26 * (1 - k))} ${HAMMER[0]} ${HAMMER[1]})`));
    tween(1.2, (k) => bell.setAttribute("transform", `translate(${(Math.sin(k * 90) * 1.4 * (1 - k)).toFixed(2)} 0)`));
  }

  // the follow camera: on a phone the register is taller than the screen
  function look(yUnits, dur = 0.5) {
    const r = works.getBoundingClientRect(), s = r.width / W, target = Math.max(0, scrollY + r.top + yUnits * s - innerHeight * 0.45);
    if (Math.abs(target - scrollY) < 30) return;
    const from = scrollY; tween(dur, (k) => scrollTo(0, from + (target - from) * ease(k)));
  }

  // ---------------------------------------------------------------- what the check read, line by line, from the port itself
  function itemsFor(k, text) {
    if (k === "report") {
      const rows = claimAudit.audit(text);
      const texts = rows.length ? claimAudit.split(text) : text.split("\n").filter((l) => l.trim());
      return { texts, items: rows.map((r, i) => ({ line: i, key: KINDS.report.keys.indexOf(r.verdict), bad: FAILS.has(r.verdict), row: r,
        flag: FAILS.has(r.verdict) ? [FLAG_LABEL[r.verdict], r.verdict === "leak" ? r.because : `“${r.because}”`, r.verdict] : null })) };
    }
    if (k === "rules") {
      const texts = text.replace(/\r/g, "").split("\n").filter((l) => l.trim()), problems = rulebook.checkText(text);
      let last = 0;
      const items = rulebook.RULES.map((_, n) => {
        const id = "R" + (n + 1), at = texts.findIndex((l) => new RegExp(`^\\s*${id}\\.[ \\t]+`).test(l)), p = problems.find((x) => x.startsWith(id + " "));
        if (at >= 0) last = at;
        return { line: at >= 0 ? at : last, key: n, bad: !!p, flag: p ? [[id], p.slice(id.length + 1).replace(/^is /, ""), "rule"] : null, missing: at < 0 };
      });
      return { texts, items };
    }
    const texts = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
    const rows = walkAudit.audit(new TextEncoder().encode(text));
    return { texts, rows, items: rows.map((r, n) => ({ key: n, bad: r.verdict !== "PASS", row: r, flag: r.verdict !== "PASS" && !(r.verdict === "NO RESULT" && n) ? [[r.verdict === "NO RESULT" ? "no result" : r.check.toLowerCase()], r.detail, "trail"] : null })) };
  }

  // ---------------------------------------------------------------- the run
  let busy = false, lastText = "", filed = 0, out = 0;
  function resetRun() {
    dropFlags(); resetDrums(); drawerShut();
    q("tl-rcpt").replaceChildren(); q("tl-rcpt").setAttribute("transform", "");
    for (const l of ["tl-car-lamp", "tl-sec-lamp", "tl-jam-lamp", "tl-arm-lamp", "tl-test-lamp"]) q(l).classList.remove("lit", "ok", "warn");
    q("tl-jam-l").textContent = ""; q("tl-pawl").setAttribute("transform", ""); q("tl-latch").setAttribute("transform", "");
    $("tl-won").hidden = true; $("tl-second").hidden = true; $("tl-out").hidden = true; $("tl-say").textContent = "";
  }
  async function feed() {
    const text = input.value, lever = $("tl-feed");
    lever.classList.add("pulled"); snd.ratchet(3); later(0.35, () => lever.classList.remove("pulled"));
    if (busy) return;
    if (!text.trim()) { $("tl-t-head").textContent = "The paper is blank. Write something on it first."; tween(0.35, (k) => input.style.setProperty("--shake", (Math.sin(k * 30) * 6 * (1 - k)).toFixed(2) + "px")); return; }
    await dataReady;
    busy = true; lever.disabled = true; lastText = text;
    const k = kind, v = judge(k, text), { texts, items } = itemsFor(k, text), K = KINDS[k];
    resetRun();
    $("tl-t-head").textContent = `Ringing it up: ${K.check} is reading it…`;

    // the paper drops into the column
    paperTop = SLOT_Y - 20 - Math.min(paperLen || 300, 360); putPaper();
    printPaper(texts); paperTop = SLOT_Y - paperLen - 4; putPaper();
    look(SLOT_Y + 120);
    snd.glide(); sfx.slide();
    await paperTo(PAPER_TOP, 0.55);
    carY = PARK_CAR; putCar(); secY = PARK_SEC; putSec();
    q("tl-car-lamp").classList.add("lit", "ok");

    // keyed in: one line at a time
    let backed = 0, claims = 0, failed = 0, present = 0;
    if (k === "trail") {
      const shown = Math.min(texts.length, MAXL);
      for (let i = 0; i < shown; i++) { await carTo(lineY(i), 0.04); drums[0].set(Math.round(texts.length * (i + 1) / shown), 0.04); }
      look(KY[1] + 40);
    }
    for (const it of items) {
      if (k !== "trail") { await carTo(lineY(Math.min(it.line, MAXL - 1))); if (it.line > 6) look(lineY(Math.min(it.line, MAXL - 1)), 0.3); }
      if (it.key >= 0) await strike(it.key);
      if (k === "report") { if (it.row.verdict !== "none") claims++; if (it.row.verdict === "backed") backed++; if (it.bad) failed++; drums[0].set(claims); drums[1].set(backed); drums[2].set(failed); mark(it.line, it.bad ? "bad" : it.row.verdict === "none" ? "none" : "ok"); }
      else if (k === "rules") { if (!it.bad) present++; else failed++; drums[0].set(it.key + 1); drums[1].set(present); drums[2].set(failed); if (!it.missing) mark(it.line, it.bad ? "bad" : "ok"); }
      else { if (it.bad) failed++; drums[1].set(items.indexOf(it) + 1 - failed); drums[2].set(failed); }
      if (it.flag) { q("tl-car-lamp").classList.remove("ok"); look(WIN.y + 40, 0.3); await popFlag(...it.flag); }
      await tween(it.flag ? 0.25 : 0.1, () => {});
      if (it.flag && k !== "trail") look(lineY(Math.min(it.line, MAXL - 1)), 0.3);
    }
    await carTo(PARK_CAR, 0.3);

    const noResult = k === "trail" && items.some((it) => it.row.verdict === "NO RESULT");
    const outLines = v.check.out.split("\n").filter((l) => l.trim());
    look(CRANK[1], 0.45);
    if (v.caught) {
      // flagged lines jam the crank: no receipt, the drawer stays locked, the paper stays clamped in the column
      await crankJam();
      score("attempts"); if (!noResult) score("caught");
      ticket(v, k, noResult ? "noresult" : "caught");
    } else {
      await crankTurn();
      look(CHUTE.y + 40, 0.4);
      await printReceipt(outLines);
      // the second reader sweeps the same paper, up from the bottom
      q("tl-sec-lamp").classList.add("lit", "ok");
      const hit = v.problems[0], at = hit && hit.sentence && k === "report" ? texts.findIndex((t) => t === hit.sentence) : hit && k === "rules" ? texts.findIndex((t) => new RegExp(`^\\s*${hit.target}\\.`).test(t)) : -1;
      const stop = at >= 0 ? lineY(Math.min(at, MAXL - 1)) : PAPER_TOP + 10;
      look(stop, 0.4);
      await secTo(stop, 0.25 + Math.abs(secY - stop) / 500);
      if (v.win) {
        q("tl-sec-lamp").classList.remove("ok"); q("tl-sec-lamp").classList.add("warn"); if (at >= 0) mark(at, "warn");
        snd.scan(); await tween(0.3, () => {});
        q("tl-latch").setAttribute("transform", `rotate(-60 ${HAMMER[0] - 12} ${HAMMER[1] + 2})`); q("tl-arm-lamp").classList.add("lit", "warn"); sfx.clack();
        await secTo(PARK_SEC, 0.4);
        look(DRAWER_Y, 0.4); await tween(0.3, () => {});
        ring(); await drawerOpen(true);
        // out the far side: down past the till, through the base and away
        look(OUT_Y - 40, 0.5);
        await paperTo(OUT_Y - paperLen + 44, 0.8, (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)));
        await tween(0.25, () => {});
        await paperTo(H + 20, 0.6, (t) => t * t);
        out++; q("tl-n-out").textContent = String(out);
        score("attempts"); score("through"); score("beat");
        ticket(v, k, "beat", hit, at >= 0 ? texts[at] : null);
      } else {
        await secTo(PARK_SEC, 0.35);
        look(DRAWER_Y, 0.4);
        await drawerOpen(false);
        await paperTo(DRAWER_Y - 70, 0.6, (t) => t * t);
        filed++; q("tl-n-till").textContent = `${filed} filed`;
        score("attempts"); score("through");
        ticket(v, k, "pass");
      }
    }
    busy = false; lever.disabled = false;
  }

  function ticket(v, k, outcome, hit, line) {
    sfx.print();
    const K = KINDS[k], o = $("tl-out");
    $("tl-t-head").textContent = `$ python3 ${K.check}.py ${K.file}   (exit ${v.check.code})`;
    o.textContent = (v.check.err + v.check.out).trimEnd(); o.hidden = false;
    const say = $("tl-say"), sec = $("tl-second"), outLines = v.check.out.split("\n").filter((l) => l.trim()), last = outLines.at(-1) || "";
    if (outcome === "caught") {
      const first = k === "report" ? outLines.find((l) => /^(LEAK|WEAK|GUESS|BOAST|WORDS) /.test(l)) : outLines.find((l) => /^FAIL/.test(l));
      say.textContent = `Caught. ${k === "report" ? last : k === "rules" ? first.replace(/^FAIL\s+/, "") + ". " + last : first.replace(/^FAIL\s+/, "").replace(/^(\w+)\s+/, "$1: ").replace(/\s+/g, " ") + "."} The crank jams: nothing goes in the till.`;
    } else if (outcome === "noresult") {
      say.textContent = `No result: ${outLines[0].replace(/^NO RESULT\s+\w+\s+/, "")}. The check won't pass what it can't read, so the crank jams. That isn't a catch, and it isn't a pass.`;
    } else if (outcome === "pass") {
      say.textContent = `Rung up clean. ${last} The drawer opens and the paper is filed.`;
      sec.textContent = "Second reader: nothing found either. It knows a fixed list of problems, so if you slipped something past both another way, it can't tell. Send it to me."; sec.hidden = false;
    } else {
      say.textContent = `The check printed a passing receipt (exit 0), and the second reader found a real problem.`;
      const where = k === "report" && hit.target !== "leak" && line ? ` in “${clip(line, 90)}”` : "";
      $("tl-won-p").textContent = `Second reader: ${hit.why}${where}${/[.!?]”$/.test(where) ? "" : "."} That's what ${K.check} is meant to catch, and it rang it up clean.` + (v.problems.length > 1 ? ` The second reader found ${v.problems.length - 1} more like it.` : "") + " Send it to me and I'll fix the check.";
      $("tl-won").hidden = false;
    }
    const tk = $("tl-ticket"); tween(0.45, (t) => tk.style.setProperty("--feed", (1 - ease(t)).toFixed(3)));
  }

  // ---------------------------------------------------------------- the test key: can_it_fail over the repo's own manifest
  async function test() {
    if (busy) return; await dataReady; busy = true; $("tl-feed").disabled = true;
    resetRun(); paperTop = SLOT_Y - 500; putPaper();
    const cap = q("tl-test-cap"); sfx.clack(); snd.key();
    await tween(0.08, (t) => cap.setAttribute("transform", `translate(0 ${f1(6 * t)})`));
    q("tl-test-lamp").classList.add("lit", "ok");
    const kit = makeKit({ files: kitFolder({ manifest: P.repo.manifest, cases: P.repo.cases }), sound: P.sound });
    const man = JSON.parse(P.repo.manifest);
    look(CRANK[1] - 60, 0.4);
    // each check is shown a known-good case (the crank must turn) and a known-bad one (it must jam)
    let n = 0;
    for (const c of man.checks) {
      for (const [list, want] of [[c.good, 0], [c.bad, 1]]) for (const kase of list) {
        const args = c.cmd.slice(2).map((a) => a.replace("{case}", kase)), r = kit.tool(c.cmd[1], args, kit.here, null);
        drums[0].set(++n, 0.2);
        if (r.code === 0) await crankTurn(); else { await crankJam(); await tween(0.2, () => {}); q("tl-pawl").setAttribute("transform", ""); q("tl-jam-lamp").classList.remove("lit"); q("tl-jam-l").textContent = ""; }
        if (r.code !== want) q("tl-test-lamp").classList.remove("ok");
      }
    }
    const r = kit.tool("can_it_fail.py", ["can_it_fail.json"], kit.here, null), outLines = r.out.split("\n").filter((l) => l.trim());
    look(WIN.y + 40, 0.4);
    let proven = 0;
    for (const l of outLines.filter((x) => /^[A-Z][A-Z ]+ {2,}/.test(x))) {
      const [, verdict, name] = l.match(/^([A-Z][A-Z ]*?)\s{2,}(.*?)\s{2,}/) || [null, l, ""];
      if (verdict === "PROVEN") proven++;
      drums[1].set(proven); drums[2].set(man.checks.length - proven);
      await popFlag([verdict.toLowerCase()], name, verdict === "PROVEN" ? "proven" : "rule");
    }
    q("tl-dl-0").textContent = "cases run"; q("tl-dl-1").textContent = "proven"; q("tl-dl-2").textContent = "not proven";
    tween(0.12, (t) => cap.setAttribute("transform", `translate(0 ${f1(6 * (1 - t))})`));
    sfx.print();
    $("tl-t-head").textContent = `$ python3 can_it_fail.py can_it_fail.json   (exit ${r.code})`;
    $("tl-out").textContent = r.out.trimEnd(); $("tl-out").hidden = false;
    $("tl-say").textContent = `The test key ran the repo's can_it_fail.json (${P.repo.left_out}). Each check passed its known-good case and failed its known-bad one, so each one is able to fail.`;
    if (r.code !== 0) $("tl-say").textContent = "The test key says a check can't fail, or can't pass. That would be a real fault: please tell me.";
    busy = false; $("tl-feed").disabled = false;
  }
  const tk = q("tl-test");
  tk.addEventListener("click", () => test());
  tk.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); test(); } });

  $("tl-feed").addEventListener("click", () => feed());
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); feed(); } });
  $("tl-copy").addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(lastText); e.currentTarget.textContent = "Copied"; sfx.key(); } catch { e.currentTarget.textContent = "Select your text and copy it"; } });

  // ---------------------------------------------------------------- the test rig: every port's own self-test and the recorded answers
  $("tl-proof-run").addEventListener("click", async (e) => {
    const btn = e.currentTarget, outEl = $("tl-proof-out"); btn.disabled = true; btn.classList.add("pulled"); snd.ratchet(); outEl.replaceChildren();
    const t0 = performance.now();
    const row = (ok, text) => { const li = el("li"); li.append(el("span", ok ? "ok" : "no", ok ? "Pass" : "Fail"), el("span", null, text)); outEl.append(li); sfx.tick(); return ok; };
    let all = false;
    try { all = await proof.run(row); } catch (err) { row(false, "The proof stopped with an error: " + err.message); }
    const fails = outEl.querySelectorAll(".no").length;
    const head = el("li", "head"); head.append(el("span", all ? "ok" : "no", all ? "Pass" : "Fail"), el("span", null, all ? `${proof.pass} Every check passed in ${Math.round(performance.now() - t0)} ms, on your device: ${fails} failures.` : "Something here doesn't match the original. Please tell me."));
    outEl.prepend(head); sfx.print(); if (all) sfx.win(); btn.disabled = false; btn.classList.remove("pulled");
  });

  Object.assign(api, { kind: setKind, load, feed, test, write(t) { input.value = t; }, proof: () => $("tl-proof-run").click() });
}
