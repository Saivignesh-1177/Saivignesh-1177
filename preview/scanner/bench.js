// The workbench around the scanner: an assembler, so a pickle can be written by hand, and a second opinion that follows
// the pickle's real stack the way pickle.load would, without running anything. Neither is part of the original tool.
import { OPCODES, genops, classify, utf8, PyError } from "./modelscan.js";

const OPS = new Map(OPCODES.map((o) => [o.name, o]));
const KIND = {
  uint1: "n1", uint2: "n2", int4: "i4", uint4: "n4", uint8: "n8", float8: "raw8",
  string1: "L1", bytes1: "L1", long1: "L1", unicodestring1: "L1u", string4: "I4", long4: "I4",
  bytes4: "U4", unicodestring4: "U4u", bytes8: "U8", bytearray8: "U8", unicodestring8: "U8u",
  stringnl: "nl", stringnl_noescape: "nl", decimalnl_short: "nl", decimalnl_long: "nl", floatnl: "nl", unicodestringnl: "nl",
  stringnl_noescape_pair: "pair",
};
export class AsmError extends Error { constructor(line, msg) { super(`Line ${line}: ${msg}`); this.line = line; } }
const latin = (b) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return s; };
function utf8sp(s) {                                                    // str.encode("utf-8", "surrogatepass")
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { const d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
const le = (v, n) => { const o = []; let x = BigInt.asUintN(n * 8, BigInt(v)); for (let i = 0; i < n; i++) { o.push(Number(x & 255n)); x >>= 8n; } return o; };

// "OPNAME arg": arguments are bare words or JSON strings; RAW "..." writes bytes as they are
export function assemble(text) {
  const out = [];
  text.split("\n").forEach((raw, i) => {
    const ln = i + 1, line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const toks = [];
    for (const m of line.matchAll(/"(?:[^"\\]|\\.)*"|\S+/g)) {
      const t = m[0];
      if (t.startsWith('"')) { try { toks.push(JSON.parse(t)); } catch { throw new AsmError(ln, `${t} isn't a valid quoted string.`); } }
      else toks.push(t);
    }
    const name = toks.shift().toUpperCase();
    const bytesOf = (s) => [...s].map((ch) => { const c = ch.codePointAt(0); if (c > 255) throw new AsmError(ln, `${JSON.stringify(ch)} isn't one byte. Use \\u0000 to \\u00ff, or a unicode opcode.`); return c; });
    if (name === "RAW") { if (toks.length !== 1) throw new AsmError(ln, "RAW takes one quoted string of bytes."); out.push(...bytesOf(toks[0])); return; }
    const op = OPS.get(name);
    if (!op) throw new AsmError(ln, `${name} isn't a pickle opcode.`);
    out.push(op.code);
    const kind = op.arg ? KIND[op.arg] : null, want = kind === "pair" ? 2 : kind ? 1 : 0;
    if (toks.length !== want) throw new AsmError(ln, `${name} takes ${want === 0 ? "no argument" : want === 1 ? "one argument" : "a module and a name"}.`);
    if (!kind) return;
    const a = toks[0];
    if (/^[ni]\d$|^n8$/.test(kind)) {
      let v; try { v = BigInt(a); } catch { throw new AsmError(ln, `${name} takes a whole number, not ${JSON.stringify(a)}.`); }
      const n = +kind[1], lo = kind[0] === "i" ? -(1n << BigInt(n * 8 - 1)) : 0n, hi = kind[0] === "i" ? (1n << BigInt(n * 8 - 1)) - 1n : (1n << BigInt(n * 8)) - 1n;
      if (v < lo || v > hi) throw new AsmError(ln, `${name} takes ${lo} to ${hi}.`);
      out.push(...le(v, n)); return;
    }
    if (kind === "raw8") { const b = bytesOf(a); if (b.length !== 8) throw new AsmError(ln, "BINFLOAT takes exactly 8 bytes."); out.push(...b); return; }
    if (kind === "nl") { out.push(...bytesOf(a), 10); return; }
    if (kind === "pair") { out.push(...bytesOf(toks[0]), 10, ...bytesOf(toks[1]), 10); return; }
    const payload = kind.endsWith("u") ? utf8sp(a) : bytesOf(a), w = kind.slice(0, 2);
    if (w === "L1" && payload.length > 255) throw new AsmError(ln, `${name} holds at most 255 bytes.`);
    out.push(...(w === "L1" ? [payload.length] : w === "I4" || w === "U4" ? le(payload.length, 4) : le(payload.length, 8)), ...payload);
  });
  return Uint8Array.from(out);
}

const word = (s) => (/^[\x21-\x7e]+$/.test(s) && !s.startsWith('"') && !s.startsWith("#") ? s : JSON.stringify(s));
// one line per opcode genops can read; whatever it can't read is kept as RAW, so the text always assembles back to the same bytes
export function disassemble(data) {
  const lines = [];
  let at = 0;
  try {
    for (const { op, pos, end } of genops(data)) {
      const raw = data.subarray(pos + 1, end), kind = op.arg ? KIND[op.arg] : null;
      let a = "";
      if (!kind) a = "";
      else if (/^[ni]\d$|^n8$/.test(kind)) { let v = 0n; for (let i = raw.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(raw[i]); if (kind[0] === "i") v = BigInt.asIntN(32, v); a = String(v); }
      else if (kind === "raw8") a = JSON.stringify(latin(raw));
      else if (kind === "nl") a = word(latin(raw.subarray(0, -1)));
      else if (kind === "pair") { const i = raw.indexOf(10); a = `${word(latin(raw.subarray(0, i)))} ${word(latin(raw.subarray(i + 1, -1)))}`; }
      else { const skip = kind.startsWith("L1") ? 1 : kind.startsWith("U8") ? 8 : 4, p = raw.subarray(skip); a = word(kind.endsWith("u") ? utf8(p, true) : latin(p)); }
      lines.push(a === "" ? op.name : `${op.name} ${a}`);
      at = end;
    }
  } catch (e) { if (!(e instanceof PyError)) throw e; }
  if (at < data.length) lines.push(`RAW ${JSON.stringify(latin(data.subarray(at)))}`);
  return lines.join("\n");
}

// The second opinion: pickle's own stack, memo and marks, followed step by step. Imports are looked up by name only and
// calls are written down, never made. Anything whose value depends on running code is marked unknown.
const STR = new Set(["STRING", "BINSTRING", "SHORT_BINSTRING", "UNICODE", "SHORT_BINUNICODE", "BINUNICODE", "BINUNICODE8"]);
const PUSH = { INT: "int", BININT: "int", BININT1: "int", BININT2: "int", LONG: "int", LONG1: "int", LONG4: "int", BINBYTES: "bytes", SHORT_BINBYTES: "bytes",
  BINBYTES8: "bytes", BYTEARRAY8: "bytearray", NONE: "none", NEWTRUE: "bool", NEWFALSE: "bool", FLOAT: "float", BINFLOAT: "float",
  EMPTY_LIST: "list", EMPTY_DICT: "dict", EMPTY_SET: "set" };
const OPEN = (v) => v.t === "global" || v.t === "made";                 // what a call returns, or a class: could be anything
export function followLoad(data) {
  let stack = [], meta = [];
  const memo = new Map(), refs = [], calls = [];
  const fail = (m) => { throw new Error(m); };
  const pop = () => (stack.length ? stack.pop() : fail("unpickling stack underflow"));
  const top = () => (stack.length ? stack.at(-1) : fail("unpickling stack underflow"));
  const popMark = () => { if (!meta.length) fail("could not find MARK"); const items = stack; stack = meta.pop(); return items; };
  const tuple = (items) => ({ t: "tuple", items });
  const glob = (module, name, pos) => { const g = { t: "global", ref: `${module}.${name}`, severity: classify(module, name), pos }; refs.push(g); return g; };
  const call = (f, args, pos, how) => {
    if (args.t !== "tuple" && args.t !== "made") fail("argument list must be a tuple");
    if (!OPEN(f)) fail(`'${f.t === "str" ? "str" : f.t === "tuple" ? "tuple" : f.kind}' object is not callable`);
    calls.push({ f, args, pos, how }); return { t: "made", by: f.t === "global" ? f.ref : "?" };
  };
  // a container op on a value whose type is known has to fit it, or the load stops there
  const need = (v, kind, what) => { if (OPEN(v)) return; if (v.t === "value" && v.kind === kind) return; fail(`can't ${what} on that`); };
  let err = null;
  try {
    let frameEnd = -1;
    for (const { op, arg, pos, end } of genops(data)) {
      const n = op.name;
      if (frameEnd >= 0 && pos >= frameEnd) frameEnd = -1;
      if (frameEnd >= 0 && end > frameEnd) fail(n === "FRAME" ? "beginning of a new frame before end of current frame" : "pickle exhausted before end of frame");
      if (n === "PROTO" && arg > 5) fail(`unsupported pickle protocol: ${arg}`);
      let mod, nm;
      if (n === "GLOBAL" || n === "INST") {                               // the loader reads the two raw lines, with no escapes and no joining
        const raw = data.subarray(pos + 1, end), i = raw.indexOf(10);
        if (i < 1 || raw.length - i < 3) fail("pickle data was truncated");
        try { mod = utf8(raw.subarray(0, i)); nm = utf8(raw.subarray(i + 1, -1)); } catch { fail("the module or name isn't valid UTF-8"); }
      }
      if (n === "STRING" && end - pos < 4) fail("the STRING opcode argument must be quoted");
      if (["INT", "LONG", "FLOAT", "GET", "PUT"].includes(n) && data.subarray(pos + 1, end).includes(0x5f)) fail("the loader's number parser takes no underscores");
      if (STR.has(n)) {
        if (n.endsWith("STRING") && /[^\x00-\x7f]/.test(arg)) fail("'ascii' codec can't decode it");   // protocol 0-2 strings load as ASCII by default
        stack.push({ t: "str", v: arg });
      }
      else if (n in PUSH) stack.push({ t: "value", kind: PUSH[n] });
      else if (n === "NEXT_BUFFER") fail("pickle stream refers to out-of-band data but no *buffers* argument was given");
      else if (n === "FRAME") { if (BigInt(data.length - end) < arg) fail("pickle data was truncated"); frameEnd = end + Number(arg); }
      else if (n === "EMPTY_TUPLE") stack.push(tuple([]));
      else if (n === "READONLY_BUFFER") { pop(); stack.push({ t: "value", kind: n }); }
      else if (n === "BUILD") { pop(); top(); }
      else if (n === "APPEND" || n === "APPENDS") { if (n === "APPEND") pop(); else popMark(); need(top(), "list", "append"); }
      else if (n === "SETITEM" || n === "SETITEMS") {
        if (n === "SETITEM") { pop(); pop(); } else if (popMark().length % 2) fail("odd number of items for SETITEMS");
        need(top(), "dict", "item assignment");
      }
      else if (n === "ADDITEMS") { popMark(); need(top(), "set", "add"); }
      else if (n === "TUPLE") { const t = tuple(popMark()); stack.push(t); }   // popMark swaps the stack, so take the items first
      else if (n === "LIST" || n === "DICT" || n === "FROZENSET") { const items = popMark(); if (n === "DICT" && items.length % 2) fail("odd number of items for DICT"); stack.push({ t: "value", kind: n === "LIST" ? "list" : n === "DICT" ? "dict" : "frozenset" }); }
      else if (n === "TUPLE1") stack.push(tuple([pop()]));
      else if (n === "TUPLE2") { const b = pop(), a = pop(); stack.push(tuple([a, b])); }
      else if (n === "TUPLE3") { const c = pop(), b = pop(), a = pop(); stack.push(tuple([a, b, c])); }
      else if (n === "POP") { if (stack.length) stack.pop(); else popMark(); }
      else if (n === "DUP") stack.push(top());
      else if (n === "MARK") { meta.push(stack); stack = []; }
      else if (n === "POP_MARK") popMark();
      else if (n === "GET" || n === "BINGET" || n === "LONG_BINGET") { if (!memo.has(String(arg))) fail(`Memo value not found at index ${arg}`); stack.push(memo.get(String(arg))); }
      else if (n === "PUT" || n === "BINPUT" || n === "LONG_BINPUT") memo.set(String(arg), top());
      else if (n === "MEMOIZE") memo.set(String(memo.size), top());
      else if (n === "EXT1" || n === "EXT2" || n === "EXT4") fail(`unregistered extension code ${arg}`);
      else if (n === "PERSID" || n === "BINPERSID") fail("a persistent id needs a persistent_load function");
      else if (n === "GLOBAL") stack.push(glob(mod, nm, pos));
      else if (n === "STACK_GLOBAL") {
        const name = pop(), module = pop();
        if (module.t !== "str" || name.t !== "str") {
          if (module.t === "made" || name.t === "made") { err = "unknown"; break; }       // a name built by running code: can't follow without running it
          fail("STACK_GLOBAL requires str");
        }
        stack.push(glob(module.v, name.v, pos));
      }
      else if (n === "REDUCE") { const args = pop(), f = pop(); stack.push(call(f, args, pos, "REDUCE")); }
      else if (n === "NEWOBJ") { const args = pop(), cls = pop(); stack.push(call(cls, args, pos, "NEWOBJ")); }
      else if (n === "NEWOBJ_EX") { pop(); const args = pop(), cls = pop(); stack.push(call(cls, args, pos, "NEWOBJ_EX")); }
      else if (n === "OBJ") { const items = popMark(); if (!items.length) fail("unpickling stack underflow"); stack.push(call(items[0], tuple(items.slice(1)), pos, "OBJ")); }
      else if (n === "INST") { const items = popMark(); stack.push(call(glob(mod, nm, pos), tuple(items), pos, "INST")); }   // pickle.load (the C unpickler) reads the mark first
      else if (n === "STOP") pop();
    }
  } catch (e) { if (e instanceof PyError) err = e.message; else if (e instanceof Error) err = e.message; else throw e; }
  return { refs, calls, err };
}
export function show(v) {
  if (!v) return "?";
  if (v.t === "str") return JSON.stringify(v.v);
  if (v.t === "tuple") return `(${v.items.map(show).join(", ")}${v.items.length === 1 ? "," : ""})`;
  if (v.t === "global") return v.ref;
  if (v.t === "made") return `<what ${v.by} returns>`;
  return "…";
}
