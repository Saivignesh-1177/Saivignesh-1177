// The proof that these are the receipts checks, not look-alikes: every port's own self-test, the repo's
// cases run through the ported can_it_fail, and answers recorded from the Python originals (proof.json).
// replay() is the same function the offline comparison used for every generated case.
import * as claim from "./claim_audit.js";
import * as rule from "./rulebook.js";
import * as walk from "./walk_audit.js";
import * as lic from "./licence_ledger.js";
import * as evid from "./evidence_fresh.js";
import * as sound from "./sound_check.js";
import * as cif from "./can_it_fail.js";
import * as sta from "./selftest_all.js";
import * as mcp from "./kit_mcp.js";
import { makeKit, kitFolder } from "./kit.js";
import { floatFromStr, floatRepr } from "./pyrt.js";

let PROOF = null;
// In the browser the page serves proof.json next to this module; under node a harness sets globalThis.__RECEIPTS_PROOF__.
export const ready = () => (PROOF ? Promise.resolve(PROOF) : (globalThis.__RECEIPTS_PROOF__
  ? Promise.resolve(globalThis.__RECEIPTS_PROOF__)
  : fetch(new URL("proof.json", import.meta.url)).then((r) => r.json())).then((j) => (PROOF = j)));

const B = (s) => (s === null || s === undefined ? null : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const b64 = (u) => { const b = typeof u === "string" ? new TextEncoder().encode(u) : u; let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const opt = (argv, name) => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
const inf = (v) => (v === "-inf" ? -Infinity : v);

// One recorded case, run the way the oracle ran the Python original. Where the original started processes
// (can_it_fail, selftest_all), both sides used the same stand-in: a fixed rule (cif) or a recorded table (sta).
export function replay(c) {
  const k = c.kind;
  if (k === "claim") return c.stdin !== undefined ? claim.cli(c.argv, B(c.stdin), true) : claim.cli(c.argv, B(c.b64));
  if (k === "rule") {
    const folder = new Map([["AGENTS.md", B(c.b64)]]);
    const r = rule.cli(c.argv, folder);
    r.after = Object.fromEntries([...folder].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([n, v]) => [n, b64(v)]));
    return r;
  }
  if (k === "walk") {
    const f = opt(c.argv, "--floor");
    return walk.cli({ trail: B(c.b64), name: "w.jsonl", unit: opt(c.argv, "--unit") || "m", floor: f === undefined ? null : floatFromStr(f), json: c.argv.includes("--json") });
  }
  if (k === "lic") return lic.cli({ cmd: c.argv[0], ledger: B(c.b64), files: c.files, folder: "assets", json: c.argv.includes("--json") });
  if (k === "evid") {
    const o = { cmd: c.cmd, ledger: B(c.ledger), now: c.now };
    if (c.cmd === "add") Object.assign(o, { file: c.file && { name: c.file.name, bytes: B(c.file.b64), mtime: c.file.mtime }, claim: c.claim, maxAgeHours: floatFromStr(c.maxAge) });
    const r = evid.cli(o);
    r.after = c.cmd === "add" && o.ledgerAfter ? b64(o.ledgerAfter) : c.ledger;
    return r;
  }
  if (k === "sound") {
    const a = c.argv, n = (f, d) => (opt(a, f) === undefined ? d : floatFromStr(opt(a, f)));
    const m = c.m && { ...c.m, lufs: inf(c.m.lufs), peak: inf(c.m.peak) };
    const r = sound.cli({ m, env: c.env, name: "f.wav", target: n("--target", -24.0), tolerance: n("--tolerance", 2.0), peak: n("--peak", -1.0), jump: n("--jump", 10.0), maxSilence: n("--max-silence", 3.0), json: a.includes("--json") });
    if (c.pcm !== undefined) r.pcm_env = sound.envelopeFromPcm(B(c.pcm));
    return r;
  }
  if (k === "cif") {
    const files = new Set(["/m/a.txt", "/m/b.txt", "/m/c.txt", "/m/sub/d.txt", "/m/m.json"]), dirs = new Set(["/", "/m", "/m/sub"]);
    return cif.cli(c.argv, {
      read: (p) => (p === "/m/m.json" ? B(c.b64) : null),
      exists: (p) => { if (p.includes("\0")) return false; const q = mcp.resolve("/", p); return files.has(q) || dirs.has(q); },
      exec: (args, cwd, timeout) => {   // the oracle's stand-in for subprocess.run
        let h = 0;
        Array.from(args.join("|") + "|" + (typeof timeout === "bigint" ? timeout.toString() : floatRepr(timeout))).forEach((ch, i) => { h += ch.codePointAt(0) * (i + 1); });
        h %= 11;
        return h === 9 ? "timeout" : h === 10 ? "nostart" : [0, 0, 0, 1, 1, 2, 0, 1, 3][h];
      },
    });
  }
  if (k === "sta") {
    const outs = c.outs.map(B), has = (p) => p.startsWith("/s/") && Object.hasOwn(c.srcs, p.slice(3));
    return sta.cli(c.argv, {
      listdir: () => c.listing, isfile: has, isdir: (p) => p === "/s", read: (p) => (has(p) ? c.srcs[p.slice(3)] : null), here: "/s",
      exec: (args) => {
        const [st, oi] = c.table[args[1]] || c.table["can_it_fail.py"] || ["ok", 0];
        return st === "hang" ? "timeout" : st === "nostart" ? "nostart" : { code: { ok: 0, fail: 1, fail2: 2 }[st], out: outs[oi] };
      },
    });
  }
  if (k === "kit") {
    const files = new Map(Object.entries(c.files).map(([p, v]) => ["/project/" + p, B(v)]));
    return mcp.cli(new TextDecoder().decode(B(c.stdin)), "/project", makeKit({ files }));
  }
  throw new Error("unknown kind " + k);
}

// A tool that crashes inside kit_mcp sends Python's traceback (file paths, source lines); only its exception
// line can be compared, so both sides are reduced to "Traceback: <type>" before comparing.
const TB = /Traceback \(most recent call last\):\n(?:[ \t][^\n]*\n)*(\w+)[^\n]*/g;
export const tbNorm = (out) => out.split("\n").map((l) => {
  try { const o = JSON.parse(l), x = o?.result?.content?.[0]; if (x && typeof x.text === "string" && x.text.includes("Traceback")) { x.text = x.text.replace(TB, "Traceback: $1"); return JSON.stringify(o); } } catch { /* not a reply line */ }
  return l;
}).join("\n");
// kit_mcp sessions also print the wall-clock time of evidence entries, which no two runs share.
const kitNorm = (out) => tbNorm(out).replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/g, "<clock>");
// which parts differ: [] when the port gave exactly what Python gave
export function differs(c, r) {
  const bad = [];
  if (r.out !== c.out && !(c.kind === "kit" && kitNorm(r.out) === kitNorm(c.out))) bad.push("out");
  if ((r.crash || null) !== (c.crash || null)) bad.push("crash");
  if (r.code !== c.code) bad.push("code");
  if (!c.crash && c.kind !== "kit" && r.err !== c.err) bad.push("err");
  if (c.after !== undefined && JSON.stringify(r.after) !== JSON.stringify(c.after)) bad.push("after");
  if (c.pcm_env !== undefined && JSON.stringify(r.pcm_env) !== JSON.stringify(c.pcm_env)) bad.push("pcm_env");
  return bad;
}

