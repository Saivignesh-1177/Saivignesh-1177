// pyyaml.js: a line-for-line port of PyYAML 6.0.4's pure-Python SafeLoader
// (what `yaml.safe_load(text)` runs in CPython 3.14) to one browser ES module.
// Modules ported: error.py, reader.py, scanner.py, parser.py, composer.py,
// constructor.py (BaseConstructor + SafeConstructor), resolver.py
// (BaseResolver + Resolver), tokens.py, events.py, nodes.py, loader.py.
// Python's own behaviour that the loader leans on (str repr, int(), float(),
// base64.decodebytes, utf-8 decode errors, datetime checks, dict/set equality,
// the 1000-frame recursion limit) is reproduced so errors carry Python's text.
//
// PyYAML licence:
//
// Copyright (c) 2017-2021 Ingy döt Net
// Copyright (c) 2006-2016 Kirill Simonov
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of
// this software and associated documentation files (the "Software"), to deal in
// the Software without restriction, including without limitation the rights to
// use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
// of the Software, and to permit persons to whom the Software is furnished to do
// so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
//
// API: safeLoad(text) -> value or throws PyError(type, str(e)); tagged(value).
// Values: dict->PyDict, list->Array, str->string, int->BigInt, float->PyFloat,
// bool->boolean, None->null, bytes->Uint8Array, date->PyDate,
// datetime->PyDateTime, set->PySet, tuple->PyTuple.

const NP_TABLE = '0.1f,60.21,d,2cb.1,7.3,8,2,15,18e,27.1,33.1,4,38.7,1c.3,7.10,17,c1,31.1,3c.1,66.d,3c.1,32.1,10,1d.1,2,c.4,20.7,4c,a2,9.1,3.1,17,8,2.2,5.1,a.1,3.1,5.7,2.3,3,6.1,1a.1,4,7.3,3.1,17,8,3,3,3.1,2,6.3,3.1,4.2,2.6,5,2.6,12.9,4,a,4,17,8,3,6.1,b,4,4.1,2.e,5.1,d.6,8,4,9.1,3.1,17,8,3,6.1,a.1,3.1,4.6,4.3,3,6.1,13.9,3,7.2,4,5.2,3,2,3.2,3.2,4.2,d.3,6.2,4,5.1,2.5,2.d,16.4,e,4,18,11.1,a,4,5.6,3,4.1,2.1,5.1,b.6,17,4,18,b,6.1,a,4,5.6,3.5,3,5.1,b,4.b,e,4,34,4,7.3,11.1,1b,4,13.2,19,a,2.1,8.2,2.3,7,2,9.5,b.1,4.b,3b.3,1e.24,3,2,6,19,2,18.1,6,2,8,b.1,5.1f,49,25.3,28,25,10,e.24,c7,2.4,2.1,17a,5.1,8,2,5.1,2a,5.1,22,5.1,8,2,5.1,10,3a,5.1,44.1,21.2,1b.5,57.1,7.1,281,1d.2,5a.6,17.8,19.8,15.b,e,4,3.b,5f.1,b.5,b.5,f,c.5,5a.6,2c.4,47.9,20,d.3,d.3,2.2,2b.1,6.a,2d.3,1b.5,c.2,3f.1,42,1e.1,c.5,b.5,f.1,20.30,4e,a7.7,3d.2,10.2,3f.4,2c.1,c.7,2c.4,217.1,7.1,27.1,7.1,9,2,2,2,20.1,36,10,f.1,7,14.1,4,a.10,19.7,30.10,3.1,1c,e.2,22.e,22.e,8d.3,29b.15,c.14,715.1,21,15e.4,2e,2.4,2.1,39.6,3.d,19.8,8,8,8,8,8,8,8,8,7f.21,1b,5a.b,d7.19,11,40,57.1,68.4,2c,5f,57.8,31,726e.2,38.8,15d.13,b9.7,cf.1,3,2,9.14,3c.2,b.5,39.7,47.7,d.5,75.a,1f.2,4f,c.3,22,38.8,f.1,b.1,68.17,1d.9,7.1,7.1,7.8,8,8,3d.3,7f.1,b.5,2ba5.b,18.3,32.2103,16f.1,6b.25,8.b,6.4,1b,6,2,3,3,7e.f,1be.1,37.6,2.1f,2b.5,34,14,5.3,6,88.3,bf.2,7.1,7.1,7.1,4.2,8,8.c,3.1,d,1b,14,3,10.1,f.21,7c.4,4.3,2e.2,59,e.2,2.2e,2f.81,1e.2,32.e,1d.3,25.8,1f.4,2c.4,1f,26.3,f.29,9f.1,b.5,25.3,25.3,29.7,35.a,d,10,8,3,c,10,8,3.2,35.b,138.8,17.9,9.17,7,2b,a.44,7.1,2,2d,3.2,2.1,18,49.7,a.2f,14,3.4,22.2,1c.4,2.3f,39.3,15.1,33,3.4,9,4,1e.1,4.3,b.6,a.6,41.1f,28.3,d.8,37.2,1e.1,1c.4,1b.6,5.b,8.4f,4a.36,34.c,34.6,2f.7,b.5,27.2,1e.7,3.cf,20,2b,4.1,3.f,4.36,2d.7,2b.15,1b.25,1d.13,18.8,4f.3,25.8,3f,6.c,1a.6,b.5,36,13.7,28.8,61,15.a,13,30.3d,8,2,5,10,c.5,3c.4,b.5,5,9.1,3.1,17,8,3,6,b.1,3.1,4.1,2.5,2.4,8.1,8.2,6.a,b,2.1,2,27,b,2.1,2,5,b,3.7,3.1c,5d,6.1d,49.7,b.a5,37.1,27.21,46.a,b.5,e.12,3b.5,b.5,15.1b,1c.1,10.3,18.b8,3d.63,54.b,9.1,2.1,9,3,1f,3.1,d.8,b.45,9.1,2f.1,c.1a,49.7,54.c,4a.6,b.b5,23.d,b.5,a,2e,f.9,1e.2,21.1,17,f.48,8,3,2d.2,2,3,a.7,b.5,7,3,26,3,7.6,b.135,1a.6,12,2a.2,1e.54,2.e,33.c,39c.65,70,6.a,c5.a4b,64.c,431.f,17.9,f9c.4,248.1ab8,3b.6c5,23a.6,20,b.3,52,b.5,1f.1,7.9,47.9,b,8,16.4,14.1af,3b.c5,5c.64,4c.3,3a.6,12.3f,6.a,3.d,17f9.7,4d7.28,b.22e6,5,8,3,124.e,2.1c,4.1,2.d,5.7,18d.903,6c.4,e.2,a.6,b.1,5.f5f,fb.5,1b5.4b,2f.1,18.8,75.3b,f7.9,28.1,4b.7,71.14,47.79,15.b,15.b,58.8,1a.86,56,48,3.1,2.1,3.1,5,d,2,8,42,5.1,9,8,1d,5,6,2.2,8,155.1,125.1,2bf.e,6,10.44f,20.5,7.d4,8,12.1,8,3,6.4,3f.20,2.6f,2e.2,f.1,b.3,3.13f,20.10,3b.4,2.1cf,2b.d5,2c.3,2.1df,8,5,3,10,c6.1,11.28,4d.3,b.3,3.310,45.4b,3e.c1,5,1c,3,2.1,2,b,5,2,2.5,2.3,2,2,2,4,3,2.1,2,2,2,2,2,3,2.1,5,8,5,5,2,b,12.4,4,6,12.33,3.10d,2d.3,65.b,10.1,10,10,26.9,af.37,1e.c,2d.3,a.6,3.d,7.99,3d9.3,12.2,e.2,78.3,60.5,d.3,2.e,d.3,39.7,b.5,29.7,1f.1,d.3,3.3d,155.b,f.1,e.2,b.4,39.6,10.1,c.5,a.6,94,67.405,a6e1.1f,103b.5,df.1,1683.d,1d32.e,26f.9a1,21f.5e1,134c.4,1061.add4f,f1.2fe0f';
const ND_TABLE = '30.9,627.9,87.9,c7.9,19d.9,77.9,77.9,77.9,77.9,77.9,77.9,77.9,77.9,77.9,61.9,77.9,47.9,117.9,47.9,747.9,27.9,12d.9,81.9,a7.9,7.9,b7.9,57.9,87.9,7.9,89c7.9,2a7.9,27.9,c7.9,17.9,57.9,197.9,5317.9,587.9,887.9,7.9,31d.9,81.9,3d.9,91.9,117.9,157.9,77.9,177.9,67.9,7.13,4d.9,1a7.9,67.9,297.9,57.9,f7.9,47.9,1a7.9,41d7.9,927.9,57.9,87.9,217.9,5f77.9,ad5.31,941.9,1a7.9,1f7.9,f8.9,356.9,1297.9';

// ---------------------------------------------------------------- Python bits

export class PyError extends Error {
  constructor(type, msg) {
    super(msg);
    this.type = type;
    this.name = type;
  }
}

export class PyFloat {
  constructor(value) { this.value = value; }
  valueOf() { return this.value; }
}

export class PyTuple extends Array {}

export class PyDate {
  constructor(year, month, day) { this.year = year; this.month = month; this.day = day; }
}

export class PyDateTime {
  // tzoffset: null for naive, else the UTC offset in seconds (0 is timezone.utc)
  constructor(year, month, day, hour, minute, second, microsecond, tzoffset) {
    Object.assign(this, { year, month, day, hour, minute, second, microsecond, tzoffset });
  }
}

// Python equality/hash as a Map key: 1 == 1.0 == True, NaN only by identity.
function hkey(k) {
  if (k === null) return 'N';
  switch (typeof k) {
    case 'boolean': return k ? 'i1' : 'i0';
    case 'bigint': return 'i' + k;
    case 'string': return 's' + k;
  }
  if (k instanceof PyFloat) {
    const v = k.value;
    if (Number.isNaN(v)) return k;
    if (Number.isInteger(v)) return 'i' + BigInt(v);
    return 'f' + v;
  }
  if (k instanceof Uint8Array) return 'b' + k.join(',');
  if (k instanceof PyDateTime) {
    if (k.tzoffset === null) return 'n' + [k.year, k.month, k.day, k.hour, k.minute, k.second, k.microsecond];
    const secs = daysFromCivil(k.year, k.month, k.day) * 86400 + k.hour * 3600 + k.minute * 60 + k.second - k.tzoffset;
    return 'a' + secs + '.' + k.microsecond;
  }
  if (k instanceof PyDate) return 'd' + [k.year, k.month, k.day];
  if (k instanceof PyTuple) return 't' + JSON.stringify(Array.from(k, (x) => { const h = hkey(x); return typeof h === 'string' ? h : NaN; }));
  throw new PyError('TypeError', `unhashable type: '${pyTypeName(k)}'`);
}

export class PyDict {
  constructor() { this.map = new Map(); }
  get size() { return this.map.size; }
  get(key) { const e = this.map.get(hkey(key)); return e === undefined ? undefined : e[1]; }
  has(key) { return this.map.has(hkey(key)); }
  set(key, value) {
    const h = hkey(key);
    const e = this.map.get(h);
    if (e) e[1] = value; else this.map.set(h, [key, value]);
  }
  *keys() { for (const e of this.map.values()) yield e[0]; }
  *values() { for (const e of this.map.values()) yield e[1]; }
  *entries() { for (const e of this.map.values()) yield [e[0], e[1]]; }
  [Symbol.iterator]() { return this.entries(); }
}

export class PySet {
  constructor() { this.map = new Map(); }
  get size() { return this.map.size; }
  add(item) { const h = hkey(item); if (!this.map.has(h)) this.map.set(h, item); }
  has(item) { return this.map.has(hkey(item)); }
  *values() { yield* this.map.values(); }
  [Symbol.iterator]() { return this.values(); }
}

function pyTypeName(x) {
  if (x === null) return 'NoneType';
  if (Array.isArray(x)) return x instanceof PyTuple ? 'tuple' : 'list';
  if (x instanceof PyDict) return 'dict';
  if (x instanceof PySet) return 'set';
  return typeof x;
}

function decodeRanges(table) {
  const starts = [], ends = [];
  let prev = 0;
  for (const part of table.split(',')) {
    const [d, len] = part.split('.');
    const a = prev + parseInt(d, 16);
    const b = a + (len ? parseInt(len, 16) : 0);
    starts.push(a); ends.push(b); prev = b;
  }
  return { starts, ends };
}
function inRanges(r, c) {
  let lo = 0, hi = r.starts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (c < r.starts[mid]) hi = mid - 1;
    else if (c > r.ends[mid]) lo = mid + 1;
    else return mid;
  }
  return -1;
}
// Tables taken from CPython 3.14 (Unicode 16.0) so results do not depend on the browser's Unicode.
const NON_PRINTABLE_RANGES = decodeRanges(NP_TABLE);
const DECIMAL_RANGES = decodeRanges(ND_TABLE);
const isPrintable = (c) => inRanges(NON_PRINTABLE_RANGES, c) < 0;
const PY_SPACE = new Set([0x9, 0xa, 0xb, 0xc, 0xd, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000]);

const hex = (n, w) => n.toString(16).padStart(w, '0');

