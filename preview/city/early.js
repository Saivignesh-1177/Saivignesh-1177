// early.js: the first second, before the 3D code has arrived. Skip and "Read as a document" already work.
(function () {
  try { if (localStorage.getItem("city.opening.seen") && !/[?&]opening/.test(location.search)) { document.getElementById("cap").hidden = true; document.getElementById("skip-b").hidden = true; } } catch (e) {}
  var b = document.body, skip = document.getElementById("skip-b"), doc = document.getElementById("doclink");
  skip.addEventListener("click", function () { if (!window.__c || !window.__c.ready) { window.__skipEarly = true; skip.textContent = "Skipping…"; } });
  doc.addEventListener("click", function () { if (!window.__c || !window.__c.ready) { b.classList.remove("city", "boot"); } });
})();
