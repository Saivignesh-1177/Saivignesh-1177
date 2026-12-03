// A line-for-line port of app/zt_app.py's request handling (azure-iam-zero-trust-lab @ c69f02d), with the pieces of
// CPython 3.14 it leans on (urllib.parse, urllib.request.Request parsing, ipaddress, json.dumps, the ASCII path of
// the idna codec). Nothing here touches a network. The app's three side effects stop at a seam and come back as
// "action" events, exactly where the Python oracle stopped them:
//   read_secret()            -> ["action","read_secret"]        (would call Azure Key Vault)
//   urlopen(Request)         -> ["action","fetch_vuln", ...]     (ZT_VULN_SSRF=1 would fetch it)
//   NO_REDIRECTS.open(...)   -> ["action","fetch_guarded", ...]  (ZT_VULN_SSRF=2 passed the guard and would fetch it)
// Name resolution is a STUB shared with the oracle (resolve() below): inet_aton(3) numeric forms, IPv6 literals,
// and a two-name table. It is not DNS and does not pretend to be.

export class PyError extends Error {
  constructor(type, message) { super(message); this.type = type; }
}

// ---------------------------------------------------------------- Python string helpers
const cps = (s) => Array.from(s);
const NONPRINT = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;
export function pyRepr(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of cps(s)) {
    const c = ch.codePointAt(0);
    if (ch === q || ch === "\\") out += "\\" + ch;
    else if (ch === "\t") out += "\\t";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (c < 0x20 || c === 0x7f) out += "\\x" + c.toString(16).padStart(2, "0");
    else if (c < 0x7f || ch === " " || !NONPRINT.test(ch)) out += ch;
    else if (c < 0x100) out += "\\x" + c.toString(16).padStart(2, "0");
    else if (c < 0x10000) out += "\\u" + c.toString(16).padStart(4, "0");
    else out += "\\U" + c.toString(16).padStart(8, "0");
  }
  return out + q;
}
// json.dumps(obj): ensure_ascii, ", " and ": " separators, insertion order
export function pyJson(v) {
  if (v === null) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    let o = '"';
    for (let i = 0; i < v.length; i++) {
      const ch = v[i], c = v.charCodeAt(i);
      if (ch === '"') o += '\\"'; else if (ch === "\\") o += "\\\\";
      else if (ch === "\n") o += "\\n"; else if (ch === "\r") o += "\\r"; else if (ch === "\t") o += "\\t";
      else if (ch === "\b") o += "\\b"; else if (ch === "\f") o += "\\f";
      else if (c < 0x20 || c > 0x7e) o += "\\u" + c.toString(16).padStart(4, "0");   // UTF-16 units = Python's surrogate pairs
      else o += ch;
    }
    return o + '"';
  }
  if (Array.isArray(v)) return "[" + v.map(pyJson).join(", ") + "]";
  return "{" + Object.keys(v).map((k) => pyJson(k) + ": " + pyJson(v[k])).join(", ") + "}";
}
const PYSPACE = new Set([9, 10, 11, 12, 13, 28, 29, 30, 31, 32, 0x85, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000].map((c) => String.fromCodePoint(c)));   // str.isspace()
const pyStrip = (s) => { const a = cps(s); let i = 0, j = a.length; while (i < j && PYSPACE.has(a[i])) i++; while (j > i && PYSPACE.has(a[j - 1])) j--; return a.slice(i, j).join(""); };
const isAscii = (s) => /^[\x00-\x7f]*$/.test(s);
const partition = (s, sep) => { const i = s.indexOf(sep); return i < 0 ? [s, "", ""] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };
const rpartition = (s, sep) => { const i = s.lastIndexOf(sep); return i < 0 ? ["", "", s] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };
function pySplit(s, sep, maxsplit) {   // str.split(sep, maxsplit): the remainder stays in the last piece
  const out = [];
  let rest = s;
  while (maxsplit-- > 0) { const i = rest.indexOf(sep); if (i < 0) break; out.push(rest.slice(0, i)); rest = rest.slice(i + sep.length); }
  out.push(rest);
  return out;
}