// repr(str)
function pyRepr(s) {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === quote || ch === '\\') out += '\\' + ch;
    else if (ch === '\t') out += '\\t';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (c < 0x20 || c === 0x7f) out += '\\x' + hex(c, 2);
    else if (c < 0x7f || isPrintable(c)) out += ch;
    else if (c <= 0xff) out += '\\x' + hex(c, 2);
    else if (c <= 0xffff) out += '\\u' + hex(c, 4);
    else out += '\\U' + hex(c, 8);
  }
  return out + quote;
}

// _PyUnicode_TransformDecimalAndSpaceToASCII
function toAsciiDigits(s) {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 127) out += ch;
    else if (PY_SPACE.has(c)) out += ' ';
    else {
      const i = inRanges(DECIMAL_RANGES, c);
      out += i < 0 ? '?' : String((c - DECIMAL_RANGES.starts[i]) % 10);
    }
  }
  return out;
}
const asciiStrip = (s) => s.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, '');

// int(s, base) for the bases PyYAML uses (2, 8, 10, 16); s never holds '_' here.
function pyInt(s, base) {
  const bad = () => new PyError('ValueError',
    `invalid literal for int() with base ${base}: ${Array.from(pyRepr(s)).slice(0, 200).join('')}`);
  let t = toAsciiDigits(s);
  let i = 0;
  while (i < t.length && ' \t\n\v\f\r'.includes(t[i])) i++;
  let neg = false;
  if (t[i] === '+') i++;
  else if (t[i] === '-') { i++; neg = true; }
  if (t[i] === '0' && t[i + 1] !== undefined && ((base === 16 && 'xX'.includes(t[i + 1])) ||
      (base === 8 && 'oO'.includes(t[i + 1])) || (base === 2 && 'bB'.includes(t[i + 1])))) i += 2;
  const start = i;
  while (i < t.length && digitValue(t[i]) < base) i++;
  const digits = t.slice(start, i);
  if (base === 10 && digits.length > 4300) {
    throw new PyError('ValueError', `Exceeds the limit (4300 digits) for integer string conversion: value has ${digits.length} digits; use sys.set_int_max_str_digits() to increase the limit`);
  }
  if (!digits.length) throw bad();
  while (i < t.length && ' \t\n\v\f\r'.includes(t[i])) i++;
  if (i !== t.length) throw bad();
  const prefix = { 2: '0b', 8: '0o', 10: '', 16: '0x' }[base];
  const v = BigInt(prefix + digits);
  return neg ? -v : v;
}
function digitValue(ch) {
  const c = ch.charCodeAt(0);
  if (c >= 48 && c <= 57) return c - 48;
  if (c >= 97 && c <= 122) return c - 87;
  if (c >= 65 && c <= 90) return c - 55;
  return 37;
}

// float(s)
function pyFloat(s) {
  const t = asciiStrip(toAsciiDigits(s));
  const m = /^([+-]?)(?:(inf|infinity|nan)|((?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?))$/i.exec(t);
  if (!m) throw new PyError('ValueError', `could not convert string to float: ${pyRepr(s)}`);
  const sign = m[1] === '-' ? -1 : 1;
  if (m[2]) return m[2].toLowerCase() === 'nan' ? NaN : sign * Infinity;
  return sign * Number(m[3]);
}

// repr(float)
function pyFloatRepr(x) {
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const sign = x < 0 ? '-' : '';
  const [m, e] = Math.abs(x).toExponential().split('e');
  const exp = Number(e);
  const digits = m.replace('.', '');
  if (exp >= -4 && exp < 16) {
    if (exp < 0) return sign + '0.' + '0'.repeat(-exp - 1) + digits;
    if (digits.length <= exp + 1) return sign + digits + '0'.repeat(exp + 1 - digits.length) + '.0';
    return sign + digits.slice(0, exp + 1) + '.' + digits.slice(exp + 1);
  }
  return sign + digits[0] + (digits.length > 1 ? '.' + digits.slice(1) : '') +
    'e' + (exp < 0 ? '-' : '+') + String(Math.abs(exp)).padStart(2, '0');
}

// bytes(codes).decode('utf-8') error text, or the decoded string
function utf8Decode(bytes) {
  const n = bytes.length;
  let out = '';
  const err = (start, end, reason) => {
    const where = end - start === 1
      ? `can't decode byte 0x${hex(bytes[start], 2)} in position ${start}`
      : `can't decode bytes in position ${start}-${end - 1}`;
    return { error: `'utf-8' codec ${where}: ${reason}` };
  };
  const cont = (b) => b >= 0x80 && b <= 0xbf;
  let s = 0;
  while (s < n) {
    const ch = bytes[s];
    if (ch < 0x80) { out += String.fromCharCode(ch); s += 1; continue; }
    if (ch < 0xc2) return err(s, s + 1, 'invalid start byte');
    if (ch < 0xe0) {
      if (n - s < 2) return err(s, n, 'unexpected end of data');
      if (!cont(bytes[s + 1])) return err(s, s + 1, 'invalid continuation byte');
      out += String.fromCodePoint(((ch & 0x1f) << 6) | (bytes[s + 1] & 0x3f)); s += 2; continue;
    }
    if (ch < 0xf0) {
      if (n - s < 3) {
        if (n - s >= 2) {
          const ch2 = bytes[s + 1];
          if (!cont(ch2) || (ch2 < 0xa0 ? ch === 0xe0 : ch === 0xed)) return err(s, s + 1, 'invalid continuation byte');
        }
        return err(s, n, 'unexpected end of data');
      }
      const ch2 = bytes[s + 1], ch3 = bytes[s + 2];
      if (!cont(ch2)) return err(s, s + 1, 'invalid continuation byte');
      if (ch === 0xe0 ? ch2 < 0xa0 : (ch === 0xed && ch2 >= 0xa0)) return err(s, s + 1, 'invalid continuation byte');
      if (!cont(ch3)) return err(s, s + 2, 'invalid continuation byte');
      out += String.fromCodePoint(((ch & 0x0f) << 12) | ((ch2 & 0x3f) << 6) | (ch3 & 0x3f)); s += 3; continue;
    }
    if (ch < 0xf5) {
      if (n - s < 4) {
        if (n - s >= 2) {
          const ch2 = bytes[s + 1];
          if (!cont(ch2) || (ch2 < 0x90 ? ch === 0xf0 : ch === 0xf4)) return err(s, s + 1, 'invalid continuation byte');
          if (n - s >= 3 && !cont(bytes[s + 2])) return err(s, s + 2, 'invalid continuation byte');
        }
        return err(s, n, 'unexpected end of data');
      }
      const ch2 = bytes[s + 1], ch3 = bytes[s + 2], ch4 = bytes[s + 3];
      if (!cont(ch2)) return err(s, s + 1, 'invalid continuation byte');
      if (ch === 0xf0 ? ch2 < 0x90 : (ch === 0xf4 && ch2 >= 0x90)) return err(s, s + 1, 'invalid continuation byte');
      if (!cont(ch3)) return err(s, s + 2, 'invalid continuation byte');
      if (!cont(ch4)) return err(s, s + 3, 'invalid continuation byte');
      out += String.fromCodePoint(((ch & 0x07) << 18) | ((ch2 & 0x3f) << 12) | ((ch3 & 0x3f) << 6) | (ch4 & 0x3f)); s += 4; continue;
    }
    return err(s, s + 1, 'invalid start byte');
  }
  return { value: out };
}

// binascii.a2b_base64(data, strict_mode=False); returns bytes or {error}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function a2bBase64(ascii) {
  // CPython 3.14 non-strict: '=' never stops decoding; trailing pads are checked at the end
  const out = [];
  let quad_pos = 0, leftchar = 0, pads = 0;
  for (let i = 0; i < ascii.length; i++) {
    const c = ascii[i];
    if (c === '=') { pads++; continue; }
    const v = B64.indexOf(c);
    if (v < 0) continue;
    pads = 0;
    switch (quad_pos) {
      case 0: quad_pos = 1; leftchar = v; break;
      case 1: quad_pos = 2; out.push(((leftchar << 2) | (v >> 4)) & 0xff); leftchar = v & 0x0f; break;
      case 2: quad_pos = 3; out.push(((leftchar << 4) | (v >> 2)) & 0xff); leftchar = v & 0x03; break;
      case 3: quad_pos = 0; out.push(((leftchar << 6) | v) & 0xff); leftchar = 0; break;
    }
  }
  if (quad_pos === 1) {
    return { error: `Invalid base64-encoded string: number of data characters (${Math.floor(out.length / 3) * 4 + 1}) cannot be 1 more than a multiple of 4` };
  }
  if (quad_pos !== 0 && quad_pos + pads < 4) return { error: 'Incorrect padding' };
  return new Uint8Array(out);
}

// days since 1970-01-01 in the proleptic Gregorian calendar
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
const isLeap = (y) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function checkDate(year, month, day) {
  if (year < 1 || year > 9999) throw new PyError('ValueError', `year must be in 1..9999, not ${year}`);
  if (month < 1 || month > 12) throw new PyError('ValueError', `month must be in 1..12, not ${month}`);
  const dim = month === 2 && isLeap(year) ? 29 : DAYS_IN_MONTH[month];
  if (day < 1 || day > dim) throw new PyError('ValueError', `day ${day} must be in range 1..${dim} for month ${month} in year ${year}`);
}
function timedeltaRepr(totalSeconds) {
  const days = Math.floor(totalSeconds / 86400);
  const seconds = totalSeconds - days * 86400;
  const parts = [];
  if (days) parts.push(`days=${days}`);
  if (seconds) parts.push(`seconds=${seconds}`);
  return `datetime.timedelta(${parts.length ? parts.join(', ') : '0'})`;
}
function dateRepr(d) { return `datetime.date(${d.year}, ${d.month}, ${d.day})`; }
function datetimeRepr(d) {
  const f = [d.year, d.month, d.day, d.hour, d.minute];
  if (d.microsecond) f.push(d.second, d.microsecond);
  else if (d.second) f.push(d.second);
  let s = `datetime.datetime(${f.join(', ')}`;
  if (d.tzoffset !== null) {
    s += ', tzinfo=' + (d.tzoffset === 0 ? 'datetime.timezone.utc' : `datetime.timezone(${timedeltaRepr(d.tzoffset)})`);
  }
  return s + ')';
}

// ---------------------------------------------------------------- frames
// Python raises RecursionError past 1000 frames. Every ported Python function
// below counts as one frame, so deep nesting fails where CPython fails.
// shortcut: assumes safe_load is called from one function under <module> (as
// the test oracle does); a deeper caller stack in Python fails a little sooner.
const RECURSION_LIMIT = 1000;
const BASE_FRAMES = 4; // <module>, caller, yaml.safe_load, yaml.load
let DEPTH = 0;
function enter() {
  if (++DEPTH > RECURSION_LIMIT) {
    DEPTH--;
    throw new PyError('RecursionError', 'maximum recursion depth exceeded');
  }
}
function frame() { enter(); DEPTH--; } // a Python __init__ that calls nothing

function counted(fn) {
  return function (...args) {
    enter();
    try { return fn.apply(this, args); } finally { DEPTH--; }
  };
}
const GEN = Symbol('generator');
function countedGen(fn) {
  return function (...args) {
    const g = fn.apply(this, args);
    return {
      [GEN]: true,
      next() { enter(); try { return g.next(); } finally { DEPTH--; } },
      [Symbol.iterator]() { return this; },
    };
  };
}

// ---------------------------------------------------------------- error.py

class Mark {
  constructor(name, index, line, column, buffer, pointer) {
    frame();
    this.name = name;
    this.index = index;
    this.line = line;
    this.column = column;
    this.buffer = buffer;
    this.pointer = pointer;
  }

  get_snippet(indent = 4, max_length = 75) {
    if (this.buffer === null) return null;
    let head = '';
    let start = this.pointer;
    while (start > 0 && !'\0\r\n\x85\u2028\u2029'.includes(this.buffer[start - 1])) {
      start -= 1;
      if (this.pointer - start > max_length / 2 - 1) {
        head = ' ... ';
        start += 5;
        break;
      }
    }
    let tail = '';
    let end = this.pointer;
    while (end < this.buffer.length && !'\0\r\n\x85\u2028\u2029'.includes(this.buffer[end])) {
      end += 1;
      if (end - this.pointer > max_length / 2 - 1) {
        tail = ' ... ';
        end -= 5;
        break;
      }
    }
    const snippet = this.buffer.slice(start, end).join('');
    return sp(indent) + head + snippet + tail + '\n' +
      sp(indent + this.pointer - start + head.length) + '^';
  }

  toString() {
    const snippet = this.get_snippet();
    let where = `  in "${this.name}", line ${this.line + 1}, column ${this.column + 1}`;
    if (snippet !== null) where += ':\n' + snippet;
    return where;
  }
}
const sp = (n) => (n > 0 ? ' '.repeat(n) : '');

// MarkedYAMLError(context, context_mark, problem, problem_mark, note); str() computed eagerly
function marked(type, context = null, context_mark = null, problem = null, problem_mark = null, note = null) {
  frame();
  const lines = [];
  if (context !== null) lines.push(context);
  if (context_mark !== null &&
      (problem === null || problem_mark === null ||
       context_mark.name !== problem_mark.name ||
       context_mark.line !== problem_mark.line ||
       context_mark.column !== problem_mark.column)) {
    lines.push(String(context_mark));
  }
  if (problem !== null) lines.push(problem);
  if (problem_mark !== null) lines.push(String(problem_mark));
  if (note !== null) lines.push(note);
  return new PyError(type, lines.join('\n'));
}

