// The parts of Python 3.14 the receipts checks lean on, written out so the ports behave exactly like the
// originals: re's Unicode classes and case-insensitive letters, str methods, float formatting, json,
// the utf-8 codec, math.hypot and sum(). Tables come from unitab.js (recorded from Python), never from
// the browser's own Unicode version.
import { WORD, CLS, FOLD, NONPRINT, UPPER, LOWER } from "./unitab.js";

export class PyErr extends Error {   // an exception Python would raise; type is its class name
  constructor(type, message = "") { super(message); this.type = type; }
}

// ---------------------------------------------------------------- re -> RegExp (the "u" flag, code points)
const cls = (key) => {
  const v = CLS[key];
  if (v === undefined) throw new Error("no table for class " + key);
  return v[0] === "=" ? "[" + v.slice(1) + "]" : v[0] === "^" ? "[^" + v.slice(1) + "]" : "[" + WORD + v.slice(1) + "]";
};
const W = "[" + WORD + "]";
const B = `(?:(?<=${W})(?!${W})|(?<!${W})(?=${W}))`;   // Python's \b: a change between word and non-word
const SYNTAX = "^$\\.*+?()[]{}|/";
// Translates one of the receipts' Python patterns. Handles the constructs those patterns use.
export function pyre(src, { I = false, M = false, g = false, y = false } = {}) {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      const d = src[++i];
      if (d === "b") out += B;
      else if ("wds".includes(d)) out += cls("\\" + d + (I ? "|i" : ""));
      else if (d === "S") { const v = CLS["\\s"]; out += "[^" + v.slice(1) + "]"; }
      else out += SYNTAX.includes(d) ? "\\" + d : "\\u{" + d.codePointAt(0).toString(16) + "}";
    } else if (c === "[") {
      let j = i + 1;
      if (src[j] === "^") j++;
      if (src[j] === "]") j++;
      while (src[j] !== "]") j += src[j] === "\\" ? 2 : 1;
      out += cls(src.slice(i, j + 1) + (I ? "|i" : "")); i = j;
    } else if (c === ".") out += "[^\\n]";
    else if (c === "^") out += M ? "(?<![^\\n])" : "(?<![\\s\\S])";
    else if (c === "$") out += M ? "(?![^\\n])" : "(?=\\n?(?![\\s\\S]))";
    else if (I && /[A-Za-z]/.test(c) && !(src[i - 1] === "?" && src[i - 2] === "(")) out += "[" + FOLD[c] + "]";
    else out += c;
  }
  return new RegExp(out, "u" + (g ? "g" : "") + (y ? "y" : ""));
}
export const reSearch = (re, s) => { re.lastIndex = 0; return re.exec(s); };
export const reSub = (re, repl, s) => s.replace(re, () => repl);   // re must be built with g

// ---------------------------------------------------------------- str
const SP = cls("\\s");
const SPACE1 = new RegExp("^" + SP + "$", "u");
const STRIP = new RegExp("^" + SP + "+|" + SP + "+$", "gu");
const SPLITWS = new RegExp(SP + "+", "u");
export const isspace = (ch) => SPACE1.test(ch);
export const strip = (s) => s.replace(STRIP, "");
export const lstripChars = (s, chars) => { const a = Array.from(s); let i = 0; while (i < a.length && chars.includes(a[i])) i++; return a.slice(i).join(""); };
export const splitWs = (s) => s.split(SPLITWS).filter((x) => x !== "");
export const cps = (s) => Array.from(s);
export const len = (s) => { let n = 0; for (const _ of s) n++; return n; };
export const slice = (s, a, b) => Array.from(s).slice(a, b).join("");
export function cmp(a, b) {   // Python compares str by code point; JS by UTF-16 unit
  const x = Array.from(a), y = Array.from(b), n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) { const p = x[i].codePointAt(0), q = y[i].codePointAt(0); if (p !== q) return p < q ? -1 : 1; }
  return x.length - y.length < 0 ? -1 : x.length > y.length ? 1 : 0;
}
export const sorted = (arr) => [...arr].sort(cmp);
const casemap = ([runs, multi]) => {
  const m = new Map();
  for (const [s, n, st, d] of runs) for (let k = 0; k < n; k++) m.set(s + k * st, String.fromCodePoint(s + k * st + d));
  for (const k in multi) m.set(+k, multi[k]);
  return m;
};
const UP = casemap(UPPER), LO = casemap(LOWER);
const mapcase = (m, s) => { let o = ""; for (const ch of s) { const r = m.get(ch.codePointAt(0)); o += r === undefined ? ch : r; } return o; };
export const upper = (s) => mapcase(UP, s);
// shortcut: no final-sigma rule (U+03A3 always becomes U+03C3); every caller only compares the result with ASCII words, where that rule never matters. Upgrade if a lowered string is ever shown.
export const lower = (s) => mapcase(LO, s);
const LINEBREAK = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/;
export function splitlines(s) {
  const out = []; let rest = s;
  for (let m; (m = LINEBREAK.exec(rest)); rest = rest.slice(m.index + m[0].length)) out.push(rest.slice(0, m.index));
  if (rest !== "") out.push(rest);
  return out;
}
export const ljust = (s, w) => s + " ".repeat(Math.max(0, w - len(s)));
export const rjust = (s, w) => " ".repeat(Math.max(0, w - len(s))) + s;

