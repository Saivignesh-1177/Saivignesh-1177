// can_it_fail: prove that every check is able to fail.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), can_it_fail.py.
// The verdict logic (manifest checks, the timeout rule, case order, every verdict and message) is fully
// ported. A browser cannot start processes, so the one thing handed in is `sys`:
//   sys.exists(path)               does the case file exist
//   sys.exec(args, cwd, timeout)   runs one command: returns its exit code, or "timeout", or "nostart"
//   sys.read(path)                 the manifest's bytes, or null
// kitSys() below runs the kit's own checks ("python3 claim_audit.py ...") through their JS ports.
import { loads, toFloat, str, truthy, isDict, get, iter, pylen, readText, dumps, dict, ljust, run, PyErr } from "./pyrt.js";
import { DOCS } from "./docs.js";

export const MAX_TIMEOUT = 600n;
const join = (a, b) => (b.startsWith("/") ? b : a.endsWith("/") ? a + b : a + "/" + b);
const dirname = (p) => p.slice(0, p.lastIndexOf("/")) || "/";

export function runCase(cmd, kase, cwd, timeout, sys) {
  const args = cmd.map((a) => a.replaceAll("{case}", kase));
  if (!cmd.some((a) => a.includes("{case}"))) args.push(kase);
  const r = sys.exec(args, cwd, timeout);
  if (r === "timeout" || r === "nostart") return r;
  return r === 0 ? "pass" : "fail";
}

// float(x) clamped the way max(1, min(MAX_TIMEOUT, x)) does it; ints stay ints (BigInt)
function clamp(x) {
  const lt = (a, b) => (typeof a === "bigint" && typeof b === "bigint" ? a < b : Number(a) < Number(b));
  const m = lt(x, MAX_TIMEOUT) ? x : MAX_TIMEOUT;
  return lt(1n, m) ? m : 1n;
}

export function judge(check, cwd, sys) {
  const name = str(get(check, "name", "unnamed"));
  const cmd = get(check, "cmd"), good = truthy(get(check, "good")) ? check.get("good") : [], bad = truthy(get(check, "bad")) ? check.get("bad") : [];
  if (!(Array.isArray(cmd) && cmd.length && cmd.every((a) => typeof a === "string"))) return { name, verdict: "NO RESULT", detail: "cmd must be a list of words" };
  if (!truthy(good) || !truthy(bad)) return { name, verdict: "UNPROVEN", detail: "needs at least one good case and one bad case" };
  let timeout;
  try { timeout = clamp(toFloat(get(check, "timeout", 60n))); }
  catch (e) { if (e instanceof PyErr && (e.type === "TypeError" || e.type === "ValueError")) timeout = 60n; else throw e; }
  for (const [kind, cases, want] of [["good", good, "pass"], ["bad", bad, "fail"]]) {
    for (const kase of iter(cases)) {
      if (typeof kase !== "string") throw new PyErr("TypeError", "expected str, bytes or os.PathLike object, not " + kase);
      if (!sys.exists(join(cwd, kase))) return { name, verdict: "NO RESULT", detail: kind + " case not found: " + kase };
      const got = runCase(cmd, kase, cwd, timeout, sys);
      if (got === "timeout" || got === "nostart") return { name, verdict: "NO RESULT", detail: (got === "timeout" ? "timed out on " : "could not start on ") + kase };
      if (got !== want) {
        return { name, verdict: kind === "bad" ? "CANNOT FAIL" : "CANNOT PASS", detail: (kind === "bad" ? "passed known-bad case " : "failed known-good case ") + kase };
      }
    }
  }
  return { name, verdict: "PROVEN", detail: `${pylen(good)} good, ${pylen(bad)} bad` };
}

