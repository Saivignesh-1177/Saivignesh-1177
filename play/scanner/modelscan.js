// modelscan_lite, ported line for line from github.com/Saivignesh-1177/model-supply-chain-scanner (commit 40e27e9, MIT).
// The scanner stands on Python's pickletools, codecs, zipfile, zlib and json. The parts it touches are ported here
// from CPython 3.14, including their error messages, so a malformed file fails here exactly as it fails there.
// Nothing is ever unpickled: like the original, this only reads bytes.

// ---------------------------------------------------------------- Python errors and reprs
export class PyError extends Error { constructor(type, msg) { super(msg); this.type = type; } }
const E = (type, msg) => new PyError(type, msg);
const NOT_PRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;
export function pyRepr(s) {                                             // repr(str)
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const c of s) {
    const n = c.codePointAt(0);
    if (c === q || c === "\\") out += "\\" + c;
    else if (c === "\t") out += "\\t"; else if (c === "\n") out += "\\n"; else if (c === "\r") out += "\\r";
    else if (n < 0x20 || n === 0x7f) out += "\\x" + n.toString(16).padStart(2, "0");
    else if (n > 0x7f && NOT_PRINTABLE.test(c)) out += n <= 0xff ? "\\x" + n.toString(16).padStart(2, "0") : n <= 0xffff ? "\\u" + n.toString(16).padStart(4, "0") : "\\U" + n.toString(16).padStart(8, "0");
    else out += c;
  }
  return out + q;
}
export function bRepr(b) {                                              // repr(bytes)
  const has = (c) => b.includes(c);
  const q = has(0x27) && !has(0x22) ? '"' : "'";
  let out = "b" + q;
  for (const n of b) {
    if (n === q.charCodeAt(0) || n === 0x5c) out += "\\" + String.fromCharCode(n);
    else if (n === 9) out += "\\t"; else if (n === 10) out += "\\n"; else if (n === 13) out += "\\r";
    else if (n < 0x20 || n >= 0x7f) out += "\\x" + n.toString(16).padStart(2, "0");
    else out += String.fromCharCode(n);
  }
  return out + q;
}
const latin1 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const enc = (s) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- codecs: utf-8 (strict or surrogatepass), raw-unicode-escape, escape_decode
function decodeErr(codec, b, start, end, why) {
  return E("UnicodeDecodeError", end - start === 1
    ? `'${codec}' codec can't decode byte 0x${b[start].toString(16).padStart(2, "0")} in position ${start}: ${why}`
    : `'${codec}' codec can't decode bytes in position ${start}-${end - 1}: ${why}`);
}
export function utf8(b, surrogatepass = false) {
  let out = "", i = 0;
  const n = b.length;
  while (i < n) {
    const c = b[i];
    if (c < 0x80) { let j = i; while (j < n && b[j] < 0x80) j++; out += latin1(b.subarray(i, j)); i = j; continue; }
    let need, lo = 0x80, hi = 0xbf;
    if (c >= 0xc2 && c <= 0xdf) need = 1;
    else if (c === 0xe0) { need = 2; lo = 0xa0; } else if (c === 0xed) { need = 2; hi = 0x9f; } else if (c >= 0xe1 && c <= 0xef) need = 2;
    else if (c === 0xf0) { need = 3; lo = 0x90; } else if (c === 0xf4) { need = 3; hi = 0x8f; } else if (c >= 0xf1 && c <= 0xf3) need = 3;
    else throw decodeErr("utf-8", b, i, i + 1, "invalid start byte");
    let bad = 0;
    for (let j = 1; j <= need; j++) {
      if (i + j >= n) { bad = -1; break; }
      const x = b[i + j];
      if (x < (j === 1 ? lo : 0x80) || x > (j === 1 ? hi : 0xbf)) { bad = j; break; }
    }
    if (bad === 0) {
      let cp = c & (need === 1 ? 0x1f : need === 2 ? 0x0f : 0x07);
      for (let j = 1; j <= need; j++) cp = (cp << 6) | (b[i + j] & 0x3f);
      out += String.fromCodePoint(cp); i += need + 1; continue;
    }
    // the surrogatepass handler: three bytes that spell a surrogate are let through
    if (surrogatepass && n - i >= 3 && (c & 0xf0) === 0xe0 && (b[i + 1] & 0xc0) === 0x80 && (b[i + 2] & 0xc0) === 0x80) {
      const cp = ((c & 0x0f) << 12) | ((b[i + 1] & 0x3f) << 6) | (b[i + 2] & 0x3f);
      if (cp >= 0xd800 && cp <= 0xdfff) { out += String.fromCharCode(cp); i += 3; continue; }
    }
    if (bad === -1) throw decodeErr("utf-8", b, i, n, "unexpected end of data");
    throw decodeErr("utf-8", b, i, i + bad, "invalid continuation byte");
  }
  return out;
}
const hexv = (x) => (x >= 48 && x <= 57 ? x - 48 : x >= 97 && x <= 102 ? x - 87 : x >= 65 && x <= 70 ? x - 55 : 99);
function rawUnicodeEscape(b) {
  let out = "", s = 0;
  const end = b.length;
  while (s < end) {
    if (b[s] !== 0x5c) { out += String.fromCharCode(b[s++]); continue; }
    const startinpos = s, bs = s;
    while (s < end && b[s] === 0x5c) { out += "\\"; s++; }
    if (((s - bs) & 1) === 0 || s >= end || (b[s] !== 0x75 && b[s] !== 0x55)) continue;
    out = out.slice(0, -1);
    let count = b[s] === 0x75 ? 4 : 8, msg = count === 4 ? "truncated \\uXXXX escape" : "truncated \\UXXXXXXXX escape", ch = 0;
    s++;
    let ok = true;
    for (; count; s++, count--) {
      if (s >= end) { ok = false; break; }
      const v = hexv(b[s]); if (v > 15) { ok = false; break; }
      ch = ch * 16 + v;
    }
    if (ok && ch > 0x10ffff) { msg = "\\Uxxxxxxxx out of range"; ok = false; }
    if (!ok) throw E("UnicodeDecodeError", `'rawunicodeescape' codec can't decode bytes in position ${startinpos}-${s - 1}: ${msg}`);
    out += String.fromCodePoint(ch);
  }
  return out;
}
function escapeDecode(b) {
  const out = [];
  let s = 0;
  const end = b.length;
  while (s < end) {
    if (b[s] !== 0x5c) { out.push(b[s++]); continue; }
    s++;
    if (s === end) throw E("ValueError", "Trailing \\ in string");
    const c = b[s++];
    switch (c) {
      case 0x0a: break;
      case 0x5c: out.push(0x5c); break; case 0x27: out.push(0x27); break; case 0x22: out.push(0x22); break;
      case 0x62: out.push(8); break; case 0x66: out.push(12); break; case 0x74: out.push(9); break; case 0x6e: out.push(10); break;
      case 0x72: out.push(13); break; case 0x76: out.push(11); break; case 0x61: out.push(7); break;
      default:
        if (c >= 0x30 && c <= 0x37) {
          let v = c - 48;
          if (s < end && b[s] >= 0x30 && b[s] <= 0x37) { v = v * 8 + b[s++] - 48; if (s < end && b[s] >= 0x30 && b[s] <= 0x37) v = v * 8 + b[s++] - 48; }
          out.push(v & 0xff);
        } else if (c === 0x78) {
          if (s + 1 < end && hexv(b[s]) < 16 && hexv(b[s + 1]) < 16) { out.push(hexv(b[s]) * 16 + hexv(b[s + 1])); s += 2; }
          else throw E("ValueError", `invalid \\x escape at position ${s - 2}`);
        } else { out.push(0x5c); s--; }
    }
  }
  return Uint8Array.from(out);
}

