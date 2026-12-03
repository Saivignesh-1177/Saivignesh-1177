// The zero-trust lab's proof. Three kinds of rows:
//   1. the port (ztapp.js) against answers recorded from the real app/zt_app.py, plus the repo's own SSRF tests;
//   2. every replayed claim against the evidence file it came from (hash in the repo's SHA256SUMS.txt, the claim
//      inside its excerpt, the excerpt's own hash), and the evidence ID in the repo's index;
//   3. tests/test_traceability.py, ported, run on controls/control-mapping.csv, and the counts the repo states.
import { handle, ssrfRejectReason } from "./ztapp.js";

let EV = null, OR = null;
export function load(evidence, oracle) { EV = evidence; OR = oracle; }
const fromHere = (f) => fetch(new URL(f, import.meta.url)).then((r) => r.json());
let readyP = null;
export const ready = () => (readyP ??= EV ? Promise.resolve() : Promise.all([fromHere("./evidence.json"), fromHere("./oracle.json")]).then(([e, o]) => load(e, o)));

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const n = (x) => x.toLocaleString("en");

// ---------------------------------------------------------------- tests/test_traceability.py, ported
const COLUMNS = ["Control ID", "Control Name", "Implementation", "Validation", "Evidence ID", "Threat IDs", "Status"];
const split = (cell) => new Set(cell.split(";").map((x) => x.trim()).filter(Boolean));
function controls(csvText) {   // csv.DictReader: blank lines skipped, short rows padded with None, extra cells ignored
  // shortcut: plain comma split; control-mapping.csv has no quoted fields. Upgrade to a real CSV parser if it ever does.
  if (csvText.includes('"')) throw new Error("quoted CSV fields are not handled by this port");
  const [head = "", ...rows] = csvText.split(/\r?\n/).filter((l) => l !== "");
  if (JSON.stringify(head.split(",")) !== JSON.stringify(COLUMNS)) throw new Error("columns are " + JSON.stringify(head.split(",")));
  return rows.map((l) => { const cells = l.split(","); return Object.fromEntries(COLUMNS.map((c, i) => [c, i < cells.length ? cells[i] : null])); });
}
const get = (r, c) => { if (r[c] === null) throw new Error(`a row has no ${c} cell`); return r[c]; };
// Runs the seven tests against a CSV text (the visitor may edit it); threat and evidence IDs come from the repo.
export function traceability(csvText, threatIds = EV.traceability.threat_ids, evidenceIds = EV.traceability.evidence_ids) {
  const known = new Set(threatIds), indexed = new Set(evidenceIds);
  const T = [
    ["test_every_row_is_complete", (cs) => { for (const r of cs) { const empty = COLUMNS.filter((c) => !get(r, c).trim()); if (empty.length) return `${r["Control ID"]} has empty ${JSON.stringify(empty)}`; if (!/^[A-Z]{2}-\d+(\(\d+\))?$/.test(r["Control ID"])) return r["Control ID"]; } }],
    ["test_control_ids_are_unique", (cs) => { const ids = cs.map((r) => get(r, "Control ID")); if (ids.length !== new Set(ids).size) return "duplicate control IDs"; }],
    ["test_threat_model_defines_threats", () => { if (!(known.size >= 10)) return `only ${known.size} threats`; }],
    ["test_every_control_points_at_real_threats", (cs) => { for (const r of cs) { const u = [...split(get(r, "Threat IDs"))].filter((t) => !known.has(t)); if (u.length) return `${r["Control ID"]} references undefined threats ${u.join(", ")}`; } }],
    ["test_every_threat_has_at_least_one_control", (cs) => { const cov = new Set(cs.flatMap((r) => [...split(get(r, "Threat IDs"))])); const miss = [...known].filter((t) => !cov.has(t)).sort(); if (miss.length) return `threats with no control: ${miss.join(", ")}`; }],
    ["test_every_control_has_indexed_evidence", (cs) => { for (const r of cs) { const u = [...split(get(r, "Evidence ID"))].filter((e) => !indexed.has(e)); if (u.length) return `${r["Control ID"]} cites evidence not in evidence/README.md: ${u.join(", ")}`; } }],
    ["test_core_zero_trust_controls_present", (cs) => { const ids = new Set(cs.map((r) => get(r, "Control ID"))); for (const req of ["AC-3", "AC-6", "IA-5", "IA-5(7)", "IA-9", "AU-2", "SC-7", "SC-28"]) if (!ids.has(req)) return `missing ${req}`; }],
  ];
  let cs, err = null;
  try { cs = controls(csvText); } catch (e) { err = e.message; }
  const results = T.map(([name, f]) => {
    if (err && name !== "test_threat_model_defines_threats") return { name, ok: false, why: err };   // that one test never reads the CSV
    let why;
    try { why = f(cs); } catch (e) { why = e.message; }
    return { name, ok: !why, why: why || "" };
  });
  const covered = new Set((cs || []).flatMap((r) => (r["Threat IDs"] === null ? [] : [...split(r["Threat IDs"])])));
  return { results, controls: cs ? cs.length : 0, threats: known.size, covered: [...known].filter((t) => covered.has(t)).length, evidenceIds: indexed.size };
}

