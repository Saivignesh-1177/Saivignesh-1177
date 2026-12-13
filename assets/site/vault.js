// Hero: every sealed line scrambles, then decrypts in turn; each decision is chained to the one before.
// The real text stays in the HTML (read by screen readers via .sr), so nothing depends on this script.
(function () {
  "use strict";
  var lines = [].slice.call(document.querySelectorAll("[data-seal]"));
  var chain = document.querySelector("[data-chain]"), count = document.querySelector("[data-count]"), state = document.querySelector("[data-state]");
  if (!lines.length || !chain || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var G = "▚▞▙▟▛▜░▒▓█◢◣◤◥", prev = "0000", n = 0;
  function glyphs(t, k) { var o = ""; for (var i = 0; i < t.length; i++) o += i < k || t[i] === " " ? t[i] : G[(i * 7 + k * 3) % G.length]; return o; }
  function hash(t) { var h = 7; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (Math.abs(h) % 65536).toString(16); }
  lines.forEach(function (el) {
    var real = el.textContent, shown = el.getAttribute("data-deny") || real;
    var sr = document.createElement("span"), vis = document.createElement("span");
    sr.className = "sr"; sr.textContent = real; vis.setAttribute("aria-hidden", "true"); vis.textContent = glyphs(shown, 0);
    el.textContent = ""; el.appendChild(sr); el.appendChild(vis); el.classList.add("is-sealed");
    el._open = function (done) {
      var k = 0, deny = el.hasAttribute("data-deny");
      el.classList.remove("is-sealed"); el.classList.add(deny ? "is-denied" : "is-open");
      (function tick() { k = Math.min(shown.length, k + 2); vis.textContent = glyphs(shown, k); if (k < shown.length) setTimeout(tick, 24); else done(deny); })();
    };
  });
  function next(i) {
    if (i >= lines.length) { if (state) state.textContent = "· done, no clicks needed"; return; }
    var el = lines[i], label = (el.parentNode.querySelector(".seal-k") || {}).textContent || "field";
    el._open(function (deny) {
      var h = hash(label + prev), li = document.createElement("li");
      li.className = deny ? "denied" : "allowed";
      li.innerHTML = "<b></b><span></span><small></small>";
      li.children[0].textContent = deny ? "DENIED" : "ALLOWED";
      li.children[1].textContent = label.toLowerCase();
      li.children[2].textContent = "#" + String(++n).padStart(3, "0") + " · " + h + " ← " + prev;
      chain.insertBefore(li, chain.firstChild); prev = h; if (count) count.textContent = n;
      setTimeout(function () { next(i + 1); }, 260);
    });
  }
  setTimeout(function () { next(0); }, 500);
})();
