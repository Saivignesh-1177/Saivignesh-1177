// agent-guardrails, ported line for line from github.com/Saivignesh-1177/agent-guardrails (commit 579e80c, MIT).
// policy.py and audit.py lean on Python's urllib.parse, ipaddress, posixpath, fnmatch and json. The parts they use
// are ported here too, from CPython 3.14's own source, so a URL, a path or an address is read exactly as Python reads it.
// proof.json holds the Python original's answers.

// ---------------------------------------------------------------- small Python behaviours
const cpLen = (s) => [...s].length;                                    // len(str) counts code points
function pySplit(s, sep, maxsplit) {                                    // str.split(sep, maxsplit)
  const out = []; let at = 0;
  while (out.length < maxsplit) { const i = s.indexOf(sep, at); if (i < 0) break; out.push(s.slice(at, i)); at = i + sep.length; }
  out.push(s.slice(at)); return out;
}
const partition = (s, sep) => { const i = s.indexOf(sep); return i < 0 ? [s, "", ""] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };
const rpartition = (s, sep) => { const i = s.lastIndexOf(sep); return i < 0 ? ["", "", s] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };
const isAscii = (s) => /^[\x00-\x7f]*$/.test(s);
const NOT_PRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;
// repr(str), for error messages
export function pyRepr(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const c of s) {
    const n = c.codePointAt(0);
    if (c === q || c === "\\") out += "\\" + c;
    else if (c === "\t") out += "\\t"; else if (c === "\n") out += "\\n"; else if (c === "\r") out += "\\r";
    else if (n < 0x20 || n === 0x7f) out += "\\x" + n.toString(16).padStart(2, "0");
    else if (n > 0x7f && c !== " " && NOT_PRINTABLE.test(c)) out += n <= 0xff ? "\\x" + n.toString(16).padStart(2, "0") : n <= 0xffff ? "\\u" + n.toString(16).padStart(4, "0") : "\\U" + n.toString(16).padStart(8, "0");
    else out += c;
  }
  return out + q;
}
export class PyError extends Error { constructor(type, msg) { super(msg); this.type = type; } }
const valueError = (m) => new PyError("ValueError", m);

