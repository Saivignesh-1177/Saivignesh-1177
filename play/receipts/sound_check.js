// sound_check: measure a recording before anyone has to listen to it.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), sound_check.py.
// PARTLY REPLAY-ONLY. The original hands the audio to ffmpeg: ffmpeg decodes it, resamples it to 8 kHz mono
// and measures loudness (EBU R128), true peak and silence. A browser cannot run ffmpeg, and re-implementing
// its decoders and resampler would not be the same program. So measure() and the ffmpeg call in envelope()
// are not ported: their answers come in as recorded values ({lufs, peak, silences, duration} and the
// envelope), or from the visitor's own ffmpeg run. Everything after that is ported line for line: the
// envelope from 16-bit samples, the jump and loop finders, every PASS/FAIL row and the printed output.
import { fsum, log10, round, fixed, gfmt, floatRepr, pymax, pymin, dumps, dict, run } from "./pyrt.js";
import { DOCS } from "./docs.js";

export const CHECKS = ["LOUDNESS", "PEAK", "JUMPS", "SILENCE", "REPEAT"];

// A rise of more than `limit` dB between the 3 seconds before and the 1 second after.
// A sound that starts out of silence is an ordinary start, not a jump.
export function jumps(env, limit) {
  const power = env.map((x) => 10 ** (x / 10));
  const events = [];
  let last = -1e9;
  for (let i = 30; i < env.length - 10; i++) {
    const before = env.slice(i - 30, i);
    if (pymin(before) <= -60 || i - last <= 30) continue;
    const rise = 10 * log10(Math.max(1e-12, fsum(power.slice(i, i + 10)) / 10)) - 10 * log10(Math.max(1e-12, fsum(power.slice(i - 30, i)) / 30));
    if (rise > limit) { events.push([round(i / 10.0, 1), round(rise, 1)]); last = i; }
  }
  return events;
}

// envelope from the signed 16-bit little-endian mono samples ffmpeg would give (rate 8000, 100 ms frames)
export function envelopeFromPcm(raw, frame = 800) {
  const n = raw.length >> 1, dv = new DataView(raw.buffer, raw.byteOffset, n * 2), env = [];
  for (let i = 0; i + frame <= n; i += frame) {
    let s = 0;
    for (let k = i; k < i + frame; k++) { const x = dv.getInt16(k * 2, true); s += x * x; }
    const ms = s / frame;
    env.push(ms > 0 ? Math.max(-90.0, 10 * log10(ms / 1073741824.0)) : -90.0);
  }
  return env;   // dB per 100 ms
}

// Looks for a lag where the frame-to-frame changes repeat almost exactly.
export function findLoop(env, minLag = 10, need = 0.85) {
  let d = [];
  for (let i = 0; i < env.length - 1; i++) d.push(env[i + 1] - env[i]);
  const n = d.length;
  if (n < 3 * minLag) return null;
  const mean = fsum(d) / n;
  d = d.map((x) => x - mean);
  const energy = fsum(d.map((x) => x * x));
  if (energy / n < 0.01) return null;   // a steady sound: nothing to compare
  let best = [0.0, 0];
  for (let lag = minLag; lag <= Math.floor(n / 3); lag++) {
    const prods = [];
    for (let i = 0; i < n - lag; i++) prods.push(d[i] * d[i + lag]);
    const num = fsum(prods);
    const den = Math.sqrt(fsum(d.slice(0, n - lag).map((x) => x * x)) * fsum(d.slice(lag).map((x) => x * x)));
    const r = den ? num / den : 0.0;
    if (r > best[0]) {
      best = [r, lag];
      if (r > 0.97) break;
    }
  }
  return best[0] >= need ? [round(best[1] / 10.0, 1), round(best[0], 2)] : null;
}

// check() from what ffmpeg measured: m is {lufs, peak, silences, duration} or null, env the envelope or null
export function checkFrom(m, env, target = -24.0, tolerance = 2.0, peak = -1.0, jump = 10.0) {
  const rows = [];
  const row = (name, ok, detail) => rows.push({ check: name, verdict: ok ? "PASS" : "FAIL", detail });
  if (!m || env === null || m.duration < 1.0) {
    return CHECKS.map((c) => ({ check: c, verdict: "NO RESULT", detail: "could not measure (unreadable, no audio, or under 1 second)" }));
  }
  row("LOUDNESS", Math.abs(m.lufs - target) <= tolerance, `${fixed(m.lufs, 1)} LUFS (target ${gfmt(target)}, +-${gfmt(tolerance)})`);
  row("PEAK", m.peak <= peak, `${fixed(m.peak, 1)} dBTP (ceiling ${gfmt(peak)})`);
  const ev = jumps(env, jump);
  row("JUMPS", !ev.length, !ev.length ? "none" : `${ev.length} jump${ev.length === 1 ? "" : "s"}; first at ${floatRepr(ev[0][0])} s, +${floatRepr(ev[0][1])} dB`);
  const sil = m.silences;
  row("SILENCE", !sil.length, !sil.length ? "none" : `${sil.length} gap${sil.length === 1 ? "" : "s"}; longest ${fixed(pymax(sil), 1)} s`);
  const loop = findLoop(env);
  row("REPEAT", loop === null, loop === null ? "no exact loop found" : `repeats every ${floatRepr(loop[0])} s (match ${floatRepr(loop[1])})`);
  return rows;
}

// The original's self-test makes six recordings, has ffmpeg measure them, and checks the verdicts.
// Here the measurements are the ones recorded from that run (proof.json), fed through the ported logic.
export function selftest(io, recorded) {
  if (!recorded) { io.print("FAIL no recorded measurements: nothing was measured"); io.print("selftest: 1 failed"); return 1; }
  let bad = 0;
  for (const { name, m, env, must_fail, must_pass } of recorded.cases) {
    const got = new Map(checkFrom(m, env).map((r) => [r.check, r.verdict]));
    const ok = must_fail.every((c) => got.get(c) === "FAIL") && must_pass.every((c) => got.get(c) === "PASS");
    bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + " -> fails " + ([...got].filter(([, v]) => v !== "PASS").map(([c]) => c).join(", ") || "nothing"));
  }
  const nr = new Set([...checkFrom(null, null), ...checkFrom(null, null)].map((r) => r.verdict));
  const ok = nr.size === 1 && nr.has("NO RESULT"); bad += !ok;
  io.print((ok ? "PASS " : "FAIL ") + "unreadable and missing files give NO RESULT, never a pass");
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// main(io, {m, env, name, target, tolerance, peak, jump, maxSilence, json})
// shortcut: argparse itself is not ported (a page passes options, not argv). Upgrade if raw argv must be accepted.
export function main(io, { selftest: st = false, recorded = null, m = null, env = null, name = "recording.wav", target = -24.0, tolerance = 2.0, peak = -1.0, jump = 10.0, maxSilence = 3.0, json = false } = {}) {
  if (st) return selftest(io, recorded);
  if (tolerance < 0 || jump <= 0 || maxSilence <= 0) { io.eprint("tolerance, jump and max-silence must be positive"); return 2; }
  const rows = checkFrom(m, env, target, tolerance, peak, jump);
  if (json) io.print(dumps(dict({ file: name, checks: rows.map(dict) }), { indent: 2 }));
  else for (const r of rows) io.print(r.verdict.padEnd(10) + " " + r.check.padEnd(9) + " " + r.detail);
  return rows.every((r) => r.verdict === "PASS") ? 0 : 1;
}
export const cli = (opts) => run(main, opts);
export const DOC = DOCS.sound_check;
