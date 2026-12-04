// The second reader: a separate look at the same loaded workflow, written from GitHub's documented behaviour
// rather than from ghaudit's patterns. It knows a fixed list of real problems, each one the target of one of
// ghaudit's own rules. When it finds one that ghaudit's report doesn't name for the same job and step, you beat it.
// It never claims a catch for ghaudit. If it can't parse an expression, it says nothing about it.
import { PyDict } from "./pyyaml.js";

const isDict = (v) => v instanceof PyDict;
const isStr = (v) => typeof v === "string";
const get = (d, k) => (isDict(d) && d.has(k) ? d.get(k) : null);

// ---------------------------------------------------------------- GitHub's expression language, enough to follow values
// ${{ ... }} blocks in a string. A '}}' inside a quoted literal doesn't end one.
export function blocks(s) {
  const out = [];
  for (let i = s.indexOf("${{"); i >= 0; i = s.indexOf("${{", i)) {
    let j = i + 3, q = false;
    for (; j < s.length; j++) {
      if (s[j] === "'") q = !q;
      else if (!q && s[j] === "}" && s[j + 1] === "}") break;
    }
    if (j >= s.length) break;
    out.push(s.slice(i + 3, j)); i = j + 2;
  }
  return out;
}
function lex(src) {
  const t = [], re = /\s+|('(?:[^']|'')*')|(-?(?:0x[0-9a-f]+|\d+(?:\.\d*)?(?:e[+-]?\d+)?))|([a-z_][a-z0-9_-]*)|(&&|\|\||==|!=|<=|>=|[!<>()[\].,*])/giy;
  let m;
  while (re.lastIndex < src.length) {
    const at = re.lastIndex;
    if (!(m = re.exec(src)) || re.lastIndex === at) return null;   // something we don't read: say nothing
    if (m[1]) t.push({ k: "str", v: m[1].slice(1, -1).replace(/''/g, "'") });
    else if (m[2]) t.push({ k: "num" });
    else if (m[3]) t.push({ k: "id", v: m[3].toLowerCase() });   // contexts, properties and functions ignore case
    else if (m[4]) t.push({ k: m[4] });
  }
  return t;
}
// Parse to a tree. Precedence, low to high: ||, &&, == !=, < <= > >=, !, then postfix . [ ] and calls.
export function parse(src) {
  const t = lex(src); if (!t) return null;
  let i = 0;
  const peek = () => t[i]?.k, take = (k) => { if (t[i]?.k !== k) throw 0; return t[i++]; };
  const bin = (ops, next) => () => { let l = next(); while (ops.includes(peek())) { const op = t[i++].k; l = { op, l, r: next() }; } return l; };
  const unary = () => (peek() === "!" ? (i++, { op: "!", x: unary() }) : post());
  function post() {
    let n = atom();
    for (;;) {
      if (peek() === ".") { i++; if (peek() === "*") { i++; n = { op: "idx", x: n, key: "*" }; } else n = { op: "idx", x: n, key: take("id").v }; }
      else if (peek() === "[") {
        i++; const e = or(); take("]");
        n = { op: "idx", x: n, key: e.op === "str" ? e.v.toLowerCase() : e.op === "num" ? "*" : e.op === "star" ? "*" : null };
      } else return n;
    }
  }
  function atom() {
    const k = peek();
    if (k === "str") return { op: "str", v: t[i++].v };
    if (k === "num") { i++; return { op: "num" }; }
    if (k === "*") { i++; return { op: "star" }; }
    if (k === "(") { i++; const e = or(); take(")"); return e; }
    const id = take("id").v;
    if (["true", "false", "null"].includes(id)) return { op: "lit" };
    if (peek() === "(") {
      i++; const args = [];
      if (peek() !== ")") { args.push(or()); while (peek() === ",") { i++; args.push(or()); } }
      take(")"); return { op: "call", fn: id, args };
    }
    return { op: "ctx", name: id };
  }
  const cmp = bin(["<", "<=", ">", ">="], unary), eq = bin(["==", "!="], cmp), and = bin(["&&"], eq), or = bin(["||"], and);
  try { const e = or(); return i === t.length ? e : null; } catch { return null; }
}
// a.b['c'][0] → ["a", "b", "c", "*"], or null when part of it is computed
export function pathOf(n) {
  if (n.op === "ctx") return [n.name];
  if (n.op === "idx") { const p = pathOf(n.x); return p && n.key !== null ? [...p, n.key] : null; }
  return null;
}
const match = (path, pat) => path.length === pat.length && pat.every((s, i) => s === path[i] || (s === "*" && /^(\*|\d+)$/.test(path[i])) || (s === "*" && path[i] === "*"));
const startsWith = (path, pat) => path.length <= pat.length && path.every((s, i) => s === pat[i] || (pat[i] === "*" && s === "*"));