// ---------------------------------------------------------------- ipaddress (IPv4Address, IPv6Address, ip_address)
function v4int(s) {
  if (!s) throw valueError("Address cannot be empty");
  const octets = s.split(".");
  if (octets.length !== 4) throw valueError(`Expected 4 octets in ${pyRepr(s)}`);
  let ip = 0n;
  for (const o of octets) {
    let why = null;
    if (!o) why = "Empty octet not permitted";
    else if (!/^[0-9]+$/.test(o)) why = `Only decimal digits permitted in ${pyRepr(o)}`;
    else if (cpLen(o) > 3) why = `At most 3 characters permitted in ${pyRepr(o)}`;
    else if (o !== "0" && o[0] === "0") why = `Leading zeros are not permitted in ${pyRepr(o)}`;
    else if (Number(o) > 255) why = `Octet ${Number(o)} (> 255) not permitted in ${pyRepr(o)}`;
    if (why) throw valueError(`${why} in ${pyRepr(s)}`);
    ip = (ip << 8n) | BigInt(Number(o));
  }
  return ip;
}
function v6int(s) {
  if (!s) throw valueError("Address cannot be empty");
  if (cpLen(s) > 45) throw valueError("At most 45 characters expected");
  const parts = pySplit(s, ":", 9);
  if (parts.length < 3) throw valueError(`At least 3 parts expected in ${pyRepr(s)}`);
  if (parts.at(-1).includes(".")) {
    const v4 = v4int(parts.pop());
    parts.push(((v4 >> 16n) & 0xffffn).toString(16), (v4 & 0xffffn).toString(16));
  }
  if (parts.length > 9) throw valueError(`At most 8 colons permitted in ${pyRepr(s)}`);
  let skip = null;
  for (let i = 1; i < parts.length - 1; i++) if (!parts[i]) { if (skip !== null) throw valueError(`At most one '::' permitted in ${pyRepr(s)}`); skip = i; }
  let hi, lo, skipped;
  if (skip !== null) {
    hi = skip; lo = parts.length - skip - 1;
    if (!parts[0]) { hi--; if (hi) throw valueError(`Leading ':' only permitted as part of '::' in ${pyRepr(s)}`); }
    if (!parts.at(-1)) { lo--; if (lo) throw valueError(`Trailing ':' only permitted as part of '::' in ${pyRepr(s)}`); }
    skipped = 8 - (hi + lo);
    if (skipped < 1) throw valueError(`Expected at most 7 other parts with '::' in ${pyRepr(s)}`);
  } else {
    if (parts.length !== 8) throw valueError(`Exactly 8 parts expected without '::' in ${pyRepr(s)}`);
    if (!parts[0]) throw valueError(`Leading ':' only permitted as part of '::' in ${pyRepr(s)}`);
    if (!parts.at(-1)) throw valueError(`Trailing ':' only permitted as part of '::' in ${pyRepr(s)}`);
    hi = parts.length; lo = 0; skipped = 0;
  }
  const hextet = (h) => {
    if (!/^[0-9A-Fa-f]*$/.test(h)) throw valueError(`Only hex digits permitted in ${pyRepr(h)} in ${pyRepr(s)}`);
    if (h.length > 4) throw valueError(`At most 4 characters permitted in ${pyRepr(h)} in ${pyRepr(s)}`);
    return BigInt(parseInt(h || "0", 16));   // int('', 16) can't happen: empty parts were handled above
  };
  let ip = 0n;
  for (let i = 0; i < hi; i++) ip = (ip << 16n) | hextet(parts[i]);
  ip <<= 16n * BigInt(skipped);
  for (let i = -lo; i < 0; i++) ip = (ip << 16n) | hextet(parts.at(i));
  return ip;
}
const net = (base, bits, width) => ({ base, bits: BigInt(bits), width: BigInt(width) });
const inNet = (ip, n) => (ip >> (n.width - n.bits)) === (n.base >> (n.width - n.bits));
const V4 = (s, b) => net(v4int(s), b, 32), V6 = (s, b) => net(v6int(s), b, 128);
const V4C = {
  linklocal: V4("169.254.0.0", 16), loopback: V4("127.0.0.0", 8), reserved: V4("240.0.0.0", 4),
  priv: [["0.0.0.0", 8], ["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.0.170", 31],
    ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["240.0.0.0", 4], ["255.255.255.255", 32]].map(([a, b]) => V4(a, b)),
  privX: [V4("192.0.0.9", 32), V4("192.0.0.10", 32)],
};
const V6C = {
  linklocal: V6("fe80::", 10),
  priv: [["::1", 128], ["::", 128], ["::ffff:0:0", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16],
    ["3fff::", 20], ["fc00::", 7], ["fe80::", 10]].map(([a, b]) => V6(a, b)),
  privX: [["2001:1::1", 128], ["2001:1::2", 128], ["2001:3::", 32], ["2001:4:112::", 48], ["2001:20::", 28], ["2001:30::", 28]].map(([a, b]) => V6(a, b)),
  reserved: [["::", 8], ["100::", 8], ["200::", 7], ["400::", 6], ["800::", 5], ["1000::", 4], ["4000::", 3], ["6000::", 3], ["8000::", 3],
    ["A000::", 3], ["C000::", 3], ["E000::", 4], ["F000::", 5], ["F800::", 6], ["FE00::", 9]].map(([a, b]) => V6(a, b)),
};
function v4props(ip) {
  return {
    v: 4, ip,
    is_private: V4C.priv.some((n) => inNet(ip, n)) && V4C.privX.every((n) => !inNet(ip, n)),
    is_loopback: inNet(ip, V4C.loopback), is_link_local: inNet(ip, V4C.linklocal),
    is_reserved: inNet(ip, V4C.reserved), is_unspecified: ip === 0n,
  };
}
function v6props(ip) {
  if ((ip >> 32n) === 0xffffn) return { ...v4props(ip & 0xffffffffn), v: 6, ip };   // ipv4_mapped decides every property
  return {
    v: 6, ip,
    is_private: V6C.priv.some((n) => inNet(ip, n)) && V6C.privX.every((n) => !inNet(ip, n)),
    is_loopback: ip === 1n, is_link_local: inNet(ip, V6C.linklocal),
    is_reserved: V6C.reserved.some((n) => inNet(ip, n)), is_unspecified: ip === 0n,
  };
}
export function ipAddress(s) {
  try { if (s.includes("/")) throw valueError("/"); return v4props(v4int(s)); } catch (e) { if (!(e instanceof PyError)) throw e; }
  try {
    if (s.includes("/")) throw valueError("/");
    const [addr, sep, scope] = partition(s, "%");
    if (sep && (!scope || scope.includes("%"))) throw valueError("scope");
    return v6props(v6int(addr));
  } catch (e) { if (!(e instanceof PyError)) throw e; }
  throw valueError(`${pyRepr(s)} does not appear to be an IPv4 or IPv6 address`);
}

