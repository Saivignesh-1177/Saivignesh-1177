// ported line for line from github.com/Saivignesh-1177/detection-engineering-lab (commit b491845, MIT)
// detlab/engine.py is the engine, detlab/__main__.py the CLI (hunt and coverage). Below them sits the small part of
// Python the engine leans on, written to behave as CPython 3.14 does: json.loads (ints stay ints, floats stay floats,
// key order kept), str() and repr(), str.lower/strip/isspace, re's \s \w \b, datetime.fromisoformat and .timestamp().
// Values use one JS shape per Python type: dict = Map, list = Array, str = string, int = BigInt, float = number,
// bool = boolean, None = null. Python exceptions are thrown as PyError(type, message).
// Unicode tables (\w, \s, isprintable) are copied from CPython 3.14 (Unicode 16.0), not taken from the browser.

export class PyError extends Error {
  constructor(type, message) { super(message); this.type = type; }
}

// ---------------------------------------------------------------- Unicode tables from CPython 3.14
// ranges as hex 'gap.length-1' pairs: \w for str patterns, and the code points str.isprintable() rejects
const WORD_T = "30.9,7.19,4.0,1.19,2f.0,7.1,1.0,3.1,1.2,1.16,1.1e,1.1c9,4.b,e.4,7.0,1.0,81.4,1.1,2.3,1.0,6.0,1.2,1.0,1.13,1.52,1.8a,8.a5,1.25,2.0,6.28,47.1a,4.3,2d.2a,15.9,4.1,1.62,1.0,f.1,7.e,2.0,10.0,1.1d,1d.58,b.0,e.2a,9.1,4.0,5.15,4.0,9.0,3.0,17.18,7.a,5.17,1.5,11.29,3a.35,3.0,12.0,7.9,4.9,1.f,4.7,2.1,2.15,1.6,1.0,3.3,3.0,10.0,d.1,1.2,4.b,2.5,2.0,8.5,4.1,2.15,1.6,1.1,1.1,1.1,1f.3,1.0,7.9,2.2,10.8,1.2,1.15,1.6,1.1,1.4,3.0,12.0,f.1,4.9,9.0,b.7,2.1,2.15,1.6,1.1,1.4,3.0,1e.1,1.2,4.9,1.6,b.0,1.5,3.2,1.3,3.1,1.0,1.1,3.1,3.2,3.b,16.0,15.c,12.7,1.2,1.16,1.f,3.0,1a.2,2.0,2.1,4.9,8.6,1.0,4.7,1.2,1.16,1.9,1.4,3.0,1f.1,1.1,4.9,1.1,11.8,1.2,1.28,2.0,10.0,5.2,1.9,4.12,1.5,5.11,3.17,1.8,1.0,2.6,1f.9,11.2f,1.1,c.6,9.9,27.1,1.0,1.4,1.17,1.0,1.9,1.1,9.0,2.4,1.0,9.9,2.3,20.0,1f.13,c.7,1.23,1b.4,73.2a,14.a,6.5,4.3,3.0,3.1,7.2,4.c,c.0,1.9,6.25,1.0,5.0,2.2a,1.14c,1.3,2.6,1.0,1.3,2.28,1.3,2.20,1.3,2.6,1.0,1.3,2.e,1.38,1.3,2.42,e.13,3.f,10.55,2.5,3.26b,2.10,1.19,5.4a,3.a,7.11,d.12,e.11,e.c,1.2,f.33,23.0,4.0,3.9,6.9,16.9,6.58,7.4,2.21,1.0,5.45,a.1e,27.27,2.4,b.2b,4.19,6.a,25.16,9.34,2b.9,6.9,d.0,5d.2e,11.7,3.9,29.1d,d.37,1a.23,1c.9,3.30,2.a,5.2a,2.2,29.3,1.5,1.1,3.0,5.bf,40.115,2.5,2.25,2.5,2.7,1.0,1.0,1.0,1.1e,2.34,1.6,1.0,3.2,1.6,3.3,2.5,4.c,5.2,1.6,73.1,2.5,5.a,6.c,65.0,4.0,2.9,1.0,3.4,6.0,1.0,1.0,1.3,1.a,2.3,5.4,4.0,1.39,2d6.3b,4e.15,276.1d,46c.e4,6.3,3.1,9.0,2.25,1.0,5.0,2.37,7.0,10.16,9.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,50.0,1d5.2,19.8,7.4,2.4,4.55,6.2,1.59,1.3,5.2a,1.5d,3.3,a.1f,30.f,20.9,1e.7,1.e,20.9,27.e,140.19bf,40.568c,43.2d,2.10c,3.1b,14.2e,10.1e,2.4f,27.8,2.66,2.42,2.1,1.0,1.7,15.f,1.2,1.3,1.16,d.5,a.33,e.31,1c.9,18.5,3.0,1.1,1.25,a.16,19.1c,7.2e,1c.a,6.4,1.18,1.28,17.2,1.7,4.9,6.16,3.0,3.31,1.0,3.1,2.4,2.0,1.0,18.2,2.a,7.2,c.5,2.5,2.5,9.6,1.6,1.2a,1.d,6.72,d.9,6.2ba3,c.16,4.30,2104.16d,2.69,26.6,c.4,5.0,1.9,1.c,1.4,1.0,1.1,1.1,1.6b,21.16a,12.3f,2.35,28.b,74.4,1.86,13.9,7.19,6.19,b.58,3.5,2.5,2.5,2.2,23.b,1.19,1.12,1.1,1.e,2.d,22.7a,c.2c,c.38,11.1,f4.1c,3.30,10.1a,4.23,9.1d,5.25,a.1d,2.23,4.7,1.4,2a.9d,2.9,6.23,4.23,4.27,8.33,c.a,1.e,1.6,1.1,1.a,1.e,1.6,1.1,3.33,c.136,9.15,a.7,18.5,1.29,1.8,45.5,2.0,1.2b,1.1,3.0,2.16,2.1e,2.25,8.8,30.12,1.1,5.20,4.19,46.37,4.13,2.2e,f.3,1.2,1.1c,a.8,17.1e,1.1f,20.7,1.1b,6.4,10.35,a.15,2.1a,5.19,17.6,50.48,37.32,d.32,7.29,c.9,6.25,9.16,da.1e,1.29,6.1,10.2,3b.27,8.15,b.3,1b.11,2e.1b,14.16,c.34,1a.1d,1.1,2.0,d.2c,20.18,7.9,9.23,f.9,4.0,2.0,8.22,3.0,c.2f,e.3,b.a,1.0,4.13,b.11,1.18,13.1,3f.6,1.0,1.3,1.e,1.9,7.2e,11.9,b.7,2.1,2.15,1.6,1.1,1.4,3.0,12.0,c.4,1e.9,1.0,2.0,1.25,1.0,19.0,1.0,2c.34,12.3,5.9,5.2,1e.2f,14.1,1.0,8.9,a6.2e,29.3,24.2f,14.0,b.9,26.2a,d.0,7.9,6.13,1c.1a,15.b,4.6,b9.2b,74.52,c.7,2.0,2.7,1.1,1.17,f.0,1.0,e.9,46.7,2.26,10.0,1.0,1c.0,a.27,7.0,15.0,b.2d,13.0,12.48,c7.20,f.9,6.8,1.24,11.0,f.1c,5.1d,70.6,1.1,1.25,15.0,9.9,6.5,1.1,1.1f,e.0,7.9,136.12,f.0,1.c,1.21,1c.9,56.0,f.14,2b.399,66.6e,11.c3,a4c.60,f.42f,11.5,19.f9a,5.246,1ab9.1d,12.9,6c6.238,7.1e,1.9,6.4e,1.9,6.1d,12.2f,10.3,c.9,1.6,1.14,5.12,1b0.2c,3.9,c6.56,69.4a,5.0,42.c,40.1,1.0,1c.17f7,8.4d5,29.9,22e7.3,1.6,1.1,1.122,f.0,1d.2,2.0,e.3,8.18b,904.6a,5.c,3.8,7.9,1056.9,5c6.13,c.13,6c.18,87.54,1.46,1.1,2.0,2.1,2.3,1.b,1.0,1.6,1.40,1.3,2.7,1.6,1.1b,1.3,1.4,1.0,3.6,1.153,2.18,1.18,1.1e,1.18,1.1e,1.18,1.1e,1.18,1.1e,1.18,1.7,2.31,700.1e,6.5,105.3d,92.2c,a.6,2.9,4.0,141.1d,12.2b,4.9,1d6.1b,4.9,d6.1d,2.a,1e5.6,1.3,1.1,1.e,1.c4,2.8,30.43,7.0,4.9,317.3a,1.2,1.3,4c.2c,1.e,c2.3,1.1a,1.1,1.0,2.0,1.9,1.3,1.0,1.0,6.0,4.0,1.0,1.0,1.2,1.1,1.0,2.0,1.0,1.0,1.0,1.0,1.1,1.0,2.3,1.6,1.3,1.3,1.0,1.9,1.10,5.2,1.4,1.10,244.c,ae3.9,406.a6df,20.1039,6.dd,2.1681,e.1d30,f.26d,9a2.21d,5e2.134a,5.105f";
const NONPRINT_T = "0.1f,5f.21,c.0,2ca.1,6.3,7.0,1.0,14.0,18d.0,26.1,32.1,3.0,37.7,1b.3,6.10,16.0,c0.0,30.1,3b.1,65.d,3b.1,31.1,f.0,1c.1,1.0,b.4,1f.7,4b.0,a1.0,8.1,2.1,16.0,7.0,1.2,4.1,9.1,2.1,4.7,1.3,2.0,5.1,19.1,3.0,6.3,2.1,16.0,7.0,2.0,2.0,2.1,1.0,5.3,2.1,3.2,1.6,4.0,1.6,11.9,3.0,9.0,3.0,16.0,7.0,2.0,5.1,a.0,3.0,3.1,1.e,4.1,c.6,7.0,3.0,8.1,2.1,16.0,7.0,2.0,5.1,9.1,2.1,3.6,3.3,2.0,5.1,12.9,2.0,6.2,3.0,4.2,2.0,1.0,2.2,2.2,3.2,c.3,5.2,3.0,4.1,1.5,1.d,15.4,d.0,3.0,17.0,10.1,9.0,3.0,4.6,2.0,3.1,1.1,4.1,a.6,16.0,3.0,17.0,a.0,5.1,9.0,3.0,4.6,2.5,2.0,4.1,a.0,3.b,d.0,3.0,33.0,3.0,6.3,10.1,1a.0,3.0,12.2,18.0,9.0,1.1,7.2,1.3,6.0,1.0,8.5,a.1,3.b,3a.3,1d.24,2.0,1.0,5.0,18.0,1.0,17.1,5.0,1.0,7.0,a.1,4.1f,48.0,24.3,27.0,24.0,f.0,d.24,c6.0,1.4,1.1,179.0,4.1,7.0,1.0,4.1,29.0,4.1,21.0,4.1,7.0,1.0,4.1,f.0,39.0,4.1,43.1,20.2,1a.5,56.1,6.1,280.0,1c.2,59.6,16.8,18.8,14.b,d.0,3.0,2.b,5e.1,a.5,a.5,e.0,b.5,59.6,2b.4,46.9,1f.0,c.3,c.3,1.2,2a.1,5.a,2c.3,1a.5,b.2,3e.1,41.0,1d.1,b.5,a.5,e.1,1f.30,4d.0,a6.7,3c.2,f.2,3e.4,2b.1,b.7,2b.4,216.1,6.1,26.1,6.1,8.0,1.0,1.0,1.0,1f.1,35.0,f.0,e.1,6.0,13.1,3.0,9.10,18.7,2f.10,2.1,1b.0,d.2,21.e,21.e,8c.3,29a.15,b.14,714.1,20.0,15d.4,2d.0,1.4,1.1,38.6,2.d,18.8,7.0,7.0,7.0,7.0,7.0,7.0,7.0,7.0,7e.21,1a.0,59.b,d6.19,10.0,3f.0,56.1,67.4,2b.0,5e.0,56.8,30.0,726d.2,37.8,15c.13,b8.7,ce.1,2.0,1.0,8.14,3b.2,a.5,38.7,46.7,c.5,74.a,1e.2,4e.0,b.3,21.0,37.8,e.1,a.1,67.17,1c.9,6.1,6.1,6.8,7.0,7.0,3c.3,7e.1,a.5,2ba4.b,17.3,31.2103,16e.1,6a.25,7.b,5.4,1a.0,5.0,1.0,2.0,2.0,7d.f,1bd.1,36.6,1.1f,2a.5,33.0,13.0,4.3,5.0,87.3,be.2,6.1,6.1,6.1,3.2,7.0,7.c,2.1,c.0,1a.0,13.0,2.0,f.1,e.21,7b.4,3.3,2d.2,58.0,d.2,1.2e,2e.81,1d.2,31.e,1c.3,24.8,1e.4,2b.4,1e.0,25.3,e.29,9e.1,a.5,24.3,24.3,28.7,34.a,c.0,f.0,7.0,2.0,b.0,f.0,7.0,2.2,34.b,137.8,16.9,8.17,6.0,2a.0,9.44,6.1,1.0,2c.0,2.2,1.1,17.0,48.7,9.2f,13.0,2.4,21.2,1b.4,1.3f,38.3,14.1,32.0,2.4,8.0,3.0,1d.1,3.3,a.6,9.6,40.1f,27.3,c.8,36.2,1d.1,1b.4,1a.6,4.b,7.4f,49.36,33.c,33.6,2e.7,a.5,26.2,1d.7,2.cf,1f.0,2a.0,3.1,2.f,3.36,2c.7,2a.15,1a.25,1c.13,17.8,4e.3,24.8,3e.0,5.c,19.6,a.5,35.0,12.7,27.8,60.0,14.a,12.0,2f.3d,7.0,1.0,4.0,f.0,b.5,3b.4,a.5,4.0,8.1,2.1,16.0,7.0,2.0,5.0,a.1,2.1,3.1,1.5,1.4,7.1,7.2,5.a,a.0,1.1,1.0,26.0,a.0,1.1,1.0,4.0,a.0,2.7,2.1c,5c.0,5.1d,48.7,a.a5,36.1,26.21,45.a,a.5,d.12,3a.5,a.5,14.1b,1b.1,f.3,17.b8,3c.63,53.b,8.1,1.1,8.0,2.0,1e.0,2.1,c.8,a.45,8.1,2e.1,b.1a,48.7,53.c,49.6,a.b5,22.d,a.5,9.0,2d.0,e.9,1d.2,20.1,16.0,e.48,7.0,2.0,2c.2,1.0,2.0,9.7,a.5,6.0,2.0,25.0,2.0,6.6,a.135,19.6,11.0,29.2,1d.54,1.e,32.c,39b.65,6f.0,5.a,c4.a4b,63.c,430.f,16.9,f9b.4,247.1ab8,3a.6c5,239.6,1f.0,a.3,51.0,a.5,1e.1,6.9,46.9,a.0,7.0,15.4,13.1af,3a.c5,5b.64,4b.3,39.6,11.3f,5.a,2.d,17f8.7,4d6.28,a.22e6,4.0,7.0,2.0,123.e,1.1c,3.1,1.d,4.7,18c.903,6b.4,d.2,9.6,a.1,4.f5f,fa.5,1b4.4b,2e.1,17.8,74.3b,f6.9,27.1,4a.7,70.14,46.79,14.b,14.b,57.8,19.86,55.0,47.0,2.1,1.1,2.1,4.0,c.0,1.0,7.0,41.0,4.1,8.0,7.0,1c.0,4.0,5.0,1.2,7.0,154.1,124.1,2be.e,5.0,f.44f,1f.5,6.d4,7.0,11.1,7.0,2.0,5.4,3e.20,1.6f,2d.2,e.1,a.3,2.13f,1f.10,3a.4,1.1cf,2a.d5,2b.3,1.1df,7.0,4.0,2.0,f.0,c5.1,10.28,4c.3,a.3,2.310,44.4b,3d.c1,4.0,1b.0,2.0,1.1,1.0,a.0,4.0,1.0,1.5,1.3,1.0,1.0,1.0,3.0,2.0,1.1,1.0,1.0,1.0,1.0,1.0,2.0,1.1,4.0,7.0,4.0,4.0,1.0,a.0,11.4,3.0,5.0,11.33,2.10d,2c.3,64.b,f.1,f.0,f.0,25.9,ae.37,1d.c,2c.3,9.6,2.d,6.99,3d8.3,11.2,d.2,77.3,5f.5,c.3,1.e,c.3,38.7,a.5,28.7,1e.1,c.3,2.3d,154.b,e.1,d.2,a.4,38.6,f.1,b.5,9.6,93.0,66.405,a6e0.1f,103a.5,de.1,1682.d,1d31.e,26e.9a1,21e.5e1,134b.4,1060.add4f,f0.2fe0f";
const decodeT = (t) => { const r = []; let prev = -1; for (const p of t.split(",")) { const [g, l] = p.split(".").map((x) => parseInt(x, 16)); const a = prev + 1 + g; r.push([a, a + l]); prev = a + l; } return r; };
const WORD_R = decodeT(WORD_T), NONPRINT_R = decodeT(NONPRINT_T);
const inR = (rs, c) => { let lo = 0, hi = rs.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (c < rs[m][0]) hi = m - 1; else if (c > rs[m][1]) lo = m + 1; else return true; } return false; };
const SPACE_R = [[9, 13], [28, 32], [133, 133], [160, 160], [5760, 5760], [8192, 8202], [8232, 8233], [8239, 8239], [8287, 8287], [12288, 12288]];
const isspace = (ch) => inR(SPACE_R, ch.codePointAt(0));                      // str.isspace for one code point
const isprintable = (c) => !inR(NONPRINT_R, c);
const cls = (rs) => rs.map(([a, b]) => (a === b ? `\\u{${a.toString(16)}}` : `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`)).join("");
const WORD_CLS = cls(WORD_R), SPACE_CLS = cls(SPACE_R);

