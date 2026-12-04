// ghaudit, ported line for line from github.com/Saivignesh-1177/gha-workflow-auditor (commit ec81a3d, MIT).
// The workflow is read by pyyaml.js, a port of PyYAML's safe_load, so YAML 1.1 reads the same here as there
// (the bare key `on` becomes True). Where JavaScript and Python disagree about values, regexes, truthiness or
// str(), this file spells out Python's behaviour. Nothing here runs a workflow.
import { safeLoad, PyDict, PyFloat, PySet, PyTuple, PyDate, PyDateTime, PyError, tagged } from "./pyyaml.js";
import { utf8, pyRepr as strRepr } from "../scanner/modelscan.js";
export { PyError };
const E = (type, msg) => new PyError(type, msg);

// ---------------------------------------------------------------- Python's view of values
export function typeName(v) {
  if (v === null || v === undefined) return "NoneType";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "bigint") return "int";
  if (typeof v === "string") return "str";
  if (Array.isArray(v)) return "list";
  if (v instanceof PyDict) return "dict";
  if (v instanceof PyFloat) return "float";
  if (v instanceof Uint8Array) return "bytes";
  if (v instanceof PySet) return "set";
  if (v instanceof PyTuple) return "tuple";
  if (v instanceof PyDateTime) return "datetime.datetime";
  if (v instanceof PyDate) return "datetime.date";
  return "object";
}
const isDict = (v) => v instanceof PyDict;
const isList = (v) => Array.isArray(v);
const isStr = (v) => typeof v === "string";
function truthy(v) {                                                    // bool(v)
  if (v === null || v === undefined || v === false) return false;
  if (v === true) return true;
  if (typeof v === "bigint") return v !== 0n;
  if (typeof v === "string") return v.length > 0;
  if (Array.isArray(v) || v instanceof Uint8Array || v instanceof PyTuple) return v.length > 0;
  if (v instanceof PyDict || v instanceof PySet) return v.size > 0;
  if (v instanceof PyFloat) return v.value !== 0;
  return true;
}
const or = (...vs) => { for (const v of vs.slice(0, -1)) if (truthy(v)) return v; return vs.at(-1); };
// repr() and str() of what safe_load can build. Dates, floats and bytes take Python's own repr from tagged().
export function pyRepr(v, seen = new Set()) {
  if (isStr(v)) return strRepr(v);
  if (v === null || v === undefined) return "None";
  if (v === true) return "True"; if (v === false) return "False";
  if (typeof v === "bigint") return v.toString();
  if (v instanceof PyFloat || v instanceof PyDate || v instanceof PyDateTime || v instanceof Uint8Array) return taggedRepr(v);
  if (seen.has(v)) return isDict(v) ? "{...}" : isList(v) ? "[...]" : "...";
  seen.add(v);
  try {
    if (isList(v)) return "[" + v.map((x) => pyRepr(x, seen)).join(", ") + "]";
    if (v instanceof PyTuple) return "(" + [...v].map((x) => pyRepr(x, seen)).join(", ") + (v.length === 1 ? ",)" : ")");
    if (isDict(v)) return "{" + [...v.entries()].map(([k, x]) => pyRepr(k, seen) + ": " + pyRepr(x, seen)).join(", ") + "}";
    if (v instanceof PySet) return v.size ? "{" + [...v.values()].map((x) => pyRepr(x, seen)).join(", ") + "}" : "set()";   // shortcut: Python's set order follows hashes; only matters for str() of a set
  } finally { seen.delete(v); }
  return String(v);
}
function taggedRepr(v) {
  const t = tagged(v);
  if (t.t === "bytes") { const b = Uint8Array.from(atob(t.v), (c) => c.charCodeAt(0)); return bytesRepr(b); }
  return t.v;
}
function bytesRepr(b) {
  const q = b.includes(0x27) && !b.includes(0x22) ? '"' : "'";
  let out = "b" + q;
  for (const n of b) {
    if (n === q.charCodeAt(0) || n === 0x5c) out += "\\" + String.fromCharCode(n);
    else if (n === 9) out += "\\t"; else if (n === 10) out += "\\n"; else if (n === 13) out += "\\r";
    else if (n < 0x20 || n >= 0x7f) out += "\\x" + n.toString(16).padStart(2, "0");
    else out += String.fromCharCode(n);
  }
  return out + q;
}
export function pyStr(v) {                                              // str(v): like repr, except for str, date and datetime
  if (isStr(v)) return v;
  if (v instanceof PyDate && !(v instanceof PyDateTime)) return isoDate(v);
  if (v instanceof PyDateTime) return isoDateTime(v);
  return pyRepr(v);
}
// datetime.date(2001, 12, 14) → 2001-12-14; datetime.datetime(...) → 2001-12-14 21:59:43.100000-05:00
function reprArgs(r) { const m = /\((.*)\)$/s.exec(r); return m ? m[1] : ""; }
function isoDate(v) { const [y, mo, d] = reprArgs(taggedRepr(v)).split(",").map((x) => +x.trim()); return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
function isoDateTime(v) {
  const args = reprArgs(taggedRepr(v)), tzAt = args.indexOf("tzinfo="), nums = (tzAt < 0 ? args : args.slice(0, tzAt)).split(",").map((x) => x.trim()).filter(Boolean).map(Number);
  const [y, mo, d, h = 0, mi = 0, s = 0, us = 0] = nums, p = (n, w = 2) => String(n).padStart(w, "0");
  let out = `${p(y, 4)}-${p(mo)}-${p(d)} ${p(h)}:${p(mi)}:${p(s)}${us ? "." + p(us, 6) : ""}`;
  if (tzAt >= 0) {
    const tz = args.slice(tzAt + 7);
    if (tz.startsWith("datetime.timezone.utc")) out += "+00:00";
    else { const m = /timedelta\((?:days=(-?\d+))?,? ?(?:seconds=(\d+))?/.exec(tz); let secs = (m && m[1] ? +m[1] * 86400 : 0) + (m && m[2] ? +m[2] : 0); const sign = secs < 0 ? "-" : "+"; secs = Math.abs(secs); out += `${sign}${p(Math.floor(secs / 3600))}:${p(Math.floor(secs % 3600 / 60))}`; }
  }
  return out;
}
const noAttr = (v, a) => E("AttributeError", `'${typeName(v)}' object has no attribute '${a}'`);
const get = (d, k, dflt = null) => { if (!isDict(d)) throw noAttr(d, "get"); return d.has(k) ? d.get(k) : dflt; };
function startswith(s, prefixes) {
  if (isStr(s)) return prefixes.some((p) => s.startsWith(p));
  if (s instanceof Uint8Array) throw E("TypeError", "a bytes-like object is required, not 'str'");
  throw noAttr(s, "startswith");
}
function iterate(v) {                                                   // for x in v
  if (isList(v) || v instanceof PyTuple) return [...v];
  if (isStr(v)) return [...v];
  if (isDict(v)) return [...v.keys()];
  if (v instanceof Uint8Array) return [...v].map(BigInt);
  if (v instanceof PySet) return [...v.values()];
  throw E("TypeError", `'${typeName(v)}' object is not iterable`);
}
const hashable = (v) => { if (isList(v) || isDict(v) || v instanceof PySet) throw E("TypeError", `cannot use '${typeName(v)}' as a set element (unhashable type: '${typeName(v)}')`); return v; };

// ---------------------------------------------------------------- Python's re, for these patterns
const PYWS = "[\\t\\n\\x0b\\x0c\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const PYW = "[\\p{L}\\p{N}_]";
const WB = `(?:(?<=${PYW})(?!${PYW})|(?<!${PYW})(?=${PYW}))`;
function py(src, flags = "") {
  let out = "", inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      const n = src[i + 1]; i++;
      if (!inClass && n === "b") out += WB;
      else if (n === "s") out += inClass ? PYWS.slice(1, -1) : PYWS;
      else out += "\\" + n;
      continue;
    }
    if (c === "[" && !inClass) inClass = true;
    else if (c === "]" && inClass) inClass = false;
    out += !inClass && c === "." ? "[^\\n]" : c;
  }
  return new RegExp(out, "u" + flags);
}