// int(bytes) and float(bytes): only whether they parse, and the integer's value for memo keys, matter here
const WS = (x) => x === 32 || (x >= 9 && x <= 13);
function pyIntBytes(b) {
  let i = 0, j = b.length;
  while (i < j && WS(b[i])) i++; while (j > i && WS(b[j - 1])) j--;
  const t = latin1(b.subarray(i, j));
  if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) throw E("ValueError", `invalid literal for int() with base 10: ${bRepr(b)}`);
  return BigInt(t.replaceAll("_", ""));
}
function pyFloatBytes(b) {
  const t0 = latin1(b);
  let prev = "", bad = false;
  for (const ch of t0) { if (ch === "_" ? !(prev >= "0" && prev <= "9") : prev === "_" && !(ch >= "0" && ch <= "9")) bad = true; prev = ch; }
  if (prev === "_") bad = true;
  const t = t0.replaceAll("_", "").replace(/^[ \t\n\x0b\x0c\r]+|[ \t\n\x0b\x0c\r]+$/g, "");
  if (bad || !/^[+-]?(?:(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|inf|infinity|nan)$/i.test(t)) throw E("ValueError", `could not convert string to float: ${bRepr(b)}`);
}

// ---------------------------------------------------------------- pickletools: the opcode table and genops
class Reader {
  constructor(b) { this.b = b; this.p = 0; }
  read(n) { const r = this.b.subarray(this.p, Math.min(this.b.length, this.p + n)); this.p += r.length; return r; }
  readline() { let i = this.b.indexOf(10, this.p); i = i < 0 ? this.b.length : i + 1; const r = this.b.subarray(this.p, i); this.p = i; return r; }
}
const u = (f, n, name) => { const d = f.read(n); if (d.length !== n) throw E("ValueError", `not enough data in stream to read ${name}`); return d; };
const le = (d) => { let v = 0n; for (let i = d.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(d[i]); return v; };
const R = {
  uint1: (f) => u(f, 1, "uint1")[0],
  uint2: (f) => { const d = u(f, 2, "uint2"); return d[0] | (d[1] << 8); },
  int4: (f) => { const d = u(f, 4, "int4"); return (d[0] | (d[1] << 8) | (d[2] << 16) | (d[3] << 24)); },
  uint4: (f) => { const d = u(f, 4, "uint4"); return (d[0] | (d[1] << 8) | (d[2] << 16) | (d[3] << 24)) >>> 0; },
  uint8: (f) => le(u(f, 8, "uint8")),
  stringnl: (f, decode = true, strip = true, codec = "latin-1") => {
    let data = f.readline();
    if (data.at(-1) !== 10) throw E("ValueError", "no newline found when trying to read stringnl");
    data = data.subarray(0, -1);
    if (strip) {
      const q = [0x22, 0x27].find((x) => data[0] === x);
      if (q === undefined) throw E("ValueError", `no string quotes around ${bRepr(data)}`);
      if (data.at(-1) !== q) throw E("ValueError", `string quote ${bRepr([q])} not found at both ends of ${bRepr(data)}`);
      data = data.subarray(1, -1);
    }
    if (!decode) return data;
    const raw = escapeDecode(data);
    return codec === "latin-1" ? latin1(raw) : utf8(raw);
  },
  stringnl_noescape: (f) => R.stringnl(f, true, false, "utf-8"),
  stringnl_noescape_pair: (f) => `${R.stringnl_noescape(f)} ${R.stringnl_noescape(f)}`,
};
function counted(kind, nread, max, make) {
  return (f) => {
    const n = nread(f);
    if (typeof n === "number" && n < 0) throw E("ValueError", `${kind} byte count < 0: ${n}`);
    if (max && BigInt(n) > 9223372036854775807n) throw E("ValueError", `${kind} byte count > sys.maxsize: ${n}`);
    const want = Number(n), data = f.read(want);
    if (data.length === want) return make(data);
    if (kind === "long1" || kind === "long4") throw E("ValueError", `not enough data in stream to read ${kind}`);
    throw E("ValueError", `expected ${n} bytes in a ${kind}, but only ${data.length} remain`);
  };
}
Object.assign(R, {
  string1: counted("string1", R.uint1, false, latin1), string4: counted("string4", R.int4, false, latin1),
  bytes1: counted("bytes1", R.uint1, false, (d) => d), bytes4: counted("bytes4", R.uint4, true, (d) => d),
  bytes8: counted("bytes8", R.uint8, true, (d) => d), bytearray8: counted("bytearray8", R.uint8, true, (d) => d),
  unicodestring1: counted("unicodestring1", R.uint1, false, (d) => utf8(d, true)), unicodestring4: counted("unicodestring4", R.uint4, true, (d) => utf8(d, true)),
  unicodestring8: counted("unicodestring8", R.uint8, true, (d) => utf8(d, true)),
  long1: counted("long1", R.uint1, false, (d) => d), long4: counted("long4", R.int4, false, (d) => d),
  unicodestringnl: (f) => { const d = f.readline(); if (d.at(-1) !== 10) throw E("ValueError", "no newline found when trying to read unicodestringnl"); return rawUnicodeEscape(d.subarray(0, -1)); },
  decimalnl_short: (f) => { const s = R.stringnl(f, false, false); const t = latin1(s); return t === "00" ? 0n : t === "01" ? 1n : pyIntBytes(s); },
  decimalnl_long: (f) => { let s = R.stringnl(f, false, false); if (s.at(-1) === 0x4c) s = s.subarray(0, -1); return pyIntBytes(s); },
  floatnl: (f) => { pyFloatBytes(R.stringnl(f, false, false)); return null; },
  float8: (f) => { u(f, 8, "float8"); return null; },
});
// name, code, argument (pickletools.opcodes, in order)
export const OPCODES = [
  ["INT", "I", "decimalnl_short"], ["BININT", "J", "int4"], ["BININT1", "K", "uint1"], ["BININT2", "M", "uint2"], ["LONG", "L", "decimalnl_long"],
  ["LONG1", "\x8a", "long1"], ["LONG4", "\x8b", "long4"], ["STRING", "S", "stringnl"], ["BINSTRING", "T", "string4"], ["SHORT_BINSTRING", "U", "string1"],
  ["BINBYTES", "B", "bytes4"], ["SHORT_BINBYTES", "C", "bytes1"], ["BINBYTES8", "\x8e", "bytes8"], ["BYTEARRAY8", "\x96", "bytearray8"],
  ["NEXT_BUFFER", "\x97", null], ["READONLY_BUFFER", "\x98", null], ["NONE", "N", null], ["NEWTRUE", "\x88", null], ["NEWFALSE", "\x89", null],
  ["UNICODE", "V", "unicodestringnl"], ["SHORT_BINUNICODE", "\x8c", "unicodestring1"], ["BINUNICODE", "X", "unicodestring4"], ["BINUNICODE8", "\x8d", "unicodestring8"],
  ["FLOAT", "F", "floatnl"], ["BINFLOAT", "G", "float8"], ["EMPTY_LIST", "]", null], ["APPEND", "a", null], ["APPENDS", "e", null], ["LIST", "l", null],
  ["EMPTY_TUPLE", ")", null], ["TUPLE", "t", null], ["TUPLE1", "\x85", null], ["TUPLE2", "\x86", null], ["TUPLE3", "\x87", null], ["EMPTY_DICT", "}", null],
  ["DICT", "d", null], ["SETITEM", "s", null], ["SETITEMS", "u", null], ["EMPTY_SET", "\x8f", null], ["ADDITEMS", "\x90", null], ["FROZENSET", "\x91", null],
  ["POP", "0", null], ["DUP", "2", null], ["MARK", "(", null], ["POP_MARK", "1", null], ["GET", "g", "decimalnl_short"], ["BINGET", "h", "uint1"],
  ["LONG_BINGET", "j", "uint4"], ["PUT", "p", "decimalnl_short"], ["BINPUT", "q", "uint1"], ["LONG_BINPUT", "r", "uint4"], ["MEMOIZE", "\x94", null],
  ["EXT1", "\x82", "uint1"], ["EXT2", "\x83", "uint2"], ["EXT4", "\x84", "int4"], ["GLOBAL", "c", "stringnl_noescape_pair"], ["STACK_GLOBAL", "\x93", null],
  ["REDUCE", "R", null], ["BUILD", "b", null], ["INST", "i", "stringnl_noescape_pair"], ["OBJ", "o", null], ["NEWOBJ", "\x81", null], ["NEWOBJ_EX", "\x92", null],
  ["PROTO", "\x80", "uint1"], ["STOP", ".", null], ["FRAME", "\x95", "uint8"], ["PERSID", "P", "stringnl_noescape"], ["BINPERSID", "Q", null],
].map(([name, code, arg]) => ({ name, code: code.charCodeAt(0), arg }));
const CODE2OP = new Map(OPCODES.map((o) => [o.code, o]));
export function* genops(data) {
  const f = new Reader(data);
  while (true) {
    const pos = f.p, code = f.read(1), op = CODE2OP.get(code[0]);
    if (!op) {
      if (!code.length) throw E("ValueError", "pickle exhausted before seeing STOP");
      throw E("ValueError", `at position ${pos}, opcode ${bRepr(code)} unknown`);
    }
    const arg = op.arg ? R[op.arg](f) : null;
    yield { op, arg, pos, end: f.p };
    if (op.name === "STOP") break;
  }
}

// ---------------------------------------------------------------- pickle_scan.py
const ALL = null;
export const DANGEROUS = {
  os: ALL, posix: ALL, nt: ALL, subprocess: ALL, pty: ALL, socket: ALL, shutil: ALL, runpy: ALL, webbrowser: ALL, ctypes: ALL, importlib: ALL,
  multiprocessing: ALL, asyncio: ALL, sys: ALL, code: ALL, commands: ALL, requests: ALL, urllib: ALL, http: ALL, smtplib: ALL, ftplib: ALL,
  pickle: new Set(["loads", "load", "Unpickler"]), _pickle: new Set(["loads", "load", "Unpickler"]), marshal: new Set(["loads", "load"]),
  types: new Set(["CodeType", "FunctionType"]),
  builtins: new Set(["eval", "exec", "compile", "open", "__import__", "getattr", "setattr", "globals", "locals", "breakpoint", "input"]),
  __builtin__: new Set(["eval", "exec", "compile", "open", "__import__", "getattr", "execfile", "file"]),
  operator: new Set(["attrgetter", "methodcaller"]), functools: new Set(["partial"]), "torch.serialization": new Set(["load"]),
  "numpy.testing._private.utils": new Set(["runstring"]),
};
export const SAFE_REFS = ["collections.OrderedDict", "torch._utils._rebuild_tensor", "torch._utils._rebuild_tensor_v2", "torch._utils._rebuild_parameter",
  "torch.FloatStorage", "torch.HalfStorage", "torch.BFloat16Storage", "torch.LongStorage", "torch.IntStorage", "torch.ByteStorage", "torch.BoolStorage",
  "torch.DoubleStorage", "torch.storage._load_from_bytes", "torch._tensor._rebuild_from_type_v2", "torch.Size", "torch.float", "torch.device",
  "numpy.core.multiarray._reconstruct", "numpy._core.multiarray._reconstruct", "numpy.ndarray", "numpy.dtype", "numpy.core.multiarray.scalar",
  "builtins.set", "builtins.frozenset", "builtins.slice", "builtins.complex", "builtins.bytearray", "_codecs.encode", "__builtin__.set"];
const STRING_OPS = new Set(["SHORT_BINUNICODE", "BINUNICODE", "BINUNICODE8", "UNICODE", "SHORT_BINSTRING", "BINSTRING", "STRING"]);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export function classify(module, name) {
  const root = module.split(".")[0];
  for (const mod of [module, root]) {
    if (own(DANGEROUS, mod)) { const names = DANGEROUS[mod]; if (names === ALL || names.has(name.split(".")[0])) return "dangerous"; }
  }
  const ref = `${module}.${name}`;
  if (SAFE_REFS.some((p) => ref === p || ref.startsWith(p + "."))) return "safe";
  return "unknown";
}
const imp = (module, name, pos) => ({ module, name, severity: classify(module, name), offset: pos, ref: `${module}.${name}` });
export function scanPickleBytes(data, trace = null) {
  const found = [], strings = [], memo = new Map();
  try {
    for (const { op, arg, pos, end } of genops(data)) {
      const name = op.name;
      if (trace) trace.push({ name, arg, pos, end });
      if (STRING_OPS.has(name)) strings.push(arg);
      else if (["BINPUT", "LONG_BINPUT", "PUT"].includes(name) && strings.length) memo.set(String(arg), strings.at(-1));
      else if (name === "MEMOIZE" && strings.length) memo.set(String(memo.size), strings.at(-1));
      else if (["BINGET", "LONG_BINGET", "GET"].includes(name) && memo.has(String(arg))) strings.push(memo.get(String(arg)));
      else if (name === "GLOBAL" || name === "INST") { const i = arg.indexOf(" "); const [m, a] = i < 0 ? [arg, ""] : [arg.slice(0, i), arg.slice(i + 1)]; found.push(imp(m, a, pos)); }
      else if (name === "STACK_GLOBAL") found.push(strings.length < 2 ? { module: "?", name: "?", severity: "unknown", offset: pos, ref: "?.?" } : imp(strings.at(-2), strings.at(-1), pos));
    }
  } catch (e) {
    if (!(e instanceof PyError)) throw e;
    throw E("ValueError", `malformed pickle stream: ${e.message}`);
  }
  return found;
}

// ---------------------------------------------------------------- zlib: raw inflate (RFC 1951), as zlib.decompressobj(-15) reads it
// Returns the output so far; `eof` is true when the final block ended. Corrupt data throws zlib.error with zlib's message.
// shortcut: messages follow zlib for the common corruptions; rarer table errors share "invalid code lengths set".
export function inflateRaw(src) {
  let pos = 0, bit = 0, bitcnt = 0, out = new Uint8Array(Math.max(1024, src.length * 4)), n = 0;
  const zerr = (m) => E("zlib.error", `Error -3 while decompressing data: ${m}`);
  class More extends Error {}
  const need = (k) => { while (bitcnt < k) { if (pos >= src.length) throw new More(); bit |= src[pos++] << bitcnt; bitcnt += 8; } };
  const bits = (k) => { need(k); const v = bit & ((1 << k) - 1); bit >>>= k; bitcnt -= k; return v; };
  const put = (x) => { if (n === out.length) { const o = new Uint8Array(out.length * 2); o.set(out); out = o; } out[n++] = x; };
  const build = (lens) => {
    const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(lens.length);
    for (const l of lens) count[l]++;
    let max = 0; for (let l = 15; l > 0; l--) if (count[l]) { max = l; break; }
    count[0] = 0; let left = 1;
    if (!max) return { count, sym, incomplete: false, max };
    for (let l = 1; l < 16; l++) { left <<= 1; left -= count[l]; if (left < 0) return null; }
    for (let l = 1; l < 15; l++) offs[l + 1] = offs[l] + count[l];
    for (let s = 0; s < lens.length; s++) if (lens[s]) sym[offs[lens[s]]++] = s;
    return { count, sym, incomplete: left > 0 && max !== 1, max };
  };
  const decode = (h) => {
    let code = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l++) { code |= bits(1); const c = h.count[l]; if (code - c < first) return h.sym[index + (code - first)]; index += c; first += c; first <<= 1; code <<= 1; }
    return -1;
  };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const left0 = (cl) => { let max = 0; for (const l of cl) max = Math.max(max, l); let left = 1, c = new Array(16).fill(0); for (const l of cl) c[l]++; for (let l = 1; l <= 15; l++) { left = left * 2 - c[l]; } return max > 0 && left > 0; };   // code-length codes may not be incomplete
  let fixed = null, eof = false;
  try {
    let last = 0;
    while (!last) {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        bit = 0; bitcnt = 0;
        if (pos + 4 > src.length) { pos = src.length; throw new More(); }
        const len = src[pos] | (src[pos + 1] << 8), nlen = src[pos + 2] | (src[pos + 3] << 8); pos += 4;
        if (len !== (~nlen & 0xffff)) throw zerr("invalid stored block lengths");
        for (let i = 0; i < len; i++) { if (pos >= src.length) throw new More(); put(src[pos++]); }
        continue;
      }
      if (type === 3) throw zerr("invalid block type");
      let lh, dh;
      if (type === 1) {
        if (!fixed) { const l = new Array(288); for (let i = 0; i < 288; i++) l[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8; fixed = [build(l), build(new Array(30).fill(5))]; }
        [lh, dh] = fixed;
      } else {
        const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
        if (nlen > 286 || ndist > 30) throw zerr("too many length or distance symbols");
        const ord = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], cl = new Array(19).fill(0);
        for (let i = 0; i < ncode; i++) cl[ord[i]] = bits(3);
        const ch = build(cl); if (!ch || ch.incomplete || (left0(cl))) throw zerr("invalid code lengths set");
        const lens = [];
        while (lens.length < nlen + ndist) {
          const s = decode(ch);
          if (s < 0) throw zerr("invalid code lengths set");
          if (s < 16) lens.push(s);
          else {
            let rep, v = 0;
            if (s === 16) { if (!lens.length) throw zerr("invalid bit length repeat"); v = lens.at(-1); rep = 3 + bits(2); }
            else if (s === 17) rep = 3 + bits(3); else rep = 11 + bits(7);
            if (lens.length + rep > nlen + ndist) throw zerr("invalid bit length repeat");
            while (rep--) lens.push(v);
          }
        }
        if (!lens[256]) throw zerr("invalid code -- missing end-of-block");
        lh = build(lens.slice(0, nlen)); if (!lh || lh.incomplete) throw zerr("invalid literal/lengths set");
        dh = build(lens.slice(nlen)); if (!dh || dh.incomplete) throw zerr("invalid distances set");
      }
      // Apple's zlib (1.2.12, what CPython links on macOS) says "invalid literal/length/distance code" for any bad code met in its
      // fast loop, and the usual messages in its slow path. The loop starts with 25 bytes left, reloads 7 bytes when its buffer
      // drops below 48 bits, and stops 17 bytes from the end; these numbers were fitted to probes of the real library.
      // shortcut: the fit is exact for literal runs but not for every mix of matches, so about 1 in 800 corrupt deflate streams gets the other wording; port Apple's inffast if it matters.
      let fast = false, zin = 0;
      const L = src.length, bad = (m) => zerr(fast ? "invalid literal/length/distance code" : m);
      while (true) {
        const cb = pos * 8 - bitcnt;
        if (!fast) { zin = Math.ceil(cb / 8); fast = L - zin >= 25; }
        if (fast && zin * 8 - cb < 48) zin += 7;
        const s = decode(lh);
        if (s < 0) throw bad("invalid literal/length code");
        if (s < 256) put(s);
        else if (s === 256) { fast = false; break; }
        else {
          const li = s - 257; if (li >= 29) throw bad("invalid literal/length code");
          const len = LB[li] + bits(LE[li]);
          const ds = decode(dh); if (ds < 0 || ds >= 30) throw bad("invalid distance code");
          const dist = DB[ds] + bits(DE[ds]);
          if (dist > n) throw zerr("invalid distance too far back");
          for (let i = 0; i < len; i++) put(out[n - dist]);
        }
        if (fast && !(zin < L - 17)) fast = false;
      }
    }
    eof = true;
  } catch (e) { if (!(e instanceof More)) throw e; }
  return { data: out.subarray(0, n), eof };
}