// str.strip(): Python's whitespace, not JS trim()'s (trim also eats U+FEFF and misses U+001C..U+001F, U+0085)
export function pyStrip(s) {
  const cp = Array.from(s); let a = 0, b = cp.length;
  while (a < b && isspace(cp[a])) a++;
  while (b > a && isspace(cp[b - 1])) b--;
  return cp.slice(a, b).join("");
}

// ---------------------------------------------------------------- str() and repr()
export function typeName(v) {
  if (v === null) return "NoneType";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "bigint") return "int";
  if (typeof v === "number") return "float";
  if (typeof v === "string") return "str";
  if (Array.isArray(v)) return "list";
  if (v instanceof Map) return "dict";
  throw new TypeError("not a Python value");
}
// float.__repr__: the shortest round-trip digits (JS gives the same ones), laid out Python's way:
// scientific when the exponent is < -4 or >= 16, otherwise fixed with at least one decimal.
export function floatRepr(x) {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  const sign = x < 0 ? "-" : "";
  // String() gives the shortest digits that round-trip, nearest on ties, as Python's repr does (toExponential() does not)
  let s = String(Math.abs(x)), digits, e;
  const sci = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (sci) { digits = sci[1] + (sci[2] || ""); e = parseInt(sci[3], 10); }
  else {
    const [ip, fp = ""] = s.split(".");
    if (ip !== "0") { digits = (ip + fp).replace(/0+$/, ""); e = ip.length - 1; }
    else { const z = fp.match(/^0*/)[0].length; digits = fp.slice(z).replace(/0+$/, ""); e = -z - 1; }
  }
  if (e < -4 || e >= 16) {
    const mant = digits.length > 1 ? digits[0] + "." + digits.slice(1) : digits;
    const ex = Math.abs(e) < 10 ? "0" + Math.abs(e) : String(Math.abs(e));
    return `${sign}${mant}e${e < 0 ? "-" : "+"}${ex}`;
  }
  if (e < 0) return `${sign}0.${"0".repeat(-e - 1)}${digits}`;
  if (digits.length <= e + 1) return `${sign}${digits}${"0".repeat(e + 1 - digits.length)}.0`;
  return `${sign}${digits.slice(0, e + 1)}.${digits.slice(e + 1)}`;
}
const hex = (n, w) => n.toString(16).padStart(w, "0");
export function strRepr(s) {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === quote || ch === "\\") out += "\\" + ch;
    else if (ch === "\t") out += "\\t";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (c < 0x20 || c === 0x7f) out += "\\x" + hex(c, 2);
    else if (c < 0x7f || isprintable(c)) out += ch;
    else if (c <= 0xff) out += "\\x" + hex(c, 2);
    else if (c <= 0xffff) out += "\\u" + hex(c, 4);
    else out += "\\U" + hex(c, 8);
  }
  return out + quote;
}
// shortcut: no recursion guard; nesting deep enough to overflow the JS stack throws RangeError, where Python raises RecursionError at a different depth. Upgrade if events can nest thousands deep.
export function pyRepr(v) {
  switch (typeName(v)) {
    case "NoneType": return "None";
    case "bool": return v ? "True" : "False";
    case "int": return v.toString();
    case "float": return floatRepr(v);
    case "str": return strRepr(v);
    case "list": return "[" + v.map(pyRepr).join(", ") + "]";
    default: return "{" + [...v].map(([k, x]) => pyRepr(k) + ": " + pyRepr(x)).join(", ") + "}";
  }
}
export const pyStr = (v) => (typeof v === "string" ? v : pyRepr(v));