// ---------------------------------------------------------------- checks.py
const SHA_RE = /^[0-9a-f]{40}\n?$/;                                        // re.match(r"^[0-9a-f]{40}$"): $ also matches before a final newline
export const UNTRUSTED_CTX = py(String.raw`\$\{\{\s*(` +
  String.raw`github\.event\.(issue|pull_request|comment|review|review_comment|discussion|discussion_comment)\.(title|body)` +
  String.raw`|github\.event\.pull_request\.head\.(ref|label|repo\.default_branch)` +
  String.raw`|github\.event\.head_commit\.(message|author\.(email|name))` +
  String.raw`|github\.event\.commits\[?.*?\]?\.(message|author\.(email|name))` +
  String.raw`|github\.event\.pages\[?.*?\]?\.page_name` +
  String.raw`|github\.head_ref` +
  String.raw`)\s*\}\}`);
const PR_HEAD_REF = py(String.raw`github\.event\.pull_request\.head\.(sha|ref)|github\.head_ref|refs/pull/`);
const PIPE_TO_SHELL = py(String.raw`(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b`);
const SECRET_ECHO = py(String.raw`(echo|printf|cat)\b[^\n]*\$\{\{\s*secrets\.`, "i");

const F = (rule, severity, message, job = "", step = "") => ({ rule, severity, message, job, step });

