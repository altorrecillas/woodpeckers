/* Instalar Woodpetanker's como una app (PWA: woodpetankers.webmanifest y /sw.js). Se abre a pantalla completa desde
   su icono y, con lo que ya se ha descargado una vez, se juega sin conexión (contra la máquina y con dos en el mismo
   móvil; en red hace falta internet, o los QR de «Juntos»). Solo el juego se instala: la web del bar no.
   - En la portada siempre está el botón «Instalar el juego» (menos abierto ya desde su icono). Abre un panel:
     · si el navegador deja instalar desde la página (Chrome, Edge, Samsung… en Android y en el ordenador:
       beforeinstallprompt), con «Instalar ahora», que abre su ventana de instalación;
     · si no (iPhone y iPad, Safari en el Mac, Firefox, o el navegador ya no lo ofrece), los pasos para este aparato;
     · y, plegados, los pasos para los demás aparatos (para instalarlo en otro móvil u ordenador).
   - La página del equipo enlaza aquí con ?instalar=1, que abre el panel al cargar (main.js). */
import { T } from './i18n.js?v=8';

// iconos pequeños para los pasos
const ICON = {
  share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
  dots: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
  lines: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  inst: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 7v6M9 10.5l3 3 3-3"/></svg>',
};
// los iconos de lo que trae la app: en red, sin conexión, desde su icono
const FEAT = {
  net: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/><path d="M3 3l18 18"/></svg>',
  app: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><rect x="9" y="7" width="6" height="6" rx="1.5"/><path d="M11 18.5h2"/></svg>',
};
const fill = (s) => s.replace(/%(share|dots|lines|inst)/g, (_, k) => `<span class="p3d-ico">${ICON[k]}</span>`);

// este aparato: ios (iPhone, iPad), samsung, android, mac (Safari), firefox (ordenador) u ordenador (Chrome, Edge…)
function platform() {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  if (/Android/i.test(ua)) return 'android';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'mac';
  return 'desktop';
}
const ORDER = ['ios', 'android', 'samsung', 'desktop', 'mac', 'firefox'];

export function setupInstall({ toast }) {
  let deferred = null, panel = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const here = platform();
  const can = () => !standalone();
  const paint = () => { const el = document.getElementById('p3dInstall'); if (el) el.hidden = !can(); if (panel) render(); };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; paint(); });
  addEventListener('appinstalled', () => { deferred = null; close(); paint(); toast(T.installed, T.installedWhy, 'gold'); });

  const steps = (k) => `<ol>${T.inst.how[k].steps.map((s) => `<li>${fill(s)}</li>`).join('')}</ol>`;
  function render() {
    const box = panel.querySelector('[data-k=body]');
    const others = ORDER.filter((k) => k !== here);
    box.innerHTML = (deferred
      ? `<button class="btn btn-primary p3d-inst-now" type="button" data-a="now">${T.inst.now}</button><p class="p3d-inst-note">${T.inst.nowHelp}</p>`
      : `<h3>${T.inst.here(T.inst.how[here].name)}</h3>${steps(here)}`)
      + `<details class="p3d-inst-more"><summary>${T.inst.other}</summary>${others.map((k) => `<h4>${T.inst.how[k].name}</h4>${steps(k)}`).join('')}</details>`;
  }
  function close() {
    if (!panel) return;
    panel.remove(); panel = null;
    removeEventListener('keydown', onKey);
  }
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function open() {
    close();
    panel = document.createElement('div');
    panel.className = 'p3d-modal';
    panel.innerHTML = `<div class="p3d-panel p3d-inst" role="dialog" aria-modal="true" aria-labelledby="instT">
        <div class="p3d-inst-head"><img src="${new URL('../../img/woodpetankers-icon-192.png', import.meta.url)}" alt="" width="64" height="64">
          <div><h2 id="instT">${T.inst.title}</h2><p>${T.inst.why}</p></div></div>
        <ul class="p3d-inst-feats">${T.inst.feats.map(([k, t]) => `<li><span class="p3d-inst-fi">${FEAT[k]}</span><span>${t}</span></li>`).join('')}</ul>
        <div class="p3d-inst-body" data-k="body"></div>
        <button class="btn btn-ghost p3d-inst-close" type="button" data-a="close">${T.close}</button></div>`;
    document.body.appendChild(panel);
    render();
    addEventListener('keydown', onKey);
    panel.addEventListener('click', async (e) => {
      if (e.target === panel || e.target.closest('[data-a=close]')) { close(); return; }
      if (e.target.closest('[data-a=now]') && deferred) {
        const d = deferred; deferred = null;
        try { await d.prompt(); const r = await d.userChoice; if (r && r.outcome === 'accepted') close(); } catch (err) { /* ya no se puede */ }
        paint();
      }
    });
    (panel.querySelector('[data-a=now]') || panel.querySelector('[data-a=close]')).focus();
  }
  return { paint, ask: open, can, close, get platform() { return here; } };
}