// ---------------------------------------------------------------- replayed claims
export const allClaims = () => [...EV.scenarios.flatMap((s) => [...s.steps, ...s.history]), ...EV.checks];
const sumsFor = () => Object.fromEntries(EV.sha256sums.trim().split("\n").map((l) => { const [h, f] = l.split(" *"); return [f, h]; }));
export async function checkClaim(c) {
  const sums = sumsFor();
  const f = EV.files[c.file];
  return !!f && f.sha256 === sums[c.file] && f.evidence === c.evidence && EV.traceability.evidence_ids.includes(c.evidence) &&
    c.excerpt.includes(c.result) && (await sha256(c.excerpt)) === c.excerpt_sha256;
}
// the honest label for any replayed step
export const recordedLabel = (c) => `Recorded on ${EV.source.recorded_on}, evidence ${c.evidence} (${c.file}). Replay, not live.`;

// tests/test_app_ssrf_guard.py, verbatim vectors
const SSRF_BLOCKED = ["file:///var/opt/azcmagent/tokens/x.key", "gopher://localhost:40342/", "http://localhost:40342/metadata/identity/oauth2/token",
  "http://127.0.0.1:40342/", "http://2130706433:40342/", "http://[::1]:40342/", "http://169.254.169.254/metadata/instance",
  "http://10.0.2.2/", "http://192.168.56.1/", "http:///nohost"];
const reason = (u) => { try { return ssrfRejectReason(u); } catch (e) { return "raised " + (e.type || e.name); } };

export const proof = {
  heading: "Is this the real lab?",
  intro: ["The lab ran against real Azure on 2026-10-28, so nearly everything here is a replay of its recorded evidence, from ",
    ["azure-iam-zero-trust-lab", "https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab"],
    ". The one piece that runs live is the app's own request handling and SSRF guard: a line-for-line port of app/zt_app.py, checked against the Python original."],
  pass: "The port matches, and every replay is in the evidence.",
  async run(row) {
    await ready();
    let all = true;
    // 1. the port
    let same = 0;
    for (const c of OR.cases) { let got; try { got = handle(c.mode, c.path); } catch (e) { got = [["js", String(e)]]; } if (JSON.stringify(got) === JSON.stringify(c.out)) same++; }
    all = row(same === OR.cases.length, `${n(same)} of ${n(OR.cases.length)} recorded requests get exactly what app/zt_app.py did: the route, the guard's reason, the log line, the response bytes, or the crash.`) && all;
    const blocked = SSRF_BLOCKED.filter((u) => reason(u) !== "").length, pub = reason("https://93.184.215.14/") === "";
    all = row(blocked === SSRF_BLOCKED.length && pub, `tests/test_app_ssrf_guard.py: ${blocked} of ${SSRF_BLOCKED.length} internal or non-HTTP targets rejected, and the public IP literal allowed.`) && all;
    const a08 = EV.scenarios.find((s) => s.id === "A08").steps;
    const shown = a08[0].excerpt.split("\n").map((l) => l.replace("PASS blocked: ", "")).filter((u) => !u.includes("<redacted"));
    const a08ok = shown.every((u) => reason(u) !== "") && reason("https://example.com") === "" && a08[1].excerpt.includes("legitimate external URL still works");
    all = row(a08ok, `A08, recorded on ${EV.source.recorded_on}: the port blocks the ${shown.length} targets the transcript shows in full (the eighth is redacted here; it is in the unit-test list above) and lets example.com through, as the real server did.`) && all;
    const oc = EV.offline_check;
    row(true, `Before shipping: ${n(oc.oracle.cases)} generated requests over seeds ${oc.oracle.seeds.join(" and ")}, all identical to Python ${oc.oracle.python}. Three deliberate bugs in the port were each caught: ${oc.mutations.map((m) => `${m.mutation} (${n(m.caught)} differences)`).join("; ")}.`);
    // 2. the replays
    const claims = allClaims();
    let good = 0;
    for (const c of claims) if (await checkClaim(c)) good++;
    all = row(good === claims.length, `${good} of ${claims.length} replayed results sit inside an excerpt of their evidence file; each file's SHA-256 is the one in the repo's own SHA256SUMS.txt, and each evidence ID is in its index.`) && all;
    row(true, `Before shipping, every excerpt was found word for word in its file at commit ${EV.source.commit.slice(0, 7)} (colour codes removed), then redacted: ${EV.redactions.map((r) => `${r.count} ${r.kind}`).join(", ")}.`);
    // 3. traceability, and the repo's stated numbers
    const tr = traceability(EV.traceability.csv);
    const tOk = tr.results.every((r) => r.ok) && (await sha256(EV.traceability.csv)) === EV.traceability.csv_sha256;
    all = row(tOk, `tests/test_traceability.py, ported: ${tr.results.filter((r) => r.ok).length} of 7 pass on control-mapping.csv: ${tr.controls} controls, all ${tr.threats} threats (T01 to T18) covered, ${tr.evidenceIds} evidence IDs indexed.`) && all;
    row(true, `Before shipping: ${n(oc.traceability.cases)} edited copies of the CSV (rows dropped, cells blanked, IDs broken) through both the ported and the real tests/test_traceability.py, seeds ${oc.traceability.seeds.join(" and ")}: all ${n(oc.traceability.identical)} gave the same pass/fail for each of the seven tests.`);
    const tests = EV.traceability.tests_total, ev2 = EV.checks.find((c) => c.evidence === "EVD-002");
    all = row(tests === 43 && ev2.excerpt.includes(`${tests} passed`), `The four test files define ${tests} test cases, and EVD-002 recorded "${ev2.result}".`) && all;
    for (const d of EV.discrepancies.slice(0, 3)) row(true, `Shown as the files hold it: ${d.claim}, but ${d.what} = ${d.files_say}. This page uses ${d.files_say}.`);
    return all;
  },
};
