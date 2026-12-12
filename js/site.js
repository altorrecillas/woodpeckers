/* ============================================================
   Woodpecker's — SITE (comportamiento compartido)
   nav al hacer scroll, menú móvil (con foco atrapado y
   Escape), reveal on-scroll y año dinámico del footer.
   Lo específico de cada página (juegos, lightbox, cursor
   personalizado, etc.) vive en el <script> inline de esa página.
============================================================ */
(function () {
  'use strict';

  /* (El loader de pantalla completa se eliminó: retrasaba la primera
     pintura sin aportar nada en una web estática.) */

  /* Nav: fondo al bajar + se oculta al bajar y reaparece al subir.
     Nunca se oculta con el menú móvil abierto ni si el foco está dentro. */
  const nav = document.getElementById('nav');
  let tickingNav = false;
  let lastScrollY = 0;
  const updateNav = () => {
    if (nav) {
      const y = window.scrollY;
      nav.classList.toggle('scrolled', y > 30);
      const menuOpen = document.body.classList.contains('menu-open');
      if (menuOpen || y <= 140 || y < lastScrollY - 5) {
        nav.classList.remove('nav--hidden');
      } else if (y > lastScrollY + 5 && y > 140) {
        nav.classList.add('nav--hidden');
      }
      lastScrollY = y;
    }
    tickingNav = false;
  };
  window.addEventListener('scroll', () => {
    if (!tickingNav) { requestAnimationFrame(updateNav); tickingNav = true; }
  }, { passive: true });
  if (nav) {
    nav.addEventListener('focusin', () => nav.classList.remove('nav--hidden'));
  }
  requestAnimationFrame(updateNav); // tras la primera maquetación: evita un reflow forzado al cargar

  /* Mobile Menu */
  const CA = (document.documentElement.lang || '').slice(0, 2) === 'ca';
  const L_OPEN = CA ? 'Obre el menú' : 'Abrir menú';
  const L_CLOSE = CA ? 'Tanca el menú' : 'Cerrar menú';
  const toggle = document.getElementById('menuToggle');
  const menu = document.getElementById('mobileMenu');

  function closeMenu() {
    if (!toggle || !menu) return;
    toggle.classList.remove('active');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', L_OPEN);
    menu.classList.remove('open');
    menu.inert = true; // fuera del orden de tabulación y del árbol de accesibilidad
    document.body.classList.remove('menu-open');
  }

  function openMenu() {
    if (!toggle || !menu) return;
    toggle.classList.add('active');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', L_CLOSE);
    menu.classList.add('open');
    menu.inert = false;
    document.body.classList.add('menu-open');
  }

  if (toggle && menu) {
    toggle.addEventListener('click', () => {
      if (toggle.getAttribute('aria-expanded') === 'true') closeMenu();
      else openMenu();
    });

    menu.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        toggle.focus();
      }
      // Focus trap: keep Tab inside the menu while open
      if (e.key === 'Tab' && toggle.getAttribute('aria-expanded') === 'true') {
        const focusable = [...menu.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])')];
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    menu.addEventListener('click', (e) => {
      if (e.target === menu) closeMenu();
    });
  }

  /* Reveal on scroll (base) */
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));
  } else {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
  }

  /* Año dinámico en el footer */
  const yearEl = document.getElementById('footerYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
