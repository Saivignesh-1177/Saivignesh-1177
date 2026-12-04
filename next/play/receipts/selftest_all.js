// selftest_all: check the whole kit with one command.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), selftest_all.py.
// The verdict logic is fully ported. Listing a folder, reading a tool and starting it are handed in as `sys`:
//   sys.listdir(folder)  names in the folder        sys.isfile(path)   is it a file
//   sys.read(path)       bytes, or null             sys.exec(args, cwd, timeout) -> {code, out} | "timeout" | "nostart"
// kit.js gives a `sys` whose folder holds the nine tools and runs each one's self-test through its JS port.
import { decode, strip, splitlines, slice, sorted, gfmt, floatFromStr, dumps, dict, ljust, run, PyErr } from "./pyrt.js";
import { DOCS } from "./docs.js";

const join = (a, b) => (a.endsWith("/") ? a + b : a + "/" + b);

export function runOne(args, cwd, timeout, sys) {
  const p = sys.exec(args, cwd, timeout);
  if (p === "timeout") return ["NO RESULT", `timed out after ${gfmt(timeout)} s`];
  if (p === "nostart") return ["NO RESULT", "could not start: FileNotFoundError"];
  const ls = splitlines(strip(typeof p.out === "string" ? p.out : decode(p.out, "replace")));
  const last = slice(ls.length ? ls[ls.length - 1] : "", 0, 120);
  return [p.code === 0 ? "PASS" : "FAIL", last];
}

export function checkFolder(folder, timeout = 120.0, skip = [], sys) {
  const rows = [];
  for (const name of sorted(sys.listdir(folder))) {
    if (!name.endsWith(".py") || name.startsWith("_") || name.startsWith(".") || skip.includes(name)) continue;
    const src = sys.read(join(folder, name));
    const has = src !== null && (typeof src === "string" ? src : decode(src, "replace")).includes("--selftest");
    if (!has) { rows.push({ tool: name, verdict: "NO SELF-TEST", detail: 'no "--selftest" found' }); continue; }
    const [v, d] = runOne(["python", name, "--selftest"], folder, timeout, sys);
    rows.push({ tool: name, verdict: v, detail: d });
  }
  if (sys.isfile(join(folder, "can_it_fail.py")) && sys.isfile(join(folder, "can_it_fail.json"))) {
    const [v, d] = runOne(["python", "can_it_fail.py", "can_it_fail.json"], folder, timeout, sys);
    rows.push({ tool: "can_it_fail.json", verdict: v, detail: d });
  }
  return rows;
}

// The original writes six small files to a temporary folder and runs them. Here the folder is in memory and
// a stand-in interpreter gives each script the behaviour its source describes.
export function selftest(io) {
  const files = new Map();
  const w = (name, text) => files.set("/t/" + name, text);
  const behave = {
    "a_good.py": () => ({ code: 0, out: "ok\n" }),
    "b_bad.py": () => ({ code: 1, out: "1 failed\n" }),
    "c_hang.py": (timeout) => (timeout < 30 ? "timeout" : { code: 0, out: "" }),   // sleeps 30 s
    "d_none.py": () => ({ code: 0, out: "a tool with no test\n" }),
    "_private.py": () => ({ code: 1, out: "" }),
    "only_good.py": () => ({ code: 0, out: "" }),
  };
  const sys = {
    listdir: () => [...files.keys()].map((p) => p.slice(3)),
    isfile: (p) => files.has(p),
    read: (p) => (files.has(p) ? files.get(p) : null),
    exec: (args, cwd, timeout) => behave[args[1]](timeout),
  };
  w("a_good.py", "import sys\nif '--selftest' in sys.argv: print('ok'); sys.exit(0)\n");
  w("b_bad.py", "import sys\nif '--selftest' in sys.argv: print('1 failed'); sys.exit(1)\n");
  w("c_hang.py", "import sys, time\nif '--selftest' in sys.argv: time.sleep(30)\n");
  w("d_none.py", "print('a tool with no test')\n");
  w("_private.py", "raise SystemExit(1)\n");
  w("notes.txt", "--selftest\n");
  const rows = checkFolder("/t", 1.5, [], sys);
  const got = rows.map((r) => [r.tool, r.verdict]);
  w("only_good.py", "import sys\nsys.exit(0)  # --selftest\n");
  for (const n of ["b_bad.py", "c_hang.py", "d_none.py"]) files.delete("/t/" + n);
  const clean = checkFolder("/t", 5, [], sys).every((r) => r.verdict === "PASS");
  const want = [["a_good.py", "PASS"], ["b_bad.py", "FAIL"], ["c_hang.py", "NO RESULT"], ["d_none.py", "NO SELF-TEST"]];
  let bad = 0;
  want.forEach((x, i) => {
    const g = i < got.length ? got[i] : ["missing", ""];
    const ok = g[0] === x[0] && g[1] === x[1]; bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + x[0] + " -> " + g[1] + (ok ? "" : " (want " + x[1] + ")"));
  });
  for (const [ok, name] of [[got.length === want.length, "private and non-Python files are left alone"], [clean, "an all-good folder passes"]]) {
    bad += !ok; io.print((ok ? "PASS " : "FAIL ") + name);
  }
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// main(io, argv, sys): sys.here is the folder used when none is given; sys.isdir(path) is asked for a given one
export function main(io, argv, sys) {
  if (argv.includes("--selftest")) return selftest(io);
  let timeout = 120.0;
  const args = [];
  for (const a of argv) {
    if (a.startsWith("--timeout=")) {
      try { const t = floatFromStr(a.split("=").slice(1).join("=")); timeout = Math.max(1.0, Math.min(1800.0, t)); if (Number.isNaN(t)) timeout = 1800.0; }
      catch (e) { if (e instanceof PyErr) { io.print(DOCS.selftest_all); return 2; } throw e; }
    } else if (!a.startsWith("--")) args.push(a);
  }
  if (args.length > 1) { io.print(DOCS.selftest_all); return 2; }
  const folder = args.length ? args[0] : sys.here;
  if (!sys.isdir(folder)) { io.eprint("not a folder: " + folder); return 2; }
  const rows = checkFolder(folder, timeout, [], sys);
  const passed = rows.filter((r) => r.verdict === "PASS").length;
  if (argv.includes("--json")) io.print(dumps(dict({ passed: BigInt(passed), total: BigInt(rows.length), tools: rows.map(dict) }), { indent: 2 }));
  else {
    for (const r of rows) io.print(ljust(r.verdict, 13) + " " + r.tool + "   (" + r.detail + ")");
    io.print(`\n${passed} of ${rows.length} passed.`);
  }
  return rows.length && passed === rows.length ? 0 : 1;
}
export const cli = (argv, sys) => run(main, argv, sys);