// ---------------------------------------------------------------- tokens.py, events.py, nodes.py

const TOKEN_IDS = {
  DirectiveToken: '<directive>', DocumentStartToken: '<document start>',
  DocumentEndToken: '<document end>', StreamStartToken: '<stream start>',
  StreamEndToken: '<stream end>', BlockSequenceStartToken: '<block sequence start>',
  BlockMappingStartToken: '<block mapping start>', BlockEndToken: '<block end>',
  FlowSequenceStartToken: '[', FlowMappingStartToken: '{', FlowSequenceEndToken: ']',
  FlowMappingEndToken: '}', KeyToken: '?', ValueToken: ':', BlockEntryToken: '-',
  FlowEntryToken: ',', AliasToken: '<alias>', AnchorToken: '<anchor>', TagToken: '<tag>',
  ScalarToken: '<scalar>',
};
class Token {
  constructor(kind, start_mark, end_mark, fields) {
    frame();
    this.kind = kind;
    this.id = TOKEN_IDS[kind];
    this.start_mark = start_mark;
    this.end_mark = end_mark;
    if (fields) Object.assign(this, fields);
  }
}
const tok = (kind) => (start_mark, end_mark) => new Token(kind, start_mark, end_mark);
const StreamEndToken = tok('StreamEndToken');
const DocumentStartToken = tok('DocumentStartToken');
const DocumentEndToken = tok('DocumentEndToken');
const BlockSequenceStartToken = tok('BlockSequenceStartToken');
const BlockMappingStartToken = tok('BlockMappingStartToken');
const BlockEndToken = tok('BlockEndToken');
const FlowSequenceStartToken = tok('FlowSequenceStartToken');
const FlowMappingStartToken = tok('FlowMappingStartToken');
const FlowSequenceEndToken = tok('FlowSequenceEndToken');
const FlowMappingEndToken = tok('FlowMappingEndToken');
const KeyToken = tok('KeyToken');
const ValueToken = tok('ValueToken');
const BlockEntryToken = tok('BlockEntryToken');
const FlowEntryToken = tok('FlowEntryToken');
const AliasToken = (value, start_mark, end_mark) => new Token('AliasToken', start_mark, end_mark, { value });
const AnchorToken = (value, start_mark, end_mark) => new Token('AnchorToken', start_mark, end_mark, { value });
const TagToken = (value, start_mark, end_mark) => new Token('TagToken', start_mark, end_mark, { value });
// vid: the identity of Python's str object (see joinChunks)
const ScalarToken = ([value, vid], plain, start_mark, end_mark, style = null) =>
  new Token('ScalarToken', start_mark, end_mark, { value, vid, plain, style });

class Event {
  constructor(kind, start_mark, end_mark, fields) {
    frame();
    this.kind = kind;
    this.start_mark = start_mark;
    this.end_mark = end_mark;
    if (fields) Object.assign(this, fields);
  }
}
const ScalarEvent = (anchor, tag, implicit, value, vid, start_mark, end_mark, style = null) =>
  new Event('ScalarEvent', start_mark, end_mark, { anchor, tag, implicit, value, vid, style });

class Node {
  constructor(kind, tag, value, start_mark, end_mark, extra) {
    frame();
    this.kind = kind;
    this.id = { ScalarNode: 'scalar', SequenceNode: 'sequence', MappingNode: 'mapping' }[kind];
    this.tag = tag;
    this.value = value;
    this.start_mark = start_mark;
    this.end_mark = end_mark;
    Object.assign(this, extra);
  }
}

class SimpleKey {
  constructor(token_number, required, index, line, column, mark) {
    frame();
    Object.assign(this, { token_number, required, index, line, column, mark });
  }
}

// ''.join(chunks) plus the identity of the result: CPython returns the lone
// chunk itself, and every 1-char latin-1 str and '' are shared singletons.
// shortcut: a lone '\u2028'/'\u2029' escape constant is also shared in CPython
// but gets a fresh identity here; matters only for a merge key that is exactly that.
function joinChunks(chunks) {
  const value = chunks.join('');
  if (value === '') return [value, 'E'];
  if (chunks.length === 1 && value.length === 1 && value.charCodeAt(0) < 256) return [value, 'c' + value];
  return [value, {}];
}

const inn = (ch, s) => s.includes(ch);
// value[0], raising IndexError on '' like Python
const first = (s) => { if (s === '') throw new PyError('IndexError', 'string index out of range'); return s[0]; };
const extend = (list, items) => { for (const x of items) list.push(x); };

// ---------------------------------------------------------------- resolver.py tables

// Python's `$` also matches before a final '\n'.
const IMPLICIT_RESOLVERS = new Map();
function add_implicit_resolver(tag, regexp, first) {
  for (const ch of first) {
    if (!IMPLICIT_RESOLVERS.has(ch)) IMPLICIT_RESOLVERS.set(ch, []);
    IMPLICIT_RESOLVERS.get(ch).push([tag, regexp]);
  }
}
add_implicit_resolver('tag:yaml.org,2002:bool',
  /^(?:yes|Yes|YES|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)(?=\n?$)/,
  [...'yYnNtTfFoO']);
add_implicit_resolver('tag:yaml.org,2002:float',
  /^(?:[-+]?(?:[0-9][0-9_]*)\.[0-9_]*(?:[eE][-+][0-9]+)?|\.[0-9][0-9_]*(?:[eE][-+][0-9]+)?|[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))(?=\n?$)/,
  [...'-+0123456789.']);
