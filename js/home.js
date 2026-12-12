/* ============================================================
   Woodpecker's — PORTADA (compartido por /index.html y /ca/index.html)
   Los textos que genera el JS salen del diccionario I18N según <html lang>.
============================================================ */
const LANG = (document.documentElement.lang || 'es').slice(0, 2) === 'ca' ? 'ca' : 'es';
const I18N = {
  es: {
    lbLabel: 'Galería ampliada', lbClose: 'Cerrar galería', lbPrev: 'Imagen anterior', lbNext: 'Imagen siguiente',
    lbZoom: 'Ampliar imagen: ',
    days: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    today: 'hoy', tomorrow: 'mañana', on: (d) => 'el ' + d,
    openNow: '<span><strong>Abierto ahora</strong>, hasta la 01:00</span>',
    closedNow: (w) => '<span><strong>Cerrado</strong>. Abrimos ' + w + ' a las 12:00</span>',
    courtOpen: 'Pista abierta ahora', courtClosed: (w) => 'Abrimos ' + w + ' a las 12:00'
  },
  ca: {
    lbLabel: 'Galeria ampliada', lbClose: 'Tanca la galeria', lbPrev: 'Imatge anterior', lbNext: 'Imatge següent',
    lbZoom: 'Amplia la imatge: ',
    days: ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'],
    today: 'avui', tomorrow: 'demà', on: (d) => 'el ' + d,
    openNow: '<span><strong>Obert ara</strong>, fins a la 01:00</span>',
    closedNow: (w) => '<span><strong>Tancat</strong>. Obrim ' + w + ' a les 12:00</span>',
    courtOpen: 'Pista oberta ara', courtClosed: (w) => 'Obrim ' + w + ' a les 12:00'
  }
}[LANG];

