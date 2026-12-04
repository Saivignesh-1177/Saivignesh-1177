// licence_ledger: every asset has a source, a licence you may sell under, and an honest note on whether AI made it.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), licence_ledger.py.
// The bookkeeping is pure JSON logic and fully ported. The one thing a browser cannot do is os.walk a
// folder: check() takes the list of file paths inside the folder instead (a dropped folder gives exactly
// that) and visits them in os.walk's order, sorted, hidden folders skipped.
import { pyre, reSearch, reSub, strip, upper, lower, lstripChars, sorted, cmp, str, truthy, isDict, get, iter, loads, dumps, dict, readText, run, PyErr, typeName } from "./pyrt.js";
import { DOCS } from "./docs.js";

export const KINDS = { image: "png jpg jpeg webp tga exr hdr psd svg bmp tif tiff", sound: "wav mp3 ogg flac aif aiff", model: "fbx obj glb gltf blend uasset umap", font: "ttf otf woff woff2", video: "mp4 mov webm mkv" };
export const EXT = new Map(Object.entries(KINDS).flatMap(([k, v]) => v.split(" ").map((e) => [e, k])));
export const ALLOW = ["own", "purchased", "public-domain", "CC0", "CC-BY", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "OFL-1.1", "Unlicense", "Zlib"];
export const CREDIT = ["CC-BY", "MIT", "APACHE", "BSD", "OFL", "ZLIB"];
export const AI = ["none", "assisted", "generated"];

const SPACES = pyre(String.raw`[\s_]+`, { g: true }), CCBY = pyre("^CC-?BY", { g: true });
const NOSELL = pyre("(^|-)(NC|ND)(-|$)|NON-?COMMERCIAL|GPL|UNKNOWN|ALL-RIGHTS"), VERSION = pyre(String.raw`-\d+(\.\d+)*(-[A-Z]{2,})?$`, { g: true });
const or = (v, d) => (truthy(v) ? v : d);

export function norm(lic) {
  let s = reSub(SPACES, "-", upper(strip(str(or(lic, "")))));
  s = reSub(CCBY, "CC-BY", s);
  if (["CC0-1.0", "CC-0", "CC-ZERO"].includes(s)) s = "CC0";
  return s;
}

export function allowed(lic, allow) {
  const n = norm(lic);
  if (!n || reSearch(NOSELL, n)) return false;
  const base = n.startsWith("CC-BY") ? reSub(VERSION, "", n) : n;   // CC-BY-4.0 -> CC-BY
  for (const a of iter(allow)) { const x = norm(a); if (x === n || x === base) return !n.includes("-SA"); }
  return false;
}

// load(bytes): the ledger file's bytes (or text); null stands for a file that cannot be opened
export function load(bytes, name = "licences.json") {
  if (bytes === null) throw new PyErr("FileNotFoundError", `[Errno 2] No such file or directory: '${name}'`);
  const data = loads(readText(bytes, "strict"));
  if (!isDict(data) || !Array.isArray(get(data, "assets"))) throw new PyErr("ValueError", 'ledger needs an "assets" list');
  const policy = or(get(data, "policy"), new Map());
  if (!isDict(policy)) throw new PyErr("AttributeError", `'${typeName(policy)}' object has no attribute 'get'`);
  const allow = or(get(policy, "allow"), ALLOW);
  const entries = data.get("assets").filter((e) => isDict(e) && typeof get(e, "path") === "string" && strip(e.get("path")));
  for (const e of entries) e.set("path", lstripChars(e.get("path").replaceAll("\\", "/"), "./"));
  return [entries, allow];
}

export function findEntry(rel, entries) {
  let best = null;
  for (const e of entries) {
    const p = e.get("path");
    if (p === rel || (p.endsWith("/") && rel.startsWith(p))) {
      if (best === null || [...p].length > [...best.get("path")].length) best = e;
    }
  }
  return best;
}

