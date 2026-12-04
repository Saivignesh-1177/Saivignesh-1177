// walk_audit: read a robot player's trail and find where the world is broken.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), walk_audit.py.
// Pure text and arithmetic, fully ported: read_trail() (json.loads and float() as Python does them),
// the five checks, math.hypot as CPython computes it, and the printed rows and exit code. The trail is
// given as bytes or text instead of a path (null stands for a file that cannot be read).
import { loads, toFloat, hypot, fixed, pymax, strip, isDict, get, dumps, dict, readText, run, PyErr } from "./pyrt.js";

export const CHECKS = ["STUCK", "FELL", "TELEPORT", "CIRCLING", "GOALS"];
const CAUGHT = new Set(["ValueError", "JSONDecodeError", "KeyError", "TypeError"]);

// file lines as Python iterates them: split after each \n, newlines already translated
export const lines = (text) => { const a = text.split("\n").map((l, i, all) => (i < all.length - 1 ? l + "\n" : l)); if (a[a.length - 1] === "") a.pop(); return a; };

export function readTrail(text, scale) {
  const pts = [], goals = [], reached = new Set();
  let lastT = -Infinity, n = 0;
  for (const line of lines(text)) {
    n++;
    if (!strip(line)) continue;
    let o, t, x, y, z;
    try {
      o = loads(line);
      const at = (k) => {
        if (!isDict(o)) throw new PyErr("TypeError");
        if (!o.has(k)) throw new PyErr("KeyError");
        return toFloat(o.get(k));
      };
      [t, x, y, z] = ["t", "x", "y", "z"].map(at);
      if (![t, x, y, z].every(Number.isFinite) || t < lastT) throw new PyErr("ValueError");
    } catch (e) {
      if (e instanceof PyErr && CAUGHT.has(e.type)) return [null, `line ${n} is not a usable sample`, null, null];
      throw e;
    }
    lastT = t;
    pts.push([t, x / scale, y / scale, z / scale, get(o, "want_move", true) !== false]);
    if (typeof get(o, "goal") === "string" && !goals.includes(o.get("goal"))) goals.push(o.get("goal"));
    if (typeof get(o, "reached") === "string") reached.add(o.get("reached"));
  }
  return [pts, "", goals, reached];
}

// audit(trail, scale, floor): trail is bytes or text, or null for a file that cannot be read
export function audit(trail, scale = 1.0, floor = null) {
  let pts, problem, goals, reached;
  if (trail === null) [pts, problem] = [null, "cannot read the trail"];
  else [pts, problem, goals, reached] = readTrail(readText(trail, "replace"), scale);
  if (pts !== null && pts.length < 2) [pts, problem] = [null, "fewer than two samples"];
  if (pts === null) return CHECKS.map((c) => ({ check: c, verdict: "NO RESULT", detail: problem }));
  const d2 = (a, b) => hypot(a[1] - b[1], a[2] - b[2]);
  const stuck = [], fell = [], tele = [], circ = [];
  const last = (a) => a[a.length - 1];
  // STUCK: anchor-and-hold
  let a = 0;
  for (let i = 1; i <= pts.length; i++) {
    if (i === pts.length || d2(pts[a], pts[i]) > 0.5 || Math.abs(pts[a][3] - pts[i][3]) > 0.5 || !pts[i][4] || !pts[a][4]) {
      if (pts[a][4] && pts[i - 1][0] - pts[a][0] >= 5.0) stuck.push([pts[a][0], pts[i - 1][0] - pts[a][0], pts[a].slice(1, 4)]);
      a = i;
    }
  }
  // FELL / TELEPORT
  let j = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = pts[i][0] - pts[i - 1][0];
    while (pts[i][0] - pts[j][0] > 1.0) j += 1;
    const drop = pymax(pts.slice(j, i + 1).map((p) => p[3])) - pts[i][3];
    const under = floor !== null && pts[i][3] < floor && floor <= pts[i - 1][3];
    if ((drop > 5.0 && (!fell.length || pts[i][0] - last(fell)[0] > 2.0)) || under) fell.push([pts[i][0], drop, pts[i].slice(1, 4)]);
    else if (dt > 0 && d2(pts[i], pts[i - 1]) / dt > 30.0 && drop <= 5.0) tele.push([pts[i][0], d2(pts[i], pts[i - 1]), pts[i].slice(1, 4)]);
  }
  // CIRCLING: 60 s windows
  j = 0;
  let pathLen = 0.0;
  const seg = [0.0];
  for (let i = 1; i < pts.length; i++) seg.push(d2(pts[i], pts[i - 1]));
  for (let i = 1; i < pts.length; i++) {
    pathLen += seg[i];
    while (pts[i][0] - pts[j][0] > 60.0) { j += 1; pathLen -= seg[j]; }
    if (pts[i][0] - pts[j][0] >= 55.0 && pathLen > 40.0 && (!circ.length || pts[i][0] - last(circ)[0] > 60.0)) {
      const far = []; for (let k = j; k <= i; k++) far.push(d2(pts[k], pts[j]));
      if (pymax(far) < 10.0) circ.push([pts[i][0], pathLen, pts[i].slice(1, 4)]);
    }
  }
  const missed = goals.filter((g) => !reached.has(g));
  const where = (p) => `(${fixed(p[0], 1)}, ${fixed(p[1], 1)}, ${fixed(p[2], 1)}) m`;
  const s = (n) => (n === 1 ? "" : "s");
  const rows = [];
  const row = (name, items, text) => rows.push({ check: name, verdict: items.length ? "FAIL" : "PASS", detail: items.length ? text() : "none", count: items.length });
  row("STUCK", stuck, () => `${stuck.length} place${s(stuck.length)}; first at ${fixed(stuck[0][0], 0)} s for ${fixed(stuck[0][1], 0)} s at ${where(stuck[0][2])}`);
  row("FELL", fell, () => `${fell.length} fall${s(fell.length)}; first at ${fixed(fell[0][0], 0)} s near ${where(fell[0][2])}`);
  row("TELEPORT", tele, () => `${tele.length} jump${s(tele.length)}; first at ${fixed(tele[0][0], 0)} s, ${fixed(tele[0][1], 0)} m in one step, to ${where(tele[0][2])}`);
  row("CIRCLING", circ, () => `${circ.length} time${s(circ.length)}; first by ${fixed(circ[0][0], 0)} s near ${where(circ[0][2])}`);
  row("GOALS", missed, () => `${missed.length} of ${goals.length} never reached: ${missed.slice(0, 5).join(", ")}`);
  if (!missed.length) rows[rows.length - 1].detail = goals.length ? `${goals.length} of ${goals.length} reached` : "no goals were given";
  return rows;
}