// Python ==. Numbers compare by value across bool, int and float (True == 1 == 1.0); JS's loose == between
// BigInt and number is exact, which is what Python does too.
export function pyEq(a, b) {
  const num = (x) => typeof x === "boolean" || typeof x === "bigint" || typeof x === "number";
  if (num(a) && num(b)) return (typeof a === "boolean" ? BigInt(a) : a) == (typeof b === "boolean" ? BigInt(b) : b); // eslint-disable-line eqeqeq
  if (typeof a === "string" || typeof b === "string" || a === null || b === null) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => pyEq(x, b[i]));
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, x]) => b.has(k) && pyEq(x, b.get(k)));
  return false;
}

// str.lower(). toLowerCase() can differ from CPython only for characters whose case mapping changed between Unicode
// versions; none of those lowers to ASCII, and every rule pattern is ASCII, so no match decision can differ.
const lower = (s) => s.toLowerCase();

// Python string order is by code point; JS's default sort compares UTF-16 units, which differs above U+FFFF.
export function cmpStr(a, b) {
  const x = Array.from(a), y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i].codePointAt(0) - y[i].codePointAt(0); if (d) return d; }
  return x.length - y.length;
}

// ---------------------------------------------------------------- json.loads, as CPython's C scanner (_json.c) does it
// Indices are code points (Python's), so the text is split into code points first.
const JWS = (c) => c === " " || c === "\t" || c === "\n" || c === "\r";
class Stop { constructor(idx) { this.idx = idx; } }
function jerr(msg, cp, pos) {
  let lineno = 1, last = -1;
  for (let i = 0; i < pos; i++) if (cp[i] === "\n") { lineno++; last = i; }
  return new PyError("JSONDecodeError", `${msg}: line ${lineno} column ${pos - last} (char ${pos})`);
}
const HEXV = (c) => (/^[0-9a-fA-F]$/.test(c) ? parseInt(c, 16) : -1);
function scanString(cp, end) {
  const len = cp.length, begin = end - 1;
  let out = "";
  for (;;) {
    let next = end, c = null;
    for (; next < len; next++) {
      c = cp[next];
      if (c === '"' || c === "\\") break;
      if (c.codePointAt(0) <= 0x1f) throw jerr("Invalid control character at", cp, next);
    }
    if (next === len) throw jerr("Unterminated string starting at", cp, begin);
    out += cp.slice(end, next).join("");
    next++;
    if (c === '"') { end = next; break; }
    if (next === len) throw jerr("Unterminated string starting at", cp, begin);
    c = cp[next];
    let ch;
    if (c !== "u") {
      end = next + 1;
      ch = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" }[c];
      if (ch === undefined) throw jerr("Invalid \\escape", cp, end - 2);
    } else {
      let u = 0;
      next++;
      end = next + 4;
      if (end > len) throw jerr("Invalid \\uXXXX escape", cp, next - 1);
      for (; next < end; next++) { const d = HEXV(cp[next]); if (d < 0) throw jerr("Invalid \\uXXXX escape", cp, end - 5); u = (u << 4) | d; }
      if (u >= 0xd800 && u <= 0xdbff && end + 6 <= len && cp[next] === "\\" && cp[next + 1] === "u") {
        let u2 = 0;
        next += 2;
        end += 6;
        for (; next < end; next++) { const d = HEXV(cp[next]); if (d < 0) throw jerr("Invalid \\uXXXX escape", cp, end - 5); u2 = (u2 << 4) | d; }
        if (u2 >= 0xdc00 && u2 <= 0xdfff) u = 0x10000 + (((u - 0xd800) << 10) | (u2 - 0xdc00));
        else end -= 6;
      }
      ch = String.fromCodePoint(u);
    }
    out += ch;
  }
  return [out, end];
}
const isDig = (c) => c !== undefined && c >= "0" && c <= "9";
function matchNumber(cp, start) {
  const endIdx = cp.length - 1;
  let idx = start, isFloat = false;
  if (cp[idx] === "-") { idx++; if (idx > endIdx) throw new Stop(start); }
  if (cp[idx] >= "1" && cp[idx] <= "9") { idx++; while (idx <= endIdx && isDig(cp[idx])) idx++; }
  else if (cp[idx] === "0") idx++;
  else throw new Stop(start);
  if (idx < endIdx && cp[idx] === "." && isDig(cp[idx + 1])) { isFloat = true; idx += 2; while (idx <= endIdx && isDig(cp[idx])) idx++; }
  if (idx < endIdx && (cp[idx] === "e" || cp[idx] === "E")) {
    const eStart = idx;
    idx++;
    if (idx < endIdx && (cp[idx] === "-" || cp[idx] === "+")) idx++;
    while (idx <= endIdx && isDig(cp[idx])) idx++;
    if (isDig(cp[idx - 1])) isFloat = true; else idx = eStart;
  }
  const s = cp.slice(start, idx).join("");
  if (isFloat) return [Number(s), idx];
  const nd = s.length - (s[0] === "-" ? 1 : 0);
  if (nd > 4300) throw new PyError("ValueError", `Exceeds the limit (4300 digits) for integer string conversion: value has ${nd} digits; use sys.set_int_max_str_digits() to increase the limit`);
  return [BigInt(s), idx];
}
const word = (cp, idx, w) => idx + w.length - 1 < cp.length && cp.slice(idx, idx + w.length).join("") === w;
function scanOnce(cp, idx) {
  if (idx >= cp.length) throw new Stop(idx);
  switch (cp[idx]) {
    case '"': return scanString(cp, idx + 1);
    case "{": return parseObject(cp, idx + 1);
    case "[": return parseArray(cp, idx + 1);
    case "n": if (word(cp, idx, "null")) return [null, idx + 4]; break;
    case "t": if (word(cp, idx, "true")) return [true, idx + 4]; break;
    case "f": if (word(cp, idx, "false")) return [false, idx + 5]; break;
    case "N": if (word(cp, idx, "NaN")) return [NaN, idx + 3]; break;
    case "I": if (word(cp, idx, "Infinity")) return [Infinity, idx + 8]; break;
    case "-": if (word(cp, idx, "-Infinity")) return [-Infinity, idx + 9]; break;
  }
  return matchNumber(cp, idx);
}
function parseObject(cp, idx) {
  const endIdx = cp.length - 1, obj = new Map();
  while (idx <= endIdx && JWS(cp[idx])) idx++;
  if (idx > endIdx || cp[idx] !== "}") {
    for (;;) {
      if (idx > endIdx || cp[idx] !== '"') throw jerr("Expecting property name enclosed in double quotes", cp, idx);
      const [key, n1] = scanString(cp, idx + 1);
      idx = n1;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      if (idx > endIdx || cp[idx] !== ":") throw jerr("Expecting ':' delimiter", cp, idx);
      idx++;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      const [val, n2] = scanOnce(cp, idx);
      obj.set(key, val);                       // a repeated key keeps its first place and takes the last value, as dict does
      idx = n2;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      if (idx <= endIdx && cp[idx] === "}") break;
      if (idx > endIdx || cp[idx] !== ",") throw jerr("Expecting ',' delimiter", cp, idx);
      const comma = idx;
      idx++;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      if (idx <= endIdx && cp[idx] === "}") throw jerr("Illegal trailing comma before end of object", cp, comma);
    }
  }
  return [obj, idx + 1];
}
function parseArray(cp, idx) {
  const endIdx = cp.length - 1, arr = [];
  while (idx <= endIdx && JWS(cp[idx])) idx++;
  if (idx > endIdx || cp[idx] !== "]") {
    for (;;) {
      const [val, n] = scanOnce(cp, idx);
      arr.push(val);
      idx = n;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      if (idx <= endIdx && cp[idx] === "]") break;
      if (idx > endIdx || cp[idx] !== ",") throw jerr("Expecting ',' delimiter", cp, idx);
      const comma = idx;
      idx++;
      while (idx <= endIdx && JWS(cp[idx])) idx++;
      if (idx <= endIdx && cp[idx] === "]") throw jerr("Illegal trailing comma before end of array", cp, comma);
    }
  }
  return [arr, idx + 1];
}
// shortcut: no recursion limit; Python raises RecursionError for JSON nested about a thousand deep, this throws RangeError only when the JS stack runs out. Upgrade if events can nest that deep.
export function loads(s) {
  const cp = Array.from(s);
  if (cp[0] === "﻿") throw jerr("Unexpected UTF-8 BOM (decode using utf-8-sig)", cp, 0);
  let idx = 0;
  while (idx < cp.length && JWS(cp[idx])) idx++;
  let obj, end;
  try { [obj, end] = scanOnce(cp, idx); }
  catch (e) { if (e instanceof Stop) throw jerr("Expecting value", cp, e.idx); throw e; }
  while (end < cp.length && JWS(cp[end])) end++;
  if (end !== cp.length) throw jerr("Extra data", cp, end);
  return obj;
}

