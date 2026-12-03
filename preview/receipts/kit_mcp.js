// kit_mcp: lets any AI coding agent call the kit's checks as tools (MCP over JSON-RPC, one message per line).
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), kit_mcp.py.
// The protocol (initialize, ping, tools/list, tools/call, every error code and reply) and the path guard are
// fully ported. Starting the tools is handed in as sys.tool(script, args, cwd, stdinBytes) -> {code, out} |
// "timeout" | "nostart"; kit.js runs them through their JS ports over an in-memory project folder.
// The project folder is a plain path such as "/project"; paths are resolved without symlinks, as there are none.
import { loads, dumps, strip, slice, decode, encode, str, isDict, get, eq, truthy, typeName, run, PyErr } from "./pyrt.js";

export const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const S = (desc) => new Map([["type", "string"], ["description", desc]]);
const props = (o) => new Map(Object.entries(o));
export const TOOLS = new Map([
  ["audit_report", ["Sort every sentence of a builder's report into leak, weakened check, guess, boast, words only, points to proof, or admits a gap.", props({ text: S("The report text") }), ["text"]]],
  ["check_sound", ["Measure a recording for loudness, peak, sudden jumps, dead air and exact loops.", props({ path: S("Audio or video file, inside the project folder") }), ["path"]]],
  ["add_evidence", ["Fingerprint a proof file and write it to the evidence ledger. Refuses reused or stale proof.", props({ path: S("Proof file"), claim: S("What this file proves"), ledger: S("Ledger file (default evidence.jsonl)") }), ["path", "claim"]]],
  ["verify_evidence", ["Confirm no line of the evidence ledger was edited, removed or reordered.", props({ ledger: S("Ledger file (default evidence.jsonl)") }), []]],
  ["check_licences", ["Check every asset file in a folder against the licence and AI-disclosure ledger.", props({ folder: S("Asset folder"), ledger: S("Ledger file (default licences.json)") }), ["folder"]]],
  ["audit_walk", ["Read a robot player's trail and report stuck spots, falls, teleports, circling and unreached goals.", props({ path: S("Trail file, JSON lines"), unit: new Map([["type", "string"], ["enum", ["m", "cm"]], ["description", "Position unit (default m)"]]) }), ["path"]]],
  ["check_rulebook", ["Confirm the twelve session rules are still present in the rule file.", props({ path: S("Rule file, e.g. AGENTS.md") }), ["path"]]],
  ["prove_checks", ["Run each listed check on known-good and known-bad cases to prove it is able to fail.", props({ manifest: S("can_it_fail manifest, JSON") }), ["manifest"]]],
  ["selftest_kit", ["Run the self-test of every tool in the kit.", props({}), []]],
]);

class Refused extends Error {}

// os.path.realpath(os.path.join(root, p)) for a folder without symlinks
export function resolve(root, p) {
  if (p.includes("\0")) throw new PyErr("ValueError", "embedded null byte");
  const parts = [];
  for (const seg of (p.startsWith("/") ? p : root + "/" + p).split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop(); else parts.push(seg);
  }
  return "/" + parts.join("/");
}
export function inside(root, p) {
  if (typeof p !== "string" || !strip(p)) throw new Refused("a path is required");
  const full = resolve(root, p);
  if (full !== root && !full.startsWith(root + "/")) throw new Refused("path is outside the project folder");
  return full;
}

export function runTool(script, args, cwd, stdin, sys) {
  const p = sys.tool(script, args, cwd, stdin);
  if (p === "timeout") return ["NO RESULT: timed out", true];
  if (p === "nostart") return ["NO RESULT: the tool could not start", true];
  const out = slice(strip(typeof p.out === "string" ? p.out : decode(p.out, "replace")), -20000);
  const verdict = { 0: "PASSED", 1: "FAILED" }[p.code];
  return [verdict ? `${verdict}\n${out}` : "NO RESULT: bad input\n" + out, verdict === undefined];
}

