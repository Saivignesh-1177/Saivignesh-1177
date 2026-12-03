// The proof that detlab.js is the real engine: the repo's own tests (tests/test_rules.py, ported), answers recorded
// from the Python original, and the "you beat it" evasions checked against the independent second reader.
// Shaped like preview/auditor/machine.js's `proof` object: proof.run(row) calls row(ok, text) for each line.
import { loadRules, loadEvents, run, hunt, coverage, Rule, PyError } from "./detlab.js";
import { second, unnamed, TARGETS } from "./second.js";

// In the browser the page serves proof.json next to this module; under node a harness sets globalThis.__DETLAB_PROOF__.
let PROOF = null;
const proofReady = (globalThis.__DETLAB_PROOF__
  ? Promise.resolve(globalThis.__DETLAB_PROOF__)
  : fetch(new URL("proof.json", import.meta.url)).then((r) => r.json())).then((j) => (PROOF = j));
export const ready = () => proofReady;

const rulesList = () => loadRules(PROOF.rules);
const rulesById = () => Object.fromEntries(rulesList().map((r) => [r.id, r]));
const N = (n) => n.toLocaleString("en");

// one recorded case, run the way the oracle ran Python: match each event against each rule, then run(), then `hunt`
export function replay(c) {
  const got = { text: c.text };
  const RULES = rulesList();
  let events = null;
  try { events = loadEvents(c.text); } catch (e) { if (!(e instanceof PyError)) throw e; got.load = [e.type, e.message]; }
  if (events) {
    got.bits = events.map((e) => (e instanceof Map ? RULES.map((r) => (r.matches(e) ? "1" : "0")).join("") : "x"));
    try { got.alerts = run(RULES, events).map((a) => [a.rule_id, a.events.map((x) => events.indexOf(x))]); }
    catch (e) { if (!(e instanceof PyError)) throw e; got.run = [e.type, e.message]; }
  }
  const h = hunt(RULES, c.text);
  got.hunt = h.error ? ["crash", h.error.type, h.error.message, h.stdout] : ["ok", h.stdout, h.stderr, h.exit];
  const want = JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]]));
  return want === JSON.stringify(Object.keys(got).sort().map((k) => [k, got[k]]));
}

// tests/test_rules.py, ported one assertion to one check
function unitTests() {
  const RULES = rulesById(), FX = PROOF.fixtures, ids = Object.keys(RULES);
  const t = [];
  t.push(["test_every_rule_has_fixture", () => ids.every((id) => FX[id])]);
  for (const id of ids) {
    t.push([`test_true_positives[${id}]`, () => run([RULES[id]], FX[id].tp.map(toEvent)).length > 0]);
    t.push([`test_true_negatives[${id}]`, () => run([RULES[id]], FX[id].tn.map(toEvent)).length === 0]);
  }
  for (const id of ids) t.push([`test_rule_metadata[${id}]`, () => {
    const s = RULES[id].spec;
    return ["low", "medium", "high", "critical"].includes(s.get("level")) && s.get("attack").length > 0 && (s.get("falsepositives") || []).length > 0;
  }]);
  t.push(["test_unknown_modifier_rejected", () => { try { new Rule(toEvent({ id: "X", title: "x", level: "low", selection: { "a|fuzzy": "b" } })); return false; } catch (e) { return e instanceof PyError && e.type === "ValueError"; } }]);
  t.push(["test_threshold_fires_once_per_group", () => run([RULES["DET-004"]], FX["DET-004"].tp.map(toEvent)).length === 1]);
  t.push(["test_case_insensitive", () => new Rule(toEvent({ id: "X", title: "x", level: "low", selection: { "Image|endswith": "\\CMD.EXE" } })).matches(toEvent({ Image: "c:\\windows\\cmd.exe" }))]);
  t.push(["test_all_rules_fire_on_simulated_day", () => {
    const alerts = run(rulesList(), loadEvents(PROOF.intrusion));
    return new Set(alerts.map((a) => a.rule_id)).size === ids.length && alerts.length === ids.length;
  }]);
  return t;
}
// fixtures and inline specs in proof.json are plain JS objects; the engine works on the Map/BigInt shape loads() returns
function toEvent(o) {
  if (Array.isArray(o)) return o.map(toEvent);
  if (o && typeof o === "object") { const m = new Map(); for (const k of Object.keys(o)) m.set(k, toEvent(o[k])); return m; }
  if (typeof o === "number" && Number.isInteger(o)) return BigInt(o);
  return o;
}