// Text an attacker writes, from GitHub Security Lab's list of untrusted input.
export const UNTRUSTED = [
  "github.event.issue.title", "github.event.issue.body", "github.event.pull_request.title", "github.event.pull_request.body",
  "github.event.pull_request.head.ref", "github.event.pull_request.head.label", "github.event.pull_request.head.repo.default_branch",
  "github.event.comment.body", "github.event.review.body", "github.event.review_comment.body",
  "github.event.discussion.title", "github.event.discussion.body", "github.event.discussion_comment.body",
  "github.event.pages.*.page_name", "github.event.commits.*.message", "github.event.commits.*.author.email", "github.event.commits.*.author.name",
  "github.event.head_commit.message", "github.event.head_commit.author.email", "github.event.head_commit.author.name", "github.head_ref",
  "github.event.workflow_run.head_branch", "github.event.workflow_run.head_commit.message",
  "github.event.workflow_run.head_commit.author.email", "github.event.workflow_run.head_commit.author.name",
].map((s) => s.split("."));
// Refs that point at the pull request's own code.
const PR_CODE = [
  "github.event.pull_request.head.sha", "github.event.pull_request.head.ref", "github.event.pull_request.merge_commit_sha", "github.head_ref",
  "github.event.workflow_run.head_sha", "github.event.workflow_run.head_branch", "github.event.workflow_run.head_commit.id",
].map((s) => s.split("."));

// Does the attacker's text come out of this expression as a string? Comparisons and contains() don't let it out.
function leaks(n, from) {
  switch (n?.op) {
    case "ctx": case "idx": { const p = pathOf(n); return !!p && from.some((u) => match(p, u)); }
    case "||": case "&&": return leaks(n.l, from) || leaks(n.r, from);
    case "call":
      if (n.fn === "tojson") { const p = pathOf(n.args[0] || {}); return leaks(n.args[0], from) || (!!p && from.some((u) => startsWith(p, u))); }
      if (["format", "join", "fromjson"].includes(n.fn)) return n.args.some((a) => leaks(a, from));
      return false;
    default: return false;
  }
}
// every context path an expression mentions
function paths(n, out = []) {
  if (!n) return out;
  const p = n.op === "ctx" || n.op === "idx" ? pathOf(n) : null;
  if (p) { out.push(p); return out; }
  for (const k of ["x", "l", "r"]) if (n[k]) paths(n[k], out);
  for (const a of n.args || []) paths(a, out);
  return out;
}
const exprs = (s) => blocks(s).map(parse).filter(Boolean);
const showExpr = (s, test) => blocks(s).find((b) => { const e = parse(b); return e && test(e); });

// ---------------------------------------------------------------- the same walk ghaudit makes
function triggers(wf) {
  const on = wf.has("on") ? wf.get("on") : get(wf, true);
  if (isStr(on)) return [on];
  if (Array.isArray(on)) return on.filter(isStr);
  if (isDict(on)) return [...on.keys()].filter(isStr);
  return [];
}
const truthy = (v) => !(v === null || v === false || v === "" || v === 0n || (Array.isArray(v) && !v.length) || (isDict(v) && !v.size));
function* steps(wf) {
  const jobs = get(wf, "jobs");
  if (!isDict(jobs)) return;
  for (const [jobId, job] of jobs.entries()) {
    if (!isDict(job)) continue;
    const list = get(job, "steps");
    if (!Array.isArray(list)) continue;
    for (const [i, step] of list.entries()) {
      if (!isDict(step)) continue;
      const nm = get(step, "name"), uses = get(step, "uses");
      yield [jobId, job, truthy(nm) ? nm : truthy(uses) ? uses : `step ${i + 1}`, step];
    }
  }
}
const lines = (s) => s.split("\n");