// json.dumps with its defaults (ensure_ascii, ", " and ": ")
export function jsonDumps(v) {
  switch (typeName(v)) {
    case "NoneType": return "null";
    case "bool": return v ? "true" : "false";
    case "int": return v.toString();
    case "float": return Number.isNaN(v) ? "NaN" : v === Infinity ? "Infinity" : v === -Infinity ? "-Infinity" : floatRepr(v);
    case "str": {
      let out = '"';
      for (let i = 0; i < v.length; i++) {       // UTF-16 units, as Python writes astral characters as surrogate pairs
        const ch = v[i], c = v.charCodeAt(i);
        const m = { '"': '\\"', "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f" }[ch];
        out += m !== undefined ? m : c >= 0x20 && c <= 0x7e ? ch : "\\u" + hex(c, 4);
      }
      return out + '"';
    }
    case "list": return "[" + v.map(jsonDumps).join(", ") + "]";
    default: return "{" + [...v].map(([k, x]) => jsonDumps(k) + ": " + jsonDumps(x)).join(", ") + "}";
  }
}

// ---------------------------------------------------------------- datetime.fromisoformat and .timestamp(), as _datetimemodule.c
const isLeap = (y) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DIM = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const daysInMonth = (y, m) => (m === 2 && isLeap(y) ? 29 : DIM[m]);
const daysBeforeYear = (y) => { const z = y - 1; return z * 365 + Math.floor(z / 4) - Math.floor(z / 100) + Math.floor(z / 400); };
const daysBeforeMonth = (y, m) => { let d = 0; for (let i = 1; i < m; i++) d += DIM[i]; return d + (m > 2 && isLeap(y) ? 1 : 0); };
const ymdToOrd = (y, m, d) => daysBeforeYear(y) + daysBeforeMonth(y, m) + d;
function ordToYmd(n) {                                     // _pydatetime._ord2ymd
  n -= 1;
  let n400 = Math.floor(n / 146097); n %= 146097;
  let year = n400 * 400 + 1;
  const n100 = Math.floor(n / 36524); n %= 36524;
  const n4 = Math.floor(n / 1461); n %= 1461;
  const n1 = Math.floor(n / 365); n %= 365;
  year += n100 * 100 + n4 * 4 + n1;
  if (n1 === 4 || n100 === 4) return [year - 1, 12, 31];
  const leap = n1 === 3 && (n4 !== 24 || n100 === 3);
  let month = (n + 50) >> 5;
  let preceding = daysBeforeMonth(2001, month) + (month > 2 && leap ? 1 : 0);
  if (preceding > n) { month -= 1; preceding -= DIM[month] + (month === 2 && leap ? 1 : 0); }
  return [year, month, n - preceding + 1];
}
const isoWeek1Monday = (y) => { const first = ymdToOrd(y, 1, 1), wd = (first + 6) % 7; let mon = first - wd; if (wd > 3) mon += 7; return mon; };
function isoToYmd(y, w, d) {
  if (y < 1 || y > 9999) return -4;
  if (w <= 0 || w >= 53) {
    let out = true;
    if (w === 53) { const fw = ymdToOrd(y, 1, 1) % 7; if (fw === 4 || (fw === 3 && isLeap(y))) out = false; }
    if (out) return -2;
  }
  if (d <= 0 || d >= 8) return -3;
  return ordToYmd(isoWeek1Monday(y) + (w - 1) * 7 + d - 1);
}
const at = (b, i) => (i < b.length ? b[i] : 0);   // C reads the NUL that ends the UTF-8 buffer
const DIGIT = (c) => c >= 48 && c <= 57;
function parseDigits(b, p, n) { let v = 0; for (let i = 0; i < n; i++) { const c = at(b, p + i); if (!DIGIT(c)) return null; v = v * 10 + c - 48; } return [p + n, v]; }
function parseDate(b, len) {          // parse_isoformat_date: 0 ok, < 0 failed
  let r = parseDigits(b, 0, 4); if (!r) return { rv: -1 };
  let p = r[0]; const year = r[1];
  const sep = at(b, p) === 45;
  if (sep) p++;
  if (at(b, p) === 87) {             // 'W'
    p++;
    r = parseDigits(b, p, 2); if (!r) return { rv: -3 };
    p = r[0]; const week = r[1];
    let day = 1;
    if (p < len) {
      if (sep && at(b, p++) !== 45) return { rv: -2 };
      r = parseDigits(b, p, 1); if (!r) return { rv: -4 };
      day = r[1];
    }
    const ymd = isoToYmd(year, week, day);
    if (typeof ymd === "number") return { rv: -3 + ymd };
    return { rv: 0, ymd };
  }
  r = parseDigits(b, p, 2); if (!r) return { rv: -1 };
  p = r[0]; const month = r[1];
  if (sep && at(b, p++) !== 45) return { rv: -2 };
  r = parseDigits(b, p, 2); if (!r) return { rv: -1 };
  return { rv: 0, ymd: [year, month, r[1]] };
}
const CORR = [100000, 10000, 1000, 100, 10];
function parseHms(b, p, pEnd) {       // parse_hh_mm_ss_ff
  const v = [0, 0, 0];
  let hasSep = true;
  for (let i = 0; i < 3; i++) {
    const r = parseDigits(b, p, 2); if (!r) return { rv: -3 };
    p = r[0]; v[i] = r[1];
    const c = at(b, p++);
    if (i === 0) hasSep = c === 58;
    if ((c === 46 || c === 44) && (i < 2 || p >= pEnd)) return { rv: -3 };   // a decimal mark needs seconds before it and digits after
    if (p >= pEnd) return { rv: c !== 0 ? 1 : 0, v, us: 0 };
    else if (hasSep && c === 58) { if (i === 2) return { rv: -4 }; continue; }
    else if (c === 46 || c === 44) break;
    else if (!hasSep) p--;
    else return { rv: -4 };
  }
  const toParse = Math.min(pEnd - p, 6);
  const r = parseDigits(b, p, toParse); if (!r) return { rv: -3 };
  p = r[0];
  const us = toParse < 6 ? r[1] * (CORR[toParse - 1] || 0) : r[1];
  while (DIGIT(at(b, p))) p++;
  return { rv: at(b, p) !== 0 ? 1 : 0, v, us };
}
function parseTime(b, p0, len) {      // parse_isoformat_time
  const pEnd = p0 + len;
  let tz = p0;
  do { const c = at(b, tz); if (c === 90 || c === 43 || c === 45) break; } while (++tz < pEnd);
  const t = parseHms(b, p0, tz);
  if (t.rv < 0) return t;
  if (tz === pEnd) return t.rv === 1 ? { rv: -5 } : { rv: 0, t };
  if (at(b, tz) === 90) return at(b, tz + 1) !== 0 ? { rv: -5 } : { rv: 1, t, off: 0, offUs: 0 };
  const sign = at(b, tz) === 45 ? -1 : 1;
  const z = parseHms(b, tz + 1, pEnd);
  if (z.rv) return { rv: -5 };
  return { rv: 1, t, off: sign * (z.v[0] * 3600 + z.v[1] * 60 + z.v[2]), offUs: sign * z.us };
}
function findSep(b, len) {            // _find_isoformat_datetime_separator
  if (len === 7) return 7;
  if (at(b, 4) === 45) {
    if (at(b, 5) === 87) {
      if (len < 8) return -1;
      if (len > 8 && at(b, 8) === 45) {
        if (len === 9) return -1;
        if (len > 10 && DIGIT(at(b, 10))) return 8;
        return 10;
      }
      return 8;
    }
    return 10;
  }
  if (at(b, 4) === 87) {
    let idx = 7;
    for (; idx < len; idx++) if (!DIGIT(at(b, idx))) break;
    if (idx < 9) return idx;
    return idx % 2 === 0 ? 7 : 8;
  }
  return 8;
}
function tdRepr(us) {                 // repr(timedelta(microseconds=us)), normalised the way timedelta stores it
  const DAY = 86400000000n;
  let days = us / DAY, rem = us % DAY;
  if (rem < 0n) { rem += DAY; days -= 1n; }
  const secs = rem / 1000000n, micro = rem % 1000000n, parts = [];
  if (days) parts.push(`days=${days}`);
  if (secs) parts.push(`seconds=${secs}`);
  if (micro) parts.push(`microseconds=${micro}`);
  return `datetime.timedelta(${parts.join(", ") || "0"})`;
}
const UTF8 = new TextEncoder();
// Returns {y, mo, d, h, mi, s, us, off} with off null when naive, or throws ValueError as CPython does.
export function fromisoformat(dtstr) {
  const bad = () => new PyError("ValueError", `Invalid isoformat string: ${strRepr(dtstr)}`);
  const cp = Array.from(dtstr);
  if (cp.length < 7) throw bad();
  // the separator may be any one character; a non-ASCII one at 7, 8 or 10 is read as 'T'
  for (const pos of [7, 8, 10]) { if (pos > cp.length) break; if (pos < cp.length && cp[pos].codePointAt(0) > 0x7f) { cp[pos] = "T"; break; } }
  const clean = cp.join("");
  if (/[\ud800-\udfff]/u.test(clean)) throw bad();          // a lone surrogate cannot be encoded as UTF-8
  const b = UTF8.encode(clean), len = b.length;
  const sepAt = findSep(b, len);
  const date = parseDate(b, sepAt);
  let rv = date.rv, time = null;
  if (!rv && len > sepAt) { time = parseTime(b, sepAt + 1, len - sepAt - 1); rv = time.rv; }
  if (rv < 0) throw bad();
  let [y, mo, d] = date.ymd;
  let [h, mi, s] = time && time.t ? time.t.v : [0, 0, 0];
  const us = time && time.t ? time.t.us : 0;
  let off = null;
  if (rv === 1) {
    const tot = BigInt(time.off) * 1000000n + BigInt(time.offUs);
    if (tot <= -86400000000n || tot >= 86400000000n)
      throw new PyError("ValueError", `offset must be a timedelta strictly between -timedelta(hours=24) and timedelta(hours=24), not ${tdRepr(tot)}`);
    off = tot;
  }
  if (h === 24 && mo >= 1 && mo <= 12) {
    const dim = daysInMonth(y, mo);
    if (d <= dim) {
      if (mi === 0 && s === 0 && us === 0) {
        h = 0; d += 1;
        if (d > dim) { d = 1; mo += 1; if (mo > 12) { mo = 1; y += 1; } }
      } else throw new PyError("ValueError", "minute, second, and microsecond must be 0 when hour is 24");
    }
  }
  if (y < 1 || y > 9999) throw new PyError("ValueError", `year must be in 1..9999, not ${y}`);
  if (mo < 1 || mo > 12) throw new PyError("ValueError", `month must be in 1..12, not ${mo}`);
  if (d < 1 || d > daysInMonth(y, mo)) throw new PyError("ValueError", `day ${d} must be in range 1..${daysInMonth(y, mo)} for month ${mo} in year ${y}`);
  if (h > 23) throw new PyError("ValueError", `hour must be in 0..23, not ${h}`);
  if (mi > 59) throw new PyError("ValueError", `minute must be in 0..59, not ${mi}`);
  if (s > 59) throw new PyError("ValueError", `second must be in 0..59, not ${s}`);
  return { y, mo, d, h, mi, s, us, off };
}
// int / int in Python is correctly rounded; Number(n) / 1e6 rounds twice once n passes 2**53, so check the neighbours exactly.
function divMillion(n) {
  let x = Number(n) / 1e6;
  if (n <= 9007199254740992n && n >= -9007199254740992n) return x;
  const f64 = new Float64Array(1), u64 = new BigUint64Array(f64.buffer);
  const exact = (c) => {                     // c = M / 2**k exactly
    f64[0] = Math.abs(c); const bits = u64[0], e = Number((bits >> 52n) & 0x7ffn) - 1075;
    let M = (bits & 0xfffffffffffffn) | 0x10000000000000n;
    if (c < 0) M = -M;
    return e >= 0 ? [M << BigInt(e), 0n] : [M, BigInt(-e)];
  };
  const step = (c, dir) => { f64[0] = c; u64[0] += (c > 0) === (dir > 0) ? 1n : -1n; return f64[0]; };
  const err = (c) => { const [M, k] = exact(c); const d = M * 1000000n - (n << k); return [d < 0n ? -d : d, k]; };
  let best = x;
  for (const c of [step(x, -1), step(x, 1)]) {
    const [e1, k1] = err(c), [e0, k0] = err(best);
    const a = e1 << (k0 > k1 ? k0 - k1 : 0n), b2 = e0 << (k1 > k0 ? k1 - k0 : 0n);
    if (a < b2 || (a === b2 && (exact(c)[0] & 1n) === 0n)) best = c;
  }
  return best;
}
const EPOCH = ymdToOrd(1970, 1, 1) * 86400;
const utcToSeconds = (y, mo, d, h, mi, s) => ((ymdToOrd(y, mo, d) * 24 + h) * 60 + mi) * 60 + s;
// shortcut: naive times use the browser's time zone and tz data, Python uses the OS's; they agree for current rules but can differ for historical offsets. Upgrade if naive timestamps matter.
function localSecs(u) {
  const dt = new Date((u - EPOCH) * 1000);
  return utcToSeconds(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), dt.getHours(), dt.getMinutes(), dt.getSeconds());
}
function localToSeconds(y, mo, d, h, mi, s) {       // local_to_seconds with fold = 0
  const t = utcToSeconds(y, mo, d, h, mi, s);
  const a = localSecs(t) - t, u1 = t - a, t1 = localSecs(u1);
  let b;
  if (t1 === t) { const u2 = u1 - 86400; b = localSecs(u2) - u2; if (a === b) return u1; }
  else b = t1 - u1;
  const u2 = t - b, t2 = localSecs(u2);
  if (t2 === t) return u2;
  if (t1 === t) return u1;
  return Math.max(u1, u2);
}
export function timestamp(dt) {
  if (dt.off === null) return localToSeconds(dt.y, dt.mo, dt.d, dt.h, dt.mi, dt.s) - EPOCH + dt.us / 1e6;
  const us = (BigInt(ymdToOrd(dt.y, dt.mo, dt.d) - ymdToOrd(1970, 1, 1)) * 86400n + BigInt(dt.h * 3600 + dt.mi * 60 + dt.s)) * 1000000n + BigInt(dt.us) - dt.off;
  return divMillion(us);
}

