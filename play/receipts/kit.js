// The kit in one folder, in memory. The Python tools start each other as processes ("python3 claim_audit.py
// cases/honest.txt"); a browser can't, so this runs the same command lines through the JS ports, over a
// folder held in a Map (path -> {bytes, mtime}). can_it_fail, selftest_all and kit_mcp use it as their `sys`.
// Command lines are read the way each tool's argparse would read well-formed ones.
// shortcut: a malformed command line gets exit code 2 and a one-line usage note, not argparse's exact text. Upgrade if argparse is ported.
import * as claim from "./claim_audit.js";
import * as rulebook from "./rulebook.js";
import * as walk from "./walk_audit.js";
import * as evidence from "./evidence_fresh.js";
import * as licence from "./licence_ledger.js";
import * as sound from "./sound_check.js";
import * as cif from "./can_it_fail.js";
import * as sta from "./selftest_all.js";
import * as mcp from "./kit_mcp.js";
import { run, floatFromStr, PyErr } from "./pyrt.js";

export const TOOL_FILES = ["can_it_fail.py", "claim_audit.py", "evidence_fresh.py", "kit_mcp.py", "licence_ledger.py", "rulebook.py", "selftest_all.py", "sound_check.py", "walk_audit.py"];
const te = (s) => (typeof s === "string" ? new TextEncoder().encode(s) : s);
const base = (p) => p.slice(p.lastIndexOf("/") + 1);