// ---------------------------------------------------------------- urllib.parse.urlsplit, and SplitResult's username, password, hostname
const C0_OR_SPACE = /^[\x00-\x20]+/;
const SCHEME_CHARS = /^[a-zA-Z0-9+\-.]*$/;
function checkBracketedHost(h) {
  if (h.startsWith("v") || h.startsWith("V")) { if (!/^[vV][a-fA-F0-9]+\.[^\n]+$/.test(h) || /\n/.test(h)) throw valueError("IPvFuture address is invalid"); }
  else if (ipAddress(h).v === 4) throw valueError("An IPv4 address cannot be in brackets");
}
function checkBracketedNetloc(netloc) {
  const hp = rpartition(netloc, "@")[2];
  const [before, open, bracketed] = partition(hp, "[");
  let host, port;
  if (open) {
    if (before) throw valueError("Invalid IPv6 URL");
    [host, , port] = partition(bracketed, "]");
    if (port && !port.startsWith(":")) throw valueError("Invalid IPv6 URL");
  } else [host, , port] = partition(hp, ":");
  checkBracketedHost(host);
}
function checkNetloc(netloc) {
  if (!netloc || isAscii(netloc)) return;
  const n = netloc.replaceAll("@", "").replaceAll(":", "").replaceAll("#", "").replaceAll("?", "");
  const n2 = n.normalize("NFKC");
  if (n === n2) return;
  for (const c of "/?#@:") if (n2.includes(c)) throw valueError(`netloc '${netloc}' contains invalid characters under NFKC normalization`);
}
export function urlsplit(url) {
  url = url.replace(C0_OR_SPACE, "").replace(/[\t\r\n]/g, "");
  let scheme = "", netloc = null, query = null, fragment = null;
  const i = url.indexOf(":");
  if (i > 0 && /^[a-zA-Z]/.test(url[0]) && SCHEME_CHARS.test(url.slice(0, i))) { scheme = url.slice(0, i).toLowerCase(); url = url.slice(i + 1); }
  if (url.slice(0, 2) === "//") {
    let delim = url.length;
    for (const c of "/?#") { const w = url.indexOf(c, 2); if (w >= 0) delim = Math.min(delim, w); }
    netloc = url.slice(2, delim); url = url.slice(delim);
    if ((netloc.includes("[") && !netloc.includes("]")) || (netloc.includes("]") && !netloc.includes("["))) throw valueError("Invalid IPv6 URL");
    if (netloc.includes("[") && netloc.includes("]")) checkBracketedNetloc(netloc);
  }
  if (url.includes("#")) [url, fragment] = [url.slice(0, url.indexOf("#")), url.slice(url.indexOf("#") + 1)];
  if (url.includes("?")) [url, query] = [url.slice(0, url.indexOf("?")), url.slice(url.indexOf("?") + 1)];
  checkNetloc(netloc);
  netloc = netloc || "";
  const [userinfo, haveInfo, hostinfo] = rpartition(netloc, "@");
  let username = null, password = null;
  if (haveInfo) { const [u, hp, p] = partition(userinfo, ":"); username = u; password = hp ? p : null; }
  const [, openBr, bracketed] = partition(hostinfo, "[");
  let hostname = openBr ? partition(bracketed, "]")[0] : partition(hostinfo, ":")[0];
  if (!hostname) hostname = null;
  else { const [h, pct, zone] = partition(hostname, "%"); hostname = h.toLowerCase() + pct + zone; }
  return { scheme, netloc, path: url, query: query || "", fragment: fragment || "", username, password, hostname };
}

