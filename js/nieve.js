/* Copos de nieve cayendo por encima de toda la web, en Navidad (todas las páginas menos la del juego Woodpetanker's,
   donde taparían la pista: ahí no se carga este fichero).
   - Solo en temporada: del 1 de diciembre al 6 de enero (Reyes), cada año; fuera de esas fechas no hace nada.
     ?nieve=1 la fuerza (para verla fuera de temporada) y ?nieve=0 la quita.
   - Con «reducir movimiento» activado en el sistema, no nieva. Al imprimir, tampoco.
   - Un botón pequeño abajo a la izquierda la quita y la vuelve a poner (se recuerda en este navegador: wpk_nieve).
   - Un <canvas> fijo que no recibe toques (pointer-events: none): no tapa nada. Tres capas (lejos, medio, cerca) con
     tamaños, velocidades y transparencias distintas; los de cerca, algo desenfocados, y algunos son estrellitas de
     nieve de seis brazos que giran despacio. Viento suave que va cambiando. Al hacer scroll, los copos se quedan atrás
     cada uno según lo cerca que esté (profundidad). Con ratón, al pasarlo cerca los aparta.
   - En el arcade, mientras se juega una partida (html.is-jugando, js/arcade.js), la nieve se desvanece y vuelve al
     pausar o acabar.
   - Copos según el tamaño de la pantalla (menos en el móvil y con «ahorro de datos»), resolución limitada a 2× y
     dibujo por copias de imágenes ya hechas: casi no gasta. Se para cuando la pestaña no se ve y empieza cuando la
     página ya ha cargado. */