// ---------------------------------------------------------------- re.search for the rules' patterns
// Python's \s \w \b follow Unicode str rules, JS's don't, and Python's . and $ differ too, so the pattern is rewritten.
// shortcut: only the regex syntax JS and Python share is accepted (classes, groups, alternation, quantifiers, \s \S \w \W \b \B, escaped punctuation); anything else throws. Upgrade when a rule needs more.
const W = `[${WORD_CLS}]`;
const RE_CACHE = new Map();
export function pyRegex(p) {
  if (RE_CACHE.has(p)) return RE_CACHE.get(p);
  let out = "", inCls = false;
  const cp = Array.from(p);
  for (let i = 0; i < cp.length; i++) {
    const c = cp[i];
    if (c === "\\") {
      const n = cp[++i];
      if (n === undefined) throw new PyError("re.error", "bad escape (end of pattern)");
      if (n === "s") out += inCls ? SPACE_CLS : `[${SPACE_CLS}]`;
      else if (n === "w") out += inCls ? WORD_CLS : W;
      else if (n === "S" && !inCls) out += `[^${SPACE_CLS}]`;
      else if (n === "W" && !inCls) out += `[^${WORD_CLS}]`;
      else if (n === "b" && !inCls) out += `(?:(?<=${W})(?!${W})|(?<!${W})(?=${W}))`;
      else if (n === "B" && !inCls) out += `(?:(?<=${W})(?=${W})|(?<!${W})(?!${W}))`;
      else if (n === "n" || n === "t" || n === "r" || n === "f" || n === "v") out += "\\" + n;
      else if (/^[^0-9A-Za-z]$/.test(n)) out += `\\u{${n.codePointAt(0).toString(16)}}`;
      else throw new PyError("re.error", `escape \\${n} is not ported`);
    } else if (inCls) {
      if (c === "]" && !(out.endsWith("[") || out.endsWith("[^"))) inCls = false;
      out += c;
    } else if (c === "[") { inCls = true; out += c; if (cp[i + 1] === "^") { out += "^"; i++; } if (cp[i + 1] === "]") { out += "\\]"; i++; } }
    else if (c === ".") out += "[^\\n]";
    else if (c === "$") out += "(?=\\n?(?![\\s\\S]))";
    else if (c === "(" && cp[i + 1] === "?" && cp[i + 2] !== ":" && cp[i + 2] !== "=" && cp[i + 2] !== "!") throw new PyError("re.error", "group syntax not ported");
    else out += c;
  }
  const re = new RegExp(out, "u");
  RE_CACHE.set(p, re);
  return re;
}