(function() {
  'use strict';

  const hasIO = 'IntersectionObserver' in window;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = document.getElementById('nav');

  /* Scroll Progress Bar — usa transform (compositor) en vez de width (layout) */
  const progressBar = document.querySelector('.scroll-progress-bar');
  if (progressBar) {
    let ticking = false;
    const docEl = document.documentElement;
    const updateProgress = () => {
      const scrollHeight = docEl.scrollHeight - window.innerHeight;
      const ratio = scrollHeight > 0 ? Math.min(window.scrollY / scrollHeight, 1) : 0;
      progressBar.style.transform = 'scaleX(' + ratio + ')';
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => { updateProgress(); ticking = false; });
        ticking = true;
      }
    }, { passive: true });
    updateProgress();
  }

  /* ── Hero: titular palabra a palabra ────────────────────────────────
     Envuelve cada palabra en .w con su retardo. Los espacios quedan como
     nodos de texto entre palabras (antes se perdían: "delmundo!").
     Sin JS o con reduced-motion, el texto se muestra tal cual. */
  const heroTitle = document.querySelector('.hero-title');
  if (heroTitle && !prefersReducedMotion) {
    let n = 0;
    heroTitle.querySelectorAll('.hero-hedge, .hero-claim').forEach(line => {
      const words = line.textContent.trim().split(/\s+/);
      line.textContent = '';
      words.forEach((word, k) => {
        const w = document.createElement('span');
        w.className = 'w';
        w.textContent = word;
        w.style.animationDelay = (0.12 + n * 0.07).toFixed(2) + 's';
        n++;
        line.appendChild(w);
        if (k < words.length - 1) line.appendChild(document.createTextNode(' '));
      });
    });
    heroTitle.classList.add('is-animated');
  }

  /* ── Hero: parallax de fondo + desvanecido del contenido ────────── */
  const heroParallax = document.getElementById('heroParallax');
  const heroInner = document.querySelector('.hero-inner');
  if (heroParallax && !prefersReducedMotion) {
    let heroTick = false;
    const heroScroll = () => {
      const y = window.scrollY;
      const vh = window.innerHeight || 800;
      if (y <= vh * 1.2) {
        const fade = Math.max(0, 1 - y / (vh * 0.75));
        heroParallax.style.transform = 'translate3d(0,' + (y * 0.18).toFixed(1) + 'px,0)';
        if (heroInner) {
          heroInner.style.opacity = fade.toFixed(3);
          heroInner.style.transform = 'translate3d(0,' + (y * -0.06).toFixed(1) + 'px,0)';
        }
      }
      heroTick = false;
    };
    window.addEventListener('scroll', () => {
      if (!heroTick) { requestAnimationFrame(heroScroll); heroTick = true; }
    }, { passive: true });
  }

  /* ── Hero: brasas flotantes (canvas 2D ligero) ─────────────────────
     · Nº de partículas proporcional al ancho (tope 40)
     · Se pausa cuando el hero sale del viewport
     · Desactivado con reduced-motion
  ─────────────────────────────────────────────────────────────────── */
  if (heroParallax && !prefersReducedMotion) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-embers';
    canvas.setAttribute('aria-hidden', 'true');
    heroParallax.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const EMBER_COLORS = ['252,191,73', '230,57,70', '201,168,118'];
    let W = 0, H = 0, parts = [], emberRaf = null, emberVisible = false;

    const sizeCanvas = () => {
      const dpr = 1; // partículas difusas: a resolución simple se ven igual y cuesta 4 veces menos
      W = heroParallax.clientWidth; H = heroParallax.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = (initial) => ({
      x: Math.random() * W,
      y: initial ? Math.random() * H : H + 12,
      r: .7 + Math.random() * 1.8,
      vy: .28 + Math.random() * .5,
      sw: .3 + Math.random() * .8,
      ph: Math.random() * Math.PI * 2,
      a: .12 + Math.random() * .3,
      c: EMBER_COLORS[(Math.random() * EMBER_COLORS.length) | 0]
    });
    const buildParts = () => {
      const n = Math.min(40, Math.max(14, Math.round(W / 36)));
      parts = Array.from({ length: n }, () => spawn(true));
    };
    let emberLast = 0;
    const drawEmbers = (now) => {
      if (!emberVisible) { emberRaf = null; return; }
      emberRaf = requestAnimationFrame(drawEmbers);
      if (now - emberLast < 30) return;   // ~30 fps: movimiento lento, no hace falta más
      emberLast = now;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.y -= p.vy * 2;
        p.ph += .024;
        p.x += Math.sin(p.ph) * p.sw * .8;
        if (p.y < -12) parts[i] = spawn(false);
        const flicker = .7 + Math.sin(p.ph * 2.3) * .3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * flicker).toFixed(3) + ')';
        ctx.fill();
      }
    };
    const startEmbers = () => { if (!emberRaf) emberRaf = requestAnimationFrame(drawEmbers); };

    let resizeT = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => { sizeCanvas(); buildParts(); }, 180);
    }, { passive: true });

    // Arranca cuando la página ya ha cargado y el navegador está libre: no compite con la primera pintura.
    const initEmbers = () => {
      sizeCanvas(); buildParts();
      if (hasIO) {
        new IntersectionObserver((entries) => {
          entries.forEach(e => {
            emberVisible = e.isIntersecting && !document.hidden;
            if (emberVisible) startEmbers();
          });
        }).observe(canvas);
      } else {
        emberVisible = true; startEmbers();
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { emberVisible = false; }
        else { const r = canvas.getBoundingClientRect(); emberVisible = r.bottom > 0 && r.top < window.innerHeight; if (emberVisible) startEmbers(); }
      });
    };
    const whenIdle = () => ('requestIdleCallback' in window ? requestIdleCallback(initEmbers, { timeout: 3000 }) : setTimeout(initEmbers, 1200));
    if (document.readyState === 'complete') whenIdle(); else window.addEventListener('load', whenIdle, { once: true });
  }

  /* ── Tablero de números: al elegir un número, el tique enseña la hamburguesa ──
     En el móvil y la tableta (≤ 900 px) los números son una tira que se desliza de lado y se queda arriba mientras se
     ve el tique (css/home.css); al tocar uno, la página baja hasta el tique si no se ve y la ficha se centra en la tira.
     El tique también se desliza: de lado con el dedo, o con sus flechas, a la hamburguesa anterior o la siguiente. */
  const numBtns = [...document.querySelectorAll('.numwall .num')];
  if (numBtns.length) {
    const ca = /^ca/.test(document.documentElement.lang);
    const TX = ca ? { hint: 'Llisca per veure els 20 números', prev: 'Hamburguesa anterior', next: 'Hamburguesa següent' }
                  : { hint: 'Desliza para ver los 20 números', prev: 'Hamburguesa anterior', next: 'Hamburguesa siguiente' };
    const ticket = document.getElementById('numTicket'), tkNum = document.getElementById('tkNum'), tkName = document.getElementById('tkName'),
          tkPrice = document.getElementById('tkPrice'), tkLink = document.getElementById('tkLink');
    const rail = document.querySelector('.numwall-grid'), board = document.querySelector('.numwall-board');
    const nav = document.querySelector('.nav');
    const mobile = window.matchMedia('(max-width: 900px)');
    const smooth = prefersReducedMotion ? 'auto' : 'smooth';
    // la ficha elegida, en el centro de la tira (sin mover la página)
    const centerChip = (b, how = smooth) => {
      if (!mobile.matches || !rail) return;
      rail.scrollTo({ left: b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: how });
    };
    // si el tique queda por debajo, la página baja hasta él (la tira se queda pegada arriba)
    const showTicket = () => {
      if (!mobile.matches) return;
      const r = ticket.getBoundingClientRect(), railH = rail ? rail.offsetHeight : 0;
      if (r.top > window.innerHeight * .45 || r.top < railH) {
        window.scrollTo({ top: window.scrollY + board.getBoundingClientRect().top - 4, behavior: smooth });
      }
    };
    const pick = (b, from) => {
      if (b.classList.contains('is-on')) { if (from === 'tap') showTicket(); return; }
      const dir = numBtns.indexOf(b) > numBtns.findIndex(x => x.classList.contains('is-on')) ? 'next' : 'prev';
      numBtns.forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      tkNum.textContent = b.dataset.n; tkName.textContent = b.dataset.name; tkPrice.textContent = b.dataset.price;
      tkLink.href = 'carta.html#n' + b.dataset.n;
      const anim = from === 'swipe' && mobile.matches ? 'slide-' + dir : 'pop';
      ticket.classList.remove('pop', 'slide-next', 'slide-prev'); void ticket.offsetWidth; ticket.classList.add(anim);
      buildBurger(b.dataset.n, true);
      centerChip(b);
      if (from === 'tap') showTicket();
    };
    const step = (d) => { const i = numBtns.findIndex(x => x.classList.contains('is-on')); pick(numBtns[(i + d + numBtns.length) % numBtns.length], 'swipe'); };
    // La hamburguesa se monta capa a capa en el tique (js/burger.js). La primera, cuando el tablero entra en pantalla.
    const burgerSvg = document.getElementById('tkBurger');
    const buildBurger = (n, animate) => { if (burgerSvg && window.WPBurger) window.WPBurger.build(burgerSvg, n, { animate }); };
    if (burgerSvg && hasIO) {
      const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); buildBurger(document.querySelector('.numwall .num.is-on').dataset.n, true); } }, { threshold: 0.35 });
      io.observe(burgerSvg);
    } else buildBurger('11', false);
    let hoverT = 0;
    numBtns.forEach(b => {
      b.addEventListener('click', () => { clearTimeout(hoverT); pick(b, 'tap'); });
      // con ratón basta pasar por encima; una pequeña espera evita reconstruir al cruzar el tablero de lado a lado
      if (window.matchMedia('(hover: hover)').matches) { b.addEventListener('mouseenter', () => { if (mobile.matches) return; clearTimeout(hoverT); hoverT = setTimeout(() => pick(b, 'hover'), 90); }); b.addEventListener('mouseleave', () => clearTimeout(hoverT)); }
    });

    // las flechas del tique y el aviso de que la tira se desliza (solo se ven en el móvil y la tableta)
    const arrow = (d) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'ticket-step'; btn.dataset.d = String(d);
      btn.setAttribute('aria-label', d < 0 ? TX.prev : TX.next);
      btn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
      btn.addEventListener('click', () => step(d));
      ticket.appendChild(btn);
    };
    arrow(-1); arrow(1);
    if (rail) {
      const hint = document.createElement('p');
      hint.className = 'numwall-hint'; hint.setAttribute('aria-hidden', 'true');
      hint.innerHTML = `${TX.hint} <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
      rail.after(hint);
      const used = () => hint.classList.add('is-gone');
      // solo cuando la persona toca o desliza la tira (centrar la Nº 11 al cargar no cuenta)
      ['pointerdown', 'wheel', 'click'].forEach((ev) => rail.addEventListener(ev, used, { passive: true, once: true }));

      // la tira, justo debajo de la barra de la web cuando se ve (y arriba del todo cuando se esconde al bajar)
      const railTop = () => {
        const shown = nav && !nav.classList.contains('nav--hidden');
        document.documentElement.style.setProperty('--rail-top', shown ? nav.offsetHeight + 'px' : '0px');
      };
      requestAnimationFrame(railTop);   // tras la primera maquetación (leer la barra antes obligaría a maquetar antes de tiempo)
      if (nav) new MutationObserver(railTop).observe(nav, { attributes: true, attributeFilter: ['class'] });
      window.addEventListener('resize', railTop, { passive: true });
      // la sombra de la tira cuando ya está pegada arriba
      let stuckRAF = 0;
      window.addEventListener('scroll', () => {
        if (stuckRAF || !mobile.matches) return;
        stuckRAF = requestAnimationFrame(() => {
          stuckRAF = 0;
          const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-top')) || 0;
          const r = board.getBoundingClientRect();
          rail.classList.toggle('is-stuck', r.top < top - 1 && r.bottom > top + rail.offsetHeight + 40);
        });
      }, { passive: true });
      // la Nº 11 (la elegida al cargar), en el centro de la tira
      const on = numBtns.find(x => x.classList.contains('is-on'));
      if (on) requestAnimationFrame(() => centerChip(on, 'auto'));
      mobile.addEventListener('change', () => { const o = numBtns.find(x => x.classList.contains('is-on')); if (o) centerChip(o, 'auto'); });
    }

    // deslizar el tique de lado: la anterior o la siguiente (el desplazamiento vertical de la página sigue igual)
    let sx = 0, sy = 0, st = 0, tracking = false;
    ticket.addEventListener('pointerdown', (e) => {
      if (!mobile.matches || e.pointerType === 'mouse' || e.target.closest('a, button')) return;
      sx = e.clientX; sy = e.clientY; st = performance.now(); tracking = true;
    });
    ticket.addEventListener('pointerup', (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && performance.now() - st < 900) step(dx < 0 ? 1 : -1);
    });
    ticket.addEventListener('pointercancel', () => { tracking = false; });
  }

  /* ── Marquee reactivo: acelera suave con la velocidad del scroll ─── */
  const marqueeTrack = document.querySelector('.marquee-track');
  if (marqueeTrack && hasIO && !prefersReducedMotion && typeof marqueeTrack.getAnimations === 'function') {
    const scrollAnim = marqueeTrack.getAnimations().find(a => a.animationName === 'scroll');
    if (scrollAnim) {
      let mVel = 0, mRate = 1, mLastY = window.scrollY, mRunning = false;
      let mVisible = false;
      const tickMarquee = () => {
        mVel *= .93;                                    // enfriamiento
        mRate += ((1 + mVel) - mRate) * .09;            // persecución suave
        // el bucle solo vive mientras dura el impulso del scroll; en reposo no consume nada
        if (!mVisible || (mVel < .01 && Math.abs(mRate - 1) < .01)) { mRunning = false; mVel = 0; mRate = 1; scrollAnim.playbackRate = 1; return; }
        scrollAnim.playbackRate = mRate;
        requestAnimationFrame(tickMarquee);
      };
      window.addEventListener('scroll', () => {
        mVel = Math.min(mVel + Math.abs(window.scrollY - mLastY) * .012, 2.4);
        mLastY = window.scrollY;
        if (mVisible && !mRunning) { mRunning = true; requestAnimationFrame(tickMarquee); }
      }, { passive: true });
      new IntersectionObserver((entries) => {
        entries.forEach(e => { mVisible = e.isIntersecting; });
      }, { rootMargin: '120px' }).observe(marqueeTrack);
    }
  }

  /* Tarjetas del arcade: brillo verde que sigue al cursor */
  document.querySelectorAll('.game-card').forEach(card => {
    let cardRAF = null;
    card.addEventListener('mousemove', (e) => {
      if (cardRAF) return;
      cardRAF = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--x', ((e.clientX - rect.left) / rect.width) * 100 + '%');
        card.style.setProperty('--y', ((e.clientY - rect.top) / rect.height) * 100 + '%');
        cardRAF = null;
      });
    });
    card.addEventListener('mouseleave', () => {
      if (cardRAF) { cancelAnimationFrame(cardRAF); cardRAF = null; }
      card.style.setProperty('--x', '50%');
      card.style.setProperty('--y', '50%');
    });
  });

  /* Reveal on scroll — extras específicos de esta página (el observer base de .reveal vive en site.js) */
  if (hasIO) {
    /* Scrollspy: resalta la sección activa en la navegación */
    const navLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const spySections = navLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    if (spySections.length) {
      const spyObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          navLinks.forEach(a => {
            const active = a.getAttribute('href') === '#' + entry.target.id;
            a.classList.toggle('active', active);
            if (active) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
          });
        });
      }, { rootMargin: '-35% 0px -55% 0px' });
      spySections.forEach(s => spyObserver.observe(s));
    }

    const aboutVisual = document.querySelector('.about-visual');
    if (aboutVisual) {
      const visualObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            visualObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
      visualObserver.observe(aboutVisual);
    }

    const dishes = document.querySelectorAll('.dish');
    const dishObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          dishes.forEach((dish, i) => setTimeout(() => dish.classList.add('visible'), i * 90));
          dishObserver.disconnect();
        }
      });
    }, { threshold: 0.1 });
    const menuGrid = document.querySelector('.menu-grid');
    if (menuGrid) dishObserver.observe(menuGrid);

    /* Contadores (admiten sufijo: data-suffix="%") */
    const counterObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const target = parseInt(el.dataset.count, 10);
          const suffix = el.dataset.suffix || '';
          if (isNaN(target)) return;
          counterObserver.unobserve(el);
          if (prefersReducedMotion) { el.textContent = target + suffix; return; }
          const duration = 1200;
          const startTime = performance.now();
          const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
          const tick = (now) => {
            const progress = Math.min((now - startTime) / duration, 1);
            el.textContent = Math.floor(target * easeOutCubic(progress)) + suffix;
            if (progress < 1) requestAnimationFrame(tick);
            else el.textContent = target + suffix;
          };
          requestAnimationFrame(tick);
        }
      });
    }, { threshold: 0.5 });
    document.querySelectorAll('[data-count]').forEach(c => counterObserver.observe(c));

    const featureSection = document.querySelector('.feature');
    if (featureSection) {
      const featureObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            featureSection.classList.add('bg-loaded');
            featureObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: '400px 0px' });
      featureObserver.observe(featureSection);
    }
  } else {
    document.querySelectorAll('.dish, .about-visual').forEach(el => el.classList.add('visible'));
    document.querySelector('.feature')?.classList.add('bg-loaded');
  }

  /* Favoritas en el móvil: carrusel deslizable (css/home.css) con puntos que marcan cuál se ve */
  const favGrid = document.querySelector('.menu-grid');
  if (favGrid) {
    const favs = [...favGrid.querySelectorAll('.dish')];
    const dots = document.createElement('div');
    dots.className = 'menu-dots'; dots.setAttribute('aria-hidden', 'true');
    dots.innerHTML = favs.map(() => '<i></i>').join('');
    favGrid.after(dots);
    const marks = [...dots.children];
    const mark = () => {
      const w = favs[0].offsetWidth + parseFloat(getComputedStyle(favGrid).columnGap || 0);
      const i = w ? Math.min(favs.length - 1, Math.round(favGrid.scrollLeft / w)) : 0;
      marks.forEach((m, k) => m.classList.toggle('is-on', k === i));
    };
    let favRAF = 0;
    favGrid.addEventListener('scroll', () => { if (!favRAF) favRAF = requestAnimationFrame(() => { favRAF = 0; mark(); }); }, { passive: true });
    marks[0].classList.add('is-on');   // al cargar se ve la primera (sin medir nada: medir aquí obligaría a maquetar antes de tiempo)
  }

  /* Smooth scroll
     Las secciones de abajo no se maquetan hasta acercarse (content-visibility en css/home.css): antes de saltar a una,
     se maquetan todas para que la posición calculada sea la de verdad. Igual si la página se abre con # en la dirección,
     al volver atrás o al recargar (el navegador devuelve a la altura de antes, y tiene que ser la misma). */
  const layoutAll = () => document.documentElement.classList.add('cv-all');
  const navType = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0] || {}).type;
  if (location.hash.length > 1 || navType === 'back_forward' || navType === 'reload') layoutAll();
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (targetId === '#' || targetId.length < 2) return;
      const target = document.querySelector(targetId);
      if (!target) return;
      e.preventDefault();
      layoutAll();
      const navHeight = nav ? nav.offsetHeight : 0;
      const top = target.getBoundingClientRect().top + window.scrollY - navHeight - 16;
      window.scrollTo({ top, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      setTimeout(() => { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }, 500);
    });
  });

  if (prefersReducedMotion) {
    const heroBg = document.querySelector('.hero-bg');
    if (heroBg) heroBg.style.animation = 'none';
  }

  /* ===========================
     GALLERY LIGHTBOX
  =========================== */
  (() => {
    const lb = document.createElement('div');
    lb.id = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', I18N.lbLabel);
    lb.innerHTML = `
      <button class="lb-close" aria-label="${I18N.lbClose}">✕</button>
      <button class="lb-btn" id="lb-prev" aria-label="${I18N.lbPrev}">←</button>
      <div class="lb-img-wrap">
        <img class="lb-img" src="" alt="" />
        <p class="lb-caption"></p>
      </div>
      <button class="lb-btn" id="lb-next" aria-label="${I18N.lbNext}">→</button>
      <div class="lb-counter"></div>
    `;
    document.body.appendChild(lb);

    const galleryImgs = [...document.querySelectorAll('.gallery-item img')];
    let lbIdx = 0;

    const lbShow = (i) => {
      lbIdx = ((i % galleryImgs.length) + galleryImgs.length) % galleryImgs.length;
      const img = galleryImgs[lbIdx];
      const zoom = lb.querySelector('.lb-img');
      zoom.src = img.currentSrc || img.src;
      zoom.alt = img.alt;
      lb.querySelector('.lb-caption').textContent = img.alt;
      lb.querySelector('.lb-counter').textContent = `${lbIdx + 1} / ${galleryImgs.length}`;
    };
    let lbLastFocus = null;
    const lbOpen = (i) => {
      lbLastFocus = document.activeElement;
      lbShow(i); lb.classList.add('lb-open');
      document.body.style.overflow = 'hidden';
      lb.querySelector('.lb-close').focus();
    };
    const lbClose = () => {
      lb.classList.remove('lb-open');
      document.body.style.overflow = '';
      if (lbLastFocus && typeof lbLastFocus.focus === 'function') lbLastFocus.focus();
    };

    galleryImgs.forEach((img, i) => {
      const item = img.closest('.gallery-item');
      item.addEventListener('click', () => lbOpen(i));
      item.setAttribute('tabindex', '0');
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', I18N.lbZoom + img.alt);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lbOpen(i); }
      });
    });

    lb.querySelector('.lb-close').addEventListener('click', lbClose);
    lb.querySelector('#lb-prev').addEventListener('click', () => lbShow(lbIdx - 1));
    lb.querySelector('#lb-next').addEventListener('click', () => lbShow(lbIdx + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb) lbClose(); });

    // Swipe support (mobile)
    let lbTouchX = 0;
    lb.addEventListener('touchstart', (e) => { lbTouchX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      const dx = lbTouchX - e.changedTouches[0].clientX;
      if (Math.abs(dx) > 50) lbShow(lbIdx + (dx > 0 ? 1 : -1));
    }, { passive: true });

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('lb-open')) return;
      if (e.key === 'Escape') lbClose();
      if (e.key === 'ArrowLeft') lbShow(lbIdx - 1);
      if (e.key === 'ArrowRight') lbShow(lbIdx + 1);
      if (e.key === 'Tab') {
        const focusable = [...lb.querySelectorAll('button')].filter(b => b.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !lb.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      }
    });
  })();

})();

// ── Abierto / cerrado (hora de Madrid) ──────────────────────────────
// Rellena el estado del hero y el distintivo de la petanca, y dice
// cuándo volvemos a abrir si ahora está cerrado.
(function() {
  const OPEN_DAYS = [0, 3, 4, 5, 6]; // mié-dom (0 = domingo)
  const OPEN_MIN = 12 * 60;          // abre 12:00, cierra 01:00
  const DAY_IDX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  let madFmt;
  try {
    madFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', hour12: false,
      weekday: 'short', hour: '2-digit', minute: '2-digit'
    });
  } catch (e) { return; }

  function madridNow() {
    const out = {};
    madFmt.formatToParts(new Date()).forEach(p => { out[p.type] = p.value; });
    const day = DAY_IDX[out.weekday];
    const mins = ((parseInt(out.hour, 10) || 0) % 24) * 60 + (parseInt(out.minute, 10) || 0);
    return (day === undefined || isNaN(mins)) ? null : { day, mins };
  }

  // { open: true } o { open: false, when: 'hoy' | 'mañana' | 'el miércoles' } (según idioma)
  function getStatus() {
    const t = madridNow();
    if (!t) return null;
    // De 00:00 a 00:59 el servicio pertenece al día anterior (cierre a la 01:00)
    if (t.mins < 60 && OPEN_DAYS.includes((t.day + 6) % 7)) return { open: true };
    if (OPEN_DAYS.includes(t.day) && t.mins >= OPEN_MIN) return { open: true };
    if (OPEN_DAYS.includes(t.day)) return { open: false, when: I18N.today };
    for (let d = 1; d <= 7; d++) {
      const nd = (t.day + d) % 7;
      if (OPEN_DAYS.includes(nd)) return { open: false, when: d === 1 ? I18N.tomorrow : I18N.on(I18N.days[nd]) };
    }
    return null;
  }

  const heroStatus = document.querySelector('.hero-status');
  const petancaBadge = document.querySelector('.petanca-badge');

  function render() {
    const s = getStatus();
    if (!s) return; // sin datos de zona horaria: dejamos el texto por defecto
    if (heroStatus) {
      heroStatus.classList.toggle('is-open', s.open);
      heroStatus.classList.toggle('is-closed', !s.open);
      heroStatus.innerHTML = s.open ? I18N.openNow : I18N.closedNow(s.when);
    }
    if (petancaBadge) {
      petancaBadge.classList.toggle('is-open', s.open);
      petancaBadge.classList.toggle('is-closed', !s.open);
      petancaBadge.textContent = s.open ? I18N.courtOpen : I18N.courtClosed(s.when);
    }
  }

  render();
  setInterval(render, 60000); // re-evalúa cada minuto por si se deja la página abierta
})();