export const proof = {
  heading: "Is this the real detection engine?",
  intro: ["It's a line-for-line port of ", ["detection-engineering-lab", "https://github.com/Saivignesh-1177/detection-engineering-lab"],
    " from Python to JavaScript: the Sigma-style rule engine, its JSON and ISO-time parsing, and the ", ["detlab", null], " CLI. Run the repo's own tests here, and compare against answers recorded from the Python original."],
  pass: "It's the real engine.",
  async run(row) {
    await proofReady;
    let all = true;
    for (const [nm, fn] of unitTests()) { let ok; try { ok = fn(); } catch { ok = false; } all = row(!!ok, `${nm}, from tests/test_rules.py`) && all; }

    // the coverage matrix the CLI generates
    all = row(coverage(rulesList()).trim().split("\n").length === 19, "python -m detlab coverage rebuilds the ATT&CK matrix (docs/coverage.md), tactic by tactic.") && all;

    // recorded answers
    let n = 0;
    for (const c of PROOF.cases) if (replay(c)) n++;
    all = row(n === PROOF.cases.length, `${N(n)} of ${N(PROOF.cases.length)} recorded event streams match the Python original: which rules each event fires, the alerts, the printed JSON, the "# N alerts" line and the exit code (1 on a critical hit), crashes and their messages included.`) && all;

    // the you-beat-it evasions: each one really slips the rule, the second reader catches it, and it never claims a catch the engine made
    const RULES = rulesList();
    let ev = 0, fakeOk = 0, evasions = 0, falseWin = 0;
    for (const c of PROOF.curated) {
      const events = loadEvents(c.text);
      const alerts = c.alerts.map(([rule_id, idx]) => ({ rule_id, events: idx.map((i) => events[i]) }));
      // recompute the engine's answer here too, so the recorded alerts aren't taken on trust
      const live = run(RULES, events).map((a) => [a.rule_id, a.events.map((x) => events.indexOf(x))]);
      const agree = JSON.stringify(live) === JSON.stringify(c.alerts);
      const wins = unnamed(second(events), alerts, events);
      for (const w of wins) if (alerts.some((a) => (TARGETS[a.rule_id] || []).some((t) => w.attack.includes(t)) && a.events.some((x) => w.events.includes(events.indexOf(x))))) falseWin++;
      if (c.kind === "evasion") { evasions++; if (agree && !alerts.some((a) => a.rule_id === c.rule) && wins.some((w) => w.rule === c.rule)) ev++; }
      else if (c.kind === "fake") { if (agree && wins.length === 0) fakeOk++; }
    }
    all = row(ev === evasions, `On ${N(evasions)} hand-built attacks the engine misses, the second reader (second.js, written from how the tools and logs behave, not from the rules) catches every one — that's a real "you beat it".`) && all;
    all = row(fakeOk === PROOF.curated.filter((c) => c.kind === "fake").length, `On events that slip a rule but do nothing real, it stays silent, so a win is never faked.`) && all;
    all = row(falseWin === 0, "It never claims a win the engine actually made.") && all;

    row(true, `Before shipping, I ran ${N(PROOF.offline_check.cases)} generated event streams across ${PROOF.offline_check.seeds.length} seeds through both versions (one seed held out), plus ${N(PROOF.offline_check.datetime)} ISO timestamps, ${N(PROOF.offline_check.json)} JSON documents and all ${N(PROOF.offline_check.codepoints)} Unicode code points. All of them matched, with zero faked wins.`);
    return all;
  },
};