// ---------------------------------------------------------------- numbers (ints are BigInt, floats are Number)
const dv = new DataView(new ArrayBuffer(8));
function parts(x) {   // |x| = m * 2**e exactly
  dv.setFloat64(0, x);
  const hi = dv.getUint32(0), lo = dv.getUint32(4), ex = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (ex) m |= 1n << 52n;
  return [m, (ex || 1) - 1075];
}
const neg = (x) => x < 0 || Object.is(x, -0);
const special = (x) => (Number.isNaN(x) ? "nan" : x > 0 ? "inf" : "-inf");
const P10 = (k) => 10n ** BigInt(k);
// round(|x| * 10**k) to an integer, ties to even, exactly
function scaled(x, k) {
  const [m, e] = parts(x);
  let num = m, den = 1n;
  if (k >= 0) num *= P10(k); else den *= P10(-k);
  if (e >= 0) num <<= BigInt(e); else den <<= BigInt(-e);
  const q = num / den, r = num - q * den;
  return 2n * r > den || (2n * r === den && q % 2n === 1n) ? q + 1n : q;
}
export function fixed(x, n) {   // "{:.nf}".format(x)
  if (!Number.isFinite(x)) return special(x);
  let d = scaled(x, n).toString().padStart(n + 1, "0");
  if (n) d = d.slice(0, -n) + "." + d.slice(-n);
  return (neg(x) ? "-" : "") + d;
}
export const round = (x, n) => (Number.isFinite(x) ? Number(fixed(x, n)) : x);   // round(x, n) for a float
function exp10(x) {   // the decimal exponent X with 10**X <= |x| < 10**(X+1)
  const [m, e] = parts(x);
  let X = Math.floor(Math.log10(Math.abs(x)));
  const ge = (k) => { let a = m, b = 1n; if (e >= 0) a <<= BigInt(e); else b <<= BigInt(-e); if (k >= 0) b *= P10(k); else a *= P10(-k); return a >= b; };
  while (!ge(X)) X--;
  while (ge(X + 1)) X++;
  return X;
}
export function gfmt(x, p = 6) {   // "{:g}".format(x)
  if (!Number.isFinite(x)) return special(x);
  const sign = neg(x) ? "-" : "";
  if (x === 0) return sign + "0";
  let X = exp10(x), q = scaled(x, p - 1 - X);
  if (q === P10(p)) { X++; q = P10(p - 1); }
  let d = q.toString();
  if (X >= -4 && X < p) {
    const n = p - 1 - X;
    d = n > 0 ? d.padStart(n + 1, "0") : d;
    if (n > 0) d = (d.slice(0, -n) + "." + d.slice(-n)).replace(/\.?0+$/, "");
    return sign + d;
  }
  let mant = d[0] + (d.length > 1 ? "." + d.slice(1) : "");
  mant = mant.includes(".") ? mant.replace(/\.?0+$/, "") : mant;
  return sign + mant + "e" + (X < 0 ? "-" : "+") + String(Math.abs(X)).padStart(2, "0");
}
export function floatRepr(x) {   // repr(float)
  if (!Number.isFinite(x)) return special(x);
  if (x === 0) return neg(x) ? "-0.0" : "0.0";
  const [mant, ex] = Math.abs(x).toExponential().split("e");
  const digits = mant.replace(".", ""), dp = +ex + 1, sign = x < 0 ? "-" : "";
  if (dp > 16 || dp < -3) {
    return sign + digits[0] + (digits.length > 1 ? "." + digits.slice(1) : "") + "e" + (dp - 1 < 0 ? "-" : "+") + String(Math.abs(dp - 1)).padStart(2, "0");
  }
  if (dp <= 0) return sign + "0." + "0".repeat(-dp) + digits;
  if (dp >= digits.length) return sign + digits + "0".repeat(dp - digits.length) + ".0";
  return sign + digits.slice(0, dp) + "." + digits.slice(dp);
}
// float(v) for a value json.loads made
export function toFloat(v) {
  if (typeof v === "number") return v;
  if (typeof v === "bigint") { const f = Number(v); if (!Number.isFinite(f)) throw new PyErr("OverflowError", "int too large to convert to float"); return f; }
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") return floatFromStr(v);
  throw new PyErr("TypeError", "float() argument must be a string or a real number, not '" + typeName(v) + "'");
}
const DEC = new RegExp("^" + cls("\\d") + "$", "u");
function digitOf(ch) {   // Unicode decimal digits come in runs of ten from zero
  let c = ch.codePointAt(0), s = c;
  while (s > 0 && DEC.test(String.fromCodePoint(s - 1))) s--;
  return String((c - s) % 10);
}
const FLOATRE = /^[+-]?(?:(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|inf|infinity|nan)$/i;
export function floatFromStr(s) {
  let t = "";
  for (const ch of s) t += isspace(ch) ? " " : DEC.test(ch) ? digitOf(ch) : ch.codePointAt(0) < 128 ? ch : "?";
  t = t.replace(/^[ \t\n\r\v\f]+/, "");
  if (t.length > 1) t = t.replace(/(?<=.)[ \t\n\r\v\f]+$/, "");
  const bad = () => new PyErr("ValueError", "could not convert string to float: " + strRepr(s));
  if (t.includes("_")) {
    let prev = "", o = "";
    for (const c of t) {
      if (c === "_") { if (!(prev >= "0" && prev <= "9")) throw bad(); }
      else { o += c; if (prev === "_" && !(c >= "0" && c <= "9")) throw bad(); }
      prev = c;
    }
    if (prev === "_") throw bad();
    t = o;
  }
  if (!FLOATRE.test(t)) throw bad();
  const l = t.toLowerCase().replace(/^[+-]/, "");
  if (l === "nan") return NaN;
  if (l === "inf" || l === "infinity") return t[0] === "-" ? -Infinity : Infinity;
  return Number(t);
}
// math.hypot(a, b), as CPython 3.14's vector_norm computes it
const split27 = (a) => { const c = 134217729 * a, hi = c - (c - a); return [hi, a - hi]; };
const twoProd = (a, b) => { const p = a * b, [ah, al] = split27(a), [bh, bl] = split27(b); return [p, ((ah * bh - p) + ah * bl + al * bh) + al * bl]; };
const fastSum = (a, b) => { const hi = a + b; return [hi, (a - hi) + b]; };
const DBL_MIN = 2.2250738585072014e-308;
export function hypot(a, b) {
  const v = [Math.abs(a), Math.abs(b)];
  let max = 0, nan = false;
  for (const x of v) { nan ||= Number.isNaN(x); if (x > max) max = x; }
  return norm(v, max, nan);
}
function norm(vec, max, nan) {
  if (max === Infinity) return max;
  if (nan) return NaN;
  if (max === 0 || vec.length <= 1) return max;
  const [, e] = parts(max), m = parts(max)[0];
  const maxE = e + m.toString(2).length;   // frexp exponent
  if (maxE < -1023) return DBL_MIN * norm(vec.map((x) => x / DBL_MIN), max / DBL_MIN, nan);
  const scale = 2 ** -maxE;
  let csum = 1, frac1 = 0, frac2 = 0;
  for (let x of vec) {
    x *= scale;
    const pr = twoProd(x, x), sm = fastSum(csum, pr[0]);
    csum = sm[0]; frac1 += pr[1]; frac2 += sm[1];
  }
  let h = Math.sqrt(csum - 1 + (frac1 + frac2));
  const pr = twoProd(-h, h), sm = fastSum(csum, pr[0]);
  csum = sm[0]; frac1 += pr[1]; frac2 += sm[1];
  const x = csum - 1 + (frac1 + frac2);
  h += x / (2 * h);
  return h / scale;
}
// math.log10(x), correctly rounded (double-double arithmetic). CPython calls the C library's log10; the
// browser's Math.log10 is further off (it disagreed with this Mac's Python on 7% of 200,000 inputs).
// shortcut: correctly rounded is not bit-for-bit macOS libm, which is itself off in the last bit for about
// 1 in 4,500 inputs (44 of 200,000 here); a printed result can differ only when such a value sits exactly on a
// rounding or threshold edge. Upgrade if the target platform's libm algorithm is ever ported.
// (For 10 ** y the browser's ** agreed with this Mac's Python on all 200,000 inputs, so it is used as is.)
const ddAdd = (ah, al, bh, bl) => { const s = ah + bh, v = s - ah, e = (ah - (s - v)) + (bh - v) + al + bl, h = s + e; return [h, e - (h - s)]; };
const ddMul = (ah, al, bh, bl) => { const [p, e] = twoProd(ah, bh), t = e + (ah * bl + al * bh), h = p + t; return [h, t - (h - p)]; };
function ddDiv(ah, al, bh, bl) {
  const q1 = ah / bh;
  let [mh, ml] = ddMul(q1, 0, bh, bl), [rh, rl] = ddAdd(ah, al, -mh, -ml);
  const q2 = rh / bh;
  [mh, ml] = ddMul(q2, 0, bh, bl); [rh, rl] = ddAdd(rh, rl, -mh, -ml);
  const [qh, ql] = fastSum(q1, q2);
  return ddAdd(qh, ql, rh / bh, 0);
}
const scale2 = (x, n) => x * 2 ** (n >> 1) * 2 ** (n - (n >> 1));   // x * 2**n, exact while the result is normal
const LN2 = [0.6931471805599453, 2.3190468138462996e-17], LN10 = [2.302585092994046, -2.1707562233822494e-16];
function ddLn(x) {   // x > 0, finite
  const [m0, e0] = parts(x);
  let k = e0 + m0.toString(2).length, f = scale2(x, -k);   // x = f * 2**k, f in [0.5, 1)
  if (f < Math.SQRT1_2) { f *= 2; k -= 1; }
  const [sh, sl] = ddDiv(f - 1, 0, ...ddAdd(f, 0, 1, 0));   // ln(f) = 2 atanh(s), s = (f - 1) / (f + 1)
  const [s2h, s2l] = ddMul(sh, sl, sh, sl);
  let th = 0, tl = 0, ph = sh, pl = sl;
  for (let n = 1; n < 99; n += 2) {
    const [qh, ql] = ddDiv(ph, pl, n, 0);
    [th, tl] = ddAdd(th, tl, qh, ql);
    if (Math.abs(qh) <= 1e-34 * Math.abs(th)) break;
    [ph, pl] = ddMul(ph, pl, s2h, s2l);
  }
  const [kh, kl] = ddMul(LN2[0], LN2[1], k, 0);
  return ddAdd(kh, kl, 2 * th, 2 * tl);
}
export function log10(x) {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return x;
  const [h, l] = ddLn(x), [qh, ql] = ddDiv(h, l, LN10[0], LN10[1]);
  return qh + ql;
}
// sum() of floats, with the compensated (Neumaier) summation CPython uses since 3.12. Empty gives int 0.
export function fsum(arr) {
  if (!arr.length) return 0n;
  let f = 0 + arr[0], c = 0;
  if (Object.is(f, -0)) f = 0;
  for (let i = 1; i < arr.length; i++) {
    const x = arr[i], t = f + x;
    if (Math.abs(f) >= Math.abs(x)) c += (f - t) + x; else c += (x - t) + f;
    f = t;
  }
  if (c && Number.isFinite(c)) f += c;
  return f;
}
export const pymax = (arr) => { let m = arr[0]; for (let i = 1; i < arr.length; i++) if (arr[i] > m) m = arr[i]; return m; };
export const pymin = (arr) => { let m = arr[0]; for (let i = 1; i < arr.length; i++) if (arr[i] < m) m = arr[i]; return m; };

// ---------------------------------------------------------------- values: None null, bool, int BigInt, float Number, str, list Array, dict Map
export const typeName = (v) => (v === null ? "NoneType" : typeof v === "boolean" ? "bool" : typeof v === "bigint" ? "int" : typeof v === "number" ? "float" : typeof v === "string" ? "str" : Array.isArray(v) ? "list" : v instanceof Map ? "dict" : "object");
const NP = new RegExp("[" + NONPRINT + "]", "u");
export function strRepr(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let o = q;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === q || ch === "\\") o += "\\" + ch;
    else if (ch === "\t") o += "\\t"; else if (ch === "\n") o += "\\n"; else if (ch === "\r") o += "\\r";
    else if (c < 0x20 || c === 0x7f) o += "\\x" + c.toString(16).padStart(2, "0");
    else if (c < 0x7f) o += ch;
    else if (NP.test(ch)) o += c < 0x100 ? "\\x" + c.toString(16).padStart(2, "0") : c < 0x10000 ? "\\u" + c.toString(16).padStart(4, "0") : "\\U" + c.toString(16).padStart(8, "0");
    else o += ch;
  }
  return o + q;
}
export function repr(v) {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "number") return floatRepr(v);
  if (typeof v === "string") return strRepr(v);
  if (Array.isArray(v)) return "[" + v.map(repr).join(", ") + "]";
  if (v instanceof Map) return "{" + [...v].map(([k, x]) => repr(k) + ": " + repr(x)).join(", ") + "}";
  throw new Error("no repr for " + v);
}
export const str = (v) => (typeof v === "string" ? v : repr(v));
export const truthy = (v) => !(v === null || v === false || v === 0n || v === 0 || v === "" || (Array.isArray(v) && !v.length) || (v instanceof Map && !v.size));
export function eq(a, b) {   // Python ==
  const num = (v) => typeof v === "number" || typeof v === "bigint" || typeof v === "boolean";
  if (num(a) && num(b)) {
    const n = (v) => (typeof v === "boolean" ? (v ? 1n : 0n) : v);
    const x = n(a), y = n(b);
    if (typeof x === "bigint" && typeof y === "bigint") return x === y;
    if (typeof x === "number" && typeof y === "number") return x === y;
    const f = typeof x === "number" ? x : y, i = typeof x === "bigint" ? x : y;
    return Number.isInteger(f) && BigInt(f) === i;
  }
  if (typeof a === "string" || typeof b === "string") return a === b;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eq(x, b[i]));
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, x]) => b.has(k) && eq(x, b.get(k)));
  return false;
}
export const isDict = (v) => v instanceof Map;
export const get = (d, k, dflt = null) => (d.has(k) ? d.get(k) : dflt);
// iterating a value the way a Python for loop does
export function iter(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") return Array.from(v);
  if (v instanceof Map) return [...v.keys()];
  throw new PyErr("TypeError", "'" + typeName(v) + "' object is not iterable");
}
export function pylen(v) {
  if (typeof v === "string") return len(v);
  if (Array.isArray(v)) return v.length;
  if (v instanceof Map) return v.size;
  throw new PyErr("TypeError", "object of type '" + typeName(v) + "' has no len()");
}