// ---------------------------------------------------------------- urllib.parse
const C0_OR_SPACE = /^[\x00-\x20]+/;
const SCHEME_CHARS = /^[A-Za-z0-9+\-.]*$/;
const USES_PARAMS = ["", "ftp", "hdl", "prospero", "http", "imap", "https", "shttp", "rtsp", "rtsps", "rtspu", "sip", "sips", "mms", "sftp", "tel"];

function checkBracketedHost(hostname) {
  if (hostname.startsWith("v") || hostname.startsWith("V")) {
    if (!/^[vV][a-fA-F0-9]+\.[^\n]+$/.test(hostname)) throw new PyError("ValueError", "IPvFuture address is invalid");
  } else {
    const ip = ipAddress(hostname);
    if (ip.v === 4) throw new PyError("ValueError", "An IPv4 address cannot be in brackets");
  }
}
function checkBracketedNetloc(netloc) {
  const hp = rpartition(netloc, "@")[2];
  const [before, open, bracketed] = partition(hp, "[");
  let hostname, port;
  if (open) {
    if (before) throw new PyError("ValueError", "Invalid IPv6 URL");
    [hostname, , port] = partition(bracketed, "]");
    if (port && !port.startsWith(":")) throw new PyError("ValueError", "Invalid IPv6 URL");
  } else [hostname, , port] = partition(hp, ":");
  checkBracketedHost(hostname);
}
function checkNetloc(netloc) {
  if (!netloc || isAscii(netloc)) return;
  const n = netloc.replaceAll("@", "").replaceAll(":", "").replaceAll("#", "").replaceAll("?", "");
  const n2 = n.normalize("NFKC");
  if (n === n2) return;
  for (const c of "/?#@:") if (n2.includes(c)) throw new PyError("ValueError", "netloc '" + netloc + "' contains invalid characters under NFKC normalization");
}
export function urlsplit(url) {
  url = url.replace(C0_OR_SPACE, "").replace(/[\t\r\n]/g, "");
  let scheme = "", netloc = null, query = null, fragment = null;
  const i = url.indexOf(":");
  if (i > 0 && /^[A-Za-z]/.test(url) && SCHEME_CHARS.test(url.slice(0, i))) { scheme = url.slice(0, i).toLowerCase(); url = url.slice(i + 1); }
  if (url.slice(0, 2) === "//") {
    let delim = url.length;
    for (const c of "/?#") { const w = url.indexOf(c, 2); if (w >= 0) delim = Math.min(delim, w); }
    netloc = url.slice(2, delim); url = url.slice(delim);
    if ((netloc.includes("[") && !netloc.includes("]")) || (netloc.includes("]") && !netloc.includes("["))) throw new PyError("ValueError", "Invalid IPv6 URL");
    if (netloc.includes("[") && netloc.includes("]")) checkBracketedNetloc(netloc);
  }
  if (url.includes("#")) [url, fragment] = [url.slice(0, url.indexOf("#")), url.slice(url.indexOf("#") + 1)];
  if (url.includes("?")) [url, query] = [url.slice(0, url.indexOf("?")), url.slice(url.indexOf("?") + 1)];
  checkNetloc(netloc);
  return { scheme, netloc: netloc || "", path: url, query: query || "", fragment: fragment || "" };
}
export function urlparse(url) {
  const r = urlsplit(url);
  let params = "";
  if (USES_PARAMS.includes(r.scheme) && r.path.includes(";")) {
    const u = r.path;
    let i;
    if (u.includes("/")) { i = u.indexOf(";", u.lastIndexOf("/")); } else i = u.indexOf(";");
    if (i >= 0) { r.path = u.slice(0, i); params = u.slice(i + 1); }
  }
  r.params = params;
  return r;
}
function hostinfo(netloc) {
  const hi = rpartition(netloc, "@")[2];
  const [, open, bracketed] = partition(hi, "[");
  let hostname, port;
  if (open) { let rest; [hostname, , rest] = partition(bracketed, "]"); port = partition(rest, ":")[2]; }
  else [hostname, , port] = partition(hi, ":");
  return [hostname, port || null];
}
export function hostname(r) {
  const h = hostinfo(r.netloc)[0];
  if (!h) return null;
  const [a, pct, zone] = partition(h, "%");
  return a.toLowerCase() + pct + zone;
}
export function port(r) {
  let p = hostinfo(r.netloc)[1];
  if (p === null) return null;
  if (!/^[0-9]+$/.test(p)) throw new PyError("ValueError", "Port could not be cast to integer value as " + pyRepr(p));
  p = Number(p);
  if (!(p >= 0 && p <= 65535)) throw new PyError("ValueError", "Port out of range 0-65535");
  return p;
}
const td = new TextDecoder("utf-8", { ignoreBOM: true });
const HEX2 = /^[0-9a-fA-F]{2}$/;
function unquoteAscii(s) {   // _unquote_impl on an ASCII run, then .decode('utf-8', 'replace')
  const bits = s.split("%");
  if (bits.length === 1) return s;
  const bytes = [];
  const push = (t) => { for (let i = 0; i < t.length; i++) bytes.push(t.charCodeAt(i)); };
  push(bits[0]);
  for (const item of bits.slice(1)) {
    if (HEX2.test(item.slice(0, 2))) { bytes.push(parseInt(item.slice(0, 2), 16)); push(item.slice(2)); }
    else { push("%"); push(item); }
  }
  return td.decode(new Uint8Array(bytes));
}
export function unquote(s) {
  if (!s.includes("%")) return s;
  return s.replace(/[\x00-\x7f]+/g, unquoteAscii);
}
const unquotePlus = (s) => unquote(s.replaceAll("+", " "));
export function parseQs(qs) {   // parse_qs(qs): keep_blank_values=False, separator='&'
  const out = new Map();
  if (!qs) return out;
  for (const nv of qs.split("&")) {
    if (!nv) continue;
    const [name, , value] = partition(nv, "=");
    if (!value) continue;
    const k = unquotePlus(name), v = unquotePlus(value);
    if (out.has(k)) out.get(k).push(v); else out.set(k, [v]);
  }
  return out;
}