// ---------------------------------------------------------------- self-test (the same trails, written as Python's json.dumps writes them)
const sample = (o) => new Map(Object.entries(o));
const walk = (t0, t1, x0 = 0.0, z = 0.0, v = 1.5) => Array.from({ length: Math.trunc((t1 - t0) * 2) }, (_, i) => sample({ t: t0 + i * 0.5, x: x0 + v * i * 0.5, y: 0.0, z }));
const trail = (samples) => samples.map((s) => (typeof s === "string" ? s : dumps(s)) + "\n").join("");
const withKey = (s, k, v) => { const m = new Map(s); m.set(k, v); return m; };
export function selftest(io) {
  const good = walk(0, 60); good[0].set("goal", "gate"); good[good.length - 1].set("reached", "gate");
  const stand = Array.from({ length: 20 }, (_, i) => sample({ t: 20 + i * 0.5, x: 30.0, y: 0.0, z: 0.0 }));
  const rest = stand.map((s) => withKey(s, "want_move", false));
  const circle = Array.from({ length: 200 }, (_, i) => sample({ t: i * 0.5, x: 4 * Math.cos(i * 0.25), y: 4 * Math.sin(i * 0.25), z: 0.0 }));
  const cases = [
    ["clean walk", good, [], 1.0, null],
    ["stuck for 10 s", [...walk(0, 20), ...stand, ...walk(30, 40, 30.0)], ["STUCK"], 1.0, null],
    ["resting on purpose", [...walk(0, 20), ...rest, ...walk(30, 40, 30.0)], [], 1.0, null],
    ["fell through the floor", [...walk(0, 10), sample({ t: 10.0, x: 15.0, y: 0.0, z: -4.0 }), sample({ t: 10.5, x: 15.0, y: 0.0, z: -22.0 })], ["FELL"], 1.0, null],
    ["went under the floor line", [...walk(0, 10), sample({ t: 10.0, x: 15.0, y: 0.0, z: -2.0 })], ["FELL"], 1.0, -1.0],
    ["teleported", [...walk(0, 10), ...walk(10, 20, 500.0)], ["TELEPORT"], 1.0, null],
    ["walking in circles", circle, ["CIRCLING"], 1.0, null],
    ["goal never reached", walk(0, 30).map((s) => withKey(s, "goal", "tower")), ["GOALS"], 1.0, null],
    ["centimetre trail, clean", walk(0, 30).map((s) => withKey(s, "x", s.get("x") * 100)), [], 100.0, null],
  ];
  let bad = 0;
  for (const [name, samples, want, scale, floor] of cases) {
    const got = audit(trail(samples), scale, floor).filter((r) => r.verdict !== "PASS").map((r) => r.check);
    const ok = JSON.stringify(got) === JSON.stringify(want); bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + " -> fails " + (got.join(", ") || "nothing") + (ok ? "" : `  (want ${JSON.stringify(want)})`));
  }
  const nan = sample({ t: 0n, x: "NaN", y: 0n, z: 0n });
  for (const [name, samples] of [["broken line", [...walk(0, 5), "{oops"]], ["time running backwards", [...walk(0, 5), ...walk(0, 5)]], ["empty trail", []], ["not-a-number position", [nan, nan, nan]]]) {
    const got = new Set(audit(trail(samples)).map((r) => r.verdict));
    const ok = got.size === 1 && got.has("NO RESULT"); bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + " gives NO RESULT, never a pass");
  }
  const miss = new Set(audit(null).map((r) => r.verdict));
  const ok = miss.size === 1 && miss.has("NO RESULT"); bad += !ok;
  io.print((ok ? "PASS " : "FAIL ") + "missing file gives NO RESULT");
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// main(io, opts): the parsed command line {trail, name, unit, floor, json}, or {selftest: true}
// shortcut: argparse itself is not ported (a page passes options, not argv). Upgrade if raw argv must be accepted.
export function main(io, { selftest: st = false, trail = null, name = "trail.jsonl", unit = "m", floor = null, json = false } = {}) {
  if (st) return selftest(io);
  const scale = unit === "cm" ? 100.0 : 1.0;
  const rows = audit(trail, scale, floor === null ? null : floor / scale);
  if (json) io.print(dumps(dict({ trail: name, checks: rows.map((r) => dict("count" in r ? { ...r, count: BigInt(r.count) } : r)) }), { indent: 2 }));
  else for (const r of rows) io.print(r.verdict.padEnd(10) + " " + r.check.padEnd(9) + " " + r.detail);
  return rows.every((r) => r.verdict === "PASS") ? 0 : 1;
}
export const cli = (opts) => run(main, opts);