export function judge(entry, allow) {
  if (entry === null) return ["UNLISTED", "not in the ledger"];
  const missing = ["source", "licence", "author"].filter((k) => !strip(str(or(get(entry, k), ""))));
  if (!AI.includes(lower(strip(str(or(get(entry, "ai"), "")))))) missing.push("ai (none, assisted or generated)");
  if (!missing.includes("licence") && !allowed(entry.get("licence"), allow)) return ["REFUSED", `licence "${str(entry.get("licence"))}" is not on the allowed list`];
  if (missing.length) return ["INCOMPLETE", "missing: " + missing.join(", ")];
  return ["OK", norm(entry.get("licence"))];
}

// check(files, entries, allow): files are the paths of every file under the folder, relative, "/"-separated
export function check(files, entries, allow) {
  const rows = [], seen = new Set();
  const tree = { files: [], dirs: new Map() };
  for (const f of files) {
    const parts = f.split("/");
    let node = tree;
    for (const d of parts.slice(0, -1)) { if (!node.dirs.has(d)) node.dirs.set(d, { files: [], dirs: new Map() }); node = node.dirs.get(d); }
    node.files.push(parts[parts.length - 1]);
  }
  const walk = (node, prefix) => {
    for (const name of sorted(node.files)) {
      const ext = name.includes(".") ? lower(name.slice(name.lastIndexOf(".") + 1)) : "";
      if (!EXT.has(ext) || name.startsWith(".")) continue;
      const rel = prefix + name;
      const e = findEntry(rel, entries);
      if (e) seen.add(e.get("path"));
      const [v, d] = judge(e, allow);
      rows.push({ file: rel, verdict: v, detail: d });
    }
    for (const d of sorted([...node.dirs.keys()].filter((d) => !d.startsWith(".")))) walk(node.dirs.get(d), prefix + d + "/");
  };
  walk(tree, "");
  for (const e of entries) {
    if (!seen.has(e.get("path"))) rows.push({ file: e.get("path"), verdict: "GONE", detail: "listed but no such asset file in the folder" });
  }
  return rows;
}

export function disclose(entries) {
  const out = ["AI disclosure, drafted from the ledger:"];
  let anyAi = false;
  for (const [level, lead] of [["generated", "Made by AI"], ["assisted", "Made by people with AI help"]]) {
    const items = entries.filter((e) => lower(str(or(get(e, "ai"), ""))) === level);
    if (!items.length) continue;
    anyAi = true;
    out.push(`${lead}: ${items.length} ledger line${items.length === 1 ? "" : "s"}.`);
    for (const e of items) {
      const note = strip(str(or(get(e, "ai_note"), "")));
      out.push(`  - ${e.get("path")}${note ? ": " + note : " (no note written: add ai_note)"}`);
    }
  }
  if (!anyAi) out.push("No asset in the ledger is marked as made or helped by AI.");
  const unmarked = entries.filter((e) => !AI.includes(lower(str(or(get(e, "ai"), ""))))).length;
  if (unmarked) out.push(`NOT READY: ${unmarked} ledger line${unmarked === 1 ? "" : "s"} with no AI mark.`);
  return [out, unmarked];
}

export function credits(entries) {
  const lines = new Set();
  for (const e of entries) {
    const n = norm(get(e, "licence"));
    if (CREDIT.some((c) => n.startsWith(c)) && strip(str(or(get(e, "author"), "")))) {
      lines.add(`${e.get("path")} by ${str(e.get("author"))} (${str(get(e, "licence"))}), ${str(or(get(e, "source"), "source not recorded"))}`);
    }
  }
  return sorted([...lines]);
}