function triggers(wf) {
  const on = wf.has("on") ? wf.get("on") : get(wf, true);             // PyYAML (YAML 1.1) parses the bare key `on` as boolean True
  if (isStr(on)) return new Set([on]);
  if (isList(on)) return new Set(on.map(hashable));
  if (isDict(on)) return new Set(on.keys());
  return new Set();
}
const hasAny = (set, names) => names.some((n) => set.has(n));          // trig & {...}: only equal strings can match
function* steps(wf) {
  const jobs = or(get(wf, "jobs"), new PyDict());
  if (!isDict(jobs)) throw noAttr(jobs, "items");
  for (const [jobId, job] of jobs.entries()) {
    if (!isDict(job)) continue;
    const batch = [];
    iterate(or(get(job, "steps"), [])).forEach((step, i) => { if (isDict(step)) batch.push([jobId, job, or(get(step, "name"), get(step, "uses"), `step ${i + 1}`), step]); });
    yield* batch;
  }
}

function checkUnpinnedActions(wf) {
  const out = [];
  for (const [jobId, , name, step] of steps(wf)) {
    const uses = get(step, "uses");
    if (!truthy(uses) || startswith(uses, ["./", "docker://"])) continue;
    const at = uses.indexOf("@"), ref = at < 0 ? "" : uses.slice(at + 1);
    if (!SHA_RE.test(ref)) {
      const firstParty = startswith(uses, ["actions/", "github/"]);
      out.push(F("GHA001", firstParty ? "low" : "high", `'${uses}' is pinned to a mutable ref. Pin it to a full commit SHA.`, jobId, name));
    }
  }
  return out;
}
function checkScriptInjection(wf) {
  const out = [];
  for (const [jobId, , name, step] of steps(wf)) {
    for (const field of ["run"]) {
      const body = get(step, field), m = isStr(body) && UNTRUSTED_CTX.exec(body);
      if (m) out.push(F("GHA002", "critical", `Untrusted '${m[1]}' is interpolated into a shell script. Pass it via env: and quote "$VAR".`, jobId, name));
    }
    const script = get(or(get(step, "with"), new PyDict()), "script"), m = isStr(script) && UNTRUSTED_CTX.exec(script);
    if (m) out.push(F("GHA002", "critical", `Untrusted '${m[1]}' is interpolated into a github-script body.`, jobId, name));
  }
  return out;
}
function checkPwnRequest(wf) {
  if (!hasAny(triggers(wf), ["pull_request_target", "workflow_run"])) return [];
  const out = [];
  for (const [jobId, , name, step] of steps(wf)) {
    if (pyStr(get(step, "uses", "")).startsWith("actions/checkout")) {
      const ref = pyStr(get(or(get(step, "with"), new PyDict()), "ref", ""));
      if (PR_HEAD_REF.test(ref)) out.push(F("GHA003", "critical", "Privileged trigger checks out untrusted PR code ('pwn request'). Secrets and a write token are exposed to attacker-controlled code.", jobId, name));
    }
  }
  return out;
}
function checkPermissions(wf) {
  const out = [], top = get(wf, "permissions");
  if (top === null) {
    const jobs = or(get(wf, "jobs"), new PyDict());
    if (!isDict(jobs)) throw noAttr(jobs, "values");
    if (![...jobs.values()].every((j) => isDict(j) && j.has("permissions")))
      out.push(F("GHA004", "medium", "No 'permissions:' block, so GITHUB_TOKEN gets the repo default (often write-all). Declare least privilege, e.g. 'contents: read'."));
  } else if (top === "write-all") out.push(F("GHA004", "high", "permissions: write-all grants every scope."));
  return out;
}
function checkPersistCredentials(wf) {
  const out = [];
  for (const [jobId, , name, step] of steps(wf)) {
    if (pyStr(get(step, "uses", "")).startsWith("actions/checkout") && get(or(get(step, "with"), new PyDict()), "persist-credentials") !== false)
      out.push(F("GHA005", "low", "checkout leaves GITHUB_TOKEN in .git/config. Set persist-credentials: false.", jobId, name));
  }
  return out;
}
function checkDangerousRun(wf) {
  const out = [];
  for (const [jobId, , name, step] of steps(wf)) {
    const body = get(step, "run");
    if (!isStr(body)) continue;
    if (PIPE_TO_SHELL.test(body)) out.push(F("GHA006", "medium", "Remote script piped to a shell without integrity check.", jobId, name));
    if (SECRET_ECHO.test(body)) out.push(F("GHA007", "high", "A secret is written to stdout or a file. Masking is easy to bypass.", jobId, name));
  }
  return out;
}
function checkSelfHostedOnPr(wf) {
  if (!hasAny(triggers(wf), ["pull_request", "pull_request_target"])) return [];
  const out = [], jobs = or(get(wf, "jobs"), new PyDict());
  if (!isDict(jobs)) throw noAttr(jobs, "items");
  for (const [jobId, job] of jobs.entries()) {
    const runsOn = isDict(job) ? get(job, "runs-on") : null, labels = isList(runsOn) ? runsOn : [runsOn];
    if (labels.includes("self-hosted")) out.push(F("GHA008", "high", "Self-hosted runner reachable from pull requests. Fork PRs can run code on your infrastructure.", jobId));
  }
  return out;
}
export const ALL_CHECKS = [checkUnpinnedActions, checkScriptInjection, checkPwnRequest, checkPermissions, checkPersistCredentials, checkDangerousRun, checkSelfHostedOnPr];
export const RULES = [
  ["GHA001", "Action on a mutable tag"], ["GHA002", "Script injection"], ["GHA003", "Pwn request"], ["GHA004", "Token permissions"],
  ["GHA005", "Token left in .git"], ["GHA006", "curl | bash"], ["GHA007", "Secret written out"], ["GHA008", "Self-hosted on PRs"],
];