// ================================================================ detlab/engine.py
export const MODIFIERS = new Map([
  ["equals", (v, p) => v === p],
  ["contains", (v, p) => v.includes(p)],
  ["startswith", (v, p) => v.startsWith(p)],
  ["endswith", (v, p) => v.endsWith(p)],
  ["re", (v, p) => pyRegex(p).test(v)],
]);

const partition = (s, sep) => { const i = s.indexOf(sep); return i < 0 ? [s, "", ""] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };

// _field_matches, also saying which pattern hit: {ok, field, mod, value, hit}
export function fieldWhy(event, key, patterns) {
  let [name, , mod] = partition(key, "|");
  mod = mod || "equals";
  if (!event.has(name)) return { ok: false, field: name, mod, present: false };
  if (!Array.isArray(patterns)) patterns = [patterns];
  let value = event.get(name);
  const isNum = typeof value === "boolean" || typeof value === "bigint" || typeof value === "number";   // bool is an int in Python
  if (isNum && mod === "equals") {
    const hit = patterns.find((p) => pyEq(value, p));
    return { ok: hit !== undefined, field: name, mod, present: true, value: pyRepr(value), hit };
  }
  value = lower(pyStr(value));
  const fn = MODIFIERS.get(mod);
  const hit = patterns.find((p) => fn(value, lower(pyStr(p))));
  return { ok: hit !== undefined, field: name, mod, present: true, value, hit };
}
const fieldMatches = (event, key, patterns) => fieldWhy(event, key, patterns).ok;