// ---------------------------------------------------------------- zipfile: is_zipfile, ZipFile(...).infolist(), ZipFile.read
const CP437 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";
const cp437 = (b) => { let s = ""; for (const x of b) s += x < 128 ? String.fromCharCode(x) : CP437[x - 128]; return s; };
const CRC_T = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export function crc32(b, c = 0) { c = ~c >>> 0; for (const x of b) c = CRC_T[(c ^ x) & 0xff] ^ (c >>> 8); return ~c >>> 0; }
const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const sig = (b, at, s) => b[at] === 0x50 && b[at + 1] === 0x4b && b[at + 2] === s[0] && b[at + 3] === s[1];
function endRec64(f, offset, rec) {
  offset -= 20;
  if (offset < 0) return rec;
  const loc = f.subarray(offset, offset + 20);
  if (loc.length !== 20) throw E("OSError", "Unknown I/O error");
  if (!sig(loc, 0, [6, 7])) return rec;
  const v = dv(loc), diskno = v.getUint32(4, true), reloff = Number(v.getBigUint64(8, true)), disks = v.getUint32(16, true);
  if (diskno !== 0 || disks > 1) throw E("BadZipFile", "zipfiles that span multiple disks are not supported");
  offset -= 56;
  if (reloff > offset) throw E("BadZipFile", "Corrupt zip64 end of central directory locator");
  let extrasz = offset - reloff, data = f.subarray(reloff, reloff + 56);
  if (data.length !== 56) throw E("OSError", "Unknown I/O error");
  if (!sig(data, 0, [6, 6]) && reloff !== offset) { extrasz = 0; data = f.subarray(offset, offset + 56); if (data.length !== 56) throw E("OSError", "Unknown I/O error"); }
  if (!sig(data, 0, [6, 6])) throw E("BadZipFile", "Zip64 end of central directory record not found");
  const w = dv(data), sz = Number(w.getBigUint64(4, true)), dirsize = Number(w.getBigUint64(40, true)), diroffset = Number(w.getBigUint64(48, true));
  if (diroffset + dirsize !== reloff || sz + 12 !== 56 + extrasz) throw E("BadZipFile", "Corrupt zip64 end of central directory record");
  return { ...rec, disk: w.getUint32(16, true), diskStart: w.getUint32(20, true), entries: Number(w.getBigUint64(32, true)), size: dirsize, offset: diroffset, location: offset - extrasz };
}
function parseEnd(d, location) {
  const v = dv(d);
  return { disk: v.getUint16(4, true), diskStart: v.getUint16(6, true), entries: v.getUint16(10, true), size: v.getUint32(12, true), offset: v.getUint32(16, true), commentSize: v.getUint16(20, true), location };
}
function endRecData(f) {
  const size = f.length;
  if (size < 22) return null;
  const d = f.subarray(size - 22);
  if (sig(d, 0, [5, 6]) && d[20] === 0 && d[21] === 0) return endRec64(f, size - 22, parseEnd(d, size - 22));
  const maxStart = Math.max(size - 65535 - 22, 0), data = f.subarray(maxStart);
  for (let s = data.length - 4; s >= 0; s--) {
    if (!sig(data, s, [5, 6])) continue;
    const rec = data.subarray(s, s + 22);
    if (rec.length !== 22) return null;
    return endRec64(f, maxStart + s, parseEnd(rec, maxStart + s));
  }
  return null;
}
export function isZipfile(f) {
  try {
    const e = endRecData(f);
    if (e) {
      if (e.entries === 0 && e.size === 0 && e.offset === 0) return true;
      if (e.disk === e.diskStart) {
        const at = e.offset + (e.location - e.size - e.offset);
        if (at < 0) return false;   // Python's seek to a negative offset fails with OSError
        if (e.size >= 46) { const d = f.subarray(at, at + 46); if (d.length === 46 && sig(d, 0, [1, 2])) return true; }
      }
    }
  } catch (e) { if (!(e instanceof PyError) || !["OSError", "BadZipFile"].includes(e.type)) throw e; }
  return false;
}
const sanitize = (s) => { const i = s.indexOf("\0"); return i >= 0 ? s.slice(0, i) : s; };
export function zipInfolist(f) {
  let e;
  try { e = endRecData(f); } catch (x) { if (x instanceof PyError && x.type === "OSError") throw E("BadZipFile", "File is not a zip file"); throw x; }
  if (!e) throw E("BadZipFile", "File is not a zip file");
  const concat = e.location - e.size - e.offset, startDir = e.offset + concat;
  if (startDir < 0) throw E("BadZipFile", "Bad offset for central directory");
  const cd = f.subarray(startDir, startDir + e.size), list = [];
  let p = 0, total = 0;
  while (total < e.size) {
    const c = cd.subarray(p, p + 46); p += c.length;
    if (c.length !== 46) throw E("BadZipFile", "Truncated central directory");
    if (!sig(c, 0, [1, 2])) throw E("BadZipFile", "Bad magic number for central directory");
    const v = dv(c), nlen = v.getUint16(28, true), xlen = v.getUint16(30, true), clen = v.getUint16(32, true);
    const fnb = cd.subarray(p, p + nlen); p += fnb.length;
    const flags = v.getUint16(8, true), name = flags & 0x800 ? utf8(fnb) : cp437(fnb);
    const extra = cd.subarray(p, p + xlen); p += extra.length; p += cd.subarray(p, p + clen).length;
    const x = { orig_filename: name, filename: sanitize(name), flag_bits: flags, compress_type: v.getUint16(10, true), CRC: v.getUint32(16, true),
      compress_size: v.getUint32(20, true), file_size: v.getUint32(24, true), header_offset: v.getUint32(42, true), extract_version: c[6], external_attr: v.getUint32(38, true) };
    if (x.extract_version > 63) throw E("NotImplementedError", `zip file version ${(x.extract_version / 10).toFixed(1)}`);
    decodeExtra(x, extra, crc32(fnb));
    x.header_offset += concat; list.push(x);
    total += 46 + nlen + xlen + clen;
  }
  let endOff = startDir;
  for (const z of [...list].sort((a, b) => a.header_offset - b.header_offset).reverse()) { z._end_offset = endOff; endOff = z.header_offset; }
  return list;
}
function decodeExtra(x, extra, nameCrc) {
  while (extra.length >= 4) {
    const v = dv(extra), tp = v.getUint16(0, true), ln = v.getUint16(2, true);
    if (ln + 4 > extra.length) throw E("BadZipFile", `Corrupt extra field ${tp.toString(16).padStart(4, "0")} (size=${ln})`);
    let data = extra.subarray(4, ln + 4);
    if (tp === 1) {
      let field;
      const q = () => { if (data.length < 8) throw E("BadZipFile", `Corrupt zip64 extra field. ${field} not found.`); const r = Number(dv(data).getBigUint64(0, true)); data = data.subarray(8); return r; };
      if (x.file_size === 0xffffffff) { field = "File size"; x.file_size = q(); }
      if (x.compress_size === 0xffffffff) { field = "Compress size"; x.compress_size = q(); }
      if (x.header_offset === 0xffffffff) { field = "Header offset"; x.header_offset = q(); }
    } else if (tp === 0x7075) {
      if (data.length < 5) throw E("BadZipFile", "Corrupt unicode path extra field (0x7075)");
      if (data[0] === 1 && dv(data).getUint32(1, true) === nameCrc) {
        let s; try { s = utf8(data.subarray(5)); } catch { throw E("BadZipFile", "Corrupt unicode path extra field (0x7075): invalid utf-8 bytes"); }
        if (s) x.filename = sanitize(s);
      }
    }
    extra = extra.subarray(ln + 4);
  }
}
const CT = { 0: "store", 8: "deflate", 12: "bzip2", 14: "lzma", 93: "zstd" };
function zipInfoRepr(x) {                                               // ZipInfo.__repr__
  let r = `<ZipInfo filename=${pyRepr(x.filename)}`;
  if (x.compress_type !== 0) r += ` compress_type=${CT[x.compress_type] ?? x.compress_type}`;
  const hi = x.external_attr >>> 16;
  if (hi) r += ` filemode=${pyRepr(filemode(hi))}`;
  const lo = x.external_attr & 0xffff;
  if (lo) r += ` external_attr=0x${lo.toString(16)}`;
  r += ` file_size=${x.file_size}`;
  if (x.compress_size !== x.file_size || x.compress_type !== 0) r += ` compress_size=${x.compress_size}`;
  return r + ">";
}
function filemode(m) {                                                  // stat.filemode
  const T = [[0o140000, "s"], [0o120000, "l"], [0o100000, "-"], [0o060000, "b"], [0o040000, "d"], [0o020000, "c"], [0o010000, "p"]];
  let out = "?";
  for (const [k, c] of T) if ((m & 0o170000) === k) { out = c; break; }
  const P = [[[0o400, "r"]], [[0o200, "w"]], [[0o4100, "s"], [0o4000, "S"], [0o100, "x"]], [[0o40, "r"]], [[0o20, "w"]], [[0o2010, "s"], [0o2000, "S"], [0o10, "x"]], [[0o4, "r"]], [[0o2, "w"]], [[0o1001, "t"], [0o1000, "T"], [0o1, "x"]]];
  for (const tab of P) { let c = "-"; for (const [bit, ch] of tab) if ((m & bit) === bit) { c = ch; break; } out += c; }
  return out;
}
export function zipRead(f, x) {
  if (x.header_offset < 0) throw E("OSError", "[Errno 22] Invalid argument");   // seek to a negative offset
  const h = f.subarray(x.header_offset, x.header_offset + 30);
  if (h.length !== 30) throw E("BadZipFile", "Truncated file header");
  if (!sig(h, 0, [3, 4])) throw E("BadZipFile", "Bad magic number for file header");
  const v = dv(h), nlen = v.getUint16(26, true), xlen = v.getUint16(28, true);
  let p = x.header_offset + 30;
  const fname = f.subarray(p, p + nlen); p += fname.length; p += xlen;
  if (x.flag_bits & 0x20) throw E("NotImplementedError", "compressed patched data (flag bit 5)");
  if (x.flag_bits & 0x40) throw E("NotImplementedError", "strong encryption (flag bit 6)");
  const fnameStr = v.getUint16(6, true) & 0x800 ? utf8(fname) : cp437(fname);
  if (fnameStr !== x.orig_filename) throw E("BadZipFile", `File name in directory ${pyRepr(x.orig_filename)} and header ${bRepr(fname)} differ.`);
  if (x._end_offset != null && p + x.compress_size > x._end_offset && x._end_offset !== x.header_offset) throw E("BadZipFile", `Overlapped entries: ${pyRepr(x.orig_filename)} (possible zip bomb)`);
  if (x.flag_bits & 0x1) throw E("RuntimeError", `File ${zipInfoRepr(x)} is encrypted, password required for extraction`);
  const ct = x.compress_type;
  if (![0, 8, 12, 14, 93].includes(ct)) throw E("NotImplementedError", "That compression method is not supported");
  if (ct !== 0 && ct !== 8) throw E("NotPorted", `compression type ${ct} is not ported to the browser`);
  const avail = f.subarray(Math.min(p, f.length), Math.min(f.length, p + x.compress_size));
  let out;
  // ZipExtFile.read(): one read of what's there; a second, empty read raises EOFError unless the member is complete
  if (x.compress_size > 0 && !avail.length) throw E("EOFError", "");
  let done;
  if (ct === 0) { out = avail.subarray(0, x.file_size); done = avail.length >= x.compress_size; }
  else { const r = inflateRaw(avail); out = r.data.subarray(0, x.file_size); done = r.eof || avail.length >= x.compress_size; }
  if (!done && out.length < x.file_size) throw E("EOFError", "");
  if (crc32(out) !== x.CRC) throw E("BadZipFile", `Bad CRC-32 for file ${pyRepr(x.filename)}`);
  return out;
}