// ---------------------------------------------------------------- utf-8 (CPython's decoder, strict or replace) and newlines
export function decode(bytes, errors = "strict") {
  let o = "", i = 0;
  const n = bytes.length, cont = (b) => b >= 0x80 && b <= 0xbf;
  while (i < n) {
    const b = bytes[i];
    if (b < 0x80) { o += String.fromCharCode(b); i++; continue; }
    let need, lo = 0x80, hi = 0xbf;
    if (b >= 0xc2 && b <= 0xdf) need = 1;
    else if (b >= 0xe0 && b <= 0xef) { need = 2; if (b === 0xe0) lo = 0xa0; if (b === 0xed) hi = 0x9f; }
    else if (b >= 0xf0 && b <= 0xf4) { need = 3; if (b === 0xf0) lo = 0x90; if (b === 0xf4) hi = 0x8f; }
    let bad = 0, why = "";
    if (!need) { bad = 1; why = "invalid start byte"; }
    else {
      let k = 1;
      for (; k <= need && i + k < n; k++) {
        const c = bytes[i + k];
        if (k === 1 ? c < lo || c > hi : !cont(c)) break;
      }
      if (k <= need) {
        if (i + k >= n) { bad = n - i; why = "unexpected end of data"; }
        else { bad = k; why = "invalid continuation byte"; }
      }
    }
    if (bad) {
      if (errors === "strict") {
        const msg = bad === 1 ? "'utf-8' codec can't decode byte 0x" + bytes[i].toString(16).padStart(2, "0") + " in position " + i + ": " + why
          : "'utf-8' codec can't decode bytes in position " + i + "-" + (i + bad - 1) + ": " + why;
        throw new PyErr("UnicodeDecodeError", msg);
      }
      o += "\ufffd"; i += bad; continue;
    }
    let cp = b & (need === 1 ? 0x1f : need === 2 ? 0x0f : 0x07);
    for (let k = 1; k <= need; k++) cp = (cp << 6) | (bytes[i + k] & 0x3f);
    o += String.fromCodePoint(cp); i += need + 1;
  }
  return o;
}
export const universal = (s) => s.replace(/\r\n?/g, "\n");   // text-mode reading turns \r\n and \r into \n
export const readText = (bytes, errors = "strict") => universal(typeof bytes === "string" ? bytes : decode(bytes, errors));
export function encode(s) {
  if (!s.isWellFormed()) {
    const a = Array.from(s), at = a.findIndex((c) => c.length === 1 && c.charCodeAt(0) >= 0xd800 && c.charCodeAt(0) <= 0xdfff);
    throw new PyErr("UnicodeEncodeError", "'utf-8' codec can't encode character '\\u" + a[at].charCodeAt(0).toString(16) + "' in position " + at + ": surrogates not allowed");
  }
  return new TextEncoder().encode(s);
}
// stdout and stderr of one run. print() fails, as Python's would, on a string utf-8 cannot hold.
export function stdio() {
  const io = { out: "", err: "" };
  io.print = (s = "", end = "\n") => { encode(s); io.out += s + end; };
  io.eprint = (s = "") => { io.err += s + "\n"; };
  return io;
}
// run main(); an uncaught exception ends it as Python would: exit code 1, the stdout so far, and the error type
export function run(main, ...args) {
  const io = stdio();
  try { const code = main(io, ...args); return { out: io.out, err: io.err, code }; }
  catch (e) { if (!(e instanceof PyErr)) throw e; return { out: io.out, err: io.err, code: 1, crash: e.type, crashMsg: e.message }; }
}