// ---------------------------------------------------------------- the checks
// Each finding: { rule, job, step, what, why }. job and step are the values ghaudit would print.
export function second(wf) {
  const out = [];
  if (!isDict(wf)) return out;
  const trig = triggers(wf), privileged = trig.some((t) => t === "pull_request_target" || t === "workflow_run");
  const fromPRs = trig.some((t) => t === "pull_request" || t === "pull_request_target");
  const add = (rule, job, step, what, why) => out.push({ rule, job, step, what, why });
  const jobs = get(wf, "jobs");
  const wfEnv = get(wf, "env");

  for (const [job, jobDict, step, s] of steps(wf)) {
    const run = get(s, "run"), uses = get(s, "uses"), w = get(s, "with");
    // GHA002: attacker text pasted into a script
    if (isStr(run)) {
      const b = showExpr(run, (e) => leaks(e, UNTRUSTED));
      if (b) add("GHA002", job, step, `\${{${b}}}`, "GitHub pastes this into the script before the shell runs it, and an attacker writes that text.");
    }
    if (isStr(uses) && /^actions\/github-script@/.test(uses) && isDict(w) && isStr(get(w, "script"))) {
      const b = showExpr(get(w, "script"), (e) => leaks(e, UNTRUSTED));
      if (b) add("GHA002", job, step, `\${{${b}}}`, "GitHub pastes this into the JavaScript before it runs, and an attacker writes that text.");
    }
    // GHA003: a privileged run that checks out or fetches the pull request's code
    if (privileged) {
      const ref = isDict(w) ? get(w, "ref") : null;
      if (isStr(uses) && uses.startsWith("actions/checkout") && isStr(ref)) {
        const b = showExpr(ref, (e) => paths(e).some((p) => PR_CODE.some((u) => match(p, u))));
        if (b) add("GHA003", job, step, `ref: \${{${b}}}`, "That's the pull request's own code, checked out with secrets and a write token.");
      }
      if (isStr(run)) {
        const l = lines(run).find((x) => /\bgh\s+pr\s+checkout\b/.test(x) || /\bgit\s+(fetch|pull)\b.*\bpull\/[^\s/]+\/(head|merge)\b/.test(x)
          || (/\bgit\s+(fetch|checkout|switch|pull)\b/.test(x) && exprs(x).some((e) => paths(e).some((p) => PR_CODE.some((u) => match(p, u))))));
        if (l) add("GHA003", job, step, l.trim(), "That fetches the pull request's own code into a run that holds secrets and a write token.");
      }
    }
    if (isStr(run)) {
      for (const l of lines(run)) {
        // GHA006: downloaded and run without a check
        if (/\b(curl|wget)\b/.test(l) && (/\|\s*(sudo(\s+-\S+)*\s+)?(env\s+)?(ba|z|da|k|c|tc|fi)?sh\b/.test(l)
          || /\|\s*(sudo(\s+-\S+)*\s+)?(python[0-9.]*|perl|ruby|node|php)\b/.test(l) || /\b(ba|z)?sh\s+<\(\s*(curl|wget)\b/.test(l) || /\b(ba|z)?sh\s+-c\s+["']?\$\(\s*(curl|wget)\b/.test(l)
          || /\beval\s+["']?\$\(\s*(curl|wget)\b/.test(l))) { add("GHA006", job, step, l.trim(), "That runs a script from the internet without checking it first."); break; }
      }
      // GHA007: a secret written to the log or a file, another way
      const env = new Map();
      for (const d of [wfEnv, get(jobDict, "env"), get(s, "env")]) if (isDict(d)) for (const [k, v] of d.entries()) if (isStr(k)) env.set(k, v);
      const secretVars = [...env].filter(([, v]) => isStr(v) && exprs(v).some((e) => paths(e).some((p) => p[0] === "secrets"))).map(([k]) => k);
      for (const l of lines(run)) {
        const ex = exprs(l);
        const dump = ex.some((e) => leaks(e, [["secrets", "*"]])) && /\b(echo|printf|cat|tee)\b|>/.test(l);   // toJSON(secrets)
        const encoded = ex.some((e) => paths(e).some((p) => p[0] === "secrets")) && /\b(base64|xxd|od|rev|hexdump)\b/.test(l);
        const viaEnv = /^\s*(echo|printf)\b/.test(l) && secretVars.find((k) => new RegExp(`\\$\\{?${k.replace(/[^\w]/g, "\\$&")}\\b`).test(l));
        if (dump || encoded || viaEnv) {
          add("GHA007", job, step, l.trim(), dump ? "That writes every secret the repository has." : encoded ? "Encoding a secret gets it past GitHub's log masking." : `$${viaEnv} holds a secret, and this writes it out.`);
          break;
        }
      }
    }
    // GHA001: a container image on a tag, which can be repointed like any action tag
    if (isStr(uses) && uses.startsWith("docker://") && !/@sha256:[0-9a-f]{64}$/.test(uses))
      add("GHA001", job, step, uses, "ghaudit skips docker:// on purpose, but a Docker tag can be repointed to a different image, just like an action tag.");
  }
  if (isDict(jobs)) {
    for (const [job, j] of jobs.entries()) {
      if (!isDict(j)) continue;
      // GHA001: a reusable workflow on a branch or tag
      const u = get(j, "uses");
      if (isStr(u) && !u.startsWith("./") && !/@[0-9a-f]{40}$/.test(u))
        add("GHA001", job, "", u, "The whole job runs another repository's workflow from a ref that can move. The README lists reusable workflows as a next step.");
      // GHA004: write-all on one job
      if (get(j, "permissions") === "write-all") add("GHA004", job, "", "permissions: write-all", "This job's token gets every scope.");
      // GHA008: self-hosted, written another way. Runner labels ignore case.
      if (fromPRs) {
        const r = get(j, "runs-on"), labels = isStr(r) ? [r] : Array.isArray(r) ? r : isDict(r) ? [get(r, "labels")].flat() : [];
        const hit = labels.find((x) => isStr(x) && x.toLowerCase() === "self-hosted");
        if (hit) add("GHA008", job, "", `runs-on: ${hit}`, "A self-hosted runner, reachable from pull requests.");
      }
    }
  }
  return out;
}

// Which of the second reader's findings ghaudit's report doesn't name, for the same rule, job and step.
// GHA004 has no place in ghaudit's report, so any GHA004 finding names it.
export function unnamed(found, findings, str) {
  const key = (r, j, s) => `${r}\u0000${str(j)}\u0000${str(s)}`;
  const named = new Set(findings.map((f) => key(f.rule, f.job, f.step)));
  return found.filter((d) => d.rule === "GHA004" ? !findings.some((f) => f.rule === "GHA004") : !named.has(key(d.rule, d.job, d.step)));
}
