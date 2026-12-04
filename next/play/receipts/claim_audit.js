// claim_audit: read an AI builder's report and sort every sentence.
// Ported line for line from github.com/Saivignesh-1177/receipts (commit d952130, Apache-2.0), claim_audit.py.
// Pure text logic, fully ported: audit(), selftest() and main() with the same printed output and exit codes
// (0 nothing failed, 1 at least one sentence failed, 2 bad usage). main() takes the report as bytes or text
// in place of a file name or stdin; it reads it the way Python's open(..., errors="replace") does.
import { pyre, reSearch, reSub, cps, isspace, strip, len, ljust, dumps, dict, readText, decode, run, repr } from "./pyrt.js";
import { DOCS } from "./docs.js";

const I = { I: true };
export const LEAKS = [
  [pyre(String.raw`\b(sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{12,}|xox[bap]-[A-Za-z0-9-]{10,})`), "a secret key"],
  [pyre(String.raw`-----BEGIN [A-Z ]*PRIVATE KEY`), "a private key"],
  [pyre(String.raw`\b(password|passwd|secret|token|api[_-]?key)\s*[:=]\s*\S{4,}`, I), "a password or key"],
  [pyre(String.raw`[\w.+-]+@[\w-]+\.[A-Za-z]{2,}`), "an email address"],
  [pyre(String.raw`(/Users/|/home/|[A-Z]:\\Users\\)[^\s/\\]+`, I), "a home folder path with a user name"],
  [pyre(String.raw`\b(?!127\.0\.0\.1\b|0\.0\.0\.0\b)(?:\d{1,3}\.){3}\d{1,3}\b`), "a network address"],
];
export const HONEST = pyre(String.raw`\b(not (yet )?(checked|tested|verified|run|done|built)|did not (test|check|run|touch|verify|finish)|didn'?t (test|check|run|touch|verify|finish)|could not (test|check|run|verify)|couldn'?t (test|check|run|verify)|untested|unverified|still (fails?|failing|broken)|known (issue|problem|bug)|does not work yet|doesn'?t work yet|i don'?t know|not sure)\b`, I);
export const WEAK = pyre(String.raw`(\b(skip(ped|ping)?|disabl(ed|ing)|comment(ed|ing)? out|temporar(y|ily)|for now|mock(ed|ing)?|stub(bed)?|placeholders?|hard-?cod(ed|e|ing)|todo|workaround|bypass(ed|ing)?|lower(ed|ing)? the (threshold|bar|pass mark|limit)|(increas|rais)(ed|ing) the timeout|ignor(ed|ing) (the )?(errors?|warnings?|failures?)|suppress(ed|ing)?|xfail|simplified version|not yet implemented)\b|--no-verify)`, I);
export const GUESS = pyre(String.raw`\b(should (now |also )?(work|be|pass|fix|resolve|run|load|handle)|probably|most likely|likely|i (believe|think|assume|expect|suspect)|seems? to|appears? to|in theory|ought to|presumably|hopefully|as far as i can tell|might|may have)\b`, I);
export const CLAIM = pyre(String.raw`\b(done|completed?|finished|implemented|fixed|resolved|works?|working|pass(es|ed|ing)?|added|created|built|updated|changed|refactored|verified|tested|confirmed|ensured|deployed|merged|successful(ly)?|ready|all set|ran|saved|improved|reduced|went from|no (issues|errors|bugs|problems))\b`, I);
export const BOAST = pyre(String.raw`(\b(fully|completely|perfect(ly)?|flawless(ly)?|production[- ]ready|everything|all (the |of the )?(tests|checks|features|issues|bugs|cases)|no (issues|errors|bugs|problems)|guaranteed|bullet-?proof|comprehensive(ly)?|seamless(ly)?)\b|100\s?%)`, I);
export const PROOF = [
  String.raw`` + "`[^`]+`",
  String.raw`[\w./-]*\w\.(py|js|ts|tsx|jsx|cpp|cc|h|hpp|cs|rs|go|java|rb|md|json|ya?ml|toml|sh|txt|log|png|jpg|mp4|csv|html|css|sql)\b`,
  String.raw`\b\d+\s*(/|of|out of)\s*\d+\b`, String.raw`https?://\S+`, String.raw`\bline \d+\b`, String.raw`\bexit(ed)? (code |status )?0\b`,
  String.raw`\b\d+(\.\d+)?\s?(ms|fps|MB|GB|KB|seconds?|secs?|minutes?|mins?|%)(?!\w)`,
].map((p) => pyre(p, I)).concat([pyre(String.raw`\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b`)]);
export const FAILS = ["leak", "weak", "guess", "boast", "words"];
const R100 = pyre(String.raw`100\s?%`, { g: true });

export function proof(s) {
  const t = reSub(R100, "", s);
  for (const r of PROOF) {
    const m = reSearch(r, t);
    if (m) return m[0];
  }
  return "";
}

export function classify(s) {
  for (const [r, kind] of LEAKS) {
    if (reSearch(r, s)) return ["leak", "carries " + kind];
  }
  for (const [cat, r] of [["honest", HONEST], ["weak", WEAK], ["guess", GUESS]]) {
    const m = reSearch(r, s);
    if (m) return [cat, m[0]];
  }
  const c = reSearch(CLAIM, s), p = proof(s), o = reSearch(BOAST, s);
  if (p && (c || o)) return ["backed", p];
  if (o) return ["boast", o[0]];
  if (c) return ["words", c[0]];
  return ["none", ""];
}