// ---------------------------------------------------------------- json.loads: the decoder's logic, with the C scanner's messages (json uses the C one)
const WSET = new Set([" ", "\t", "\n", "\r"]);
function jsonErr(msg, s, pos) {
  let line = 1, last = -1;
  for (let i = 0; i < pos; i++) if (s[i] === "\n") { line++; last = i; }
  return E("JSONDecodeError", `${msg}: line ${line} column ${pos - last} (char ${pos})`);
}
const ws = (s, i) => { while (i < s.length && WSET.has(s[i])) i++; return i; };
const ESC = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
function scanstring(s, end) {
  const begin = end - 1; let out = "";
  while (true) {
    let i = end;
    while (i < s.length && s[i] !== '"' && s[i] !== "\\" && s[i].codePointAt(0) > 0x1f) i++;
    if (i >= s.length) throw jsonErr("Unterminated string starting at", s, begin);
    out += s.slice(end, i).join(""); const term = s[i]; end = i + 1;
    if (term === '"') break;
    if (term !== "\\") throw jsonErr("Invalid control character at", s, end - 1);
    if (end >= s.length) throw jsonErr("Unterminated string starting at", s, begin);
    const esc = s[end];
    if (esc !== "u") { if (!own(ESC, esc)) throw jsonErr("Invalid \\escape", s, end - 1); out += ESC[esc]; end++; continue; }
    const hex4 = (at) => { const h = s.slice(at + 1, at + 5).join(""); if (!/^[0-9A-Fa-f]{4}$/.test(h)) throw jsonErr("Invalid \\uXXXX escape", s, at); return parseInt(h, 16); };
    let uni = hex4(end); end += 5;
    if (uni >= 0xd800 && uni <= 0xdbff && s[end] === "\\" && s[end + 1] === "u") {
      const u2 = hex4(end + 1);
      if (u2 >= 0xdc00 && u2 <= 0xdfff) { uni = 0x10000 + (((uni - 0xd800) << 10) | (u2 - 0xdc00)); end += 6; }
    }
    out += String.fromCodePoint(uni);
  }
  return [out, end];
}
class Stop { constructor(i) { this.i = i; } }
const NUM = /^(-?(?:0|[1-9][0-9]*))(\.[0-9]+)?([eE][-+]?[0-9]+)?/;
function scanOnce(s, i) {
  if (i >= s.length) throw new Stop(i);
  const c = s[i], at = (k) => s.slice(i, i + k).join("");
  if (c === '"') return scanstring(s, i + 1);
  if (c === "{") return jsonObject(s, i + 1);
  if (c === "[") return jsonArray(s, i + 1);
  if (c === "n" && at(4) === "null") return [null, i + 4];
  if (c === "t" && at(4) === "true") return [true, i + 4];
  if (c === "f" && at(5) === "false") return [false, i + 5];
  const m = NUM.exec(s.slice(i, i + 400).join(""));   // shortcut: numbers longer than 400 characters are cut short
  if (m) return [m[2] || m[3] ? { float: Number(m[0]) } : BigInt(m[1]), i + m[0].length];
  if (c === "N" && at(3) === "NaN") return [{ float: NaN }, i + 3];
  if (c === "I" && at(8) === "Infinity") return [{ float: Infinity }, i + 8];
  if (c === "-" && at(9) === "-Infinity") return [{ float: -Infinity }, i + 9];
  throw new Stop(i);
}
const value = (s, i) => { try { return scanOnce(s, i); } catch (e) { if (e instanceof Stop) throw jsonErr("Expecting value", s, e.i); throw e; } };
function jsonObject(s, end) {
  const pairs = new Map();
  let nc = s[end] ?? "";
  if (nc !== '"') {
    if (WSET.has(nc)) { end = ws(s, end); nc = s[end] ?? ""; }
    if (nc === "}") return [pairs, end + 1];
    if (nc !== '"') throw jsonErr("Expecting property name enclosed in double quotes", s, end);
  }
  end++;
  while (true) {
    let key; [key, end] = scanstring(s, end);
    if (s[end] !== ":") { end = ws(s, end); if (s[end] !== ":") throw jsonErr("Expecting ':' delimiter", s, end); }
    end++;
    if (WSET.has(s[end])) { end++; if (WSET.has(s[end])) end = ws(s, end + 1); }
    let v; [v, end] = value(s, end);
    pairs.set(key, v);
    nc = s[end] ?? "";
    if (WSET.has(nc)) { end = ws(s, end + 1); nc = s[end] ?? ""; }
    end++;
    if (nc === "}") break;
    if (nc !== ",") throw jsonErr("Expecting ',' delimiter", s, end - 1);
    const comma = end - 1;
    end = ws(s, end); nc = s[end] ?? ""; end++;
    if (nc !== '"') { if (nc === "}") throw jsonErr("Illegal trailing comma before end of object", s, comma); throw jsonErr("Expecting property name enclosed in double quotes", s, end - 1); }
  }
  return [pairs, end];
}
function jsonArray(s, end) {
  const vals = [];
  let nc = s[end] ?? "";
  if (WSET.has(nc)) { end = ws(s, end + 1); nc = s[end] ?? ""; }
  if (nc === "]") return [vals, end + 1];
  while (true) {
    let v; [v, end] = value(s, end); vals.push(v);
    nc = s[end] ?? "";
    if (WSET.has(nc)) { end = ws(s, end + 1); nc = s[end] ?? ""; }
    end++;
    if (nc === "]") break;
    if (nc !== ",") throw jsonErr("Expecting ',' delimiter", s, end - 1);
    const comma = end - 1;
    if (WSET.has(s[end])) { end++; if (WSET.has(s[end])) end = ws(s, end + 1); }
    nc = s[end] ?? "";
    if (nc === "]") throw jsonErr("Illegal trailing comma before end of array", s, comma);
  }
  return [vals, end];
}
// json.loads(bytes): detect_encoding, decode with surrogatepass, then parse.
// shortcut: UTF-16 and UTF-32 headers decode correctly, but their error messages are not ported; those report a generic UnicodeDecodeError.
export function jsonLoads(b) {
  let text;
  const z = (i) => b[i] === 0;
  let encName = "utf-8";
  if ((b[0] === 0 && b[1] === 0 && b[2] === 0xfe && b[3] === 0xff) || (b[0] === 0xff && b[1] === 0xfe && b[2] === 0 && b[3] === 0)) encName = "utf-32";
  else if ((b[0] === 0xfe && b[1] === 0xff) || (b[0] === 0xff && b[1] === 0xfe)) encName = "utf-16";
  else if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) encName = "utf-8-sig";
  else if (b.length >= 4) { if (z(0)) encName = !z(1) ? "utf-16-be" : "utf-32-be"; else if (z(1)) encName = !z(2) || !z(3) ? "utf-16-le" : "utf-32-le"; }
  else if (b.length === 2) { if (z(0)) encName = "utf-16-be"; else if (z(1)) encName = "utf-16-le"; }
  if (encName === "utf-8") text = utf8(b, true);
  else if (encName === "utf-8-sig") text = utf8(b.subarray(3), true);
  else text = wideDecode(b, encName);
  const s = [...text];
  const start = ws(s, 0);
  let obj, end;
  try { [obj, end] = scanOnce(s, start); } catch (e) { if (e instanceof Stop) throw jsonErr("Expecting value", s, e.i); throw e; }
  end = ws(s, end);
  if (end !== s.length) throw jsonErr("Extra data", s, end);
  return obj;
}
function wideDecode(b, name) {
  const w = name.startsWith("utf-32") ? 4 : 2;
  let big = name.endsWith("-be"), p = 0;
  if (name === "utf-16") { big = b[0] === 0xfe; p = 2; }
  if (name === "utf-32") { big = b[0] === 0; p = 4; }
  const shown = name === "utf-16" || name === "utf-32" ? name + (big ? "-be" : "-le") : name;
  const bad = (a, z, why) => E("UnicodeDecodeError", z - a === 1 ? `'${shown}' codec can't decode byte 0x${b[a].toString(16).padStart(2, "0")} in position ${a}: ${why}` : `'${shown}' codec can't decode bytes in position ${a}-${z - 1}: ${why}`);
  const tail = (b.length - p) % w;
  if (tail && w === 4) throw bad(b.length - tail, b.length, "truncated data");
  let s = "";
  for (; p < b.length; p += w) {
    if (p + w > b.length) throw bad(p, b.length, "truncated data");
    const v = w === 2 ? (big ? (b[p] << 8) | b[p + 1] : b[p] | (b[p + 1] << 8))
      : (big ? ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0 : (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0);
    if (p + w > b.length) throw bad(p, b.length, "truncated data");
    if (v > 0x10ffff) throw bad(p, p + 4, "code point not in range(0x110000)");
    s += w === 4 ? String.fromCodePoint(v) : String.fromCharCode(v);
  }
  return s;
}

// ---------------------------------------------------------------- formats.py
const isFloat = (v) => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Map) && "float" in v;
const typeName = (v) => v === null ? "NoneType" : typeof v === "boolean" ? "bool" : typeof v === "bigint" ? "int" : typeof v === "string" ? "str"
  : Array.isArray(v) ? "list" : v instanceof Map ? "dict" : isFloat(v) ? "float" : "object";