add_implicit_resolver('tag:yaml.org,2002:int',
  /^(?:[-+]?0b[0-1_]+|[-+]?0[0-7_]+|[-+]?(?:0|[1-9][0-9_]*)|[-+]?0x[0-9a-fA-F_]+|[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+)(?=\n?$)/,
  [...'-+0123456789']);
add_implicit_resolver('tag:yaml.org,2002:merge', /^(?:<<)(?=\n?$)/, ['<']);
add_implicit_resolver('tag:yaml.org,2002:null', /^(?:~|null|Null|NULL|)(?=\n?$)/, ['~', 'n', 'N', '']);
add_implicit_resolver('tag:yaml.org,2002:timestamp',
  /^(?:[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]|[0-9][0-9][0-9][0-9]-[0-9][0-9]?-[0-9][0-9]?(?:[Tt]|[ \t]+)[0-9][0-9]?:[0-9][0-9]:[0-9][0-9](?:\.[0-9]*)?(?:[ \t]*(?:Z|[-+][0-9][0-9]?(?::[0-9][0-9])?))?)(?=\n?$)/,
  [...'0123456789']);
add_implicit_resolver('tag:yaml.org,2002:value', /^(?:=)(?=\n?$)/, ['=']);
add_implicit_resolver('tag:yaml.org,2002:yaml', /^(?:!|&|\*)(?=\n?$)/, [...'!&*']);

const TIMESTAMP_REGEXP = /^(?<year>[0-9][0-9][0-9][0-9])-(?<month>[0-9][0-9]?)-(?<day>[0-9][0-9]?)(?:(?:[Tt]|[ \t]+)(?<hour>[0-9][0-9]?):(?<minute>[0-9][0-9]):(?<second>[0-9][0-9])(?:\.(?<fraction>[0-9]*))?(?:[ \t]*(?<tz>Z|(?<tz_sign>[-+])(?<tz_hour>[0-9][0-9]?)(?::(?<tz_minute>[0-9][0-9]))?))?)?(?=\n?$)/;

const NON_PRINTABLE = /[^\x09\x0A\x0D\x20-\x7E\x85\xA0-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;

const ESCAPE_REPLACEMENTS = {
  '0': '\0', 'a': '\x07', 'b': '\x08', 't': '\x09', '\t': '\x09', 'n': '\x0A',
  'v': '\x0B', 'f': '\x0C', 'r': '\x0D', 'e': '\x1B', ' ': '\x20', '"': '"',
  '\\': '\\', '/': '/', 'N': '\x85', '_': '\xA0', 'L': '\u2028', 'P': '\u2029',
};
const ESCAPE_CODES = { 'x': 2, 'u': 4, 'U': 8 };
const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);

const DEFAULT_TAGS = new Map([['!', '!'], ['!!', 'tag:yaml.org,2002:']]);

const NAN_VALUE = new PyFloat(NaN); // SafeConstructor.nan_value: one shared object
const BOOL_VALUES = { yes: true, no: false, true: true, false: false, on: true, off: false };

// ---------------------------------------------------------------- the loader

class SafeLoader {
  constructor(stream) {
    this.reader_init(stream);
    this.scanner_init();
    this.parser_init();
    this.composer_init();
    this.constructor_init();
  }

  // ------------------------------------------------------------ reader.py

  reader_init(stream) {
    this.name = null;
    this.stream = null;
    this.stream_pointer = 0;
    this.eof = true;
    this.buffer = [];
    this.pointer = 0;
    this.raw_buffer = null;
    this.raw_decode = null;
    this.encoding = null;
    this.index = 0;
    this.line = 0;
    this.column = 0;
    // isinstance(stream, str): the only input this port takes
    this.name = '<unicode string>';
    this.check_printable(stream);
    this.buffer = Array.from(stream); // one entry per code point, as Python indexes
    this.buffer.push('\0');
  }

  peek(index = 0) {
    let ch = this.buffer[this.pointer + index];
    if (ch === undefined) {
      this.update(index + 1);
      ch = this.buffer[this.pointer + index];
      if (ch === undefined) throw new PyError('IndexError', 'string index out of range');
    }
    return ch;
  }

  prefix(length = 1) {
    if (this.pointer + length >= this.buffer.length) this.update(length);
    return this.buffer.slice(this.pointer, this.pointer + length).join('');
  }

  forward(length = 1) {
    if (this.pointer + length + 1 >= this.buffer.length) this.update(length + 1);
    while (length) {
      const ch = this.buffer[this.pointer];
      if (ch === undefined) throw new PyError('IndexError', 'string index out of range');
      this.pointer += 1;
      this.index += 1;
      if (inn(ch, '\n\x85\u2028\u2029') ||
          (ch === '\r' && this.buffer[this.pointer] !== '\n')) {
        this.line += 1;
        this.column = 0;
      } else if (ch !== '\uFEFF') {
        this.column += 1;
      }
      length -= 1;
    }
  }

  get_mark() {
    return new Mark(this.name, this.index, this.line, this.column, this.buffer, this.pointer);
  }

  check_printable(data) {
    const match = NON_PRINTABLE.exec(data);
    if (match) {
      const character = match[0].codePointAt(0);
      const position = this.index + (this.buffer.length - this.pointer) + Array.from(data.slice(0, match.index)).length;
      frame(); // ReaderError.__init__
      throw new PyError('ReaderError',
        `unacceptable character #x${hex(character, 4)}: special characters are not allowed\n` +
        `  in "${this.name}", position ${position}`);
    }
  }

  update(length) {
    if (this.raw_buffer === null) return;
  }

  // ------------------------------------------------------------ scanner.py

  scanner_init() {
    this.done = false;
    this.flow_level = 0;
    this.tokens = [];
    this.fetch_stream_start();
    this.tokens_taken = 0;
    this.indent = -1;
    this.indents = [];
    this.allow_simple_key = true;
    this.possible_simple_keys = new Map();
  }

  check_token(...choices) {
    while (this.need_more_tokens()) this.fetch_more_tokens();
    if (this.tokens.length) {
      if (!choices.length) return true;
      for (const choice of choices) {
        if (this.tokens[0].kind === choice) return true;
      }
    }
    return false;
  }

  peek_token() {
    while (this.need_more_tokens()) this.fetch_more_tokens();
    if (this.tokens.length) return this.tokens[0];
    return null;
  }

  get_token() {
    while (this.need_more_tokens()) this.fetch_more_tokens();
    if (this.tokens.length) {
      this.tokens_taken += 1;
      return this.tokens.shift();
    }
    return null;
  }

  need_more_tokens() {
    if (this.done) return false;
    if (!this.tokens.length) return true;
    this.stale_possible_simple_keys();
    if (this.next_possible_simple_key() === this.tokens_taken) return true;
    return null;
  }

  fetch_more_tokens() {
    this.scan_to_next_token();
    this.stale_possible_simple_keys();
    this.unwind_indent(this.column);
    const ch = this.peek();
    if (ch === '\0') return this.fetch_stream_end();
    if (ch === '%' && this.check_directive()) return this.fetch_directive();
    if (ch === '-' && this.check_document_start()) return this.fetch_document_start();
    if (ch === '.' && this.check_document_end()) return this.fetch_document_end();
    if (ch === '[') return this.fetch_flow_sequence_start();
    if (ch === '{') return this.fetch_flow_mapping_start();
    if (ch === ']') return this.fetch_flow_sequence_end();
    if (ch === '}') return this.fetch_flow_mapping_end();
    if (ch === ',') return this.fetch_flow_entry();
    if (ch === '-' && this.check_block_entry()) return this.fetch_block_entry();
    if (ch === '?' && this.check_key()) return this.fetch_key();
    if (ch === ':' && this.check_value()) return this.fetch_value();
    if (ch === '*') return this.fetch_alias();
    if (ch === '&') return this.fetch_anchor();
    if (ch === '!') return this.fetch_tag();
    if (ch === '|' && !this.flow_level) return this.fetch_literal();
    if (ch === '>' && !this.flow_level) return this.fetch_folded();
    if (ch === "'") return this.fetch_single();
    if (ch === '"') return this.fetch_double();
    if (this.check_plain()) return this.fetch_plain();
    throw marked('ScannerError', 'while scanning for the next token', null,
      `found character ${pyRepr(ch)} that cannot start any token`, this.get_mark());
  }

  next_possible_simple_key() {
    let min_token_number = null;
    for (const key of this.possible_simple_keys.values()) {
      if (min_token_number === null || key.token_number < min_token_number) min_token_number = key.token_number;
    }
    return min_token_number;
  }

  stale_possible_simple_keys() {
    for (const level of [...this.possible_simple_keys.keys()]) {
      const key = this.possible_simple_keys.get(level);
      if (key.line !== this.line || this.index - key.index > 1024) {
        if (key.required) {
          throw marked('ScannerError', 'while scanning a simple key', key.mark,
            "could not find expected ':'", this.get_mark());
        }
        this.possible_simple_keys.delete(level);
      }
    }
  }

  save_possible_simple_key() {
    const required = !this.flow_level && this.indent === this.column;
    if (this.allow_simple_key) {
      this.remove_possible_simple_key();
      const token_number = this.tokens_taken + this.tokens.length;
      const key = new SimpleKey(token_number, required, this.index, this.line, this.column, this.get_mark());
      this.possible_simple_keys.set(this.flow_level, key);
    }
  }

  remove_possible_simple_key() {
    if (this.possible_simple_keys.has(this.flow_level)) {
      const key = this.possible_simple_keys.get(this.flow_level);
      if (key.required) {
        throw marked('ScannerError', 'while scanning a simple key', key.mark,
          "could not find expected ':'", this.get_mark());
      }
      this.possible_simple_keys.delete(this.flow_level);
    }
  }

  unwind_indent(column) {
    if (this.flow_level) return;
    while (this.indent > column) {
      const mark = this.get_mark();
      this.indent = this.indents.pop();
      this.tokens.push(BlockEndToken(mark, mark));
    }
  }

  add_indent(column) {
    if (this.indent < column) {
      this.indents.push(this.indent);
      this.indent = column;
      return true;
    }
    return false;
  }

  fetch_stream_start() {
    const mark = this.get_mark();
    this.tokens.push(new Token('StreamStartToken', mark, mark, { encoding: this.encoding }));
  }

  fetch_stream_end() {
    this.unwind_indent(-1);
    this.remove_possible_simple_key();
    this.allow_simple_key = false;
    this.possible_simple_keys = new Map();
    const mark = this.get_mark();
    this.tokens.push(StreamEndToken(mark, mark));
    this.done = true;
  }

  fetch_directive() {
    this.unwind_indent(-1);
    this.remove_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_directive());
  }

  fetch_document_start() { this.fetch_document_indicator(DocumentStartToken); }

  fetch_document_end() { this.fetch_document_indicator(DocumentEndToken); }

  fetch_document_indicator(TokenClass) {
    this.unwind_indent(-1);
    this.remove_possible_simple_key();
    this.allow_simple_key = false;
    const start_mark = this.get_mark();
    this.forward(3);
    const end_mark = this.get_mark();
    this.tokens.push(TokenClass(start_mark, end_mark));
  }

  fetch_flow_sequence_start() { this.fetch_flow_collection_start(FlowSequenceStartToken); }

  fetch_flow_mapping_start() { this.fetch_flow_collection_start(FlowMappingStartToken); }

  fetch_flow_collection_start(TokenClass) {
    this.save_possible_simple_key();
    this.flow_level += 1;
    this.allow_simple_key = true;
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(TokenClass(start_mark, end_mark));
  }

  fetch_flow_sequence_end() { this.fetch_flow_collection_end(FlowSequenceEndToken); }

  fetch_flow_mapping_end() { this.fetch_flow_collection_end(FlowMappingEndToken); }

  fetch_flow_collection_end(TokenClass) {
    this.remove_possible_simple_key();
    this.flow_level -= 1;
    this.allow_simple_key = false;
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(TokenClass(start_mark, end_mark));
  }

  fetch_flow_entry() {
    this.allow_simple_key = true;
    this.remove_possible_simple_key();
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(FlowEntryToken(start_mark, end_mark));
  }

  fetch_block_entry() {
    if (!this.flow_level) {
      if (!this.allow_simple_key) {
        throw marked('ScannerError', null, null, 'sequence entries are not allowed here', this.get_mark());
      }
      if (this.add_indent(this.column)) {
        const mark = this.get_mark();
        this.tokens.push(BlockSequenceStartToken(mark, mark));
      }
    }
    this.allow_simple_key = true;
    this.remove_possible_simple_key();
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(BlockEntryToken(start_mark, end_mark));
  }

  fetch_key() {
    if (!this.flow_level) {
      if (!this.allow_simple_key) {
        throw marked('ScannerError', null, null, 'mapping keys are not allowed here', this.get_mark());
      }
      if (this.add_indent(this.column)) {
        const mark = this.get_mark();
        this.tokens.push(BlockMappingStartToken(mark, mark));
      }
    }
    this.allow_simple_key = !this.flow_level;
    this.remove_possible_simple_key();
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(KeyToken(start_mark, end_mark));
  }

  fetch_value() {
    if (this.possible_simple_keys.has(this.flow_level)) {
      const key = this.possible_simple_keys.get(this.flow_level);
      this.possible_simple_keys.delete(this.flow_level);
      this.tokens.splice(key.token_number - this.tokens_taken, 0, KeyToken(key.mark, key.mark));
      if (!this.flow_level) {
        if (this.add_indent(key.column)) {
          this.tokens.splice(key.token_number - this.tokens_taken, 0, BlockMappingStartToken(key.mark, key.mark));
        }
      }
      this.allow_simple_key = false;
    } else {
      if (!this.flow_level) {
        if (!this.allow_simple_key) {
          throw marked('ScannerError', null, null, 'mapping values are not allowed here', this.get_mark());
        }
      }
      if (!this.flow_level) {
        if (this.add_indent(this.column)) {
          const mark = this.get_mark();
          this.tokens.push(BlockMappingStartToken(mark, mark));
        }
      }
      this.allow_simple_key = !this.flow_level;
      this.remove_possible_simple_key();
    }
    const start_mark = this.get_mark();
    this.forward();
    const end_mark = this.get_mark();
    this.tokens.push(ValueToken(start_mark, end_mark));
  }

  fetch_alias() {
    this.save_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_anchor(AliasToken));
  }

  fetch_anchor() {
    this.save_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_anchor(AnchorToken));
  }

  fetch_tag() {
    this.save_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_tag());
  }

  fetch_literal() { this.fetch_block_scalar('|'); }

  fetch_folded() { this.fetch_block_scalar('>'); }

  fetch_block_scalar(style) {
    this.allow_simple_key = true;
    this.remove_possible_simple_key();
    this.tokens.push(this.scan_block_scalar(style));
  }

  fetch_single() { this.fetch_flow_scalar("'"); }

  fetch_double() { this.fetch_flow_scalar('"'); }

  fetch_flow_scalar(style) {
    this.save_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_flow_scalar(style));
  }

  fetch_plain() {
    this.save_possible_simple_key();
    this.allow_simple_key = false;
    this.tokens.push(this.scan_plain());
  }

  check_directive() {
    if (this.column === 0) return true;
    return null;
  }

  check_document_start() {
    if (this.column === 0) {
      if (this.prefix(3) === '---' && inn(this.peek(3), '\0 \t\r\n\x85\u2028\u2029')) return true;
    }
    return null;
  }

  check_document_end() {
    if (this.column === 0) {
      if (this.prefix(3) === '...' && inn(this.peek(3), '\0 \t\r\n\x85\u2028\u2029')) return true;
    }
    return null;
  }

  check_block_entry() {
    return inn(this.peek(1), '\0 \t\r\n\x85\u2028\u2029');
  }

  check_key() {
    if (this.flow_level) return true;
    return inn(this.peek(1), '\0 \t\r\n\x85\u2028\u2029');
  }

  check_value() {
    if (this.flow_level) return true;
    return inn(this.peek(1), '\0 \t\r\n\x85\u2028\u2029');
  }

  check_plain() {
    const ch = this.peek();
    return !inn(ch, '\0 \t\r\n\x85\u2028\u2029-?:,[]{}#&*!|>\'"%@`') ||
      (!inn(this.peek(1), '\0 \t\r\n\x85\u2028\u2029') &&
        (ch === '-' || (!this.flow_level && inn(ch, '?:'))));
  }

  scan_to_next_token() {
    if (this.index === 0 && this.peek() === '\uFEFF') this.forward();
    let found = false;
    while (!found) {
      while (this.peek() === ' ') this.forward();
      if (this.peek() === '#') {
        while (!inn(this.peek(), '\0\r\n\x85\u2028\u2029')) this.forward();
      }
      if (this.scan_line_break()) {
        if (!this.flow_level) this.allow_simple_key = true;
      } else {
        found = true;
      }
    }
  }

  scan_directive() {
    const start_mark = this.get_mark();
    this.forward();
    const name = this.scan_directive_name(start_mark);
    let value = null;
    let end_mark;
    if (name === 'YAML') {
      value = this.scan_yaml_directive_value(start_mark);
      end_mark = this.get_mark();
    } else if (name === 'TAG') {
      value = this.scan_tag_directive_value(start_mark);
      end_mark = this.get_mark();
    } else {
      end_mark = this.get_mark();
      while (!inn(this.peek(), '\0\r\n\x85\u2028\u2029')) this.forward();
    }
    this.scan_directive_ignored_line(start_mark);
    return new Token('DirectiveToken', start_mark, end_mark, { name, value });
  }

  scan_directive_name(start_mark) {
    let length = 0;
    let ch = this.peek(length);
    while (('0' <= ch && ch <= '9') || ('A' <= ch && ch <= 'Z') || ('a' <= ch && ch <= 'z') || inn(ch, '-_')) {
      length += 1;
      ch = this.peek(length);
    }
    if (!length) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected alphabetic or numeric character, but found ${pyRepr(ch)}`, this.get_mark());
    }
    const value = this.prefix(length);
    this.forward(length);
    ch = this.peek();
    if (!inn(ch, '\0 \r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected alphabetic or numeric character, but found ${pyRepr(ch)}`, this.get_mark());
    }
    return value;
  }

  scan_yaml_directive_value(start_mark) {
    while (this.peek() === ' ') this.forward();
    const major = this.scan_yaml_directive_number(start_mark);
    if (this.peek() !== '.') {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected a digit or '.', but found ${pyRepr(this.peek())}`, this.get_mark());
    }
    this.forward();
    const minor = this.scan_yaml_directive_number(start_mark);
    if (!inn(this.peek(), '\0 \r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected a digit or ' ', but found ${pyRepr(this.peek())}`, this.get_mark());
    }
    return [major, minor];
  }

  scan_yaml_directive_number(start_mark) {
    const ch = this.peek();
    if (!('0' <= ch && ch <= '9')) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected a digit, but found ${pyRepr(ch)}`, this.get_mark());
    }
    let length = 0;
    while ('0' <= this.peek(length) && this.peek(length) <= '9') length += 1;
    const value = BigInt(this.prefix(length));
    this.forward(length);
    return value;
  }

  scan_tag_directive_value(start_mark) {
    while (this.peek() === ' ') this.forward();
    const handle = this.scan_tag_directive_handle(start_mark);
    while (this.peek() === ' ') this.forward();
    const prefix = this.scan_tag_directive_prefix(start_mark);
    return [handle, prefix];
  }

  scan_tag_directive_handle(start_mark) {
    const value = this.scan_tag_handle('directive', start_mark);
    const ch = this.peek();
    if (ch !== ' ') {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected ' ', but found ${pyRepr(ch)}`, this.get_mark());
    }
    return value;
  }

  scan_tag_directive_prefix(start_mark) {
    const value = this.scan_tag_uri('directive', start_mark);
    const ch = this.peek();
    if (!inn(ch, '\0 \r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected ' ', but found ${pyRepr(ch)}`, this.get_mark());
    }
    return value;
  }

  scan_directive_ignored_line(start_mark) {
    while (this.peek() === ' ') this.forward();
    if (this.peek() === '#') {
      while (!inn(this.peek(), '\0\r\n\x85\u2028\u2029')) this.forward();
    }
    const ch = this.peek();
    if (!inn(ch, '\0\r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a directive', start_mark,
        `expected a comment or a line break, but found ${pyRepr(ch)}`, this.get_mark());
    }
    this.scan_line_break();
  }

  scan_anchor(TokenClass) {
    const start_mark = this.get_mark();
    const indicator = this.peek();
    const name = indicator === '*' ? 'alias' : 'anchor';
    this.forward();
    let length = 0;
    let ch = this.peek(length);
    while (('0' <= ch && ch <= '9') || ('A' <= ch && ch <= 'Z') || ('a' <= ch && ch <= 'z') || inn(ch, '-_')) {
      length += 1;
      ch = this.peek(length);
    }
    if (!length) {
      throw marked('ScannerError', `while scanning an ${name}`, start_mark,
        `expected alphabetic or numeric character, but found ${pyRepr(ch)}`, this.get_mark());
    }
    const value = this.prefix(length);
    this.forward(length);
    ch = this.peek();
    if (!inn(ch, '\0 \t\r\n\x85\u2028\u2029?:,]}%@`')) {
      throw marked('ScannerError', `while scanning an ${name}`, start_mark,
        `expected alphabetic or numeric character, but found ${pyRepr(ch)}`, this.get_mark());
    }
    const end_mark = this.get_mark();
    return TokenClass(value, start_mark, end_mark);
  }

  scan_tag() {
    const start_mark = this.get_mark();
    let ch = this.peek(1);
    let handle, suffix;
    if (ch === '<') {
      handle = null;
      this.forward(2);
      suffix = this.scan_tag_uri('tag', start_mark);
      if (this.peek() !== '>') {
        throw marked('ScannerError', 'while parsing a tag', start_mark,
          `expected '>', but found ${pyRepr(this.peek())}`, this.get_mark());
      }
      this.forward();
    } else if (inn(ch, '\0 \t\r\n\x85\u2028\u2029')) {
      handle = null;
      suffix = '!';
      this.forward();
    } else {
      let length = 1;
      let use_handle = false;
      while (!inn(ch, '\0 \r\n\x85\u2028\u2029')) {
        if (ch === '!') {
          use_handle = true;
          break;
        }
        length += 1;
        ch = this.peek(length);
      }
      handle = '!';
      if (use_handle) {
        handle = this.scan_tag_handle('tag', start_mark);
      } else {
        handle = '!';
        this.forward();
      }
      suffix = this.scan_tag_uri('tag', start_mark);
    }
    ch = this.peek();
    if (!inn(ch, '\0 \r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a tag', start_mark,
        `expected ' ', but found ${pyRepr(ch)}`, this.get_mark());
    }
    const value = [handle, suffix];
    const end_mark = this.get_mark();
    return TagToken(value, start_mark, end_mark);
  }

  scan_block_scalar(style) {
    const folded = style === '>';
    const chunks = [];
    const start_mark = this.get_mark();
    this.forward();
    const [chomping, increment] = this.scan_block_scalar_indicators(start_mark);
    this.scan_block_scalar_ignored_line(start_mark);
    let min_indent = this.indent + 1;
    if (min_indent < 1) min_indent = 1;
    let breaks, end_mark, indent;
    if (increment === null) {
      let max_indent;
      [breaks, max_indent, end_mark] = this.scan_block_scalar_indentation();
      indent = Math.max(min_indent, max_indent);
    } else {
      indent = min_indent + increment - 1;
      [breaks, end_mark] = this.scan_block_scalar_breaks(indent);
    }
    let line_break = '';
    while (this.column === indent && this.peek() !== '\0') {
      extend(chunks, breaks);
      const leading_non_space = !inn(this.peek(), ' \t');
      let length = 0;
      while (!inn(this.peek(length), '\0\r\n\x85\u2028\u2029')) length += 1;
      chunks.push(this.prefix(length));
      this.forward(length);
      line_break = this.scan_line_break();
      [breaks, end_mark] = this.scan_block_scalar_breaks(indent);
      if (this.column === indent && this.peek() !== '\0') {
        if (folded && line_break === '\n' && leading_non_space && !inn(this.peek(), ' \t')) {
          if (!breaks.length) chunks.push(' ');
        } else {
          chunks.push(line_break);
        }
      } else {
        break;
      }
    }
    if (chomping !== false) chunks.push(line_break);
    if (chomping === true) extend(chunks, breaks);
    return ScalarToken(joinChunks(chunks), false, start_mark, end_mark, style);
  }

  scan_block_scalar_indicators(start_mark) {
    let chomping = null;
    let increment = null;
    let ch = this.peek();
    if (inn(ch, '+-')) {
      chomping = ch === '+';
      this.forward();
      ch = this.peek();
      if (inn(ch, '0123456789')) {
        increment = Number(ch);
        if (increment === 0) {
          throw marked('ScannerError', 'while scanning a block scalar', start_mark,
            'expected indentation indicator in the range 1-9, but found 0', this.get_mark());
        }
        this.forward();
      }
    } else if (inn(ch, '0123456789')) {
      increment = Number(ch);
      if (increment === 0) {
        throw marked('ScannerError', 'while scanning a block scalar', start_mark,
          'expected indentation indicator in the range 1-9, but found 0', this.get_mark());
      }
      this.forward();
      ch = this.peek();
      if (inn(ch, '+-')) {
        chomping = ch === '+';
        this.forward();
      }
    }
    ch = this.peek();
    if (!inn(ch, '\0 \r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a block scalar', start_mark,
        `expected chomping or indentation indicators, but found ${pyRepr(ch)}`, this.get_mark());
    }
    return [chomping, increment];
  }

  scan_block_scalar_ignored_line(start_mark) {
    while (this.peek() === ' ') this.forward();
    if (this.peek() === '#') {
      while (!inn(this.peek(), '\0\r\n\x85\u2028\u2029')) this.forward();
    }
    const ch = this.peek();
    if (!inn(ch, '\0\r\n\x85\u2028\u2029')) {
      throw marked('ScannerError', 'while scanning a block scalar', start_mark,
        `expected a comment or a line break, but found ${pyRepr(ch)}`, this.get_mark());
    }
    this.scan_line_break();
  }

  scan_block_scalar_indentation() {
    const chunks = [];
    let max_indent = 0;
    let end_mark = this.get_mark();
    while (inn(this.peek(), ' \r\n\x85\u2028\u2029')) {
      if (this.peek() !== ' ') {
        chunks.push(this.scan_line_break());
        end_mark = this.get_mark();
      } else {
        this.forward();
        if (this.column > max_indent) max_indent = this.column;
      }
    }
    return [chunks, max_indent, end_mark];
  }

  scan_block_scalar_breaks(indent) {
    const chunks = [];
    let end_mark = this.get_mark();
    while (this.column < indent && this.peek() === ' ') this.forward();
    while (inn(this.peek(), '\r\n\x85\u2028\u2029')) {
      chunks.push(this.scan_line_break());
      end_mark = this.get_mark();
      while (this.column < indent && this.peek() === ' ') this.forward();
    }
    return [chunks, end_mark];
  }

  scan_flow_scalar(style) {
    const double = style === '"';
    const chunks = [];
    const start_mark = this.get_mark();
    const quote = this.peek();
    this.forward();
    extend(chunks, this.scan_flow_scalar_non_spaces(double, start_mark));
    while (this.peek() !== quote) {
      extend(chunks, this.scan_flow_scalar_spaces(double, start_mark));
      extend(chunks, this.scan_flow_scalar_non_spaces(double, start_mark));
    }
    this.forward();
    const end_mark = this.get_mark();
    return ScalarToken(joinChunks(chunks), false, start_mark, end_mark, style);
  }

  scan_flow_scalar_non_spaces(double, start_mark) {
    const chunks = [];
    for (;;) {
      let length = 0;
      while (!inn(this.peek(length), '\'"\\\0 \t\r\n\x85\u2028\u2029')) length += 1;
      if (length) {
        chunks.push(this.prefix(length));
        this.forward(length);
      }
      let ch = this.peek();
      if (!double && ch === "'" && this.peek(1) === "'") {
        chunks.push("'");
        this.forward(2);
      } else if ((double && ch === "'") || (!double && inn(ch, '"\\'))) {
        chunks.push(ch);
        this.forward();
      } else if (double && ch === '\\') {
        this.forward();
        ch = this.peek();
        if (has(ESCAPE_REPLACEMENTS, ch)) {
          chunks.push(ESCAPE_REPLACEMENTS[ch]);
          this.forward();
        } else if (has(ESCAPE_CODES, ch)) {
          length = ESCAPE_CODES[ch];
          this.forward();
          for (let k = 0; k < length; k++) {
            if (!inn(this.peek(k), '0123456789ABCDEFabcdef')) {
              throw marked('ScannerError', 'while scanning a double-quoted scalar', start_mark,
                `expected escape sequence of ${length} hexadecimal numbers, but found ${pyRepr(this.peek(k))}`,
                this.get_mark());
            }
          }
          const code = parseInt(this.prefix(length), 16);
          if (code > 0x10ffff) throw new PyError('ValueError', 'chr() arg not in range(0x110000)');
          // shortcut: two escapes forming a surrogate pair become one astral char in JS; Python keeps two code points
          chunks.push(String.fromCodePoint(code));
          this.forward(length);
        } else if (inn(ch, '\r\n\x85\u2028\u2029')) {
          this.scan_line_break();
          extend(chunks, this.scan_flow_scalar_breaks(double, start_mark));
        } else {
          throw marked('ScannerError', 'while scanning a double-quoted scalar', start_mark,
            `found unknown escape character ${pyRepr(ch)}`, this.get_mark());
        }
      } else {
        return chunks;
      }
    }
  }

  scan_flow_scalar_spaces(double, start_mark) {
    const chunks = [];
    let length = 0;
    while (inn(this.peek(length), ' \t')) length += 1;
    const whitespaces = this.prefix(length);
    this.forward(length);
    const ch = this.peek();
    if (ch === '\0') {
      throw marked('ScannerError', 'while scanning a quoted scalar', start_mark,
        'found unexpected end of stream', this.get_mark());
    } else if (inn(ch, '\r\n\x85\u2028\u2029')) {
      const line_break = this.scan_line_break();
      const breaks = this.scan_flow_scalar_breaks(double, start_mark);
      if (line_break !== '\n') chunks.push(line_break);
      else if (!breaks.length) chunks.push(' ');
      extend(chunks, breaks);
    } else {
      chunks.push(whitespaces);
    }
    return chunks;
  }

  scan_flow_scalar_breaks(double, start_mark) {
    const chunks = [];
    for (;;) {
      const prefix = this.prefix(3);
      if ((prefix === '---' || prefix === '...') && inn(this.peek(3), '\0 \t\r\n\x85\u2028\u2029')) {
        throw marked('ScannerError', 'while scanning a quoted scalar', start_mark,
          'found unexpected document separator', this.get_mark());
      }
      while (inn(this.peek(), ' \t')) this.forward();
      if (inn(this.peek(), '\r\n\x85\u2028\u2029')) chunks.push(this.scan_line_break());
      else return chunks;
    }
  }

  scan_plain() {
    let chunks = [];
    const start_mark = this.get_mark();
    let end_mark = start_mark;
    const indent = this.indent + 1;
    let spaces = [];
    for (;;) {
      let length = 0;
      if (this.peek() === '#') break;
      for (;;) {
        const ch = this.peek(length);
        if (inn(ch, '\0 \t\r\n\x85\u2028\u2029') ||
            (ch === ':' && inn(this.peek(length + 1), '\0 \t\r\n\x85\u2028\u2029' + (this.flow_level ? ',[]{}' : ''))) ||
            (this.flow_level && inn(ch, ',?[]{}'))) {
          break;
        }
        length += 1;
      }
      if (length === 0) break;
      this.allow_simple_key = false;
      extend(chunks, spaces);
      chunks.push(this.prefix(length));
      this.forward(length);
      end_mark = this.get_mark();
      spaces = this.scan_plain_spaces(indent, start_mark);
      if (!spaces || !spaces.length || this.peek() === '#' ||
          (!this.flow_level && this.column < indent)) {
        break;
      }
    }
    return ScalarToken(joinChunks(chunks), true, start_mark, end_mark);
  }

  scan_plain_spaces(indent, start_mark) {
    const chunks = [];
    let length = 0;
    while (inn(this.peek(length), ' ')) length += 1;
    const whitespaces = this.prefix(length);
    this.forward(length);
    const ch = this.peek();
    if (inn(ch, '\r\n\x85\u2028\u2029')) {
      const line_break = this.scan_line_break();
      this.allow_simple_key = true;
      let prefix = this.prefix(3);
      if ((prefix === '---' || prefix === '...') && inn(this.peek(3), '\0 \t\r\n\x85\u2028\u2029')) return null;
      const breaks = [];
      while (inn(this.peek(), ' \r\n\x85\u2028\u2029')) {
        if (this.peek() === ' ') {
          this.forward();
        } else {
          breaks.push(this.scan_line_break());
          prefix = this.prefix(3);
          if ((prefix === '---' || prefix === '...') && inn(this.peek(3), '\0 \t\r\n\x85\u2028\u2029')) return null;
        }
      }
      if (line_break !== '\n') chunks.push(line_break);
      else if (!breaks.length) chunks.push(' ');
      extend(chunks, breaks);
    } else if (whitespaces) {
      chunks.push(whitespaces);
    }
    return chunks;
  }

  scan_tag_handle(name, start_mark) {
    let ch = this.peek();
    if (ch !== '!') {
      throw marked('ScannerError', `while scanning a ${name}`, start_mark,
        `expected '!', but found ${pyRepr(ch)}`, this.get_mark());
    }
    let length = 1;
    ch = this.peek(length);
    if (ch !== ' ') {
      while (('0' <= ch && ch <= '9') || ('A' <= ch && ch <= 'Z') || ('a' <= ch && ch <= 'z') || inn(ch, '-_')) {
        length += 1;
        ch = this.peek(length);
      }
      if (ch !== '!') {
        this.forward(length);
        throw marked('ScannerError', `while scanning a ${name}`, start_mark,
          `expected '!', but found ${pyRepr(ch)}`, this.get_mark());
      }
      length += 1;
    }
    const value = this.prefix(length);
    this.forward(length);
    return value;
  }

  scan_tag_uri(name, start_mark) {
    const chunks = [];
    let length = 0;
    let ch = this.peek(length);
    while (('0' <= ch && ch <= '9') || ('A' <= ch && ch <= 'Z') || ('a' <= ch && ch <= 'z') ||
           inn(ch, "-;/?:@&=+$,_.!~*'()[]%")) {
      if (ch === '%') {
        chunks.push(this.prefix(length));
        this.forward(length);
        length = 0;
        chunks.push(this.scan_uri_escapes(name, start_mark));
      } else {
        length += 1;
      }
      ch = this.peek(length);
    }
    if (length) {
      chunks.push(this.prefix(length));
      this.forward(length);
      length = 0;
    }
    if (!chunks.length) {
      throw marked('ScannerError', `while parsing a ${name}`, start_mark,
        `expected URI, but found ${pyRepr(ch)}`, this.get_mark());
    }
    return chunks.join('');
  }

  scan_uri_escapes(name, start_mark) {
    const codes = [];
    const mark = this.get_mark();
    while (this.peek() === '%') {
      this.forward();
      for (let k = 0; k < 2; k++) {
        if (!inn(this.peek(k), '0123456789ABCDEFabcdef')) {
          throw marked('ScannerError', `while scanning a ${name}`, start_mark,
            `expected URI escape sequence of 2 hexadecimal numbers, but found ${pyRepr(this.peek(k))}`,
            this.get_mark());
        }
      }
      codes.push(parseInt(this.prefix(2), 16));
      this.forward(2);
    }
    const r = utf8Decode(codes);
    if (r.error !== undefined) throw marked('ScannerError', `while scanning a ${name}`, start_mark, r.error, mark);
    return r.value;
  }

  scan_line_break() {
    const ch = this.peek();
    if (inn(ch, '\r\n\x85')) {
      if (this.prefix(2) === '\r\n') this.forward(2);
      else this.forward();
      return '\n';
    } else if (inn(ch, '\u2028\u2029')) {
      this.forward();
      return ch;
    }
    return '';
  }

  // ------------------------------------------------------------ parser.py

  parser_init() {
    this.current_event = null;
    this.yaml_version = null;
    this.tag_handles = new Map();
    this.states = [];
    this.marks = [];
    this.state = this.parse_stream_start;
  }

  dispose() {
    this.states = [];
    this.state = null;
  }

  check_event(...choices) {
    if (this.current_event === null) {
      if (this.state) this.current_event = this.state.call(this);
    }
    if (this.current_event !== null) {
      if (!choices.length) return true;
      for (const choice of choices) {
        if (this.current_event.kind === choice) return true;
      }
    }
    return false;
  }

  peek_event() {
    if (this.current_event === null) {
      if (this.state) this.current_event = this.state.call(this);
    }
    return this.current_event;
  }

  get_event() {
    if (this.current_event === null) {
      if (this.state) this.current_event = this.state.call(this);
    }
    const value = this.current_event;
    this.current_event = null;
    return value;
  }

  parse_stream_start() {
    const token = this.get_token();
    const event = new Event('StreamStartEvent', token.start_mark, token.end_mark, { encoding: token.encoding });
    this.state = this.parse_implicit_document_start;
    return event;
  }

  parse_implicit_document_start() {
    if (!this.check_token('DirectiveToken', 'DocumentStartToken', 'StreamEndToken')) {
      this.tag_handles = DEFAULT_TAGS;
      const token = this.peek_token();
      const start_mark = token.start_mark, end_mark = token.start_mark;
      const event = new Event('DocumentStartEvent', start_mark, end_mark, { explicit: false });
      this.states.push(this.parse_document_end);
      this.state = this.parse_block_node;
      return event;
    } else {
      return this.parse_document_start();
    }
  }

  parse_document_start() {
    while (this.check_token('DocumentEndToken')) this.get_token();
    let event;
    if (!this.check_token('StreamEndToken')) {
      let token = this.peek_token();
      const start_mark = token.start_mark;
      const [version, tags] = this.process_directives();
      if (!this.check_token('DocumentStartToken')) {
        throw marked('ParserError', null, null,
          `expected '<document start>', but found ${pyRepr(this.peek_token().id)}`,
          this.peek_token().start_mark);
      }
      token = this.get_token();
      const end_mark = token.end_mark;
      event = new Event('DocumentStartEvent', start_mark, end_mark, { explicit: true, version, tags });
      this.states.push(this.parse_document_end);
      this.state = this.parse_document_content;
    } else {
      const token = this.get_token();
      event = new Event('StreamEndEvent', token.start_mark, token.end_mark);
      this.state = null;
    }
    return event;
  }

  parse_document_end() {
    let token = this.peek_token();
    const start_mark = token.start_mark;
    let end_mark = token.start_mark;
    let explicit = false;
    if (this.check_token('DocumentEndToken')) {
      token = this.get_token();
      end_mark = token.end_mark;
      explicit = true;
    }
    const event = new Event('DocumentEndEvent', start_mark, end_mark, { explicit });
    this.state = this.parse_document_start;
    return event;
  }

  parse_document_content() {
    if (this.check_token('DirectiveToken', 'DocumentStartToken', 'DocumentEndToken', 'StreamEndToken')) {
      const event = this.process_empty_scalar(this.peek_token().start_mark);
      this.state = this.states.pop();
      return event;
    } else {
      return this.parse_block_node();
    }
  }

  process_directives() {
    this.yaml_version = null;
    this.tag_handles = new Map();
    while (this.check_token('DirectiveToken')) {
      const token = this.get_token();
      if (token.name === 'YAML') {
        if (this.yaml_version !== null) {
          throw marked('ParserError', null, null, 'found duplicate YAML directive', token.start_mark);
        }
        const [major] = token.value;
        if (major !== 1n) {
          throw marked('ParserError', null, null,
            'found incompatible YAML document (version 1.* is required)', token.start_mark);
        }
        this.yaml_version = token.value;
      } else if (token.name === 'TAG') {
        const [handle, prefix] = token.value;
        if (this.tag_handles.has(handle)) {
          throw marked('ParserError', null, null, `duplicate tag handle ${pyRepr(handle)}`, token.start_mark);
        }
        this.tag_handles.set(handle, prefix);
      }
    }
    let value;
    if (this.tag_handles.size) value = [this.yaml_version, new Map(this.tag_handles)];
    else value = [this.yaml_version, null];
    for (const [key, v] of DEFAULT_TAGS) {
      if (!this.tag_handles.has(key)) this.tag_handles.set(key, v);
    }
    return value;
  }

  parse_block_node() { return this.parse_node(true); }

  parse_flow_node() { return this.parse_node(); }

  parse_block_node_or_indentless_sequence() { return this.parse_node(true, true); }

  parse_node(block = false, indentless_sequence = false) {
    let event;
    if (this.check_token('AliasToken')) {
      const token = this.get_token();
      event = new Event('AliasEvent', token.start_mark, token.end_mark, { anchor: token.value });
      this.state = this.states.pop();
    } else {
      let anchor = null;
      let tag = null;
      let start_mark = null, end_mark = null, tag_mark = null;
      if (this.check_token('AnchorToken')) {
        let token = this.get_token();
        start_mark = token.start_mark;
        end_mark = token.end_mark;
        anchor = token.value;
        if (this.check_token('TagToken')) {
          token = this.get_token();
          tag_mark = token.start_mark;
          end_mark = token.end_mark;
          tag = token.value;
        }
      } else if (this.check_token('TagToken')) {
        let token = this.get_token();
        start_mark = tag_mark = token.start_mark;
        end_mark = token.end_mark;
        tag = token.value;
        if (this.check_token('AnchorToken')) {
          token = this.get_token();
          end_mark = token.end_mark;
          anchor = token.value;
        }
      }
      if (tag !== null) {
        const [handle, suffix] = tag;
        if (handle !== null) {
          if (!this.tag_handles.has(handle)) {
            throw marked('ParserError', 'while parsing a node', start_mark,
              `found undefined tag handle ${pyRepr(handle)}`, tag_mark);
          }
          tag = this.tag_handles.get(handle) + suffix;
        } else {
          tag = suffix;
        }
      }
      if (start_mark === null) start_mark = end_mark = this.peek_token().start_mark;
      event = null;
      let implicit = tag === null || tag === '!';
      if (indentless_sequence && this.check_token('BlockEntryToken')) {
        end_mark = this.peek_token().end_mark;
        event = new Event('SequenceStartEvent', start_mark, end_mark, { anchor, tag, implicit, flow_style: null });
        this.state = this.parse_indentless_sequence_entry;
      } else {
        if (this.check_token('ScalarToken')) {
          const token = this.get_token();
          end_mark = token.end_mark;
          if ((token.plain && tag === null) || tag === '!') implicit = [true, false];
          else if (tag === null) implicit = [false, true];
          else implicit = [false, false];
          event = ScalarEvent(anchor, tag, implicit, token.value, token.vid, start_mark, end_mark, token.style);
          this.state = this.states.pop();
        } else if (this.check_token('FlowSequenceStartToken')) {
          end_mark = this.peek_token().end_mark;
          event = new Event('SequenceStartEvent', start_mark, end_mark, { anchor, tag, implicit, flow_style: true });
          this.state = this.parse_flow_sequence_first_entry;
        } else if (this.check_token('FlowMappingStartToken')) {
          end_mark = this.peek_token().end_mark;
          event = new Event('MappingStartEvent', start_mark, end_mark, { anchor, tag, implicit, flow_style: true });
          this.state = this.parse_flow_mapping_first_key;
        } else if (block && this.check_token('BlockSequenceStartToken')) {
          end_mark = this.peek_token().start_mark;
          event = new Event('SequenceStartEvent', start_mark, end_mark, { anchor, tag, implicit, flow_style: false });
          this.state = this.parse_block_sequence_first_entry;
        } else if (block && this.check_token('BlockMappingStartToken')) {
          end_mark = this.peek_token().start_mark;
          event = new Event('MappingStartEvent', start_mark, end_mark, { anchor, tag, implicit, flow_style: false });
          this.state = this.parse_block_mapping_first_key;
        } else if (anchor !== null || tag !== null) {
          event = ScalarEvent(anchor, tag, [implicit, false], '', 'E', start_mark, end_mark);
          this.state = this.states.pop();
        } else {
          const node = block ? 'block' : 'flow';
          const token = this.peek_token();
          throw marked('ParserError', `while parsing a ${node} node`, start_mark,
            `expected the node content, but found ${pyRepr(token.id)}`, token.start_mark);
        }
      }
    }
    return event;
  }

  parse_block_sequence_first_entry() {
    const token = this.get_token();
    this.marks.push(token.start_mark);
    return this.parse_block_sequence_entry();
  }

  parse_block_sequence_entry() {
    if (this.check_token('BlockEntryToken')) {
      const token = this.get_token();
      if (!this.check_token('BlockEntryToken', 'BlockEndToken')) {
        this.states.push(this.parse_block_sequence_entry);
        return this.parse_block_node();
      } else {
        this.state = this.parse_block_sequence_entry;
        return this.process_empty_scalar(token.end_mark);
      }
    }
    if (!this.check_token('BlockEndToken')) {
      const token = this.peek_token();
      throw marked('ParserError', 'while parsing a block collection', this.marks[this.marks.length - 1],
        `expected <block end>, but found ${pyRepr(token.id)}`, token.start_mark);
    }
    const token = this.get_token();
    const event = new Event('SequenceEndEvent', token.start_mark, token.end_mark);
    this.state = this.states.pop();
    this.marks.pop();
    return event;
  }

  parse_indentless_sequence_entry() {
    if (this.check_token('BlockEntryToken')) {
      const token = this.get_token();
      if (!this.check_token('BlockEntryToken', 'KeyToken', 'ValueToken', 'BlockEndToken')) {
        this.states.push(this.parse_indentless_sequence_entry);
        return this.parse_block_node();
      } else {
        this.state = this.parse_indentless_sequence_entry;
        return this.process_empty_scalar(token.end_mark);
      }
    }
    const token = this.peek_token();
    const event = new Event('SequenceEndEvent', token.start_mark, token.start_mark);
    this.state = this.states.pop();
    return event;
  }

  parse_block_mapping_first_key() {
    const token = this.get_token();
    this.marks.push(token.start_mark);
    return this.parse_block_mapping_key();
  }

  parse_block_mapping_key() {
    if (this.check_token('KeyToken')) {
      const token = this.get_token();
      if (!this.check_token('KeyToken', 'ValueToken', 'BlockEndToken')) {
        this.states.push(this.parse_block_mapping_value);
        return this.parse_block_node_or_indentless_sequence();
      } else {
        this.state = this.parse_block_mapping_value;
        return this.process_empty_scalar(token.end_mark);
      }
    }
    if (!this.check_token('BlockEndToken')) {
      const token = this.peek_token();
      throw marked('ParserError', 'while parsing a block mapping', this.marks[this.marks.length - 1],
        `expected <block end>, but found ${pyRepr(token.id)}`, token.start_mark);
    }
    const token = this.get_token();
    const event = new Event('MappingEndEvent', token.start_mark, token.end_mark);
    this.state = this.states.pop();
    this.marks.pop();
    return event;
  }

  parse_block_mapping_value() {
    if (this.check_token('ValueToken')) {
      const token = this.get_token();
      if (!this.check_token('KeyToken', 'ValueToken', 'BlockEndToken')) {
        this.states.push(this.parse_block_mapping_key);
        return this.parse_block_node_or_indentless_sequence();
      } else {
        this.state = this.parse_block_mapping_key;
        return this.process_empty_scalar(token.end_mark);
      }
    } else {
      this.state = this.parse_block_mapping_key;
      const token = this.peek_token();
      return this.process_empty_scalar(token.start_mark);
    }
  }

  parse_flow_sequence_first_entry() {
    const token = this.get_token();
    this.marks.push(token.start_mark);
    return this.parse_flow_sequence_entry(true);
  }

  parse_flow_sequence_entry(first = false) {
    if (!this.check_token('FlowSequenceEndToken')) {
      if (!first) {
        if (this.check_token('FlowEntryToken')) {
          this.get_token();
        } else {
          const token = this.peek_token();
          throw marked('ParserError', 'while parsing a flow sequence', this.marks[this.marks.length - 1],
            `expected ',' or ']', but got ${pyRepr(token.id)}`, token.start_mark);
        }
      }
      if (this.check_token('KeyToken')) {
        const token = this.peek_token();
        const event = new Event('MappingStartEvent', token.start_mark, token.end_mark,
          { anchor: null, tag: null, implicit: true, flow_style: true });
        this.state = this.parse_flow_sequence_entry_mapping_key;
        return event;
      } else if (!this.check_token('FlowSequenceEndToken')) {
        this.states.push(this.parse_flow_sequence_entry);
        return this.parse_flow_node();
      }
    }
    const token = this.get_token();
    const event = new Event('SequenceEndEvent', token.start_mark, token.end_mark);
    this.state = this.states.pop();
    this.marks.pop();
    return event;
  }

  parse_flow_sequence_entry_mapping_key() {
    const token = this.get_token();
    if (!this.check_token('ValueToken', 'FlowEntryToken', 'FlowSequenceEndToken')) {
      this.states.push(this.parse_flow_sequence_entry_mapping_value);
      return this.parse_flow_node();
    } else {
      this.state = this.parse_flow_sequence_entry_mapping_value;
      return this.process_empty_scalar(token.end_mark);
    }
  }

  parse_flow_sequence_entry_mapping_value() {
    if (this.check_token('ValueToken')) {
      const token = this.get_token();
      if (!this.check_token('FlowEntryToken', 'FlowSequenceEndToken')) {
        this.states.push(this.parse_flow_sequence_entry_mapping_end);
        return this.parse_flow_node();
      } else {
        this.state = this.parse_flow_sequence_entry_mapping_end;
        return this.process_empty_scalar(token.end_mark);
      }
    } else {
      this.state = this.parse_flow_sequence_entry_mapping_end;
      const token = this.peek_token();
      return this.process_empty_scalar(token.start_mark);
    }
  }

  parse_flow_sequence_entry_mapping_end() {
    this.state = this.parse_flow_sequence_entry;
    const token = this.peek_token();
    return new Event('MappingEndEvent', token.start_mark, token.start_mark);
  }

  parse_flow_mapping_first_key() {
    const token = this.get_token();
    this.marks.push(token.start_mark);
    return this.parse_flow_mapping_key(true);
  }

  parse_flow_mapping_key(first = false) {
    if (!this.check_token('FlowMappingEndToken')) {
      if (!first) {
        if (this.check_token('FlowEntryToken')) {
          this.get_token();
        } else {
          const token = this.peek_token();
          throw marked('ParserError', 'while parsing a flow mapping', this.marks[this.marks.length - 1],
            `expected ',' or '}', but got ${pyRepr(token.id)}`, token.start_mark);
        }
      }
      if (this.check_token('KeyToken')) {
        const token = this.get_token();
        if (!this.check_token('ValueToken', 'FlowEntryToken', 'FlowMappingEndToken')) {
          this.states.push(this.parse_flow_mapping_value);
          return this.parse_flow_node();
        } else {
          this.state = this.parse_flow_mapping_value;
          return this.process_empty_scalar(token.end_mark);
        }
      } else if (!this.check_token('FlowMappingEndToken')) {
        this.states.push(this.parse_flow_mapping_empty_value);
        return this.parse_flow_node();
      }
    }
    const token = this.get_token();
    const event = new Event('MappingEndEvent', token.start_mark, token.end_mark);
    this.state = this.states.pop();
    this.marks.pop();
    return event;
  }

  parse_flow_mapping_value() {
    if (this.check_token('ValueToken')) {
      const token = this.get_token();
      if (!this.check_token('FlowEntryToken', 'FlowMappingEndToken')) {
        this.states.push(this.parse_flow_mapping_key);
        return this.parse_flow_node();
      } else {
        this.state = this.parse_flow_mapping_key;
        return this.process_empty_scalar(token.end_mark);
      }
    } else {
      this.state = this.parse_flow_mapping_key;
      const token = this.peek_token();
      return this.process_empty_scalar(token.start_mark);
    }
  }

  parse_flow_mapping_empty_value() {
    this.state = this.parse_flow_mapping_key;
    return this.process_empty_scalar(this.peek_token().start_mark);
  }

  process_empty_scalar(mark) {
    return ScalarEvent(null, null, [true, false], '', 'E', mark, mark);
  }

  // ------------------------------------------------------------ composer.py

  composer_init() {
    this.anchors = new Map();
  }

  check_node() {
    if (this.check_event('StreamStartEvent')) this.get_event();
    return !this.check_event('StreamEndEvent');
  }

  get_node() {
    if (!this.check_event('StreamEndEvent')) return this.compose_document();
    return null;
  }

  get_single_node() {
    this.get_event();
    let document = null;
    if (!this.check_event('StreamEndEvent')) document = this.compose_document();
    if (!this.check_event('StreamEndEvent')) {
      const event = this.get_event();
      throw marked('ComposerError', 'expected a single document in the stream',
        document.start_mark, 'but found another document', event.start_mark);
    }
    this.get_event();
    return document;
  }

  compose_document() {
    this.get_event();
    const node = this.compose_node(null, null);
    this.get_event();
    this.anchors = new Map();
    return node;
  }

  compose_node(parent, index) {
    if (this.check_event('AliasEvent')) {
      const event = this.get_event();
      const anchor = event.anchor;
      if (!this.anchors.has(anchor)) {
        throw marked('ComposerError', null, null, `found undefined alias ${pyRepr(anchor)}`, event.start_mark);
      }
      return this.anchors.get(anchor);
    }
    const event = this.peek_event();
    const anchor = event.anchor;
    if (anchor !== null) {
      if (this.anchors.has(anchor)) {
        throw marked('ComposerError', `found duplicate anchor ${pyRepr(anchor)}; first occurrence`,
          this.anchors.get(anchor).start_mark, 'second occurrence', event.start_mark);
      }
    }
    this.descend_resolver(parent, index);
    let node;
    if (this.check_event('ScalarEvent')) node = this.compose_scalar_node(anchor);
    else if (this.check_event('SequenceStartEvent')) node = this.compose_sequence_node(anchor);
    else if (this.check_event('MappingStartEvent')) node = this.compose_mapping_node(anchor);
    this.ascend_resolver();
    return node;
  }

  compose_scalar_node(anchor) {
    const event = this.get_event();
    let tag = event.tag;
    if (tag === null || tag === '!') tag = this.resolve('ScalarNode', event.value, event.implicit);
    const node = new Node('ScalarNode', tag, event.value, event.start_mark, event.end_mark,
      { style: event.style, vid: event.vid });
    if (anchor !== null) this.anchors.set(anchor, node);
    return node;
  }

  compose_sequence_node(anchor) {
    const start_event = this.get_event();
    let tag = start_event.tag;
    if (tag === null || tag === '!') tag = this.resolve('SequenceNode', null, start_event.implicit);
    const node = new Node('SequenceNode', tag, [], start_event.start_mark, null,
      { flow_style: start_event.flow_style });
    if (anchor !== null) this.anchors.set(anchor, node);
    let index = 0;
    while (!this.check_event('SequenceEndEvent')) {
      node.value.push(this.compose_node(node, index));
      index += 1;
    }
    const end_event = this.get_event();
    node.end_mark = end_event.end_mark;
    return node;
  }

  compose_mapping_node(anchor) {
    const start_event = this.get_event();
    let tag = start_event.tag;
    if (tag === null || tag === '!') tag = this.resolve('MappingNode', null, start_event.implicit);
    const node = new Node('MappingNode', tag, [], start_event.start_mark, null,
      { flow_style: start_event.flow_style });
    if (anchor !== null) this.anchors.set(anchor, node);
    while (!this.check_event('MappingEndEvent')) {
      const item_key = this.compose_node(node, null);
      const item_value = this.compose_node(node, item_key);
      node.value.push([item_key, item_value]);
    }
    const end_event = this.get_event();
    node.end_mark = end_event.end_mark;
    return node;
  }

  // ------------------------------------------------------------ resolver.py

  // SafeLoader has no path resolvers, so these return at once (still one frame each).
  descend_resolver(current_node, current_index) {}

  ascend_resolver() {}

  resolve(kind, value, implicit) {
    if (kind === 'ScalarNode' && implicit[0]) {
      let resolvers;
      if (value === '') resolvers = IMPLICIT_RESOLVERS.get('') || [];
      else resolvers = IMPLICIT_RESOLVERS.get(value[0]) || [];
      for (const [tag, regexp] of resolvers) {
        if (regexp.test(value)) return tag;
      }
      implicit = implicit[1];
    }
    if (kind === 'ScalarNode') return 'tag:yaml.org,2002:str';
    else if (kind === 'SequenceNode') return 'tag:yaml.org,2002:seq';
    else if (kind === 'MappingNode') return 'tag:yaml.org,2002:map';
  }

  // ------------------------------------------------------------ constructor.py

  constructor_init() {
    this.constructed_objects = new Map();
    this.recursive_objects = new Map();
    this.state_generators = [];
    this.deep_construct = false;
  }

  check_data() { return this.check_node(); }

  get_data() {
    if (this.check_node()) return this.construct_document(this.get_node());
    return null;
  }

  get_single_data() {
    const node = this.get_single_node();
    if (node !== null) return this.construct_document(node);
    return null;
  }

  construct_document(node) {
    const data = this.construct_object(node);
    while (this.state_generators.length) {
      const state_generators = this.state_generators;
      this.state_generators = [];
      for (const generator of state_generators) {
        while (!generator.next().done) { /* for dummy in generator: pass */ }
      }
    }
    this.constructed_objects = new Map();
    this.recursive_objects = new Map();
    this.deep_construct = false;
    return data;
  }

  construct_object(node, deep = false) {
    if (this.constructed_objects.has(node)) return this.constructed_objects.get(node);
    let old_deep;
    if (deep) {
      old_deep = this.deep_construct;
      this.deep_construct = true;
    }
    if (this.recursive_objects.has(node)) {
      throw marked('ConstructorError', null, null, 'found unconstructable recursive node', node.start_mark);
    }
    this.recursive_objects.set(node, null);
    // yaml_constructors[tag], else the None entry: construct_undefined
    const constructor = YAML_CONSTRUCTORS.get(node.tag) || 'construct_undefined';
    let data = this[constructor](node);
    if (data !== null && typeof data === 'object' && data[GEN]) {
      const generator = data;
      data = generator.next().value;
      if (this.deep_construct) {
        while (!generator.next().done) { /* for dummy in generator: pass */ }
      } else {
        this.state_generators.push(generator);
      }
    }
    this.constructed_objects.set(node, data);
    this.recursive_objects.delete(node);
    if (deep) this.deep_construct = old_deep;
    return data;
  }

  base_construct_scalar(node) {
    if (node.kind !== 'ScalarNode') {
      throw marked('ConstructorError', null, null, `expected a scalar node, but found ${node.id}`, node.start_mark);
    }
    return node.value;
  }

  construct_sequence(node, deep = false) {
    if (node.kind !== 'SequenceNode') {
      throw marked('ConstructorError', null, null, `expected a sequence node, but found ${node.id}`, node.start_mark);
    }
    return node.value.map((child) => this.construct_object(child, deep));
  }

  base_construct_mapping(node, deep = false) {
    if (node.kind !== 'MappingNode') {
      throw marked('ConstructorError', null, null, `expected a mapping node, but found ${node.id}`, node.start_mark);
    }
    const mapping = new PyDict();
    for (const [key_node, value_node] of node.value) {
      const key = this.construct_object(key_node, deep);
      this.abc_instancecheck();
      if (Array.isArray(key) || key instanceof PyDict || key instanceof PySet) { // not Hashable
        throw marked('ConstructorError', 'while constructing a mapping', node.start_mark,
          'found unhashable key', key_node.start_mark);
      }
      const value = this.construct_object(value_node, deep);
      mapping.set(key, value);
    }
    return mapping;
  }

  // isinstance(key, collections.abc.Hashable) runs ABCMeta.__instancecheck__: one Python frame
  abc_instancecheck() {}

  construct_pairs(node, deep = false) {
    if (node.kind !== 'MappingNode') {
      throw marked('ConstructorError', null, null, `expected a mapping node, but found ${node.id}`, node.start_mark);
    }
    const pairs = [];
    for (const [key_node, value_node] of node.value) {
      const key = this.construct_object(key_node, deep);
      const value = this.construct_object(value_node, deep);
      pairs.push(PyTuple.of(key, value));
    }
    return pairs;
  }

  // SafeConstructor

  construct_scalar(node) {
    if (node.kind === 'MappingNode') {
      for (const [key_node, value_node] of node.value) {
        if (key_node.tag === 'tag:yaml.org,2002:value') return this.construct_scalar(value_node);
      }
    }
    return this.base_construct_scalar(node);
  }

  flatten_mapping(node) {
    let merge = [];
    const merge_key_ids = new Set();
    // id(pair[0].value): a scalar's str identity, else the node's value list
    const id = (key_node) => (key_node.kind === 'ScalarNode' ? key_node.vid : key_node.value);
    let index = 0;
    while (index < node.value.length) {
      const [key_node, value_node] = node.value[index];
      if (key_node.tag === 'tag:yaml.org,2002:merge') {
        node.value.splice(index, 1);
        if (value_node.kind === 'MappingNode') {
          this.flatten_mapping(value_node);
          for (const pair of value_node.value) {
            const key_id = id(pair[0]);
            if (!merge_key_ids.has(key_id)) {
              merge_key_ids.add(key_id);
              merge.push(pair);
            }
          }
        } else if (value_node.kind === 'SequenceNode') {
          for (const subnode of value_node.value) {
            if (subnode.kind !== 'MappingNode') {
              throw marked('ConstructorError', 'while constructing a mapping', node.start_mark,
                `expected a mapping for merging, but found ${subnode.id}`, subnode.start_mark);
            }
            this.flatten_mapping(subnode);
            for (const pair of subnode.value) {
              const key_id = id(pair[0]);
              if (!merge_key_ids.has(key_id)) {
                merge_key_ids.add(key_id);
                merge.push(pair);
              }
            }
          }
        } else {
          throw marked('ConstructorError', 'while constructing a mapping', node.start_mark,
            `expected a mapping or list of mappings for merging, but found ${value_node.id}`,
            value_node.start_mark);
        }
      } else if (key_node.tag === 'tag:yaml.org,2002:value') {
        key_node.tag = 'tag:yaml.org,2002:str';
        index += 1;
      } else {
        index += 1;
      }
    }
    if (merge.length) node.value = merge.concat(node.value);
  }

  construct_mapping(node, deep = false) {
    if (node.kind === 'MappingNode') this.flatten_mapping(node);
    return this.base_construct_mapping(node, deep);
  }

  construct_yaml_null(node) {
    this.construct_scalar(node);
    return null;
  }

  construct_yaml_bool(node) {
    const value = this.construct_scalar(node);
    const key = value.toLowerCase();
    if (!has(BOOL_VALUES, key)) throw new PyError('KeyError', pyRepr(key));
    return BOOL_VALUES[key];
  }

  construct_yaml_int(node) {
    let value = this.construct_scalar(node);
    value = value.replaceAll('_', '');
    let sign = 1n;
    if (first(value) === '-') sign = -1n;
    if (inn(value[0], '+-')) value = value.slice(1);
    if (value === '0') {
      return 0n;
    } else if (value.startsWith('0b')) {
      return sign * pyInt(value.slice(2), 2);
    } else if (value.startsWith('0x')) {
      return sign * pyInt(value.slice(2), 16);
    } else if (first(value) === '0') {
      return sign * pyInt(value, 8);
    } else if (value.includes(':')) {
      const digits = value.split(':').map((part) => pyInt(part, 10));
      digits.reverse();
      let base = 1n;
      let v = 0n;
      for (const digit of digits) {
        v += digit * base;
        base *= 60n;
      }
      return sign * v;
    } else {
      return sign * pyInt(value, 10);
    }
  }

  construct_yaml_float(node) {
    let value = this.construct_scalar(node);
    value = value.replaceAll('_', '').toLowerCase();
    let sign = 1;
    if (first(value) === '-') sign = -1;
    if (inn(value[0], '+-')) value = value.slice(1);
    if (value === '.inf') {
      return new PyFloat(sign * Infinity);
    } else if (value === '.nan') {
      return NAN_VALUE;
    } else if (value.includes(':')) {
      const digits = value.split(':').map((part) => pyFloat(part));
      digits.reverse();
      let base = 1n;
      let v = 0.0;
      for (const digit of digits) {
        const fbase = Number(base);
        if (!Number.isFinite(fbase)) throw new PyError('OverflowError', 'int too large to convert to float');
        v += digit * fbase;
        base *= 60n;
      }
      return new PyFloat(sign * v);
    } else {
      return new PyFloat(sign * pyFloat(value));
    }
  }

  construct_yaml_binary(node) {
    const s = this.construct_scalar(node);
    const cps = Array.from(s);
    const bad = cps.findIndex((ch) => ch.codePointAt(0) > 127);
    if (bad >= 0) {
      let end = bad;
      while (end < cps.length && cps[end].codePointAt(0) > 127) end++;
      let exc;
      if (end - bad === 1) {
        const c = cps[bad].codePointAt(0);
        const r = c <= 0xff ? '\\x' + hex(c, 2) : c <= 0xffff ? '\\u' + hex(c, 4) : '\\U' + hex(c, 8);
        exc = `'ascii' codec can't encode character '${r}' in position ${bad}: ordinal not in range(128)`;
      } else {
        exc = `'ascii' codec can't encode characters in position ${bad}-${end - 1}: ordinal not in range(128)`;
      }
      throw marked('ConstructorError', null, null, `failed to convert base64 data into ascii: ${exc}`, node.start_mark);
    }
    const r = a2bBase64(s);
    if (r.error !== undefined) {
      throw marked('ConstructorError', null, null, `failed to decode base64 data: ${r.error}`, node.start_mark);
    }
    return r;
  }

  construct_yaml_timestamp(node) {
    this.construct_scalar(node);
    if (typeof node.value !== 'string') {
      throw new PyError('TypeError', `expected string or bytes-like object, got '${pyTypeName(node.value)}'`);
    }
    const match = TIMESTAMP_REGEXP.exec(node.value);
    if (!match) throw new PyError('AttributeError', "'NoneType' object has no attribute 'groupdict'");
    const values = match.groups;
    const year = Number(values.year);
    const month = Number(values.month);
    const day = Number(values.day);
    if (!values.hour) {
      checkDate(year, month, day);
      return new PyDate(year, month, day);
    }
    const hour = Number(values.hour);
    const minute = Number(values.minute);
    const second = Number(values.second);
    let fraction = 0;
    let tzinfo = null;
    if (values.fraction) {
      let f = values.fraction.slice(0, 6);
      while (f.length < 6) f += '0';
      fraction = Number(f);
    }
    if (values.tz_sign) {
      const tz_hour = Number(values.tz_hour);
      const tz_minute = Number(values.tz_minute || 0);
      let delta = tz_hour * 3600 + tz_minute * 60;
      if (values.tz_sign === '-') delta = -delta;
      if (Math.abs(delta) >= 86400) {
        throw new PyError('ValueError', `offset must be a timedelta strictly between -timedelta(hours=24) and timedelta(hours=24), not ${timedeltaRepr(delta)}`);
      }
      tzinfo = delta;
    } else if (values.tz) {
      tzinfo = 0;
    }
    checkDate(year, month, day);
    if (hour > 23) throw new PyError('ValueError', `hour must be in 0..23, not ${hour}`);
    if (minute > 59) throw new PyError('ValueError', `minute must be in 0..59, not ${minute}`);
    if (second > 59) throw new PyError('ValueError', `second must be in 0..59, not ${second}`);
    return new PyDateTime(year, month, day, hour, minute, second, fraction, tzinfo);
  }

  *construct_yaml_omap(node) {
    yield* this.construct_ordered_pairs(node, 'while constructing an ordered map');
  }

  *construct_yaml_pairs(node) {
    yield* this.construct_ordered_pairs(node, 'while constructing pairs');
  }

  // the shared body of construct_yaml_omap and construct_yaml_pairs (not a Python frame)
  *construct_ordered_pairs(node, context) {
    const omap = [];
    yield omap;
    if (node.kind !== 'SequenceNode') {
      throw marked('ConstructorError', context, node.start_mark,
        `expected a sequence, but found ${node.id}`, node.start_mark);
    }
    for (const subnode of node.value) {
      if (subnode.kind !== 'MappingNode') {
        throw marked('ConstructorError', context, node.start_mark,
          `expected a mapping of length 1, but found ${subnode.id}`, subnode.start_mark);
      }
      if (subnode.value.length !== 1) {
        throw marked('ConstructorError', context, node.start_mark,
          `expected a single mapping item, but found ${subnode.value.length} items`, subnode.start_mark);
      }
      const [key_node, value_node] = subnode.value[0];
      const key = this.construct_object(key_node);
      const value = this.construct_object(value_node);
      omap.push(PyTuple.of(key, value));
    }
  }

  *construct_yaml_set(node) {
    const data = new PySet();
    yield data;
    const value = this.construct_mapping(node);
    for (const k of value.keys()) data.add(k);
  }

  construct_yaml_str(node) {
    return this.construct_scalar(node);
  }

  *construct_yaml_seq(node) {
    const data = [];
    yield data;
    extend(data, this.construct_sequence(node));
  }

  *construct_yaml_map(node) {
    const data = new PyDict();
    yield data;
    const value = this.construct_mapping(node);
    for (const [k, v] of value.entries()) data.set(k, v);
  }

  construct_undefined(node) {
    throw marked('ConstructorError', null, null,
      `could not determine a constructor for the tag ${pyRepr(node.tag)}`, node.start_mark);
  }
}

