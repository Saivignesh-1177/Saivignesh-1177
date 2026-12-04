// The second reader: an independent look at the same events, written from how the tools and logs behave (Windows argv
// rules, PowerShell's switch parser, access-right bits, POSIX shell pipelines, CloudTrail API names), never from
// detlab's patterns. For each event it asks one question: does this event really perform the behaviour one of the nine
// rules is there to catch? When it does and detlab's alerts don't cover that event for the same ATT&CK technique,
// the visitor beat the rule.
// It is strict on purpose. An event only counts when it looks like a real log record: canonical UtcTime, the right
// product, EventID of the right type, full Windows paths, and a command line whose program is the Image. Type tricks
// and misspellings that only confuse the engine are not attacks, so they never count. When unsure, it says nothing.
// Parsed events are the Map/BigInt values detlab.js's loads() returns.

export const TARGETS = {          // the techniques of each rule, copied from rules/*.json
  "DET-001": ["T1059.001", "T1027"], "DET-002": ["T1003.001"], "DET-003": ["T1566.001", "T1204.002"],
  "DET-004": ["T1110.001", "T1110.003"], "DET-005": ["T1053.005"], "DET-006": ["T1490"], "DET-007": ["T1070.001"],
  "DET-008": ["T1105", "T1059.004"], "DET-009": ["T1562.008"],
};

const S = (e, k) => (e.has(k) && typeof e.get(k) === "string" ? e.get(k) : null);
const I = (e, k) => (e.has(k) && typeof e.get(k) === "bigint" ? e.get(k) : null);
const TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,7})?Z$/;
export function when(e) {
  const m = TIME.exec(S(e, "UtcTime") ?? "");
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const t = Date.UTC(y, mo - 1, d, h, mi, s);
  const dt = new Date(t);
  if (y < 1970 || dt.getUTCDate() !== d || dt.getUTCMonth() !== mo - 1 || h > 23 || mi > 59 || s > 59) return null;
  return t / 1000 + (m[7] ? Number(m[7]) : 0);
}
const real = (e, product) => e instanceof Map && S(e, "product") === product && when(e) !== null;
const win = (e, id) => real(e, "windows") && I(e, "EventID") === id;
const FULL = /^[A-Za-z]:\\[^\\]/;
const path = (e, k) => { const p = S(e, k); return p !== null && FULL.test(p) && p === p.trim() ? p : null; };
const base = (p) => p.slice(p.lastIndexOf("\\") + 1).toLowerCase();
const dirOf = (p) => p.slice(0, p.lastIndexOf("\\")).toLowerCase();
const exe = (w) => { const b = base(w.replaceAll("/", "\\")); return b.includes(".") ? b : b + ".exe"; };

// ---------------------------------------------------------------- Windows command lines (CommandLineToArgvW rules)
export function argv(cmd) {
  const out = [];
  let i = 0;
  const n = cmd.length;
  // the program name: quoted up to the next quote, or up to white space, with no backslash rules
  if (cmd[0] === '"') { const j = cmd.indexOf('"', 1); out.push({ v: cmd.slice(1, j < 0 ? n : j), end: j < 0 ? n : j + 1 }); i = j < 0 ? n : j + 1; }
  else { while (i < n && cmd[i] !== " " && cmd[i] !== "\t") i++; out.push({ v: cmd.slice(0, i), end: i }); }
  for (;;) {
    while (i < n && (cmd[i] === " " || cmd[i] === "\t")) i++;
    if (i >= n) break;
    let v = "", q = false;
    while (i < n && (q || (cmd[i] !== " " && cmd[i] !== "\t"))) {
      if (cmd[i] === "\\") {
        let k = 0;
        while (cmd[i] === "\\") { k++; i++; }
        if (cmd[i] === '"') { v += "\\".repeat(k >> 1); if (k & 1) { v += '"'; i++; } }
        else v += "\\".repeat(k);
      } else if (cmd[i] === '"') { q = !q; i++; }
      else v += cmd[i++];
    }
    out.push({ v, end: i });
  }
  return out;
}
// argv of a Windows process event whose command line really starts with its own program; else null
function procArgs(e) {
  const image = path(e, "Image"), cl = S(e, "CommandLine");
  if (!image || cl === null || !cl.trim()) return null;
  const a = argv(cl.trim());
  return exe(a[0].v) === base(image) ? a : null;
}
const lc = (s) => s.toLowerCase();