const NAMES = { claim: "claim_audit", rule: "rulebook", walk: "walk_audit", lic: "licence_ledger", evid: "evidence_fresh", sound: "sound_check", cif: "can_it_fail", sta: "selftest_all", kit: "kit_mcp" };
const fmt = (n) => n.toLocaleString("en");

export const proof = {
  heading: "Are these the real receipts?",
  intro: ["They're line-for-line ports of ", ["receipts", "https://github.com/Saivignesh-1177/receipts"], " (commit d952130) from Python to JavaScript. Run each tool's own self-test here, the repo's known-good and known-bad cases, and compare against answers recorded from the Python originals."],
  pass: "They're the real receipts.",
  async run(row) {
    const P = await ready();
    const kit = makeKit({ files: kitFolder({ manifest: P.repo.manifest, cases: P.repo.cases }), sound: P.sound });
    let all = true;
    for (const t of ["claim_audit.py", "rulebook.py", "walk_audit.py", "evidence_fresh.py", "licence_ledger.py", "sound_check.py", "can_it_fail.py", "selftest_all.py", "kit_mcp.py"]) {
      const r = kit.tool(t, ["--selftest"], kit.here, null);
      const last = r.out.trim().split("\n").pop();
      const note = t === "sound_check.py" ? " (ffmpeg's measurements recorded from the original's run)" : "";
      all = row(r.code === 0, `${t}: its own --selftest, ported: ${last}${note}`) && all;
    }
    const m = kit.tool("can_it_fail.py", ["can_it_fail.json"], kit.here, null);
    const left = P.repo.left_out ? ` (${P.repo.left_out})` : "";
    all = row(m.code === 0, `The repo's can_it_fail.json${left}, run through the ported can_it_fail: ${m.out.trim().split("\n").pop()}`) && all;
    const s = kit.tool("selftest_all.py", [], kit.here, null);
    all = row(s.code === 0, `selftest_all over the whole kit: ${s.out.trim().split("\n").pop()}`) && all;
    const per = {};
    for (const c of P.recorded) { const p = (per[c.kind] ||= [0, 0]); p[1]++; try { if (!differs(c, replay(c)).length) p[0]++; } catch { /* a throw is a mismatch */ } }
    let n = 0, t = 0;
    for (const [k, [ok, tot]] of Object.entries(per)) { n += ok; t += tot; all = row(ok === tot, `${NAMES[k]}: ${fmt(ok)} of ${fmt(tot)} recorded answers match the Python original, printed output and exit code included.`) && all; }
    const o = P.offline_check;
    row(true, `Before shipping, ${fmt(o.cases)} generated cases (seeds ${o.seeds.join(" and ")}, the second held out until the end) went through both versions. ${fmt(o.matched)} of ${fmt(o.cases)} matched exactly${o.matched < o.cases ? `; the rest: ${o.unmatched}` : ""}.`);
    for (const m of o.mutations) row(m.caught > 0, `A deliberate bug (${m.what}) made ${fmt(m.caught)} of those cases differ, so the comparison would have caught it.`);
    return all;
  },
};