export function call(name, a, root, sys) {
  const opt = (k, dflt) => (truthy(get(a, k)) ? inside(root, a.get(k)) : root + "/" + dflt);
  if (name === "audit_report") {
    if (typeof get(a, "text") !== "string") throw new Refused("text is required");
    return runTool("claim_audit.py", ["--json"], root, encode(a.get("text")), sys);
  }
  if (name === "check_sound") return runTool("sound_check.py", [inside(root, get(a, "path"))], root, null, sys);
  if (name === "add_evidence") {
    if (typeof get(a, "claim") !== "string" || !strip(a.get("claim"))) throw new Refused("claim is required");
    return runTool("evidence_fresh.py", ["add", inside(root, get(a, "path")), "--claim", a.get("claim"), "--ledger", opt("ledger", "evidence.jsonl")], root, null, sys);
  }
  if (name === "verify_evidence") return runTool("evidence_fresh.py", ["verify", "--ledger", opt("ledger", "evidence.jsonl")], root, null, sys);
  if (name === "check_licences") return runTool("licence_ledger.py", ["check", inside(root, get(a, "folder")), "--ledger", opt("ledger", "licences.json")], root, null, sys);
  if (name === "audit_walk") return runTool("walk_audit.py", [inside(root, get(a, "path")), "--unit", get(a, "unit") === "cm" ? "cm" : "m"], root, null, sys);
  if (name === "check_rulebook") return runTool("rulebook.py", ["check", inside(root, get(a, "path"))], root, null, sys);
  if (name === "prove_checks") return runTool("can_it_fail.py", [inside(root, get(a, "manifest"))], root, null, sys);
  if (name === "selftest_kit") return runTool("selftest_all.py", [sys.here], root, null, sys);
  throw new Refused("unknown tool: " + slice(str(name), 0, 60));
}

const hashable = (v) => !(Array.isArray(v) || isDict(v));
// Returns a reply (a Map), or null for a notification.
export function handle(msg, root, sys) {
  const reply = (id, k, v) => new Map([["jsonrpc", "2.0"], ["id", id], [k, v]]);
  const err = (id, code, message) => reply(id, "error", new Map([["code", BigInt(code)], ["message", message]]));
  if (!isDict(msg) || !eq(get(msg, "jsonrpc"), "2.0") || typeof get(msg, "method") !== "string") return err(isDict(msg) ? get(msg, "id") : null, -32600, "Invalid request");
  if (!msg.has("id")) return null;
  const mid = msg.get("id"), method = msg.get("method"), params = isDict(get(msg, "params")) ? msg.get("params") : new Map();
  const ok = (result) => reply(mid, "result", result);
  if (method === "initialize") {
    const want = get(params, "protocolVersion");
    return ok(new Map([["protocolVersion", VERSIONS.some((v) => eq(v, want)) ? want : VERSIONS[0]], ["capabilities", new Map([["tools", new Map()]])],
      ["serverInfo", new Map([["name", "receipts"], ["version", "0.1.0"]])]]));
  }
  if (method === "ping") return ok(new Map());
  if (method === "tools/list") {
    return ok(new Map([["tools", [...TOOLS].map(([n, [d, p, req]]) => new Map([["name", n], ["description", d], ["inputSchema", new Map([["type", "object"], ["properties", p], ["required", req]])]]))]]));
  }
  if (method === "tools/call") {
    const name = get(params, "name"), args = isDict(get(params, "arguments")) ? params.get("arguments") : new Map();
    if (!hashable(name)) throw new PyErr("TypeError", `unhashable type: '${typeName(name)}'`);
    if (typeof name !== "string" || !TOOLS.has(name)) return err(mid, -32602, "Unknown tool");
    let text, bad;
    try { [text, bad] = call(name, args, root, sys); }
    catch (e) { if (!(e instanceof Refused)) throw e; [text, bad] = ["REFUSED: " + e.message, true]; }
    return ok(new Map([["content", [new Map([["type", "text"], ["text", text]])]], ["isError", !!bad]]));
  }
  return err(mid, -32601, "Method not found");
}