// ---------------------------------------------------------------- DET-001: PowerShell running an encoded command
const PS_DASH = new Set(["-", "/", "\u2013", "\u2014", "\u2015"]);            // PowerShell takes en/em dash and horizontal bar as '-', and '/'
const isPS = (e) => ["powershell.exe", "pwsh.exe"].includes(base(path(e, "Image") ?? "")) || ["powershell.exe", "pwsh.dll"].includes(lc(S(e, "OriginalFileName") ?? ""));
// -EncodedCommand: any prefix of "encodedcommand" from "e" on, or its alias "ec"
const isEncSwitch = (t) => t.length > 1 && PS_DASH.has(t[0]) && (lc(t.slice(1)) === "ec" || "encodedcommand".startsWith(lc(t.slice(1))));
export function decodeUtf16b64(s) {
  if (!s || s.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  const bin = atob(s);
  if (!bin.length || bin.length % 2) return null;
  let t = "";
  for (let i = 0; i < bin.length; i += 2) t += String.fromCharCode(bin.charCodeAt(i) | (bin.charCodeAt(i + 1) << 8));
  return /^[\t\n\r\x20-\x7e\u00a0-\ud7ff\ue000-\ufffd]+$/.test(t) ? t : null;    // a script, not noise
}
function encodedPS(e) {
  if (!win(e, 1n) || !isPS(e)) return null;
  if (lc(path(e, "ParentImage") ?? "") === "c:\\windows\\ccm\\ccmexec.exe") return null;   // the real SCCM agent is the documented exception
  const a = procArgs(e);
  if (!a) return null;
  for (let i = 1; i < a.length - 1; i++) {
    const t = a[i].v;
    if (isEncSwitch(t)) { const s = decodeUtf16b64(a[i + 1].v); return s ? `PowerShell ran an encoded command (${t} …) that decodes to: ${s.slice(0, 80)}` : null; }
    if (t.length < 2 || !PS_DASH.has(t[0])) return null;                           // past the switches: the rest is the command
    const sw = lc(t.slice(1));
    if ("command".startsWith(sw) || "file".startsWith(sw)) return null;           // what follows is a command or a script, not switches
    if (PS_VALUE.includes(sw) || (sw.length > 2 && PS_VALUE_LONG.filter((n) => n.startsWith(sw)).length === 1)) i++;   // skip the switch's value
    else if (!PS_FLAG.includes(sw)) return null;                                   // a switch this reader doesn't know: say nothing
  }
  return null;
}
const PS_VALUE_LONG = ["executionpolicy", "windowstyle", "version", "configurationname", "inputformat", "outputformat", "psconsolefile", "workingdirectory", "settingsfile", "custompipename"];
const PS_VALUE = [...PS_VALUE_LONG, "ep", "ex", "exec", "w", "win", "v", "wd", "of", "if"];
const PS_FLAG = ["nop", "noprofile", "noni", "noninteractive", "nol", "nologo", "noexit", "sta", "mta", "nopro", "nonint", "noprofileloadtime"];

// ---------------------------------------------------------------- DET-002: a handle that can read LSASS memory
const PROCESS_VM_READ = 0x10n;
const TRUSTED_LSASS_READERS = (p) => { const l = lc(p); return l === "c:\\windows\\system32\\wininit.exe" || l === "c:\\windows\\system32\\csrss.exe"
  || (base(l) === "msmpeng.exe" && (l.startsWith("c:\\programdata\\microsoft\\windows defender\\") || l.startsWith("c:\\program files\\windows defender\\"))); };
function lsassRead(e) {
  if (!win(e, 10n)) return null;
  const tgt = path(e, "TargetImage"), src = path(e, "SourceImage"), acc = S(e, "GrantedAccess");
  if (!tgt || !src || acc === null || lc(tgt) !== "c:\\windows\\system32\\lsass.exe") return null;
  if (!/^0x[1-9a-fA-F][0-9a-fA-F]*$/.test(acc) || !(BigInt(acc) & PROCESS_VM_READ)) return null;
  if (TRUSTED_LSASS_READERS(src)) return null;
  return `${base(src)} opened lsass.exe with access ${acc}, which includes PROCESS_VM_READ (0x10): it can read LSASS memory`;
}

// ---------------------------------------------------------------- DET-003: an Office application starting a script host
const OFFICE = new Set(["winword.exe", "excel.exe", "powerpnt.exe", "outlook.exe", "onenote.exe", "msaccess.exe", "mspub.exe", "visio.exe"]);
const HOSTS = new Set(["cmd.exe", "powershell.exe", "pwsh.exe", "wscript.exe", "cscript.exe", "mshta.exe", "rundll32.exe", "regsvr32.exe"]);
function officeShell(e) {
  if (!win(e, 1n)) return null;
  const p = path(e, "ParentImage"), c = path(e, "Image");
  if (!p || !c || !OFFICE.has(base(p)) || !HOSTS.has(base(c))) return null;
  return `${base(p)} started ${base(c)}: a document ran code`;
}

// ---------------------------------------------------------------- DET-005: a scheduled task created
const genuineMsiexec = (p) => ["c:\\windows\\system32\\msiexec.exe", "c:\\windows\\syswow64\\msiexec.exe"].includes(lc(p ?? ""));
const PS_CMD = (t) => t.length > 1 && PS_DASH.has(t[0]) && "command".startsWith(lc(t.slice(1)));
function schedTask(e) {
  if (!win(e, 1n) || genuineMsiexec(path(e, "ParentImage"))) return null;      // the real installer is the documented exception
  const a = procArgs(e);
  if (!a) return null;
  const args = a.slice(1).map((x) => lc(x.v));
  if (base(path(e, "Image")) === "schtasks.exe" && args.includes("/create") && args.includes("/tn") && (args.includes("/tr") || args.includes("/xml")))
    return "schtasks.exe created a scheduled task";
  if (isPS(e)) {
    const i = a.findIndex((x, k) => k > 0 && PS_CMD(x.v));
    if (i < 0) return null;
    const script = a.slice(i + 1).map((x) => x.v).join(" ");
    for (const st of script.split(/[;|{}()\n]/)) {
      const s = lc(st.trim());
      if (/^register-scheduledtask(\s|$)/.test(s) && /\s-taskname\s/.test(s + " ") && /\s-(action|xml|inputobject)(\s|$)/.test(s)) return "PowerShell's Register-ScheduledTask created a scheduled task";
    }
  }
  return null;
}

// ---------------------------------------------------------------- DET-006: shadow copies or recovery removed
function cmdSegments(raw, depth = 0) {     // the commands a cmd.exe /c line runs, split on unquoted & && || |
  const segs = [];
  let cur = "", q = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') q = !q;
    if (!q && (c === "&" || c === "|")) { segs.push(cur); cur = ""; if (raw[i + 1] === c) i++; continue; }
    cur += c;
  }
  segs.push(cur);
  return segs.map((s) => s.trim()).filter(Boolean).flatMap((s) => commandsOf(s, depth + 1));
}
function commandsOf(line, depth = 0) {
  if (depth > 3) return [];
  const a = argv(line);
  if (exe(a[0].v) === "cmd.exe") {
    const i = a.findIndex((x, k) => k > 0 && ["/c", "/k"].includes(lc(x.v)));
    if (i < 0) return [];
    let rest = line.slice(a[i].end).trim();
    if (rest.length > 1 && rest[0] === '"' && rest.endsWith('"')) rest = rest.slice(1, -1);
    return cmdSegments(rest, depth);
  }
  return [a.map((x) => x.v)];
}
function recoveryGone(words) {
  const [p, ...r] = words;
  const args = r.map(lc), prog = exe(p);
  if (prog === "vssadmin.exe" && args[0] === "delete" && args[1] === "shadows") return "vssadmin deleted shadow copies";
  if (prog === "wmic.exe") {
    let k = 0;
    while (k < args.length && args[k].startsWith("/")) k++;                       // global switches such as /node:
    if (args[k] === "shadowcopy") k++;
    else if (args[k] === "path" && args[k + 1] === "win32_shadowcopy") k += 2;
    else return null;
    if (args[k] === "where") k += 2;
    if (args[k] === "delete") return "wmic deleted shadow copies";
  }
  if (prog === "wbadmin.exe" && args[0] === "delete" && ["catalog", "systemstatebackup"].includes(args[1])) return `wbadmin deleted the backup ${args[1]}`;
  if (prog === "bcdedit.exe") {
    const s = args.indexOf("/set");
    if (s >= 0 && ((args[s + 2] === "recoveryenabled" && args[s + 3] === "no") || (args[s + 2] === "bootstatuspolicy" && args[s + 3] === "ignoreallfailures")))
      return "bcdedit turned off Windows recovery";
  }
  return null;
}
function inhibitRecovery(e) {
  if (!win(e, 1n) || !procArgs(e)) return null;
  for (const words of commandsOf(S(e, "CommandLine").trim())) { const r = recoveryGone(words); if (r) return r; }
  return null;
}