// ---------------------------------------------------------------- posixpath.join, posixpath.normpath, fnmatch.fnmatch
function join(a, b) { return b.startsWith("/") || !a ? b : a.endsWith("/") ? a + b : a + "/" + b; }
export function normpath(path) {
  if (!path) return ".";
  let initial = path.startsWith("/") ? 1 : 0;
  if (initial && path.startsWith("//") && !path.startsWith("///")) initial = 2;
  const comps = [];
  for (const c of path.split("/")) {
    if (c === "" || c === ".") continue;
    if (c !== ".." || (!initial && !comps.length) || (comps.length && comps.at(-1) === "..")) comps.push(c);
    else if (comps.length) comps.pop();
  }
  return ("/".repeat(initial) + comps.join("/")) || ".";
}
const reEsc = (c) => "\\u{" + c.codePointAt(0).toString(16) + "}";
// fnmatch.translate for * and ?, which is all the policies here use. Python's atomic (?>.*?X) is written (?=(.*?X))\k: same matches.
// shortcut: [seq] classes are not ported and throw; port _translate's class branch if a policy ever needs one.
function translate(pat) {
  const parts = [], stars = [], cps = [...pat];
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i];
    if (c === "*") { stars.push(parts.length); parts.push("[^]*"); while (cps[i + 1] === "*") i++; }
    else if (c === "?") parts.push("[^]");
    else if (c === "[") throw new Error("fnmatch [seq] classes are not ported");
    else parts.push(reEsc(c));
  }
  if (!stars.length) return new RegExp("^(?:" + parts.join("") + ")$", "u");
  const buf = parts.slice(0, stars[0]);
  for (let s = 1; s < stars.length; s++) buf.push(`(?=([^]*?${parts.slice(stars[s - 1] + 1, stars[s]).join("")}))\\${s}`);
  buf.push("[^]*", ...parts.slice(stars.at(-1) + 1));
  return new RegExp("^(?:" + buf.join("") + ")$", "u");
}
const fnCache = new Map();
export function fnmatch(name, pat) { if (!fnCache.has(pat)) fnCache.set(pat, translate(pat)); return fnCache.get(pat).test(name); }

