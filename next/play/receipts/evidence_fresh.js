// evidence_fresh: old proof cannot pass for new work.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), evidence_fresh.py.
// The ledger logic (the sha256 chain, every refusal and every message) is fully ported. What the disk and
// the clock gave the original is handed in: the proof file as {name, bytes, mtime} (a browser File gives
// all three), the ledger as bytes, and "now" in seconds. add() returns the new ledger bytes instead of
// appending to a file.
import { loads, dumps, sha256, encode, splitWs, slice, strip, cmp, str, eq, isDict, readText, fixed, gfmt, run, PyErr, typeName, rjust, repr } from "./pyrt.js";
import { lines } from "./walk_audit.js";
import { DOCS } from "./docs.js";

export const FIELDS = ["n", "time", "sha256", "size", "name", "claim", "prev"];

export const fileHash = (bytes) => sha256(bytes);
export const entryHash = (e) => sha256(encode(dumps(FIELDS.map((k) => e.get(k)), { ascii: false, seps: [",", ":"] })));

// read_ledger(bytes): returns [entries, problem]; problem is "" when the chain is intact. null: no ledger yet.
export function readLedger(bytes) {
  if (bytes === null) return [[], ""];
  const entries = [];
  let prev = "", lastTime = "", i = 0;
  for (const line of lines(readText(bytes, "strict"))) {
    i++;
    if (!strip(line)) continue;
    let e, ok;
    try {
      e = loads(line);
      ok = isDict(e) && [...FIELDS, "entry"].every((k) => e.has(k));
    } catch (x) {
      if (x instanceof PyErr && (x.type === "JSONDecodeError" || x.type === "ValueError")) ok = false; else throw x;
    }
    if (!ok) return [entries, `line ${i} is not a ledger entry`];
    if (!eq(e.get("n"), BigInt(entries.length + 1)) || !eq(e.get("prev"), prev)) return [entries, `line ${i} does not follow the line before it (removed or reordered)`];
    if (!eq(e.get("entry"), entryHash(e))) return [entries, `line ${i} was edited after it was written`];
    if (cmp(str(e.get("time")), lastTime) < 0) return [entries, `line ${i} is dated earlier than the line before it`];
    [prev, lastTime] = [e.get("entry"), str(e.get("time"))];
    entries.push(e);
  }
  return [entries, ""];
}

const iso = (now) => new Date(Math.floor(now) * 1000).toISOString().replace(/\.\d+Z$/, "Z");
const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
const asBytes = (x) => (typeof x === "string" ? new TextEncoder().encode(x) : x);

// add(file, claim, ledger, maxAgeHours, now): file is {name, bytes, mtime} or null when there is no such file.
// Returns [verdict, detail, ledger bytes afterwards].
export function add(file, claim, ledger, maxAgeHours = 24.0, now = Date.now() / 1000) {
  if (file === null || file.bytes.length === 0) return ["REJECTED", "file is missing or empty", ledger];
  const [entries, problem] = readLedger(ledger);
  if (problem) return ["REJECTED", "ledger is damaged: " + problem, ledger];
  const digest = fileHash(file.bytes);
  for (const e of entries) {
    if (eq(e.get("sha256"), digest)) return ["REUSED", `same content was already used on ${str(e.get("time"))} for "${str(e.get("claim"))}"`, ledger];
  }
  const ageH = (now - file.mtime) / 3600;
  if (ageH > maxAgeHours) return ["STALE", `file is ${fixed(ageH, 0)} hours old; the limit is ${gfmt(maxAgeHours)}`, ledger];
  const e = new Map([["n", BigInt(entries.length + 1)], ["time", iso(now)], ["sha256", digest],
    ["size", BigInt(file.bytes.length)], ["name", file.name.slice(file.name.lastIndexOf("/") + 1)], ["claim", slice(splitWs(str(claim)).join(" "), 0, 300)],
    ["prev", entries.length ? entries[entries.length - 1].get("entry") : ""]]);
  e.set("entry", entryHash(e));
  const out = cat(ledger === null ? new Uint8Array() : asBytes(ledger), encode(dumps(e, { ascii: false }) + "\n"));
  return ["ACCEPTED", `entry ${e.get("n")} written`, out];
}