const YAML_CONSTRUCTORS = new Map([
  ['tag:yaml.org,2002:null', 'construct_yaml_null'],
  ['tag:yaml.org,2002:bool', 'construct_yaml_bool'],
  ['tag:yaml.org,2002:int', 'construct_yaml_int'],
  ['tag:yaml.org,2002:float', 'construct_yaml_float'],
  ['tag:yaml.org,2002:binary', 'construct_yaml_binary'],
  ['tag:yaml.org,2002:timestamp', 'construct_yaml_timestamp'],
  ['tag:yaml.org,2002:omap', 'construct_yaml_omap'],
  ['tag:yaml.org,2002:pairs', 'construct_yaml_pairs'],
  ['tag:yaml.org,2002:set', 'construct_yaml_set'],
  ['tag:yaml.org,2002:str', 'construct_yaml_str'],
  ['tag:yaml.org,2002:seq', 'construct_yaml_seq'],
  ['tag:yaml.org,2002:map', 'construct_yaml_map'],
]);

// Every method is a Python function, so each call is a counted frame
// (construct_ordered_pairs is the one helper that is not).
for (const name of Object.getOwnPropertyNames(SafeLoader.prototype)) {
  if (name === 'constructor' || name === 'construct_ordered_pairs') continue;
  const fn = SafeLoader.prototype[name];
  SafeLoader.prototype[name] = fn.constructor.name === 'GeneratorFunction' ? countedGen(fn) : counted(fn);
}