// ---------------------------------------------------------------- json (CPython 3.14's scanner, messages included)
const WS = (c) => c === " " || c === "\t" || c === "\n" || c === "\r";
function jde(msg, s, pos) {   // pos is a UTF-16 index; Python counts code points
  const before = s.slice(0, pos), p = len(before), nl = before.lastIndexOf("\n");
  const col = nl < 0 ? p + 1 : p - len(before.slice(0, nl));
  return new PyErr("JSONDecodeError", `${msg}: line ${before.split("\n").length} column ${col} (char ${p})`);
}
class Stop { constructor(i) { this.i = i; } }
export function loads(s) {
  if (s.startsWith("\ufeff")) throw jde("Unexpected UTF-8 BOM (decode using utf-8-sig)", s, 0);
  const n = s.length, isd = (c) => c >= "0" && c <= "9";
  let depth = 0;
  function value(i) {
    if (i >= n) throw new Stop(i);
    const c = s[i];
    if (c === '"') return string(i + 1);
    if (c === "{" || c === "[") {
      // shortcut: CPython stops at its C stack limit with RecursionError; here the limit is a fixed 2000 levels. Upgrade if deep nesting must match.
      if (++depth > 2000) throw new PyErr("RecursionError", "maximum recursion depth exceeded while decoding a JSON document");
      const r = c === "{" ? object(i + 1) : array(i + 1); depth--; return r;
    }
    if (c === "n" && i + 3 < n && s.slice(i + 1, i + 4) === "ull") return [null, i + 4];
    if (c === "t" && i + 3 < n && s.slice(i + 1, i + 4) === "rue") return [true, i + 4];
    if (c === "f" && i + 4 < n && s.slice(i + 1, i + 5) === "alse") return [false, i + 5];
    if (c === "N" && i + 2 < n && s.slice(i + 1, i + 3) === "aN") return [NaN, i + 3];
    if (c === "I" && i + 7 < n && s.slice(i + 1, i + 8) === "nfinity") return [Infinity, i + 8];
    if (c === "-" && i + 8 < n && s.slice(i + 1, i + 9) === "Infinity") return [-Infinity, i + 9];
    return number(i);
  }
  function number(start) {
    let i = start, flt = false;
    const end = n - 1;
    if (s[i] === "-") { i++; if (i > end) throw new Stop(start); }
    if (s[i] >= "1" && s[i] <= "9") { i++; while (i <= end && isd(s[i])) i++; }
    else if (s[i] === "0") i++;
    else throw new Stop(start);
    if (i < end && s[i] === "." && isd(s[i + 1])) { flt = true; i += 2; while (i <= end && isd(s[i])) i++; }
    if (i < end && (s[i] === "e" || s[i] === "E")) {
      const es = i; i++;
      if (i < end && (s[i] === "-" || s[i] === "+")) i++;
      while (i <= end && isd(s[i])) i++;
      if (isd(s[i - 1])) flt = true; else i = es;
    }
    const t = s.slice(start, i);
    if (flt) return [Number(t), i];
    const digits = t.replace("-", "").length;
    if (digits > 4300) throw new PyErr("ValueError", `Exceeds the limit (4300 digits) for integer string conversion: value has ${digits} digits; use sys.set_int_max_str_digits() to increase the limit`);
    return [BigInt(t), i];
  }
  function string(end) {
    const begin = end - 1;
    let o = "";
    for (;;) {
      let next = end, c = "";
      for (; next < n; next++) {
        c = s[next];
        if (c === '"' || c === "\\") break;
        if (c.charCodeAt(0) <= 0x1f) throw jde("Invalid control character at", s, next);
      }
      if (!(c === '"' || c === "\\")) throw jde("Unterminated string starting at", s, begin);
      o += s.slice(end, next);
      next++;
      if (c === '"') return [o, next];
      if (next === n) throw jde("Unterminated string starting at", s, begin);
      c = s[next];
      if (c !== "u") {
        end = next + 1;
        const m = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" }[c];
        if (m === undefined) throw jde("Invalid \\escape", s, end - 2);
        o += m;
      } else {
        next++; end = next + 4;
        if (end >= n) throw jde("Invalid \\uXXXX escape", s, next - 1);
        const hex4 = (at) => { const h = s.slice(at, at + 4); if (!/^[0-9a-fA-F]{4}$/.test(h)) return -1; return parseInt(h, 16); };
        let u = hex4(next);
        if (u < 0) throw jde("Invalid \\uXXXX escape", s, end - 5);
        next = end;
        if (u >= 0xd800 && u <= 0xdbff && end + 6 < n && s[next] === "\\" && s[next + 1] === "u") {
          end += 6;
          const u2 = hex4(next + 2);
          if (u2 < 0) throw jde("Invalid \\uXXXX escape", s, end - 5);
          if (u2 >= 0xdc00 && u2 <= 0xdfff) u = 0x10000 + ((u - 0xd800) << 10) + (u2 - 0xdc00);
          else end -= 6;
        }
        o += u > 0xffff ? String.fromCodePoint(u) : String.fromCharCode(u);
      }
    }
  }
  function object(i) {
    const d = new Map(), end = n - 1;
    while (i <= end && WS(s[i])) i++;
    if (i > end || s[i] !== "}") {
      for (;;) {
        if (i > end || s[i] !== '"') throw jde("Expecting property name enclosed in double quotes", s, i);
        const [k, ni] = string(i + 1); i = ni;
        while (i <= end && WS(s[i])) i++;
        if (i > end || s[i] !== ":") throw jde("Expecting ':' delimiter", s, i);
        i++;
        while (i <= end && WS(s[i])) i++;
        const [v, vi] = value(i); d.set(k, v); i = vi;
        while (i <= end && WS(s[i])) i++;
        if (i <= end && s[i] === "}") break;
        if (i > end || s[i] !== ",") throw jde("Expecting ',' delimiter", s, i);
        const comma = i; i++;
        while (i <= end && WS(s[i])) i++;
        if (i <= end && s[i] === "}") throw jde("Illegal trailing comma before end of object", s, comma);
      }
    }
    return [d, i + 1];
  }
  function array(i) {
    const a = [], end = n - 1;
    while (i <= end && WS(s[i])) i++;
    if (i > end || s[i] !== "]") {
      for (;;) {
        const [v, vi] = value(i); a.push(v); i = vi;
        while (i <= end && WS(s[i])) i++;
        if (i <= end && s[i] === "]") break;
        if (i > end || s[i] !== ",") throw jde("Expecting ',' delimiter", s, i);
        const comma = i; i++;
        while (i <= end && WS(s[i])) i++;
        if (i <= end && s[i] === "]") throw jde("Illegal trailing comma before end of array", s, comma);
      }
    }
    return [a, i + 1];
  }
  let i = 0;
  while (i < n && WS(s[i])) i++;
  let v;
  try { [v, i] = value(i); } catch (e) { if (e instanceof Stop) throw jde("Expecting value", s, e.i); throw e; }
  while (i < n && WS(s[i])) i++;
  if (i !== n) throw jde("Extra data", s, i);
  return v;
}
function jstr(s, ascii) {
  let o = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const e = { '"': '\\"', "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f" }[ch];
    if (e) o += e;
    else if (c < 0x20 || (ascii && c > 0x7e)) {
      if (c > 0xffff) { const v = c - 0x10000; o += "\\u" + (0xd800 | (v >> 10)).toString(16) + "\\u" + (0xdc00 | (v & 0x3ff)).toString(16); }
      else o += "\\u" + c.toString(16).padStart(4, "0");
    } else o += ch;
  }
  return o + '"';
}
// json.dumps(v, indent=..., ensure_ascii=..., separators=...)
export function dumps(v, { indent = null, ascii = true, seps = null } = {}) {
  const [item, kv] = seps || (indent === null ? [", ", ": "] : [",", ": "]);
  const go = (x, lvl) => {
    if (x === null) return "null";
    if (x === true) return "true";
    if (x === false) return "false";
    if (typeof x === "bigint") return x.toString();
    if (typeof x === "number") return Number.isNaN(x) ? "NaN" : x === Infinity ? "Infinity" : x === -Infinity ? "-Infinity" : floatRepr(x);
    if (typeof x === "string") return jstr(x, ascii);
    const arr = Array.isArray(x), ents = arr ? x : [...x];
    if (!ents.length) return arr ? "[]" : "{}";
    const nl = indent === null ? "" : "\n" + " ".repeat(indent * (lvl + 1)), close = indent === null ? "" : "\n" + " ".repeat(indent * lvl);
    const body = ents.map((e) => (arr ? go(e, lvl + 1) : jstr(e[0], ascii) + kv + go(e[1], lvl + 1)));
    return (arr ? "[" : "{") + nl + body.join(item + nl) + close + (arr ? "]" : "}");
  };
  return go(v, 0);
}
// a plain object as an insertion-ordered dict, for building output
export const dict = (o) => new Map(Object.entries(o));

// ---------------------------------------------------------------- hashlib.sha256().hexdigest()
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256(bytes) {
  const l = bytes.length, padded = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  padded.set(bytes); padded[l] = 0x80;
  const bits = new DataView(padded.buffer);
  bits.setUint32(padded.length - 8, Math.floor(l / 0x20000000)); bits.setUint32(padded.length - 4, (l << 3) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < padded.length; o += 64) {
    for (let t = 0; t < 16; t++) w[t] = bits.getUint32(o + t * 4);
    for (let t = 16; t < 64; t++) w[t] = (r(w[t - 15], 7) ^ r(w[t - 15], 18) ^ (w[t - 15] >>> 3)) + w[t - 16] + (r(w[t - 2], 17) ^ r(w[t - 2], 19) ^ (w[t - 2] >>> 10)) + w[t - 7];
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, "0")).join("");
}