export function selftest(io) {
  const results = [];
  const now = Date.now() / 1000, te = (s) => new TextEncoder().encode(s);
  const f = (name, data, mtime = now) => ({ name, bytes: te(data), mtime });
  let L = null;
  const step = (file, claim, maxAge = 24.0) => { const [v, , out] = add(file, claim, L, maxAge, now); L = out; return v; };
  const shot1 = f("shot1.png", "picture one"), shot2 = f("shot2.png", "picture two"), empty = f("empty.png", ""), old = f("old.png", "old picture", now - 72 * 3600);
  results.push(["fresh file", step(shot1, "door opens"), "ACCEPTED"]);
  results.push(["same file again", step(shot1, "door opens again"), "REUSED"]);
  results.push(["same content, new name", step({ ...shot1, name: "renamed.png" }, "new feature"), "REUSED"]);
  results.push(["three-day-old file", step(old, "it works"), "STALE"]);
  results.push(["empty file", step(empty, "x"), "REJECTED"]);
  results.push(["missing file", step(null, "x"), "REJECTED"]);
  results.push(["second fresh file", step(shot2, "lamp lights"), "ACCEPTED"]);
  const [entries, problem] = readLedger(L);
  results.push(["ledger intact with 2 entries", JSON.stringify([entries.length, problem]), JSON.stringify([2, ""])]);
  results.push(["no folder path stored", entries.some((e) => dumps(e).includes("/")), false]);
  const good = new TextDecoder().decode(L);
  L = te(good.replace("door opens", "everything works"));
  results.push(["edited line is found", readLedger(L)[1].includes("edited"), true]);
  L = te(good.split("\n").slice(1).join("\n"));
  results.push(["removed line is found", readLedger(L)[1].includes("removed"), true]);
  results.push(["damaged ledger takes no new proof", step(old, "x", 999), "REJECTED"]);
  let bad = 0;
  for (const [name, got, want] of results) {
    const ok = got === want; bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + (ok ? "" : `  want ${JSON.stringify(want)} got ${JSON.stringify(got)}`));
  }
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// format(v, ">4") for the n column, and v[:12] for the sha256 column, as Python does them
const right4 = (v) => rjust(typeof v === "boolean" ? (v ? "1" : "0") : str(v), 4);
function first12(v) {
  if (typeof v === "string") return slice(v, 0, 12);
  if (Array.isArray(v)) return repr(v.slice(0, 12));
  throw new PyErr(isDict(v) ? "KeyError" : "TypeError", `'${typeName(v)}' object is not subscriptable`);
}

// main(io, {cmd, file, claim, ledger, maxAgeHours, now}): cmd is "add", "verify" or "list"
// shortcut: argparse itself is not ported (a page passes options, not argv). Upgrade if raw argv must be accepted.
// After "add", opts.ledgerAfter holds the ledger bytes the original would have left on disk.
export function main(io, opts = {}) {
  const { selftest: st = false, cmd = null, file = null, claim = "", ledger = null, maxAgeHours = 24.0, now = Date.now() / 1000 } = opts;
  if (st) return selftest(io);
  if (!cmd) { io.print(DOCS.evidence_fresh); return 2; }
  if (cmd === "add") {
    if (maxAgeHours <= 0) { io.eprint("--max-age-hours must be above 0"); return 2; }
    const [verdict, detail, out] = add(file, claim, ledger, maxAgeHours, now);
    opts.ledgerAfter = out;
    io.print(verdict + "  " + detail);
    return verdict === "ACCEPTED" ? 0 : 1;
  }
  const [entries, problem] = readLedger(ledger);
  if (cmd === "list") {
    for (const e of entries) io.print(`${right4(e.get("n"))}  ${str(e.get("time"))}  ${str(first12(e.get("sha256")))}  ${str(e.get("name"))}  ${str(e.get("claim"))}`);
  }
  if (problem) { io.print("DAMAGED  " + problem); return 1; }
  io.print(`INTACT  ${entries.length} entries`);
  return 0;
}
export const cli = (opts) => run(main, opts);