export function runManifest(path, sys) {
  const bytes = sys.read(path);
  if (bytes === null) throw new PyErr("FileNotFoundError", `[Errno 2] No such file or directory: '${path}'`);
  const data = loads(readText(bytes, "strict"));
  const checks = isDict(data) ? get(data, "checks") : null;
  if (!Array.isArray(checks) || !checks.length) throw new PyErr("ValueError", 'manifest needs a non-empty "checks" list');
  const cwd = dirname(path);
  return checks.map((c) => judge(isDict(c) ? c : new Map(), cwd, sys));
}

// The original's self-test writes four tiny scripts and runs them with Python. Here they are the same four
// behaviours, run by a stand-in for the interpreter; the files and the manifest are in memory.
export function selftest(io) {
  const files = new Map([["/t/good.txt", "all fine\n"], ["/t/bad.txt", "this is BAD\n"]]);
  const scripts = {
    "real.py": (a) => (files.get(a[0]).includes("BAD") ? 1 : 0),
    "blind.py": () => 0,
    "broken.py": () => 1,
    "hang.py": (a, timeout) => (Number(timeout) < 30 ? "timeout" : 0),   // sleeps 30 s
  };
  const py = "python";
  const sys = {
    exists: (p) => files.has(p),
    read: (p) => (files.has(p) ? files.get(p) : null),
    exec: (args, cwd, timeout) => {
      if (args[0] !== py) return "nostart";
      const s = scripts[args[1]];
      return s ? s(args.slice(2).map((x) => join(cwd, x)), timeout) : 2;
    },
  };
  const checks = [
    { name: "real", cmd: [py, "real.py", "{case}"], good: ["good.txt"], bad: ["bad.txt"] },
    { name: "blind", cmd: [py, "blind.py"], good: ["good.txt"], bad: ["bad.txt"] },
    { name: "broken", cmd: [py, "broken.py"], good: ["good.txt"], bad: ["bad.txt"] },
    { name: "hang", cmd: [py, "hang.py"], good: ["good.txt"], bad: ["bad.txt"], timeout: 1 },
    { name: "nobad", cmd: [py, "real.py"], good: ["good.txt"], bad: [] },
    { name: "nocmd", cmd: ["no-such-program-xyz"], good: ["good.txt"], bad: ["bad.txt"] },
    { name: "nocase", cmd: [py, "real.py"], good: ["missing.txt"], bad: ["bad.txt"] },
    { name: "shell", cmd: "exit 0", good: ["good.txt"], bad: ["bad.txt"] },
  ];
  files.set("/t/m.json", JSON.stringify({ checks }));
  const got = runManifest("/t/m.json", sys).map((r) => r.verdict);
  const want = ["PROVEN", "CANNOT FAIL", "CANNOT PASS", "NO RESULT", "UNPROVEN", "NO RESULT", "NO RESULT", "NO RESULT"];
  let bad = 0;
  checks.forEach((c, i) => {
    const ok = got[i] === want[i]; bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + c.name + " -> " + got[i] + (ok ? "" : " (want " + want[i] + ")"));
  });
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

export function main(io, argv, sys) {
  if (argv.includes("--selftest")) return selftest(io);
  const args = argv.filter((a) => !a.startsWith("--"));
  if (args.length !== 1) { io.print(DOCS.can_it_fail); return 2; }
  let rows;
  try { rows = runManifest(args[0], sys); }
  catch (e) {
    if (e instanceof PyErr && ["FileNotFoundError", "ValueError", "JSONDecodeError", "UnicodeDecodeError"].includes(e.type)) { io.eprint("bad manifest: " + e.message); return 2; }
    throw e;
  }
  const proven = rows.filter((r) => r.verdict === "PROVEN").length;
  if (argv.includes("--json")) io.print(dumps(dict({ proven: BigInt(proven), total: BigInt(rows.length), checks: rows.map(dict) }), { indent: 2 }));
  else {
    for (const r of rows) io.print(ljust(r.verdict, 12) + " " + r.name + "   (" + r.detail + ")");
    io.print(`\n${proven} of ${rows.length} checks proven able to fail.`);
  }
  return proven === rows.length ? 0 : 1;
}
export const cli = (argv, sys) => run(main, argv, sys);