// ---------------------------------------------------------------- __main__.py
export const ORDER = { low: 0, medium: 1, high: 2, critical: 3 };
const SARIF_LEVEL = { low: "note", medium: "warning", high: "error", critical: "error" };
// path.read_text(encoding="utf-8"): strict UTF-8, then universal newlines
export function readText(bytes) {
  let s;
  try { s = utf8(bytes); } catch (e) { throw E(e.type || "UnicodeDecodeError", e.message); }
  return s.replace(/\r\n?/g, "\n");
}
export function auditText(raw) {                                        // audit_file, after reading
  const wf = or(safeLoad(raw), new PyDict());
  if (!isDict(wf)) return { wf, findings: [] };
  return { wf, findings: ALL_CHECKS.flatMap((c) => c(wf, raw)) };
}
// what main() prints for one file, and its exit code with --fail-on high
export function report(path, findings, failOn = "high") {
  const lines = [`${path}: ${findings.length} finding(s)`];
  let worst = -1;
  for (const f of [...findings].sort((a, b) => ORDER[b.severity] - ORDER[a.severity])) {
    const parts = [f.job, f.step].filter(truthy);
    parts.forEach((x, i) => { if (!isStr(x)) { const e = E("TypeError", `sequence item ${i}: expected str instance, ${typeName(x)} found`); e.partial = lines; throw e; } });
    lines.push(`  ${f.severity.toUpperCase().padEnd(8)} ${f.rule} ${parts.join("/")}`, `           ${f.message}`);
    worst = Math.max(worst, ORDER[f.severity]);
  }
  return { lines, exit: worst >= ORDER[failOn] ? 1 : 0 };
}
export function toSarif(path, findings) {
  const rules = [...new Set(findings.map((f) => f.rule))].sort();
  return {
    version: "2.1.0", $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    runs: [{
      tool: { driver: { name: "ghaudit", version: "0.1.0", rules: rules.map((r) => ({ id: r, name: r })) } },
      results: findings.map((f) => ({
        ruleId: f.rule, level: SARIF_LEVEL[f.severity],
        message: { text: `[${f.severity}] ${f.message}` + (truthy(f.job) ? ` (job: ${pyStr(f.job)})` : "") },
        locations: [{ physicalLocation: { artifactLocation: { uri: path }, region: { startLine: 1 } } }],
      })),
    }],
  };
}
// json.dumps(obj, indent=2): ensure_ascii escapes everything past 0x7f
export const jsonDumps = (o) => JSON.stringify(o, null, 2).replace(/[\u0080-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