const num = (v) => typeof v === "boolean" ? (v ? 1n : 0n) : typeof v === "bigint" ? v : isFloat(v) ? v.float : undefined;
function le_(a, b) {                                                     // a <= b, as Python compares numbers
  const x = num(a), y = num(b);
  if (x === undefined || y === undefined) throw E("TypeError", `'<=' not supported between instances of '${typeName(a)}' and '${typeName(b)}'`);
  if (typeof x === "bigint" && typeof y === "bigint") return x <= y;
  if (typeof x === "number" && Number.isNaN(x) || typeof y === "number" && Number.isNaN(y)) return false;
  if (typeof x === "bigint" && typeof y === "number") return y === Infinity || (y !== -Infinity && x <= BigInt(Math.floor(y)));   // exact, as Python compares int and float
  if (typeof x === "number" && typeof y === "bigint") return x === -Infinity || (x !== Infinity && BigInt(Math.ceil(x)) <= y);
  return x <= y;
}
function unpack2(v) {                                                    // start, end = v
  let items;
  if (Array.isArray(v)) items = v;
  else if (typeof v === "string") items = [...v];
  else if (v instanceof Map) items = [...v.keys()];
  else throw E("TypeError", `cannot unpack non-iterable ${typeName(v)} object`);
  if (items.length > 2) throw E("ValueError", `too many values to unpack (expected 2, got ${items.length})`);
  if (items.length < 2) throw E("ValueError", `not enough values to unpack (expected 2, got ${items.length})`);
  return items;
}
export function verdictOf(rep) {
  if (rep.errors.length) return "error";
  const sev = new Set(rep.imports.map((i) => i.severity));
  return sev.has("dangerous") ? "malicious" : sev.has("unknown") ? "review" : "clean";
}
export function scanSafetensors(path, data) {
  const rep = { path, format: "safetensors", imports: [], errors: [] };
  const size = data.length;
  if (size < 8) { rep.errors.push("truncated header"); return rep; }
  const n = dv(data).getBigUint64(0, true);
  if (n > 100n * 1024n * 1024n || n > BigInt(size - 8)) { rep.errors.push(`header length ${n} exceeds file/limit`); return rep; }
  let header;
  try { header = jsonLoads(data.subarray(8, 8 + Number(n))); }
  catch (e) { if (e instanceof PyError && (e.type === "JSONDecodeError" || e.type === "UnicodeDecodeError")) { rep.errors.push(`invalid JSON header: ${e.message}`); return rep; } throw e; }
  const dataLen = BigInt(size - 8) - n;
  if (!(header instanceof Map)) throw E("AttributeError", `'${typeName(header)}' object has no attribute 'items'`);
  for (const [name, meta] of header) {
    if (name === "__metadata__") continue;
    if (!(meta instanceof Map)) throw E("AttributeError", `'${typeName(meta)}' object has no attribute 'get'`);
    const [start, end] = unpack2(meta.has("data_offsets") ? meta.get("data_offsets") : [0n, 0n]);
    if (!(le_(0n, start) && le_(start, end) && le_(end, dataLen))) rep.errors.push(`tensor ${pyRepr(name)} offsets out of bounds`);
  }
  return rep;
}
export function suffix(name) {                                          // Path(name).suffix, from posixpath.splitext
  const i = name.lastIndexOf(".");
  if (i <= 0) return "";
  for (let k = 0; k < i; k++) if (name[k] !== ".") return name.slice(i);
  return "";
}
// scan_file(path). Python reads the file from disk; here the bytes come from the page, and never leave it.
export function scanFile(path, data, trace = null) {
  if (suffix(path) === ".safetensors") return scanSafetensors(path, data);
  if (isZipfile(data)) {
    const rep = { path, format: "zip/pytorch", imports: [], errors: [] };
    for (const info of zipInfolist(data)) {
      if (!info.filename.endsWith(".pkl")) continue;
      try { const b = zipRead(data, info); if (trace) trace.push({ member: info.filename, bytes: b }); rep.imports.push(...scanPickleBytes(b, trace)); }
      catch (e) { if (e instanceof PyError && ["ValueError", "UnicodeDecodeError"].includes(e.type)) rep.errors.push(`${info.filename}: ${e.message}`); else throw e; }
    }
    return rep;
  }
  const rep = { path, format: "pickle", imports: [], errors: [] };
  try { rep.imports = scanPickleBytes(data, trace); }
  catch (e) { if (e instanceof PyError && e.type === "ValueError") rep.errors.push(e.message); else throw e; }
  return rep;
}

// ---------------------------------------------------------------- manifest.py
export async function sha256(b) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join(""); }
export async function verifyManifest(expected, files) {          // expected: {rel: digest}; files: {rel: bytes}
  const problems = [];
  for (const [rel, digest] of Object.entries(expected)) {
    if (!own(files, rel)) problems.push(`missing: ${rel}`);
    else if (await sha256(files[rel]) !== digest) problems.push(`modified: ${rel}`);
  }
  return problems;
}