// ---------------------------------------------------------------- policy.py
export function Decision(action, reason, tool) { return { action, reason, tool }; }
export function ToolPolicy(o = {}) {
  return { risk: "low", allowed_domains: [], allowed_recipients: [], sandbox_root: null, max_calls_per_minute: 30, deny_args: {}, ...o };
}
export class Session {
  constructor() { this.tainted_by = []; this.calls = new Map(); }
  ingest_untrusted(source) { this.tainted_by.push(source); }
}
function isPrivateHost(host) {
  let ip;
  try { ip = ipAddress(host); } catch (e) { if (!(e instanceof PyError)) throw e; return host === "localhost" || host === "metadata.google.internal" || host.endsWith(".internal"); }
  return ip.is_private || ip.is_loopback || ip.is_link_local || ip.is_reserved || ip.is_unspecified;
}
function checkUrl(url, allowed) {
  const parts = urlsplit(url);
  if (parts.scheme !== "https") return `scheme '${parts.scheme}' not allowed (https only)`;
  if (parts.username || parts.password) return "credentials in URL";
  const host = (parts.hostname || "").toLowerCase();
  if (isPrivateHost(host)) return `internal/metadata host '${host}' blocked (SSRF)`;
  if (!allowed.some((d) => host === d || host.endsWith("." + d))) return `domain '${host}' not on allowlist`;
  return null;
}
function checkPath(path, root) {
  if (path.includes("\x00")) return "NUL byte in path";
  const norm = normpath(join(root, path.replaceAll("\\", "/")));
  if (norm !== root && !norm.startsWith(root.replace(/\/+$/, "") + "/")) return `path escapes sandbox (${norm})`;
  return null;
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export class Guard {
  constructor(policies, clock = () => performance.now() / 1000) { this.policies = policies; this.clock = clock; }
  check(session, tool, args) {
    const pol = has(this.policies, tool) ? this.policies[tool] : null;
    if (!pol) return Decision("deny", "tool not in policy (default deny)", tool);
    for (const [arg, bad] of Object.entries(pol.deny_args)) {
      const val = String(has(args, arg) ? args[arg] : "").toLowerCase();
      const hit = bad.find((b) => val.includes(b));
      if (hit !== undefined) return Decision("deny", `argument '${arg}' contains forbidden '${hit}'`, tool);
    }
    if (has(args, "url")) { const err = checkUrl(String(args.url), pol.allowed_domains); if (err) return Decision("deny", err, tool); }
    if (has(args, "path")) {
      if (pol.sandbox_root === null) return Decision("deny", "path argument but no sandbox configured", tool);
      const err = checkPath(String(args.path), pol.sandbox_root); if (err) return Decision("deny", err, tool);
    }
    if (has(args, "to")) {
      for (const r of Array.isArray(args.to) ? args.to : [args.to])
        if (!pol.allowed_recipients.some((p) => fnmatch(String(r).toLowerCase(), p))) return Decision("deny", `recipient '${r}' not allowed`, tool);
    }
    const now = this.clock();
    if (!session.calls.has(tool)) session.calls.set(tool, []);
    const win = session.calls.get(tool);
    while (win.length && now - win[0] > 60) win.shift();
    if (win.length >= pol.max_calls_per_minute) return Decision("deny", "rate limit exceeded", tool);
    win.push(now);
    if (pol.risk === "high") return Decision("approve", "high-risk tool requires human approval", tool);
    if (session.tainted_by.length && pol.risk !== "low") return Decision("approve", "context tainted", tool);
    return Decision("allow", "within policy", tool);
  }
}
export function taintedEscalation(guard, session, tool, args) {
  const d = guard.check(session, tool, args);
  if (d.action === "allow" && session.tainted_by.length && !["read_", "search_", "get_"].some((p) => tool.startsWith(p)))
    return Decision("approve", `side effect after untrusted input from ${session.tainted_by.at(-1)}`, tool);
  return d;
}

// ---------------------------------------------------------------- audit.py: HMAC hash chain
// json.dumps(body, sort_keys=True, separators=(",", ":")), ensure_ascii on
export class PyFloat { constructor(x) { this.x = x; } }               // a Python float, even when it holds a whole number
export function pyJson(v) {
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyFloat(v);
  if (v instanceof PyFloat) return pyFloat(v.x);
  if (typeof v === "string") return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  if (Array.isArray(v)) return "[" + v.map(pyJson).join(",") + "]";
  const cp = (k) => [...k].map((c) => c.codePointAt(0));
  const keys = Object.keys(v).sort((a, b) => { const x = cp(a), y = cp(b); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; });
  return "{" + keys.map((k) => pyJson(k) + ":" + pyJson(v[k])).join(",") + "}";
}
// repr(float). Both languages print the shortest digits that round-trip.
// shortcut: right for 1e-4 <= |x| < 1e16 (timestamps); Python and JavaScript switch to exponents at different sizes outside that.
const pyFloat = (x) => { const s = String(x); return s.includes(".") ? s : s + ".0"; };
export const GENESIS = "0".repeat(64);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export class AuditLog {
  #key; #ready;
  constructor(keyBytes, clock = () => Date.now() / 1000) {
    this.records = []; this.clock = clock;
    this.#ready = crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]).then((k) => (this.#key = k));
  }
  async mac(body) { await this.#ready; return hex(await crypto.subtle.sign("HMAC", this.#key, new TextEncoder().encode(pyJson(body)))); }
  async append(event) {
    const prev = this.records.length ? this.records.at(-1).mac : GENESIS;
    const body = { seq: this.records.length, ts: new PyFloat(this.clock()), prev, event };
    const rec = { ...body, mac: await this.mac(body) };
    this.records.push(rec); return rec;
  }
  async verify() {   // the index of the first invalid record, or null if the chain is intact
    let prev = GENESIS;
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i], body = { seq: r.seq, ts: r.ts, prev: r.prev, event: r.event };
      if (r.seq !== i || r.prev !== prev || r.mac !== await this.mac(body)) return i;
      prev = r.mac;
    }
    return null;
  }
}
