// rulebook: the short rule file an AI builder reads at the start of every session.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), rulebook.py.
// Pure text logic, fully ported. The folder is a Map of file name -> bytes (or text) instead of the disk;
// init() writes into that Map and, like the original, never overwrites a file that is already there.
import { pyre, reSearch, reSub, len, readText, run } from "./pyrt.js";
import { DOCS } from "./docs.js";

export const RULES = [
  "Platform first. Use the engine's or framework's own systems before writing anything custom. Keep a list of every custom system and why it exists.",
  "One change at a time. After each change run the checks. If anything got worse, revert it.",
  "One branch per feature. Merge only when the checks pass.",
  "Stay in scope. New ideas go into an ideas file, not into the build.",
  "Never weaken, skip or fake a check. Any change to a check is logged with the date and the reason, and a pass mark may only rise.",
  "Label every claim: checked or not checked. A claim marked checked names the file, command, count or log that proves it.",
  "Never wait without a limit. Every background job starts with a time limit. No result is a fail, never a pass.",
  "Never edit the judges. The agents and scripts that grade the work belong to the owner alone.",
  "No secrets on disk. Never write a key, password, personal name, address or home folder path into a file, log, commit or report.",
  "No spending, no new accounts, no posting. Anything that leaves the machine is the owner's click.",
  "Hand over at the end of each session: what is done, what is broken, what is next.",
  "Never sit idle. If blocked, say why in one line and move to the next item.",
];
export const HEAD = "# Rules for every session\n\nThese rules come first. If a task conflicts with a rule, stop and say so.\n\n";
export const TEMPLATE = HEAD + RULES.map((r, i) => `R${i + 1}. ${r}\n`).join("");

const RULE_RE = RULES.map((_, i) => pyre(String.raw`^\s*R${i + 1}\.[ \t]+(.*)$`, { M: true }));
const NOT_LETTER = pyre("[^A-Za-z]", { g: true });
export function checkText(text) {
  const problems = [];
  for (let i = 1; i <= RULES.length; i++) {
    const m = reSearch(RULE_RE[i - 1], text);
    if (!m) problems.push(`R${i} is missing`);
    else if (len(reSub(NOT_LETTER, "", m[1])) < 20) problems.push(`R${i} has no real text`);
  }
  return problems;
}

const base = (p) => p.slice(p.lastIndexOf("/") + 1);
export function init(folder, path) {
  if (folder.has(path)) return [1, `REFUSED  ${base(path)} already exists; nothing was written`];
  folder.set(path, TEMPLATE);
  return [0, `WRITTEN  ${base(path)} with ${RULES.length} rules`];
}

export function selftest(io) {
  const tests = [];
  const d = new Map(), p = "AGENTS.md";   // a fresh folder, in memory
  tests.push(["init writes the file", init(d, p)[0], 0]);
  tests.push(["fresh template passes", checkText(readText(d.get(p))), []]);
  d.set(p, readText(d.get(p)) + "\nR13. Our own extra rule about art style and tone.\n");
  tests.push(["init never overwrites", init(d, p)[0], 1]);
  tests.push(["the extra rule survived", readText(d.get(p)).includes("R13."), true]);
  tests.push(["a deleted rule is caught", checkText(TEMPLATE.replace("R5. ", "Rule five. ")), ["R5 is missing"]]);
  tests.push(["an emptied rule is caught", checkText(reSub(pyre(String.raw`^R8\..*$`, { M: true, g: true }), "R8. ...", TEMPLATE)), ["R8 has no real text"]]);
  tests.push(["an empty file fails on all twelve", checkText("").length, 12]);
  tests.push(["extra rules are allowed", checkText(TEMPLATE + "R13. Something of our own that is long enough.\n"), []]);
  let bad = 0;
  for (const [name, got, want] of tests) {
    const ok = JSON.stringify(got) === JSON.stringify(want); bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got " + JSON.stringify(got)));
  }
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// main(io, argv, folder): folder is the Map the commands read from and write to
export function main(io, argv, folder = new Map()) {
  if (argv.includes("--selftest")) return selftest(io);
  if (argv[0] === "show" && argv.length === 1) { io.print(TEMPLATE, ""); return 0; }
  if (argv[0] === "init" && (argv.length === 1 || (argv.length === 3 && argv[1] === "--file"))) {
    const [rc, msg] = init(folder, argv.length === 3 ? argv[2] : "AGENTS.md"); io.print(msg); return rc;
  }
  if (argv[0] === "check" && argv.length === 2) {
    if (!folder.has(argv[1])) { io.eprint("cannot read rule file: FileNotFoundError"); return 2; }
    const problems = checkText(readText(folder.get(argv[1]), "replace"));
    for (const p of problems) io.print("FAIL  " + p);
    io.print(`${RULES.length - problems.length} of ${RULES.length} rules present.`);
    return problems.length ? 1 : 0;
  }
  io.print(DOCS.rulebook); return 2;
}
export const cli = (argv, folder) => run(main, argv, folder);

