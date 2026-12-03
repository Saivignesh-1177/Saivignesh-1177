// Runs before first paint so the world opens on darkness, not on a flash of the document.
// If the world has not started within six seconds, the document shows.
(function () {
  var q = location.search, r = document.documentElement;
  if (/[?&]doc\b/.test(q) || matchMedia("(prefers-reduced-motion: reduce)").matches || !window.WebGLRenderingContext) return;
  r.classList.add("world-pending");
  setTimeout(function () { if (!r.classList.contains("in-world")) r.classList.remove("world-pending"); }, 6000);
})();
