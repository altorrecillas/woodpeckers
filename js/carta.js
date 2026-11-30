/* ============================================================
   CARTA — Woodpecker's (carta.html y ca/carta.html)
   - Buscador en vivo (sin tildes ni mayúsculas).
   - Barra fija de categorías con scroll-spy y botón de búsqueda.
   - «Favoritas»: lleva a la hamburguesa en la carta y la resalta.
   - Botón «volver arriba».
============================================================ */
(function () {
  "use strict";
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var behavior = reduceMotion ? "auto" : "smooth";

  /* ---------- Scroll-spy de categorías ---------- */
  var chips = $$(".cat-chip");
  var sections = chips.map(function (c) { return document.querySelector(c.getAttribute("href")); });
  var catNav = document.getElementById("catNav");
  var current = -1;

  function setActive(idx) {
    if (idx === current) return;
    current = idx;
    chips.forEach(function (c, i) {
      var on = i === idx;
      c.classList.toggle("active", on);
      if (on) c.setAttribute("aria-current", "true"); else c.removeAttribute("aria-current");
      if (on && catNav) catNav.scrollTo({ left: c.offsetLeft - (catNav.clientWidth - c.offsetWidth) / 2, behavior: behavior });
    });
  }

  if ("IntersectionObserver" in window) {
    var visible = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      var idx = -1;
      sections.forEach(function (s, i) { if (s && visible[s.id] && idx === -1) idx = i; });
      if (idx >= 0) setActive(idx);
    }, { rootMargin: "-40% 0px -55% 0px" });
    sections.forEach(function (s) { if (s) obs.observe(s); });
  }

  /* ---------- Buscador en vivo ---------- */
  var norm = function (s) { return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
  var searchInput = document.getElementById("dishSearch");
  var searchClear = document.getElementById("dishSearchClear");
  var noResults = document.getElementById("noResults");
  var featured = document.getElementById("favoritas");
  var cats = $$(".menu-cat");
  $$(".dish").forEach(function (d) {
    // Las hamburguesas guardan su nombre completo («Nº 6 Hamburguesa con…») en data-q.
    d._q = norm(d.getAttribute("data-q") || d.querySelector(".dish-name").textContent);
  });

  function runSearch() {
    if (!searchInput) return;
    var q = norm(searchInput.value.trim());
    searchClear.classList.toggle("show", searchInput.value.length > 0);
    var anyVisible = false;
    cats.forEach(function (cat) {
      var catVisible = false;
      Array.prototype.forEach.call(cat.querySelectorAll(".dish"), function (d) {
        var match = !q || d._q.indexOf(q) !== -1;
        d.hidden = !match;
        if (match) catVisible = true;
      });
      cat.hidden = !catVisible;
      if (catVisible) anyVisible = true;
    });
    if (featured) featured.hidden = !!q;
    if (noResults) noResults.classList.toggle("show", !anyVisible);
    chips.forEach(function (c, i) { c.style.display = (sections[i] && sections[i].hidden) ? "none" : ""; });
  }

  if (searchInput) {
    searchInput.addEventListener("input", runSearch);
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { searchInput.value = ""; runSearch(); }
      if (e.key === "Enter") { searchInput.blur(); } // en el móvil, cierra el teclado para ver los resultados
    });
    searchClear.addEventListener("click", function () { searchInput.value = ""; runSearch(); searchInput.focus(); });
  }

  // Botón de lupa en la barra fija: sube al buscador y lo enfoca.
  var find = document.getElementById("catFind");
  var searchBox = document.getElementById("catSearch");
  if (find && searchBox && searchInput) {
    find.addEventListener("click", function () {
      searchBox.scrollIntoView({ behavior: behavior, block: "start" });
      setTimeout(function () { searchInput.focus({ preventScroll: true }); }, reduceMotion ? 0 : 450);
    });
  }

  /* ---------- Hamburguesas ilustradas: se montan al entrar en pantalla (js/burger.js) ---------- */
  if (window.WPBurger) {
    var arts = [];
    $$(".dish--burger").forEach(function (li) {
      var n = li.id.slice(1);
      if (!window.WPBurger.has(n)) return;
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "burger-art"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
      svg.setAttribute("viewBox", "-4 62 192 208");   // reserva el hueco antes de dibujar: la ficha no salta
      li.insertBefore(svg, li.firstChild); li.classList.add("has-art");
      svg._n = n; arts.push(svg);
    });
    if ("IntersectionObserver" in window) {
      var artObs = new IntersectionObserver(function (entries) {
        var k = 0;
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          artObs.unobserve(e.target);
          // las que aparecen a la vez se montan escalonadas
          setTimeout(function () { window.WPBurger.build(e.target, e.target._n, { mini: true }); }, k++ * 90);
        });
      }, { threshold: 0.35 });
      arts.forEach(function (svg) { artObs.observe(svg); });
    } else arts.forEach(function (svg) { window.WPBurger.build(svg, svg._n, { mini: true, animate: false }); });
  }

  /* ---------- Favoritas → hamburguesa en la carta ---------- */
  function flash(el) {
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
    setTimeout(function () { el.classList.remove("flash"); }, 1700);
  }
  $$(".fav-card").forEach(function (a) {
    a.addEventListener("click", function (e) {
      var target = document.querySelector(a.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: behavior, block: "center" });
      history.replaceState(null, "", a.getAttribute("href"));
      setTimeout(function () { flash(target); }, reduceMotion ? 0 : 500);
    });
  });
  if (/^#n\d+$/.test(location.hash)) {
    var t = document.querySelector(location.hash);
    if (t) setTimeout(function () { t.scrollIntoView({ block: "center" }); flash(t); }, 300);
  }

  /* ---------- Volver arriba ---------- */
  var toTop = document.getElementById("toTop");
  function onScroll() { if (toTop) toTop.classList.toggle("show", window.scrollY > 700); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var fy = document.getElementById("footerYear");
  if (fy) fy.textContent = new Date().getFullYear();
})();