// ---------------------------------------------------------------- ipaddress (addresses only)
function parseV4(s) {
  if (!s || s.includes("/")) return null;
  const o = s.split(".");
  if (o.length !== 4) return null;
  let n = 0;
  for (const p of o) {
    if (!/^[0-9]+$/.test(p) || p.length > 3 || (p !== "0" && p[0] === "0")) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}
function parseV6(s) {   // IPv6Address(s): returns {n: BigInt, scope} or null
  if (s.includes("/")) return null;
  let [addr, sep, scope] = partition(s, "%");
  if (!sep) scope = null;
  else if (!scope || scope.includes("%")) return null;
  if (!addr || addr.length > 45) return null;
  const parts = pySplit(addr, ":", 9);
  if (parts.length < 3) return null;
  if (parts[parts.length - 1].includes(".")) {
    const v4 = parseV4(parts.pop());
    if (v4 === null) return null;
    parts.push(((v4 >>> 16) & 0xffff).toString(16), (v4 & 0xffff).toString(16));
  }
  if (parts.length > 9) return null;
  let skip = null;
  for (let i = 1; i < parts.length - 1; i++) if (!parts[i]) { if (skip !== null) return null; skip = i; }
  let hi, lo, skipped;
  if (skip !== null) {
    hi = skip; lo = parts.length - skip - 1;
    if (!parts[0]) { hi--; if (hi) return null; }
    if (!parts[parts.length - 1]) { lo--; if (lo) return null; }
    skipped = 8 - (hi + lo);
    if (skipped < 1) return null;
  } else {
    if (parts.length !== 8 || !parts[0] || !parts[parts.length - 1]) return null;
    hi = parts.length; lo = 0; skipped = 0;
  }
  const hx = (h) => (/^[0-9A-Fa-f]{1,4}$/.test(h) ? BigInt(parseInt(h, 16)) : null);
  let n = 0n;
  for (let i = 0; i < hi; i++) { const h = hx(parts[i]); if (h === null) return null; n = (n << 16n) | h; }
  n <<= 16n * BigInt(skipped);
  for (let i = parts.length - lo; i < parts.length; i++) { const h = hx(parts[i]); if (h === null) return null; n = (n << 16n) | h; }
  return { n, scope };
}
export function ipAddress(s) {
  const v4 = parseV4(s);
  if (v4 !== null) return { v: 4, n: v4 };
  const v6 = parseV6(s);
  if (v6) return { v: 6, n: v6.n, scope: v6.scope };
  throw new PyError("ValueError", `${pyRepr(s)} does not appear to be an IPv4 or IPv6 address`);
}
const v4str = (n) => [24, 16, 8, 0].map((b) => (n >>> b) & 255).join(".");
function v6hex(n) {   // _string_from_ip_int with _compress_hextets
  const h = [];
  for (let i = 7; i >= 0; i--) h.push(Number((n >> BigInt(16 * i)) & 0xffffn).toString(16));
  let bs = -1, bl = 0, s = -1, l = 0;
  h.forEach((x, i) => { if (x === "0") { l++; if (s === -1) s = i; if (l > bl) { bl = l; bs = s; } } else { l = 0; s = -1; } });
  if (bl > 1) {
    const end = bs + bl;
    if (end === h.length) h.push("");
    h.splice(bs, bl, "");
    if (bs === 0) h.unshift("");
  }
  return h.join(":");
}
const mapped = (ip) => (ip.v === 6 && ip.n >> 32n === 0xffffn ? { v: 4, n: Number(ip.n & 0xffffffffn) } : null);
export function ipStr(ip) {
  if (ip.v === 4) return v4str(ip.n);
  const m = mapped(ip);
  const s = m ? v6hex(ip.n >> 32n) + ":" + v4str(m.n) : v6hex(ip.n);
  return ip.scope ? s + "%" + ip.scope : s;
}
const net4 = (a, p) => [parseV4(a), p];
const in4 = (n, [base, p]) => p === 0 || (n >>> (32 - p)) === (base >>> (32 - p));
const V4 = {
  loop: net4("127.0.0.0", 8), link: net4("169.254.0.0", 16), multi: net4("224.0.0.0", 4), reserved: net4("240.0.0.0", 4),
  priv: [["0.0.0.0", 8], ["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.0.170", 31],
    ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["240.0.0.0", 4], ["255.255.255.255", 32]].map(([a, p]) => net4(a, p)),
  privExc: [net4("192.0.0.9", 32), net4("192.0.0.10", 32)],
};
const net6 = (a, p) => [parseV6(a).n, p];
const in6 = (n, [base, p]) => n >> BigInt(128 - p) === base >> BigInt(128 - p);
const V6 = {
  link: net6("fe80::", 10), multi: net6("ff00::", 8),
  priv: [["::1", 128], ["::", 128], ["::ffff:0:0", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16],
    ["3fff::", 20], ["fc00::", 7], ["fe80::", 10]].map(([a, p]) => net6(a, p)),
  privExc: [["2001:1::1", 128], ["2001:1::2", 128], ["2001:3::", 32], ["2001:4:112::", 48], ["2001:20::", 28], ["2001:30::", 28]].map(([a, p]) => net6(a, p)),
  reserved: [["::", 8], ["100::", 8], ["200::", 7], ["400::", 6], ["800::", 5], ["1000::", 4], ["4000::", 3], ["6000::", 3], ["8000::", 3], ["A000::", 3],
    ["C000::", 3], ["E000::", 4], ["F000::", 5], ["F800::", 6], ["FE00::", 9]].map(([a, p]) => net6(a, p)),
};
// the five properties ssrf_reject_reason asks for, as CPython 3.14 defines them
export function ipFlags(ip) {
  const m = mapped(ip);
  if (ip.v === 4 || m) {
    const n = (m || ip).n;
    return {
      is_loopback: in4(n, V4.loop), is_private: V4.priv.some((x) => in4(n, x)) && !V4.privExc.some((x) => in4(n, x)),
      is_link_local: in4(n, V4.link), is_reserved: in4(n, V4.reserved), is_multicast: in4(n, V4.multi),
    };
  }
  const n = ip.n;
  return {
    is_loopback: n === 1n, is_private: V6.priv.some((x) => in6(n, x)) && !V6.privExc.some((x) => in6(n, x)),
    is_link_local: in6(n, V6.link), is_reserved: V6.reserved.some((x) => in6(n, x)), is_multicast: in6(n, V6.multi),
  };
}

// ---------------------------------------------------------------- the stub resolver (same rules as oracle.py)
export const NAMES = { localhost: ["127.0.0.1", "::1"], "example.com": ["93.184.215.14"] };
const PART = /^(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)$/;
const LIMITS = { 1: [0xffffffff], 2: [255, 0xffffff], 3: [255, 255, 0xffff], 4: [255, 255, 255, 255] };
function inetAton(h) {
  const parts = h.split(".");
  if (parts.length > 4) return null;
  const vals = [];
  for (const p of parts) {
    if (!PART.test(p)) return null;
    vals.push(/^0[xX]/.test(p) ? parseInt(p, 16) : p[0] === "0" ? parseInt(p, 8) : Number(p));
  }
  if (vals.some((v, i) => v > LIMITS[vals.length][i])) return null;
  let n = 0;
  vals.slice(0, -1).forEach((v, i) => { n += v * 2 ** (24 - 8 * i); });
  return n + vals[vals.length - 1];
}
function idnaAscii(input) {   // the ASCII fast path of encodings.idna.Codec.encode
  const err = (start, end, reason) => {
    const msg = end === start + 1
      ? `'idna' codec can't encode character '\\x${input.charCodeAt(start).toString(16).padStart(2, "0")}' in position ${start}: ${reason}`
      : `'idna' codec can't encode characters in position ${start}-${end - 1}: ${reason}`;
    return new PyError("UnicodeEncodeError", msg);
  };
  if (!input) return;
  const labels = input.split(".");
  const off = (i) => labels.slice(0, i).reduce((a, l) => a + l.length, 0) + i;
  labels.slice(0, -1).forEach((l, i) => { if (l.length === 0) throw err(off(i), off(i) + 1, "label empty"); });
  labels.forEach((l, i) => { if (l.length >= 64) throw err(off(i), off(i) + l.length, "label too long"); });
}
export class Unmodelled extends Error {}
export function resolve(host) {   // -> list of ip objects; throws gaierror / UnicodeEncodeError like the stub
  if (!isAscii(host)) throw new Unmodelled("a non-ASCII host name: IDNA nameprep is not ported");
  idnaAscii(host);
  const v4 = inetAton(host);
  if (v4 !== null) return [{ v: 4, n: v4 }];
  const v6 = parseV6(host);
  if (v6) return [{ v: 6, n: v6.n, scope: v6.scope }];
  if (Object.hasOwn(NAMES, host)) return NAMES[host].map(ipAddress);
  throw new PyError("gaierror", "[Errno 8] nodename nor servname provided, or not known");
}

// ---------------------------------------------------------------- zt_app.py
export function ssrfRejectReason(url) {
  const parts = urlparse(url);
  if (parts.scheme !== "http" && parts.scheme !== "https") return `scheme '${parts.scheme}' not allowed`;
  const host = hostname(parts);
  if (!host) return "no host";
  port(parts);                                      // evaluated (and may raise) before the lookup, as in Python
  let infos;
  try { infos = resolve(host); } catch (e) { if (e.type === "gaierror") return "unresolvable host"; throw e; }
  for (const ip of infos) {
    const f = ipFlags(ip);
    if (f.is_loopback || f.is_private || f.is_link_local || f.is_reserved || f.is_multicast) return `destination ${ipStr(ip)} is internal`;
  }
  return "";
}

// urllib.request.Request(url, headers=...) up to the point it is opened
function request(url, headers = {}) {
  let full = pyStrip(String(url));                                  // unwrap()
  if (full.slice(0, 1) === "<" && full.slice(-1) === ">") full = pyStrip(full.slice(1, -1));
  if (full.slice(0, 4) === "URL:") full = pyStrip(full.slice(4));
  let fragment = null;                                               // _splittag
  const [p, d, t] = rpartition(full, "#");
  if (d) { full = p; fragment = t; }
  const fullUrl = () => (fragment ? full + "#" + fragment : full);
  const m = /^([^/:]+):([\s\S]*)$/.exec(full);                       // _splittype
  if (!m) throw new PyError("ValueError", "unknown url type: " + pyRepr(fullUrl()));
  const type = m[1].toLowerCase(), rest = m[2];
  let host = null, selector = rest;
  const h = /^\/\/([^/#?]*)([\s\S]*)$/.exec(rest);                   // _splithost
  if (h) { host = h[1]; selector = h[2] && h[2][0] !== "/" ? "/" + h[2] : h[2]; }
  if (host) host = unquote(host);
  const hdrs = Object.entries(headers).map(([k, v]) => [k[0].toUpperCase() + k.slice(1).toLowerCase(), v]);
  urlparse(fullUrl());                                               // request_host(): may raise ValueError
  return { full_url: fullUrl(), type, host, selector, headers: hdrs.sort() };
}

export const MODES = { 0: "ZT_VULN_SSRF unset/0: /fetch disabled", 1: "ZT_VULN_SSRF=1: deliberately vulnerable /fetch", 2: "ZT_VULN_SSRF=2: the F-005 fix" };

// One GET, as Handler.do_GET sees it after http.server's parse_request. Returns the event list the oracle records.
export function handle(mode, rawPath) {
  const ev = [];
  const send = (code, body) => ev.push(["send", code, pyJson(body)]);
  const log = (event, fields) => ev.push(["log", event, fields]);
  let path = rawPath;
  if (path.startsWith("//")) path = "/" + path.replace(/^\/+/, "");
  try {
    const p = urlparse(path);
    if (p.path === "/health") { send(200, { status: "ok" }); return ev; }
    if (p.path === "/secret-check") { ev.push(["action", "read_secret"]); return ev; }
    if (p.path === "/fetch" && mode === 2) {
      const target = (parseQs(p.query).get("url") || [""])[0];
      const reason = ssrfRejectReason(target);
      log("fetch_guarded", { target, client: "<client>", blocked: reason || "" });
      if (reason) { send(400, { error: "blocked", reason }); return ev; }
      try { const r = request(target); ev.push(["action", "fetch_guarded", r.full_url, r.type, r.host, r.selector, r.headers]); }
      catch (e) { if (!(e instanceof PyError)) throw e; send(502, { error: e.type }); }
      return ev;
    }
    if (p.path === "/fetch" && mode === 1) {
      const target = (parseQs(p.query).get("url") || [""])[0];
      log("ssrf_fetch", { target, client: "<client>" });
      try { const r = request(target, { Metadata: "true" }); ev.push(["action", "fetch_vuln", r.full_url, r.type, r.host, r.selector, r.headers]); }
      catch (e) { if (!(e instanceof PyError)) throw e; send(200, { error: e.type, detail: cps(e.message).slice(0, 200).join("") }); }
      return ev;
    }
    send(404, { error: "not found" });
  } catch (e) {
    if (e instanceof Unmodelled) { ev.push(["unmodelled", e.message]); return ev; }
    if (!(e instanceof PyError)) throw e;
    ev.push(["crash", e.type, e.message]);   // escapes do_GET: the real server drops the connection, sends nothing
  }
  return ev;
}