// bool(block): an empty dict (or a missing filter) never matches
const truthy = (v) => (v instanceof Map ? v.size > 0 : Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.length > 0 : !!v && v !== 0n);
const blockMatches = (event, block) => truthy(block) && [...block].every(([k, v]) => fieldMatches(event, k, v));
const get = (d, k, dflt) => (d.has(k) ? d.get(k) : dflt);
const keyErr = (k) => new PyError("KeyError", pyRepr(k));
const req = (d, k) => { if (!d.has(k)) throw keyErr(k); return d.get(k); };

export class Rule {
  constructor(spec) {
    this.spec = spec;
    this.id = req(spec, "id");
    this.logsource = get(spec, "logsource", new Map());
    for (const key of [...get(spec, "selection", new Map()).keys(), ...get(spec, "filter", new Map()).keys()]) {
      const mod = partition(key, "|")[2] || "equals";
      if (!MODIFIERS.has(mod)) throw new PyError("ValueError", `${pyStr(this.id)}: unknown modifier '${mod}'`);
    }
  }

  matches(event) {
    for (const [k, v] of this.logsource) if (!pyEq(get(event, k, null), v)) return false;
    if (!blockMatches(event, req(this.spec, "selection"))) return false;
    return !blockMatches(event, get(this.spec, "filter", new Map()));
  }