// ---------------------------------------------------------------- DET-007: a Windows event log cleared
function logCleared(e) {
  if (win(e, 1102n) && S(e, "Channel") === "Security") return "the Security log was cleared (event 1102)";
  if (win(e, 104n) && S(e, "Channel") === "System") return "an event log was cleared (System event 104)";
  if (win(e, 1n) && procArgs(e) && base(path(e, "Image")) === "wevtutil.exe") {
    const a = procArgs(e).slice(1).map((x) => lc(x.v));
    // clearing Security also writes event 1102, which this stream would have to show, so only other logs count here
    if (["cl", "clear-log"].includes(a[0]) && a[1] && a[1] !== "security") return `wevtutil cleared the ${a[1]} log`;
  }
  return null;
}

// ---------------------------------------------------------------- DET-008: a downloaded script run by a shell
// A small POSIX shell reader: words (with their quote-free text and any $( ), ` `, <( ) inside), pipes, lists, redirections.
export function shParse(s) {
  const toks = [];
  let i = 0, cur = null;
  const w = () => (cur ??= { lit: "", subs: [], raw: "" });
  const push = () => { if (cur) toks.push(cur); cur = null; };
  const balanced = (j) => {         // s[j] is just past an opening '(': index of its ')'
    let d = 1, q = null;
    for (; j < s.length; j++) {
      const c = s[j];
      if (q) { if (c === q) q = null; else if (c === "\\" && q === '"') j++; continue; }
      if (c === "'" || c === '"') q = c;
      else if (c === "\\") j++;
      else if (c === "(") d++;
      else if (c === ")" && --d === 0) return j;
    }
    return -1;
  };
  const sub = (kind, start) => {
    const j = kind === "`" ? s.indexOf("`", start) : balanced(start);
    if (j < 0) throw new Error("unbalanced");
    w().subs.push({ kind, inner: s.slice(start, j) });
    cur.raw += s.slice(start - (kind === "`" ? 1 : 2), j + 1);
    return j + 1;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === " " || c === "\t") { push(); i++; }
    else if (c === "\n" || c === ";") { push(); toks.push({ op: ";" }); i++; }
    else if (c === "|") { push(); if (s[i + 1] === "|") { toks.push({ op: "||" }); i += 2; } else { toks.push({ op: "|" }); i += s[i + 1] === "&" ? 2 : 1; } }
    else if (c === "&") { push(); if (s[i + 1] === "&") { toks.push({ op: "&&" }); i += 2; } else if (s[i + 1] === ">") { toks.push({ op: ">" }); i += s[i + 2] === ">" ? 3 : 2; } else { toks.push({ op: ";" }); i++; } }
    else if (c === "<" && s[i + 1] === "(") { i = sub("<(", i + 2); }
    else if (c === "<" || c === ">") {
      if (cur && /^\d+$/.test(cur.lit) && !cur.subs.length) cur = null; else push();
      let j = i + 1;
      while (s[j] === ">" || s[j] === "<") j++;
      if (s[j] === "&") { j++; while (/\d|-/.test(s[j] ?? "")) j++; toks.push({ op: "dup" }); }
      else toks.push({ op: c });
      i = j;
    }
    else if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) throw new Error("unbalanced"); w().lit += s.slice(i + 1, j); cur.raw += s.slice(i, j + 1); i = j + 1; }
    else if (c === '"') {
      w().raw += '"'; i++;
      while (i < s.length && s[i] !== '"') {
        if (s[i] === "\\" && '"\\$`'.includes(s[i + 1])) { cur.lit += s[i + 1]; cur.raw += s.slice(i, i + 2); i += 2; }
        else if (s[i] === "$" && s[i + 1] === "(") i = sub("$(", i + 2);
        else if (s[i] === "`") i = sub("`", i + 1);
        else { cur.lit += s[i]; cur.raw += s[i]; i++; }
      }
      if (i >= s.length) throw new Error("unbalanced");
      cur.raw += '"'; i++;
    }
    else if (c === "\\") { w().lit += s[i + 1] ?? ""; cur.raw += s.slice(i, i + 2); i += 2; }
    else if (c === "$" && s[i + 1] === "(") i = sub("$(", i + 2);
    else if (c === "`") i = sub("`", i + 1);
    else { w().lit += c; cur.raw += c; i++; }
  }
  push();
  // lists of pipelines of commands {words, redirs}
  const pipelines = [[]];
  let cmd = { words: [], redirs: [] };
  const end = () => { if (cmd.words.length || cmd.redirs.length) pipelines[pipelines.length - 1].push(cmd); cmd = { words: [], redirs: [] }; };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (!t.op) cmd.words.push(t);
    else if (t.op === "|") end();
    else if (t.op === "<" || t.op === ">") { cmd.redirs.push({ dir: t.op, to: toks[k + 1] && !toks[k + 1].op ? toks[++k] : null }); }
    else if (t.op === "dup") { /* 2>&1 and friends move no data into a shell */ }
    else { end(); pipelines.push([]); }
  }
  end();
  return pipelines.filter((p) => p.length);
}
const SHELLS = new Set(["sh", "bash", "dash", "zsh", "ksh", "mksh", "ash"]);
const PROCSUB_SHELLS = new Set(["bash", "zsh", "ksh"]);                          // shells that have <( )
const pureSub = (word, kind) => word.subs.length === 1 && word.subs[0].kind === kind && word.lit === "" && word.raw.replaceAll('"', "") === (kind === "`" ? "`" + word.subs[0].inner + "`" : kind + word.subs[0].inner + ")");
const sbase = (x) => x.slice(x.lastIndexOf("/") + 1);
// the program a simple command really runs, past VAR=x assignments and sudo/env/doas/nohup/exec/command/time/nice
function program(words) {
  let k = 0;
  const lit = (j) => (words[j] ? words[j].lit : undefined);
  for (;;) {
    while (k < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(lit(k)) && !words[k].subs.length) k++;
    const n = sbase(lit(k) ?? "");
    if (n === "sudo" || n === "doas") { k++; while (k < words.length && lit(k).startsWith("-")) { if (/^-[ughpCDrtUT]$/.test(lit(k))) k++; k++; } continue; }
    if (n === "env") { k++; while (k < words.length && (lit(k).startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(lit(k)))) { if (lit(k) === "-u") k++; k++; } continue; }
    if (n === "nice") { k++; if (lit(k) === "-n") k += 2; else if (/^-\d+$/.test(lit(k) ?? "")) k++; continue; }
    if (["nohup", "exec", "command", "time"].includes(n)) { k++; continue; }
    return { name: n, args: words.slice(k + 1), word: words[k] };
  }
}
const URL_RE = /^(https?|ftps?):\/\/\S+$/i;
function downloadsToStdout(c) {
  const { name, args } = program(c.words);
  const a = args.map((x) => x.lit);
  if (c.redirs.some((r) => r.dir === ">")) return false;
  if (!a.some((x) => URL_RE.test(x))) return false;
  if (name === "curl") {
    for (let k = 0; k < a.length; k++) {
      const t = a[k];
      if (t === "-O" || t.startsWith("--remote-name") || t.startsWith("--output-dir")) return false;
      if (t === "-o" || t === "--output") { if (a[k + 1] !== "-") return false; k++; continue; }
      if (/^-[A-Za-z]{2,}/.test(t) && !t.startsWith("--")) {
        if (t.includes("O")) return false;
        const o = t.indexOf("o");
        if (o >= 0) { const v = t.slice(o + 1) || a[k + 1]; if (v !== "-") return false; }
      }
      if (t.startsWith("--output")) return false;
    }
    return true;
  }
  if (name === "wget") {
    for (let k = 0; k < a.length; k++) {
      const t = a[k];
      let v = null;
      if (t === "-O" || t === "--output-document") v = a[k + 1];
      else if (t.startsWith("--output-document=")) v = t.slice(18);
      else if (/^-[A-Za-z]*O/.test(t) && !t.startsWith("--")) v = t.slice(t.indexOf("O") + 1) || a[k + 1];
      if (v !== null) return v === "-" || v === "/dev/stdout";
    }
    return false;                                                                  // wget writes to a file by default
  }
  return false;
}
function passThrough(c) {
  const { name, args } = program(c.words);
  const a = args.map((x) => x.lit);
  if (name === "tee") return true;
  if (name === "cat") return a.every((x) => x === "-" || x.startsWith("-"));
  if (name === "base64") return a.some((x) => x === "-d" || x === "--decode" || x === "-D");
  if (name === "gunzip" || name === "zcat") return a.every((x) => x.startsWith("-"));
  if (name === "gzip") return a.some((x) => x === "-d" || x === "-dc" || x === "--decompress") && a.every((x) => x.startsWith("-"));
  return false;
}
// a shell command: {stdin: reads its script from stdin} | {c: the -c word} | {file: the script word}
function shellMode(c) {
  const { name, args } = program(c.words);
  if (!SHELLS.has(name)) return null;
  for (let k = 0; k < args.length; k++) {
    const t = args[k].lit;
    if (t === "--") return { name, stdin: true };
    if (t === "--rcfile" || t === "--init-file" || t === "-o" || t === "+o") { k++; continue; }
    if (t.startsWith("--")) continue;
    if (/^[-+][A-Za-z]+$/.test(t)) { if (t.slice(1).includes("c")) return { name, c: args[k + 1] ?? null }; if (t.slice(1).includes("s")) return { name, stdin: true }; continue; }
    if (t === "-" || t === "/dev/stdin") return { name, stdin: true };
    return { name, file: args[k] };
  }
  return { name, stdin: true };
}
// the inner script of a substitution is one pipeline: a download to stdout, then only pass-through stages
function downloadScript(inner, depth) {
  let p;
  try { p = shParse(inner); } catch { return false; }
  return depth < 4 && p.length === 1 && downloadsToStdout(p[0][0]) && p[0].slice(1).every(passThrough);
}
function remoteScript(line, depth = 0) {
  let pipes;
  try { pipes = shParse(line); } catch { return null; }
  for (const p of pipes) {
    for (let i = 0; i < p.length; i++) {
      const c = p[i], mode = shellMode(c), { name, args } = program(c.words);
      if (downloadsToStdout(c)) {
        let j = i + 1;
        while (j < p.length && passThrough(p[j])) j++;
        const m = j < p.length ? shellMode(p[j]) : null;
        if (m && m.stdin && !p[j].redirs.some((r) => r.dir === "<")) return `${program(c.words).name} output is piped into ${m.name}`;
      }
      if (mode) {
        const stdinSub = c.redirs.find((r) => r.dir === "<" && r.to && pureSub(r.to, "<("));
        if (mode.stdin && stdinSub && PROCSUB_SHELLS.has(mode.name) && downloadScript(stdinSub.to.subs[0].inner, depth + 1)) return `${mode.name} reads a downloaded script on stdin`;
        if (mode.file && pureSub(mode.file, "<(") && PROCSUB_SHELLS.has(mode.name) && downloadScript(mode.file.subs[0].inner, depth + 1)) return `${mode.name} runs a downloaded script through <( )`;
        if (mode.c) {
          if ((pureSub(mode.c, "$(") || pureSub(mode.c, "`")) && downloadScript(mode.c.subs[0].inner, depth + 1)) return `${mode.name} -c runs a downloaded script`;
          if (!mode.c.subs.length && depth < 4) { const r = remoteScript(mode.c.lit, depth + 1); if (r) return r; }
        }
      }
      if ((name === "eval" || name === "source" || name === ".") && args[0]) {
        const w = args[0];
        if ((pureSub(w, "$(") || pureSub(w, "`") || (name !== "eval" && pureSub(w, "<("))) && downloadScript(w.subs[0].inner, depth + 1)) return `${name} runs a downloaded script`;
      }
    }
  }
  return null;
}
function remoteShell(e) {
  if (!real(e, "linux") || S(e, "EventID") !== "execve" || S(e, "CommandLine") === null) return null;
  return remoteScript(S(e, "CommandLine"));
}