export function selftest(io) {
  const files = ["tex/brick.png", "snd/bell.wav", "mdl/statue.glb", "snd/song.mp3", "tex/mystery.jpg", "tex/noai.png",
    "pack/a.png", "pack/sub/b.png", "mdl/gpl.fbx", "fonts/nice.ttf", "notes/readme.txt", ".hidden/x.png", "tex/sa.png"];
  const ledger = { assets: [
    { path: "tex/brick.png", source: "https://example.org/b", licence: "cc0 1.0", author: "A", ai: "none" },
    { path: "snd/bell.wav", source: "https://example.org/s", licence: "CC BY 4.0", author: "Bell Maker", ai: "none" },
    { path: "snd/song.mp3", source: "https://example.org/m", licence: "CC-BY-NC-4.0", author: "C", ai: "none" },
    { path: "tex/mystery.jpg", source: "found online", licence: "unknown", author: "?", ai: "none" },
    { path: "tex/noai.png", source: "own work", licence: "own", author: "the project" },
    { path: "pack/", source: "own work", licence: "own", author: "the project", ai: "generated", ai_note: "stone textures from an image model" },
    { path: "mdl/gpl.fbx", source: "https://example.org/g", licence: "GPL-3.0", author: "D", ai: "none" },
    { path: "fonts/nice.ttf", source: "https://example.org/f", licence: "OFL-1.1", author: "Type Co", ai: "assisted" },
    { path: "tex/sa.png", source: "https://example.org/sa", licence: "CC-BY-SA-4.0", author: "E", ai: "none" },
    { path: "old/deleted.png", source: "x", licence: "CC0", author: "F", ai: "none" }] };
  const [entries, allow] = load(JSON.stringify(ledger));
  const got = new Map(check(files, entries, allow).map((r) => [r.file, r.verdict]));
  const [dis, unmarked] = disclose(entries), cred = credits(entries);
  const want = { "tex/brick.png": "OK", "snd/bell.wav": "OK", "mdl/statue.glb": "UNLISTED", "snd/song.mp3": "REFUSED", "tex/mystery.jpg": "REFUSED",
    "tex/noai.png": "INCOMPLETE", "pack/a.png": "OK", "pack/sub/b.png": "OK", "mdl/gpl.fbx": "REFUSED", "fonts/nice.ttf": "OK",
    "tex/sa.png": "REFUSED", "old/deleted.png": "GONE" };
  const tests = Object.entries(want).map(([k, v]) => [k + " -> " + v, got.get(k) ?? null, v]);
  tests.push(["text and hidden files are left alone", JSON.stringify(sorted([...got.keys()])) === JSON.stringify(sorted(Object.keys(want))), true],
    ["disclosure names the generated pack", dis.some((l) => l.includes("pack/") && l.includes("image model")), true],
    ["disclosure counts the unmarked line", unmarked, 1],
    ["credits list the CC-BY sound", cred.some((c) => c.includes("Bell Maker")), true],
    ["credits skip CC0", cred.some((c) => c.includes("brick")), false],
    ["a policy can narrow the list", allowed("MIT", ["CC0"]), false]);
  let bad = 0;
  for (const [name, g, x] of tests) {
    const ok = g === x; bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got " + JSON.stringify(g)));
  }
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

const VALUE = new Set(["ValueError", "JSONDecodeError", "UnicodeDecodeError", "FileNotFoundError"]);
// main(io, {cmd, ledger, files, json}): cmd is "check", "disclose" or "credits"; ledger the file's bytes
// shortcut: argparse itself is not ported (a page passes options, not argv). Upgrade if raw argv must be accepted.
export function main(io, { selftest: st = false, cmd = null, ledger = null, ledgerName = "licences.json", files = null, folder = "folder", json = false } = {}) {
  if (st) return selftest(io);
  if (!cmd) { io.print(DOCS.licence_ledger); return 2; }
  let entries, allow;
  try { [entries, allow] = load(ledger, ledgerName); }
  catch (e) { if (e instanceof PyErr && VALUE.has(e.type)) { io.eprint("cannot read ledger: " + e.message); return 2; } throw e; }
  if (cmd === "disclose") { const [lines, unmarked] = disclose(entries); io.print(lines.join("\n")); return unmarked ? 1 : 0; }
  if (cmd === "credits") { io.print(credits(entries).join("\n") || "No licence in the ledger requires a credit line."); return 0; }
  if (files === null) { io.eprint("not a folder: " + folder); return 2; }
  const rows = check(files, entries, allow);
  const ok = rows.filter((r) => r.verdict === "OK").length;
  if (json) io.print(dumps(dict({ ok: BigInt(ok), total: BigInt(rows.length), files: rows.map(dict) }), { indent: 2 }));
  else {
    for (const r of rows) if (r.verdict !== "OK") io.print(r.verdict.padEnd(11) + " " + r.file + "   (" + r.detail + ")");
    io.print(`${ok} of ${rows.length} asset files OK.`);
  }
  return ok === rows.length ? 0 : 1;
}
export const cli = (opts) => run(main, opts);