(() => {
  const q = location.search, hoy = new Date(), mes = hoy.getMonth(), dia = hoy.getDate();
  const temporada = mes === 11 || (mes === 0 && dia <= 6) || /[?&]nieve=1/.test(q);
  if (!temporada || /[?&]nieve=0/.test(q)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const html = document.documentElement, ca = /^ca/.test(html.lang);
  const guardado = () => { try { return localStorage.getItem('wpk_nieve'); } catch (e) { return null; } };
  const guardar = (v) => { try { localStorage.setItem('wpk_nieve', v); } catch (e) { /* sin almacenamiento */ } };

  // ---- los copos, dibujados una vez (luego solo se copian: mucho más barato que dibujarlos cada vez)
  const lienzo = (s) => { const c = document.createElement('canvas'); c.width = c.height = s; return [c, c.getContext('2d')]; };
  const bola = (r, blur) => {
    const s = Math.ceil(r * 2 + blur * 4) + 2, [c, g] = lienzo(s), m = s / 2;
    const gr = g.createRadialGradient(m, m, 0, m, m, r + blur * 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(r / (r + blur * 2) * .55, 'rgba(255,255,255,.95)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, r + blur * 2, 0, Math.PI * 2); g.fill();
    return c;
  };
  // una estrellita de nieve: seis brazos con dos pares de ramitas y un halo suave (se dibuja al doble y se reduce)
  const estrella = (r) => {
    const k = 2, s = Math.ceil(r * 2 * k + 8 * k), [c, g] = lienzo(s), m = s / 2, R = r * k;
    g.translate(m, m);
    g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 3 * k;
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate(i * Math.PI / 3);
      g.lineWidth = .9 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R); g.stroke();
      g.lineWidth = .7 * k;
      for (const [d, l] of [[.42, .3], [.7, .22]]) {
        g.beginPath(); g.moveTo(0, -R * d); g.lineTo(-R * l, -R * (d + l * .9)); g.moveTo(0, -R * d); g.lineTo(R * l, -R * (d + l * .9)); g.stroke();
      }
      g.restore();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, .9 * k, 0, Math.PI * 2); g.fill();
    const [c2, g2] = lienzo(Math.ceil(s / k));
    g2.drawImage(c, 0, 0, c2.width, c2.height);
    return c2;
  };
  // capas: radio, desenfoque, velocidad (px/s), opacidad, parte de los copos, profundidad (cuánto les afecta el scroll)
  const CAPAS = [
    { r: 1.1, b: .3, v: 26, a: .5, p: .5, z: .06 },
    { r: 2, b: .6, v: 46, a: .72, p: .35, z: .14 },
    { r: 3.4, b: 1.6, v: 78, a: .85, p: .15, z: .3, cristal: .35 },
  ];
  for (const c of CAPAS) { c.img = bola(c.r, c.b); if (c.cristal) c.star = estrella(c.r * 2.6); }

  const cv = document.createElement('canvas');
  cv.className = 'nieve'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9990;opacity:0;transition:opacity 1.2s ease';
  const ctx = cv.getContext('2d');
  const ahorro = !!(navigator.connection && navigator.connection.saveData);
  let W = 0, H = 0, dpr = 1, copos = [], viento = 0, vientoObj = 0, tViento = 0, ultimo = 0, raf = 0;
  let scrollY0 = scrollY, raton = null, encendida = guardado() !== '0', alfa = 0;

  const nuevo = (y) => {
    let x = Math.random(), k = 0; for (; k < CAPAS.length - 1 && x > CAPAS[k].p; k++) x -= CAPAS[k].p;
    const c = CAPAS[k], star = !!c.star && Math.random() < c.cristal;
    return { c, star, x: Math.random() * W, y: y ?? Math.random() * H, v: c.v * (.75 + Math.random() * .5) * (star ? .8 : 1),
      fase: Math.random() * 6.28, amp: 8 + Math.random() * 22, f: .4 + Math.random() * .8,
      rot: Math.random() * 6.28, giro: (Math.random() - .5) * 1.2, ex: 0, ey: 0 };
  };
  function medir() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(170, Math.max(45, W * H / 8500)) * (ahorro ? .5 : 1));
    while (copos.length < n) copos.push(nuevo());
    copos.length = n;
  }
  function paso(t) {
    const dt = Math.min(.05, (t - (ultimo || t)) / 1000); ultimo = t;
    // aparece y se va poco a poco (al quitarla con el botón y mientras se juega en el arcade)
    const objetivo = encendida && !html.classList.contains('is-jugando') ? 1 : 0;
    alfa += (objetivo - alfa) * Math.min(1, dt * 2.5);
    if (objetivo === 0 && alfa < .01) { alfa = 0; ctx.clearRect(0, 0, W, H); raf = 0; return; }
    raf = requestAnimationFrame(paso);
    if ((tViento -= dt) <= 0) { vientoObj = (Math.random() - .45) * 34; tViento = 4 + Math.random() * 6; }
    viento += (vientoObj - viento) * Math.min(1, dt * .5);
    // el scroll desde el último fotograma: cada capa se queda atrás según su profundidad
    const dy = Math.max(-120, Math.min(120, scrollY - scrollY0)); scrollY0 = scrollY;
    ctx.clearRect(0, 0, W, H);
    for (const p of copos) {
      p.y += p.v * dt - dy * p.c.z; p.fase += p.f * dt;
      p.x += (viento * (p.c.v / 50) + Math.cos(p.fase) * p.amp * .6) * dt;
      // el ratón cerca: un soplo que los aparta (y se les pasa enseguida); más a los de cerca
      if (raton) {
        const ddx = p.x - raton.x, ddy = p.y - raton.y, d2 = ddx * ddx + ddy * ddy;
        if (d2 < 8100 && d2 > 1) { const d = Math.sqrt(d2), f = (1 - d / 90) * 260 * dt * p.c.z * 3; p.ex += ddx / d * f; p.ey += ddy / d * f; }
      }
      p.x += p.ex; p.y += p.ey; p.ex *= .9; p.ey *= .9;
      if (p.y > H + 12) Object.assign(p, nuevo(-12));
      else if (p.y < -16) Object.assign(p, nuevo(H + 12));
      if (p.x < -14) p.x += W + 28; else if (p.x > W + 14) p.x -= W + 28;
      ctx.globalAlpha = p.c.a * alfa;
      if (p.star) {
        p.rot += p.giro * dt;
        const img = p.c.star, h = img.width / 2, cs = Math.cos(p.rot) * dpr, sn = Math.sin(p.rot) * dpr;
        ctx.setTransform(cs, sn, -sn, cs, p.x * dpr, p.y * dpr);
        ctx.drawImage(img, -h, -h);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else ctx.drawImage(p.c.img, p.x - p.c.img.width / 2, p.y - p.c.img.height / 2);
    }
  }
  const empezar = () => { if (!raf && !document.hidden) { ultimo = 0; scrollY0 = scrollY; raf = requestAnimationFrame(paso); } };
  const parar = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- el botón para quitarla o ponerla
  const T = ca ? { off: 'Treu la neu', on: 'Posa la neu' } : { off: 'Quitar la nieve', on: 'Poner la nieve' };
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'nieve-btn';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M9.6 3.9 12 6.3l2.4-2.4M9.6 20.1 12 17.7l2.4 2.4M3.2 10.2l3.3.9-.9-3.3M20.8 13.8l-3.3-.9.9 3.3M5.6 16.6l.9-3.3-3.3.9M18.4 7.4l-.9 3.3 3.3-.9"/></g><path class="nieve-btn-x" d="M4 20 20 4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const pintarBtn = () => {
    btn.setAttribute('aria-pressed', String(encendida));
    btn.setAttribute('aria-label', encendida ? T.off : T.on);
    btn.title = encendida ? T.off : T.on;
    btn.classList.toggle('is-off', !encendida);
  };
  btn.addEventListener('click', () => {
    encendida = !encendida; guardar(encendida ? '1' : '0'); pintarBtn();
    if (encendida) empezar();
  });
  const css = document.createElement('style');
  css.textContent = `.nieve-btn{position:fixed;left:max(.85rem,env(safe-area-inset-left));bottom:calc(.85rem + env(safe-area-inset-bottom,0px));z-index:9991;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;padding:0;cursor:pointer;color:#fef5e7;background:rgba(14,10,8,.55);border:1px solid rgba(254,245,231,.22);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:.72;transition:opacity .2s,transform .2s,border-color .2s;animation:nieveBtn .6s 1.4s both}
.nieve-btn:hover,.nieve-btn:focus-visible{opacity:1;border-color:#fcbf49;transform:scale(1.06)}
.nieve-btn:focus-visible{outline:2px solid #fcbf49;outline-offset:2px}
.nieve-btn .nieve-btn-x{opacity:0;transition:opacity .2s}.nieve-btn.is-off{opacity:.5}.nieve-btn.is-off .nieve-btn-x{opacity:1}
html.is-jugando .nieve-btn{opacity:0;pointer-events:none}
@keyframes nieveBtn{from{opacity:0;transform:scale(.6)}}
@media print{.nieve,.nieve-btn{display:none!important}}`;

  function arrancar() {
    document.head.appendChild(css);
    document.body.append(cv, btn);
    pintarBtn(); medir();
    requestAnimationFrame(() => { cv.style.opacity = '1'; });
    empezar();
    addEventListener('resize', medir);
    document.addEventListener('visibilitychange', () => (document.hidden ? parar() : empezar()));
    // (en el arcade: cuando se deja de jugar, que vuelva)
    new MutationObserver(() => { if (!html.classList.contains('is-jugando')) empezar(); }).observe(html, { attributes: true, attributeFilter: ['class'] });
    if (matchMedia('(pointer: fine)').matches) {
      addEventListener('pointermove', (e) => { raton = { x: e.clientX, y: e.clientY }; }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { raton = null; });
      addEventListener('blur', () => { raton = null; });
    }
  }
  // después de cargar la página (no compite con lo importante)
  const luego = () => (window.requestIdleCallback ? requestIdleCallback(arrancar, { timeout: 1500 }) : setTimeout(arrancar, 300));
  if (document.readyState === 'complete') luego(); else addEventListener('load', luego, { once: true });
})();