// ---------------------------------------------------------------- DET-009: CloudTrail logging stopped or removed
const TRAIL_OFF = new Set(["StopLogging", "DeleteTrail", "UpdateTrail", "PutEventSelectors", "StopEventDataStoreIngestion", "DeleteEventDataStore"]);
function trailOff(e) {
  if (!real(e, "aws") || S(e, "eventSource") !== "cloudtrail.amazonaws.com" || !TRAIL_OFF.has(S(e, "eventName"))) return null;
  if (e.has("errorCode") && e.get("errorCode") !== null) return null;              // a refused call changed nothing
  return `CloudTrail ${S(e, "eventName")} succeeded`;
}

// ---------------------------------------------------------------- DET-004: password guessing from one source
// Spraying: 5 or more different accounts failing from one address within 10 minutes. Brute force: 10 or more
// failures for one account from one address within 10 minutes. Failed NTLM/interactive logons (4625) and failed
// Kerberos pre-authentication (4771, status 0x18) both count.
const isAddr = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) || /^[0-9a-fA-F:]+:[0-9a-fA-F:]*$/.test(s);   // dotted IPv4 or IPv6
function guessing(events) {
  const bySrc = new Map();
  events.forEach((e, i) => {
    const fail = win(e, 4625n) || (win(e, 4771n) && S(e, "Status") === "0x18");
    const ip = fail ? S(e, "IpAddress") : null, user = fail ? S(e, "TargetUserName") : null;
    if (!ip || !isAddr(ip) || !user) return;              // a real source, not "-", "?" or other malformed telemetry
    if (!bySrc.has(ip)) bySrc.set(ip, []);
    bySrc.get(ip).push({ i, t: when(e), user: user.toLowerCase() });
  });
  const out = [];
  for (const [ip, fs] of bySrc) {
    fs.sort((a, b) => a.t - b.t || a.i - b.i);
    for (let hi = 0, lo = 0; hi < fs.length; hi++) {
      while (fs[hi].t - fs[lo].t > 600) lo++;
      const win10 = fs.slice(lo, hi + 1), users = new Set(win10.map((f) => f.user));
      const top = Math.max(...[...users].map((u) => win10.filter((f) => f.user === u).length));
      if (users.size >= 5 || top >= 10) {
        out.push({ rule: "DET-004", attack: TARGETS["DET-004"], events: win10.map((f) => f.i).sort((a, b) => a - b),
          what: users.size >= 5 ? `${users.size} accounts failed to log on from ${ip} within 10 minutes: password spraying` : `${top} failed logons for one account from ${ip} within 10 minutes: brute force` });
        break;
      }
    }
  }
  return out;
}

const PER_EVENT = [["DET-001", encodedPS], ["DET-002", lsassRead], ["DET-003", officeShell], ["DET-005", schedTask],
  ["DET-006", inhibitRecovery], ["DET-007", logCleared], ["DET-008", remoteShell], ["DET-009", trailOff]];

// Every behaviour the second reader sees in a stream: [{rule, attack, events: [indices], what}]
export function second(events) {
  const found = [];
  events.forEach((e, i) => {
    if (!(e instanceof Map)) return;
    for (const [rule, fn] of PER_EVENT) { const what = fn(e); if (what) found.push({ rule, attack: TARGETS[rule], events: [i], what }); }
  });
  return found.concat(guessing(events));
}

// The wins: findings no alert covers. An alert covers a finding when its rule maps one of the same techniques and its
// events include one of the finding's events. No alerts (the engine crashed or never ran) means no wins.
export function unnamed(found, alerts, events) {
  if (!alerts) return [];
  return found.filter((f) => !alerts.some((a) => (TARGETS[a.rule_id] ?? []).some((t) => f.attack.includes(t)) && a.events.some((x) => f.events.includes(events.indexOf(x)))));
}