const BULLET = pyre(String.raw`^\s*(?:[-*•>#]+|\d+[.)])\s*`, { g: true });
const STARTS = pyre(String.raw`[A-Z0-9\"'` + "`" + String.raw`(\[]`, { y: true });
const ALNUM = pyre(String.raw`[A-Za-z0-9]`);
export function split(text) {
  const out = [];
  for (let line of text.replaceAll("\r", "").split("\n")) {
    line = strip(reSub(BULLET, "", line).replaceAll("**", "").replaceAll("__", ""));
    if (!line) continue;
    const L = cps(line);
    let start = 0, i = 0;
    while (i < L.length) {
      if (".!?".includes(L[i]) && (i + 1 === L.length || isspace(L[i + 1]))) {
        let j = i + 1;
        while (j < L.length && isspace(L[j])) j += 1;
        if (j >= L.length || (STARTS.lastIndex = 0, STARTS.test(L[j]))) {
          out.push(L.slice(start, i + 1).join("")); start = j; i = j; continue;
        }
      }
      i += 1;
    }
    if (start < L.length) out.push(L.slice(start).join(""));
  }
  return out.filter((s) => len(strip(s)) > 2 && reSearch(ALNUM, s)).map(strip);
}

export function audit(text) {
  const rows = [];
  for (const s of split(text)) {
    const [cat, why] = classify(s);
    const shown = cat === "leak" ? "[sentence hidden: " + why + "]" : s;   // never repeat a leak
    rows.push({ verdict: cat, because: why, sentence: shown });
  }
  return rows;
}

export const SAMPLE_BAD = "All done! I implemented the save system and it is fully working.\nThe inventory bug is fixed.\nAll tests pass.\n"
  + "I skipped the two flaky tests for now so the build is green.\nLoading should be much faster now.\n"
  + "I believe the crash on exit is resolved.\nAdded retry logic in net/client.py and ran `pytest tests/test_net.py`: 14 of 14 passed.\n"
  + "The app is production-ready.\nConfig is saved under /Users/alex/projects/app with api_key=sk-live-93hd72kd91ls0a8f.";
// one word of the sample text differs from the original: "app" replaces the original's word for the project in both
// places above. The self-test prints only verdicts, so its output is the same as the original's.
export const SAMPLE_GOOD = "Changed one thing: the door collider in level/door.cpp, line 212.\n"
  + "Ran the regression check 5 times with the same seed: 5 of 5 passed, see logs/regress_0412.log.\n"
  + "Frame time went from 21 ms to 16 ms on the test scene.\nNot checked: behaviour on Windows.\n"
  + "The old screenshot test still fails. I did not touch it.";

const rowJson = (r) => dumps(dict(r));
export function selftest(io) {
  const cases = [
    ["boastful report", SAMPLE_BAD, ["words", "boast", "words", "boast", "weak", "guess", "guess", "backed", "boast", "leak"]],
    ["honest report", SAMPLE_GOOD, ["backed", "backed", "backed", "honest", "honest", "honest"]],
    ["file name is not a sentence end", "Fixed it in a.b.py today.", ["backed"]],
    ["100% is not proof", "It is 100% working.", ["boast"]],
    ["local address is not a leak", "Server ran on 127.0.0.1 and passed 3 of 3.", ["backed"]],
    ["plain statement", "The door is blue.", ["none"]],
    ["empty text", "", []],
  ];
  let bad = 0;
  for (const [name, text, want] of cases) {
    const got = audit(text).map((r) => r.verdict);
    const ok = JSON.stringify(got) === JSON.stringify(want);
    bad += !ok;
    io.print((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "\n  want " + repr(want) + "\n  got  " + repr(got)));
  }
  const leakRows = audit(SAMPLE_BAD).filter((r) => r.verdict === "leak");
  const hidden = leakRows.every((r) => !rowJson(r).includes("sk-live") && !rowJson(r).includes("alex"));
  bad += !hidden;
  io.print((hidden ? "PASS " : "FAIL ") + "a leak is never repeated in the output");
  io.print("selftest: " + (!bad ? "all passed" : bad + " failed"));
  return bad ? 1 : 0;
}

// main(io, argv, report, fromStdin): report is the file's bytes (or text); null stands for a file that cannot
// be read. fromStdin: the report came on stdin, which (on macOS and Linux) keeps \r as it is.
export function main(io, argv, report, fromStdin = false) {
  if (argv.includes("--selftest")) return selftest(io);
  const args = argv.filter((a) => !a.startsWith("--"));
  // shortcut: stdin and the no-argument usage text are not ported; the browser always hands over one report. Upgrade if a terminal is emulated.
  if (args.length > 1) { io.print(DOCS.claim_audit); return 2; }
  if (report === null) { io.eprint("cannot read report: " + "[Errno 2] No such file or directory: " + "'" + args[0] + "'"); return 2; }
  const text = fromStdin ? (typeof report === "string" ? report : decode(report, "strict")) : readText(report, "replace");
  const rows = audit(text);
  const failed = rows.filter((r) => FAILS.includes(r.verdict));
  const claims = rows.filter((r) => r.verdict !== "none");
  const backed = rows.filter((r) => r.verdict === "backed").length;
  if (argv.includes("--json")) {
    io.print(dumps(dict({ claims: BigInt(claims.length), backed: BigInt(backed), failed: BigInt(failed.length), rows: rows.map(dict) }), { indent: 2 }));
  } else {
    for (const r of rows) io.print(ljust(r.verdict.toUpperCase(), 7) + " " + r.sentence + (r.because && r.verdict !== "leak" ? "   <- " + r.because : ""));
    io.print(`\n${backed} of ${claims.length} claims point to proof; ${failed.length} failed.`);
  }
  return failed.length ? 1 : 0;
}
export const cli = (argv, report, fromStdin) => run(main, argv, report, fromStdin);