// files: Map of absolute path -> {bytes, mtime} (or text). here: the kit's own folder.
export function makeKit({ files = new Map(), now = () => Date.now() / 1000, here = "/kit", sound: recorded = null } = {}) {
  for (const [p, v] of files) if (typeof v === "string" || v instanceof Uint8Array) files.set(p, { bytes: te(v), mtime: now() });
  const abs = (cwd, p) => mcp.resolve(cwd, p);
  const isdir = (p) => { const d = p.endsWith("/") ? p : p + "/"; return p === "/" || [...files.keys()].some((k) => k.startsWith(d)); };
  const read = (p) => (files.has(p) ? files.get(p).bytes : null);
  const sys = {
    files, now, here,
    exists: (p) => files.has(abs("/", p)) || isdir(abs("/", p)),
    isfile: (p) => files.has(p),
    isdir,
    read,
    listdir: (folder) => [...new Set([...files.keys()].filter((k) => k.startsWith(folder + "/")).map((k) => k.slice(folder.length + 1).split("/")[0]))],
    // can_it_fail and selftest_all start "python3 SCRIPT ARGS": {code, out}, or "nostart"
    py(args, cwd) {
      if (!["python3", "python"].includes(args[0]) || args.length < 2) return "nostart";
      const p = abs(cwd, args[1]);
      if (!files.has(p)) return { code: 2, out: `python3: can't open file '${p}': [Errno 2] No such file or directory\n` };
      if (!TOOL_FILES.includes(base(p))) return "nostart";   // only the kit's own tools have JS ports
      return sys.tool(base(p), args.slice(2), cwd, null);
    },
    exec: (args, cwd) => { const r = sys.py(args, cwd); return typeof r === "string" ? r : r.code; },
    // kit_mcp starts HERE/script
    tool(script, argv, cwd, stdin) {
      const r = runScript(script, argv, cwd, stdin);
      if (r === "nostart") return r;
      // a crash prints Python's traceback on stderr; the port gives its last line only (no file paths or source lines)
      const tb = r.crash ? `Traceback (most recent call last):\n${r.crash}${r.crashMsg ? ": " + r.crashMsg : ""}\n` : "";
      return { code: r.code, out: r.err + tb + r.out };
    },
  };
  const opts = (argv, spec) => {   // --name value / --flag, plus positionals
    const o = { _: [] };
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a.startsWith("--") && spec[a] === "flag") o[a] = true;
      else if (a.startsWith("--") && spec[a] === "value" && i + 1 < argv.length) o[a] = argv[++i];
      else if (a.startsWith("-") && a.length > 1 && !/^-\d/.test(a)) return null;
      else o._.push(a);
    }
    return o;
  };
  const usage = (name) => ({ out: "", err: `usage: ${name} (see --help)\n`, code: 2 });
  const fileObj = (p) => (files.has(p) ? { name: base(p), bytes: files.get(p).bytes, mtime: files.get(p).mtime } : null);
  function runScript(name, argv, cwd, stdin) {
    if (name === "claim_audit.py") {
      const args = argv.filter((a) => !a.startsWith("--"));
      if (args.length === 1) return claim.cli(argv, read(abs(cwd, args[0])));
      if (args.length === 0 && !argv.includes("--selftest")) return claim.cli(argv, stdin || new Uint8Array(), true);
      return claim.cli(argv, null);
    }
    if (name === "rulebook.py") {
      const folder = { has: (q) => files.has(abs(cwd, q)), get: (q) => files.get(abs(cwd, q)).bytes, set: (q, t) => files.set(abs(cwd, q), { bytes: te(t), mtime: now() }) };
      return rulebook.cli(argv, folder);
    }
    if (name === "walk_audit.py") {
      if (argv.includes("--selftest")) return walk.cli({ selftest: true });
      const o = opts(argv, { "--unit": "value", "--floor": "value", "--json": "flag" });
      if (!o || o._.length !== 1 || (o["--unit"] && !["m", "cm"].includes(o["--unit"]))) return usage(name);
      let floor = null;
      if (o["--floor"] !== undefined) { try { floor = floatFromStr(o["--floor"]); } catch { return usage(name); } }
      const p = abs(cwd, o._[0]);
      return walk.cli({ trail: read(p), name: base(o._[0]), unit: o["--unit"] || "m", floor, json: !!o["--json"] });
    }
    if (name === "evidence_fresh.py") {
      if (argv.includes("--selftest")) return evidence.cli({ selftest: true });
      const o = opts(argv, { "--claim": "value", "--ledger": "value", "--max-age-hours": "value" });
      if (!o || !o._.length) return o ? evidence.cli({}) : usage(name);
      const cmd = o._[0], lp = abs(cwd, o["--ledger"] || "evidence.jsonl");
      if (!["add", "verify", "list"].includes(cmd) || (cmd === "add" && (o._.length !== 2 || o["--claim"] === undefined)) || (cmd !== "add" && o._.length !== 1)) return usage(name);
      let maxAgeHours = 24.0;
      if (o["--max-age-hours"] !== undefined) { try { maxAgeHours = floatFromStr(o["--max-age-hours"]); } catch { return usage(name); } }
      const op = { cmd, file: cmd === "add" ? fileObj(abs(cwd, o._[1])) : null, claim: o["--claim"], ledger: read(lp), maxAgeHours, now: now() };
      const r = run(evidence.main, op);
      if (op.ledgerAfter && op.ledgerAfter !== op.ledger) files.set(lp, { bytes: op.ledgerAfter, mtime: now() });
      return r;
    }
    if (name === "licence_ledger.py") {
      if (argv.includes("--selftest")) return licence.cli({ selftest: true });
      const o = opts(argv, { "--ledger": "value", "--json": "flag" });
      if (!o || !o._.length) return o ? licence.cli({}) : usage(name);
      const cmd = o._[0];
      if (!["check", "disclose", "credits"].includes(cmd) || o._.length !== (cmd === "check" ? 2 : 1) || (cmd !== "check" && o["--json"])) return usage(name);
      const lname = o["--ledger"] || "licences.json", lp = abs(cwd, lname);
      let list = null;
      if (cmd === "check") {
        const f = abs(cwd, o._[1]);
        if (isdir(f)) list = [...files.keys()].filter((k) => k.startsWith(f + "/")).map((k) => k.slice(f.length + 1));
      }
      return licence.cli({ cmd, ledger: read(lp), ledgerName: lname, files: list, folder: o._[1], json: !!o["--json"] });
    }
    if (name === "sound_check.py") {
      if (argv.includes("--selftest")) return sound.cli({ selftest: true, recorded });
      return "nostart";   // shortcut: no ffmpeg in a browser, so a recording cannot be measured here. Upgrade if an ffmpeg build is ever loaded.
    }
    if (name === "can_it_fail.py") {
      const args = argv.filter((a) => !a.startsWith("--"));
      return cif.cli(args.length === 1 ? argv.map((a) => (a === args[0] ? abs(cwd, a) : a)) : argv, { exists: sys.exists, read, exec: sys.exec });
    }
    if (name === "selftest_all.py") {
      const args = argv.filter((a) => !a.startsWith("--"));
      const ssys = { ...sys, exec: (a, c) => sys.py(a, c) };
      return sta.cli(args.length === 1 ? argv.map((a) => (a === args[0] ? abs(cwd, a) : a)) : argv, ssys);
    }
    if (name === "kit_mcp.py") {
      if (argv.includes("--selftest")) return run(mcp.selftest, sys);
      return run(mcp.serve, new TextDecoder().decode(stdin || new Uint8Array()), cwd, sys);
    }
    return "nostart";
  }
  return sys;
}

// The kit's own folder: the nine tools (each stands for its JS port, which has a self-test), the manifest
// and the cases from the repo. cases: {"cases/honest.txt": text, ...}; manifest: can_it_fail.json's text.
export function kitFolder({ here = "/kit", manifest, cases }) {
  const files = new Map();
  for (const t of TOOL_FILES) files.set(here + "/" + t, `# ${t}: ported to ${t.replace(".py", ".js")}, which has a --selftest\n`);
  files.set(here + "/can_it_fail.json", manifest);
  for (const [p, text] of Object.entries(cases)) files.set(here + "/" + p, text);
  return files;
}