// ---------------------------------------------------------------- API

export function safeLoad(text) {
  DEPTH = BASE_FRAMES;
  let loader;
  try {
    loader = new SafeLoader(text);
    return loader.get_single_data();
  } catch (e) {
    if (e instanceof RangeError && /call stack/i.test(e.message)) {
      throw new PyError('RecursionError', 'maximum recursion depth exceeded');
    }
    throw e;
  } finally {
    if (loader) loader.dispose();
  }
}

export function tagged(value) {
  const seen = new Map();
  let n = 0;
  const walk = (x) => {
    if (x === null) return { t: 'none' };
    switch (typeof x) {
      case 'boolean': return { t: 'bool', v: x };
      case 'bigint': return { t: 'int', v: x.toString() };
      case 'string': return { t: 'str', v: x };
    }
    if (x instanceof PyFloat) return { t: 'float', v: pyFloatRepr(x.value) };
    if (x instanceof Uint8Array) {
      let bin = '';
      for (const b of x) bin += String.fromCharCode(b);
      return { t: 'bytes', v: btoa(bin) };
    }
    if (x instanceof PyDateTime) return { t: 'datetime', v: datetimeRepr(x) };
    if (x instanceof PyDate) return { t: 'date', v: dateRepr(x) };
    if (seen.has(x)) return { t: 'ref', n: seen.get(x) };
    seen.set(x, n++);
    if (x instanceof PyTuple) return { t: 'tuple', items: Array.from(x, walk) };
    if (Array.isArray(x)) return { t: 'list', items: Array.from(x, walk) };
    if (x instanceof PyDict) return { t: 'dict', items: Array.from(x.entries(), ([k, v]) => [walk(k), walk(v)]) };
    if (x instanceof PySet) {
      const items = Array.from(x.values(), walk);
      return { t: 'set', items: items.map((i) => [JSON.stringify(i), i]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((p) => p[1]) };
    }
    throw new TypeError('tagged: unknown value');
  };
  return walk(value);
}
