// Hero: the visitor picks a clearance (recruiter, engineer, hiring manager). Lines for that clearance scramble and decrypt in turn,
// each decision chained to the one before; the sections below reorder for that reader. ?for=engineer opens at that level; ?to=Stripe greets that team by name (only from the link, nothing is tracked).
// Without this script every line and section shows in plain text, so nothing depends on it.
(function () {
  "use strict";
  var rows = [].slice.call(document.querySelectorAll("[data-for]"));
  var chain = document.querySelector("[data-chain]"), count = document.querySelector("[data-count]");
  var state = document.querySelector("[data-state]"), pick = document.querySelector("[data-clearance]");
  if (!rows.length || !chain || !pick) return;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var G = "▚▞▙▟▛▜░▒▓█◢◣◤◥", prev = "0000", n = 0, run = 0;
  function glyphs(t, k) { var o = ""; for (var i = 0; i < t.length; i++) o += i < k || t[i] === " " ? t[i] : G[(i * 7 + k * 3) % G.length]; return o; }
  function hash(t) { var h = 7; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (Math.abs(h) % 65536).toString(16); }
  function log(word, what, deny) {
    var h = hash(what + prev), li = document.createElement("li");
    li.className = deny ? "denied" : "allowed";
    li.innerHTML = "<b></b><span></span><small></small>";
    li.children[0].textContent = word; li.children[1].textContent = what;
    li.children[2].textContent = "#" + String(++n).padStart(3, "0");
    li.setAttribute("data-link", h + "<-" + prev);   // the chain stays, kept out of sight
    chain.insertBefore(li, chain.firstChild); prev = h; if (count) count.textContent = n;
  }
  window.vaultLog = log;   // the heist below writes into the same chain
  rows.forEach(function (row) {
    var el = row.querySelector("[data-seal]"); if (!el) return;
    var real = el.textContent, shown = el.getAttribute("data-deny") || real;
    var sr = document.createElement("span"), vis = document.createElement("span");
    sr.className = "sr"; sr.textContent = real; vis.setAttribute("aria-hidden", "true");
    el.textContent = ""; el.appendChild(sr); el.appendChild(vis);
    row._seal = function () { el.className = el.className.replace(/ is-\w+/g, "") + " is-sealed"; vis.textContent = glyphs(shown, 0); };
    row._open = function (my, done) {
      var k = 0, deny = el.hasAttribute("data-deny");
      el.className = el.className.replace(/ is-\w+/g, "") + (deny ? " is-denied" : " is-open");
      if (still) { vis.textContent = shown; return done(deny); }
      (function tick() { if (my !== run) return; k = Math.min(shown.length, k + 2); vis.textContent = glyphs(shown, k); if (k < shown.length) setTimeout(tick, 22); else done(deny); })();
    };
  });
  function set(level) {
    var my = ++run, list = rows.filter(function (r) { return (" " + r.getAttribute("data-for") + " ").indexOf(" " + level + " ") > -1; });
    document.documentElement.setAttribute("data-reader", level);
    rows.forEach(function (r) { r.hidden = list.indexOf(r) < 0; if (!r.hidden && r._seal) r._seal(); });
    log("CLEARANCE", (team ? team + " · " : "") + (level === "manager" ? "hiring manager" : level), false);
    takes.forEach(function (t) { t.hidden = t.getAttribute("data-for-take") !== level; });
    var who = level === "manager" ? "hiring manager" : level;
    if (state) state.textContent = "· decrypting for " + (/^[aeiou]/.test(who) ? "an " : "a ") + who;
    (function next(i) {
      if (my !== run) return;
      if (i >= list.length) { if (state) state.textContent = "· open for " + (/^[aeiou]/.test(who) ? "an " : "a ") + who + ", no clicks needed"; return; }
      var r = list[i], k = (r.querySelector(".seal-k") || {}).textContent || "field";
      if (!r._open) return next(i + 1);
      r._open(my, function (deny) { if (my !== run) return; log(deny ? "DENIED" : "ALLOWED", k.toLowerCase(), deny); setTimeout(function () { next(i + 1); }, still ? 0 : 200); });
    })(0);
  }
  var q = new URLSearchParams(location.search);
  var team = (q.get("to") || "").replace(/[^\w &.'-]/g, "").trim().slice(0, 40);
  var hello = document.querySelector("[data-hello]");
  if (team && hello) { hello.textContent = "Hello, " + team + " team. This page was opened for you."; hello.hidden = false; }
  pick.hidden = false;
  var start = (q.get("for") || "recruiter").toLowerCase();
  if (start === "auditor") start = "manager";
  var box = pick.querySelector('input[value="' + start + '"]') || pick.querySelector("input");
  box.checked = true;
  // one-tap take-away for the reader's own job
  var take = document.querySelector("[data-take]"), takes = take ? [].slice.call(take.querySelectorAll("[data-for-take]")) : [];
  if (take) take.hidden = false;
  [].forEach.call(document.querySelectorAll("[data-copy]"), function (b) {
    b.addEventListener("click", function () {
      var done = function () { b.textContent = "Copied. Thank you for considering me."; };
      if (navigator.clipboard) navigator.clipboard.writeText(b.getAttribute("data-copy")).then(done, function () {}); });
  });
  // a quiet thank-you, with the real time spent, once they reach the end
  var t0 = Date.now(), thanks = document.querySelector("[data-thanks]"), end = document.getElementById("contact");
  if (thanks && end && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      var m = Math.round((Date.now() - t0) / 60000);
      thanks.textContent = m >= 1 ? "You spent " + m + " minute" + (m > 1 ? "s" : "") + " here. Thank you, that is rare." : "Thank you for reading this far.";
      thanks.hidden = false; io.disconnect();
    }, { threshold: 0.4 });
    io.observe(end);
  }
  pick.addEventListener("change", function (ev) { if (ev.target.name === "clearance") set(ev.target.value); });
  setTimeout(function () { set(box.value); }, still ? 0 : 400);
})();