const VALUE = new Set(["ValueError", "JSONDecodeError", "UnicodeDecodeError", "UnicodeEncodeError"]);
// serve(io, input, root, sys): input is everything the client wrote to stdin, as text
export function serve(io, input, root, sys) {
  const lines = input.split("\n").map((l, i, all) => (i < all.length - 1 ? l + "\n" : l)).filter((l) => l !== "");
  for (const line of lines) {
    if (!strip(line)) continue;
    let reply;
    try { reply = handle(loads(line), root, sys); }
    catch (e) {
      if (e instanceof PyErr && VALUE.has(e.type)) reply = new Map([["jsonrpc", "2.0"], ["id", null], ["error", new Map([["code", -32700n], ["message", "Parse error"]])]]);
      else throw e;
    }
    if (reply !== null) io.print(dumps(reply), "\n");
  }
  return 0;
}
export const cli = (input, root, sys) => run(serve, input, root, sys);

// The original's self-test starts the server on a temporary folder and talks to it. Same requests here,
// sent to serve() over an in-memory folder; sys must run the tools (kit.js).
export function selftest(io, sys) {
  const root = "/selftest";
  sys.files.set(root + "/AGENTS.md", { bytes: new TextEncoder().encode("R1. only one rule here, which is not enough.\n"), mtime: sys.now() });
  const req = (i, method, params = null) => dumps(new Map([["jsonrpc", "2.0"], ["id", BigInt(i)], ["method", method], ["params", params || new Map()]]));
  const m = (o) => new Map(Object.entries(o));
  const lines = [req(1, "initialize", m({ protocolVersion: "2025-03-26", capabilities: new Map(), clientInfo: m({ name: "t", version: "0" }) })),
    dumps(m({ jsonrpc: "2.0", method: "notifications/initialized" })),
    req(2, "tools/list"), req(3, "ping"),
    req(4, "tools/call", m({ name: "audit_report", arguments: m({ text: "All tests pass. Not checked: Windows." }) })),
    req(5, "tools/call", m({ name: "check_rulebook", arguments: m({ path: "AGENTS.md" }) })),
    req(6, "tools/call", m({ name: "check_rulebook", arguments: m({ path: "../../etc/passwd" }) })),
    req(7, "tools/call", m({ name: "rm_everything", arguments: new Map() })),
    req(8, "no/such/method"), "{this is not json",
    req(9, "tools/call", m({ name: "add_evidence", arguments: m({ path: "AGENTS.md" }) })),
    req(10, "tools/call", m({ name: "verify_evidence", arguments: new Map() }))];
  const p = run(serve, lines.join("\n") + "\n", root, sys);
  const out = p.out.split("\n").filter((l) => strip(l)).map(loads);
  const by = new Map(out.map((o) => [o.get("id") === null ? null : Number(o.get("id")), o]));
  const res = (i) => get(by.get(i) || new Map(), "result") || new Map();
  const text = (i) => { const c = get(res(i), "content"); return c ? c[0].get("text") : ""; };
  const isErr = (i) => get(res(i), "isError");
  const code = (i) => { const e = get(by.get(i) || new Map(), "error"); return e ? Number(e.get("code")) : null; };
  const tools = get(res(2), "tools") || [];
  const tests = [
    ["server exits cleanly at end of input", p.code, 0],
    ["one reply per request, none for the notification", out.length, 11],
    ["initialize echoes a known protocol version", get(res(1), "protocolVersion"), "2025-03-26"],
    ["nine tools listed, each with a schema", [tools.length, tools.every((t) => t.has("inputSchema"))], [9, true]],
    ["ping answers", [!!by.get(3) && by.get(3).has("result"), res(3).size], [true, 0]],
    ["audit_report finds the boast and the honest line", [text(4).includes("FAILED"), text(4).includes('"boast"'), text(4).includes('"honest"'), isErr(4)], [true, true, true, false]],
    ["check_rulebook fails a gutted rule file", [text(5).includes("FAILED"), text(5).includes("R5 is missing")], [true, true]],
    ["a path outside the project is refused", [text(6).startsWith("REFUSED"), isErr(6)], [true, true]],
    ["an unknown tool is an error", code(7), -32602],
    ["an unknown method is an error", code(8), -32601],
    ["broken JSON gets a parse error", code(null), -32700],
    ["a missing argument is refused", [text(9).startsWith("REFUSED"), isErr(9)], [true, true]],
    ["an empty ledger verifies as intact", text(10).includes("INTACT"), true],
  ];
  let bad = 0;
  for (const [name, got, want] of tests) {
    const ok = JSON.stringify(got) === JSON.stringify(want); bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got " + JSON.stringify(got)));
  }
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}