  alert(events) {
    const s = this.spec;
    return { rule_id: req(s, "id"), title: req(s, "title"), level: req(s, "level"), attack: get(s, "attack", []), events };
  }

  // Not in the Python: the same test, condition by condition, for showing why a rule did or didn't match.
  why(event) {
    const logsource = [...this.logsource].map(([k, v]) => ({ field: k, want: pyRepr(v), got: event.has(k) ? pyRepr(event.get(k)) : null, ok: pyEq(get(event, k, null), v) }));
    const block = (b) => (b instanceof Map ? [...b].map(([key, pats]) => ({ key, ...fieldWhy(event, key, pats) })) : []);
    const selection = block(req(this.spec, "selection")), filter = block(get(this.spec, "filter", new Map()));
    const sel = blockMatches(event, req(this.spec, "selection")), fil = blockMatches(event, get(this.spec, "filter", new Map()));
    return { rule: this.id, logsource, selection, filter, selected: logsource.every((c) => c.ok) && sel, filtered: fil, matched: this.matches(event) };
  }
}

// load_rules: files is {filename: text}; Python reads them in sorted path order
export function loadRules(files) {
  return Object.keys(files).sort(cmpStr).filter((n) => n.endsWith(".json")).map((n) => new Rule(loads(files[n])));
}

export function ts(event) {
  if (!(event instanceof Map)) {
    const t = typeName(event);
    throw new PyError("TypeError", t === "list" ? "list indices must be integers or slices, not str" : t === "str" ? "string indices must be integers, not 'str'" : `'${t}' object is not subscriptable`);
  }
  const u = req(event, "UtcTime");
  if (typeof u !== "string") throw new PyError("AttributeError", `'${typeName(u)}' object has no attribute 'replace'`);
  return timestamp(fromisoformat(u.replaceAll("Z", "+00:00")));
}

export function run(rules, events) {
  const alerts = [];
  const keyed = events.map((e) => [ts(e), e]);                     // sorted() calls the key once per item, in order
  events = keyed.map((x, i) => [x[0], i, x[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  for (const rule of rules) {
    const th = get(rule.spec, "threshold", null);
    if (!truthy(th)) {
      for (const e of events) if (rule.matches(e)) alerts.push(rule.alert([e]));
      continue;
    }
    const windows = new Map(), fired = new Set();
    for (const e of events) {
      if (!rule.matches(e)) continue;
      const key = pyStr(get(e, req(th, "group_by"), "?"));
      if (!windows.has(key)) windows.set(key, []);
      const win = windows.get(key);
      win.push(e);
      while (ts(e) - ts(win[0]) > req(th, "window_s")) win.shift();
      if (win.length >= req(th, "count") && !fired.has(key)) {
        fired.add(key);
        alerts.push(rule.alert([...win]));
      }
    }
  }
  return alerts;
}

// load_events: the file is read in text mode, so \r\n and \r become \n, then each non-blank line is json.loads'd
export function loadEvents(text) {
  const lines = text.replace(/\r\n?/g, "\n").match(/[^\n]*\n|[^\n]+$/g) || [];
  return lines.filter((l) => pyStrip(l)).map(loads);
}

// ================================================================ detlab/__main__.py
export const TACTICS = {
  T1059: "Execution", T1204: "Execution", T1027: "Defense Evasion", T1070: "Defense Evasion",
  T1562: "Defense Evasion", T1003: "Credential Access", T1110: "Credential Access",
  T1566: "Initial Access", T1053: "Persistence", T1490: "Impact", T1105: "Command and Control",
};

// `python -m detlab hunt <logfile>`: {stdout, stderr, exit, alerts}. A Python crash comes back as error {type, message},
// exit 1 and nothing on stdout, as the traceback would leave it.
export function hunt(rules, text) {
  let alerts;
  try { alerts = run(rules, loadEvents(text)); }
  catch (e) {
    if (!(e instanceof PyError)) throw e;
    const type = e.type === "JSONDecodeError" ? "json.decoder.JSONDecodeError" : e.type;
    return { stdout: "", stderr: `Traceback (most recent call last):\n${type}: ${e.message}\n`, exit: 1, alerts: null, error: { type: e.type, message: e.message } };
  }
  const out = alerts.map((a) => jsonDumps(new Map([["rule", a.rule_id], ["level", a.level], ["title", a.title],
    ["attack", a.attack], ["first_event", req(a.events[0], "UtcTime")], ["events", BigInt(a.events.length)]])) + "\n");
  return { stdout: out.join(""), stderr: `# ${alerts.length} alerts\n`, exit: alerts.some((a) => pyEq(a.level, "critical")) ? 1 : 0, alerts, error: null };
}

// `python -m detlab coverage`: the text of docs/coverage.md
export function coverage(rules) {
  const byTactic = new Map();
  for (const rule of rules) for (const t of req(rule.spec, "attack")) {
    const tac = TACTICS[t.split(".")[0]] ?? "Other";
    if (!byTactic.has(tac)) byTactic.set(tac, []);
    byTactic.get(tac).push([t, rule.id, req(rule.spec, "title")]);
  }
  const lines = ["# ATT&CK coverage", "", "Generated by `python -m detlab coverage`. Do not edit by hand.", "",
    "| Tactic | Technique | Rule | Title |", "|---|---|---|---|"];
  const cmpT = (a, b) => cmpStr(a[0], b[0]) || cmpStr(a[1], b[1]) || cmpStr(a[2], b[2]);
  for (const tactic of [...byTactic.keys()].sort(cmpStr))
    for (const [t, rid, title] of byTactic.get(tactic).sort(cmpT))
      lines.push(`| ${tactic} | [${t}](https://attack.mitre.org/techniques/${t.replaceAll(".", "/")}/) | ${rid} | ${title} |`);
  return lines.join("\n") + "\n";
}
