/* ============================================================
   WOODPETANKER'S EN RED — las pantallas para juntar los dos móviles (como en Puños de Barrio, 08-12-2026)
   Dos maneras, como en «Dos jugadores» de la portada:
   - JUNTOS, cada uno con su móvil: uno crea la partida y le sale un QR grande, que es un enlace al juego
     (…/woodpetankers-juego.html?unirse=1234); el otro lo lee con «Unirse» o con la cámara de fotos del móvil y
     entra solo. Sin internet, se pasa solo a los dos QR (cada uno lee el del otro: qr.js, sdp.js), que no lo necesitan.
   - POR INTERNET, cada uno desde su casa: «Partidas abiertas» junta las de esta WiFi (lan.js, se encuentran solas) y
     las de internet (la lista del servidor del juego); se crea una (visible para todos o solo con código) o se une uno
     con el código de 4 cifras.
   El servidor del juego (servidor-multijugador, en Cloudflare: net/config.js) solo presenta a los móviles; después todo
   va directo de móvil a móvil (WebRTC: link.js) y, si la conexión directa no se abre en 5 s, por el relé del servidor
   (relay.js). Si el servidor no atiende a esta web, net/servidor.js vuelve al servidor público de PeerJS.
   Cuando los dos están conectados, la partida sigue en main.js («PARTIDA EN RED») con la conexión que se le da.
============================================================ */
import { NetPlay } from './net/netplay.js?v=3';
import { lanKey, LanFinder, OnlineFinder } from './net/lan.js?v=3';
import { QRScanner, qrCanvas } from './net/qr.js?v=2';
import { chooseServer, serverState } from './net/servidor.js?v=3';
import { VERSION } from './net/config.js?v=3';
import { T } from './i18n.js?v=8';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const params = new URLSearchParams(location.search);
const debug = params.has('netdebug');
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const cleanName = (s) => String(s || '').replace(/[<>&"'`|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);

// por qué no se ha podido conectar, para personas
export function netError(e) {
  const m = (e && e.message) || '';
  if (m.startsWith('version:')) return T.net.errVersion;
  return T.net.err[m] || T.net.err.offline;
}
// el enlace que lleva el QR de una partida: el juego con ?unirse=<código> (lo abre la cámara de cualquier móvil)
export function joinLink(code) {
  const u = new URL(location.pathname, location.origin);
  u.searchParams.set('unirse', code);
  for (const k of ['sig', 'lankey', 'norender', 'rapido', 'netdebug']) if (params.has(k)) u.searchParams.set(k, params.get(k));   // (pruebas)
  return u.href;
}
// el código de una partida en un QR leído con la cámara: nuestro enlace (o las 4 cifras solas); null si es otra cosa
export function codeFromQR(text) {
  const t = String(text || '').trim();
  if (/^\d{4}$/.test(t)) return t;
  try { const c = new URL(t).searchParams.get('unirse') || ''; return /^\d{4}$/.test(c) ? c : null; } catch (e) { return null; }
}

let S = null;   // lo que se está montando: { hooks, net, el, scanner, finders, cam, handed }
function stopAll() {
  if (!S) return;
  for (const f of S.finders) f.stop();
  S.finders = [];
  if (S.scanner) S.scanner.stop();
  S.scanner = null;
}
// cancelar: la conexión a medio hacer se cierra (y la sala, si se había abierto, desaparece del servidor)
function drop() {
  if (!S) return;
  stopAll();
  if (S.cam) { S.cam.stop(); S.cam = null; }
  if (S.net && !S.handed) S.net.close();
  S.net = null;
}

/* hooks: { root, kind: 'juntos' | 'internet', join: '1234' (entrar en esa partida: el enlace de un QR),
   onConnected(net), onBack() } */
export function openOnline(hooks) {
  drop();
  S = { hooks, net: null, el: null, scanner: null, finders: [], cam: null, handed: false, room: null };
  chooseServer();   // (mientras tanto, ya se sabe si el servidor del juego nos atiende)
  if (hooks.join) joinCode(hooks.join);
  else home();
}
const home = () => (S.hooks.kind === 'juntos' ? toDuo() : toLobby());
function back() { drop(); const { onBack } = S.hooks; S = null; onBack(); }
// (pruebas automáticas: la cámara de este móvil, sin cámara)
window.__p3dNet = { feed: (t) => S && (S.scanner || S.cam) && (S.scanner || S.cam).feed(t), get net() { return S && S.net; }, get server() { return serverState; } };

function screen(html, cls = '') {
  const r = S.hooks.root;
  r.innerHTML = `<section class="p3d-screen p3d-lobby"><div class="p3d-panel p3d-lobby-box${cls}">${html}</div></section>`;
  r.className = 'is-lobby';
  S.el = r.querySelector('.p3d-lobby-box');
  return S.el;
}
const foot = (label = T.back) => `<div class="p3d-lobby-foot"><button class="p3d-link" type="button" data-a="back">${label}</button><small>v${esc(VERSION)}</small></div>`;
function newNet(role) {
  if (S.net) S.net.close();
  const net = (S.net = new NetPlay(role));
  net.debug = debug;
  net.prefs = { lang: document.documentElement.lang, name: cleanName(lsGet('wpk_p3d_name')) };
  return net;
}
// ya están los dos: la partida sigue en main.js
function connected(net) {
  if (!S || S.net !== net || S.handed) return;
  stopAll();
  if (S.cam) { S.cam.stop(); S.cam = null; }
  S.handed = true;
  const { onConnected } = S.hooks;
  S = null;
  onConnected(net);
}
// los clics de una pantalla: data-a → acción
function bind(el, actions) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !el.contains(b)) return;
    const fn = actions[b.dataset.a];
    if (fn) fn(b);
  });
}

/* ---------------------------------------------------------------- JUNTOS */
function toDuo() {
  drop();
  const el = screen(`<h2>${T.modeTogether}</h2>
    <p class="p3d-lobby-help">${T.net.duoHelp}</p>
    <div class="p3d-duo">
      <button class="p3d-duo-btn is-main" data-a="host"><b>${T.net.create}</b><span>${T.net.duoCreateSub}</span></button>
      <button class="p3d-duo-btn" data-a="scan"><b>${T.net.join}</b><span>${T.net.duoJoinSub}</span></button>
    </div>
    ${foot()}`);
  bind(el, { host: () => hostRoom('link'), scan: () => scanJoin(), back });
}

/* ---------------------------------------------------------------- POR INTERNET */
function toLobby() {
  drop();
  const el = screen(`<h2>${T.modeInternet}</h2>
    <p class="p3d-lobby-help">${T.net.inetHelp}</p>
    <label class="p3d-name"><span>${T.net.name}</span><input data-k="name" maxlength="14" autocomplete="nickname" spellcheck="false" placeholder="${esc(T.net.namePh)}" value="${esc(cleanName(lsGet('wpk_p3d_name')))}"></label>
    <div class="p3d-found"><h3>${T.net.open}</h3><div class="p3d-found-list" data-k="list" aria-live="polite"></div></div>
    <div class="p3d-lobby-row"><button class="btn btn-primary" data-a="host">${T.net.create}</button><button class="btn btn-ghost" data-a="join">${T.net.joinCode}</button></div>
    ${foot()}`);
  const input = $('[data-k=name]', el);
  const saveName = () => { input.value = cleanName(input.value); lsSet('wpk_p3d_name', input.value); };
  input.addEventListener('change', saveName);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  let wifi = null, inet = null;   // null: buscando; 'off': no se puede; o la lista
  // las dos listas en una: primero las de esta WiFi (marcadas), con el nombre del anfitrión que da la de internet
  const merged = () => {
    const lists = [wifi, inet].filter(Array.isArray);
    if (!lists.length) return wifi === null || inet === null ? null : 'off';
    const byCode = new Map();
    for (const g of Array.isArray(inet) ? inet : []) byCode.set(g.code, { ...g });
    for (const g of Array.isArray(wifi) ? wifi : []) byCode.set(g.code, { ...(byCode.get(g.code) || {}), ...g, wifi: true });
    return [...byCode.values()].sort((a, b) => (b.wifi ? 1 : 0) - (a.wifi ? 1 : 0) || a.code.localeCompare(b.code));
  };
  const paint = () => {
    const box = $('[data-k=list]', el);
    if (!box) return;
    const list = merged();
    let html;
    if (list === null) html = `<p class="p3d-muted"><i class="p3d-spin" aria-hidden="true"></i>${T.net.searching}</p>`;
    else if (list === 'off') html = `<p class="p3d-muted">${T.net.noSearch}</p>`;
    else if (!list.length) html = `<p class="p3d-muted">${inet === 'off' ? T.net.wifiOnly : T.net.none}</p>`;
    else html = list.map((g) => {
      const tags = [g.name ? esc(g.name) : '', g.wifi ? T.net.wifiTag : ''].filter(Boolean).join(' · ');
      if (g.v !== VERSION) return `<button class="p3d-found-game" disabled><b>${esc(g.code)}</b><span>${T.net.otherVersion}</span></button>`;
      if (g.max && g.n >= g.max) return `<button class="p3d-found-game" disabled><b>${esc(g.code)}</b><span>${T.net.complete}</span></button>`;
      return `<button class="p3d-found-game" data-a="found" data-code="${esc(g.code)}" aria-label="${esc(T.net.gameJoin(g.code))}"><b>${esc(g.code)}</b><span>${tags ? tags + ' · ' : ''}${T.net.join}</span></button>`;
    }).join('');
    // (solo si cambia: repintarla cada vez que se mira la lista haría parpadear los botones)
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  };
  paint();
  bind(el, {
    host: () => { saveName(); hostRoom('code'); },
    join: () => { saveName(); joinCode(''); },
    found: (b) => { saveName(); joinCode(b.dataset.code); },
    back,
  });
  const mine = S;
  const alive = () => S === mine && el.isConnected;
  chooseServer().then((own) => {
    if (!alive()) return;
    if (!own) { inet = 'off'; paint(); return; }   // (el servidor público de PeerJS no tiene lista)
    const f = new OnlineFinder((l) => { inet = l; if (alive()) paint(); }, alive);
    S.finders.push(f); f.start();
  });
  // (después de saber qué servidor se usa: las balizas de la WiFi van por el mismo)
  Promise.all([lanKey(), chooseServer()]).then(([key]) => {
    if (!alive()) return;
    if (!key) { wifi = 'off'; paint(); return; }
    const f = new LanFinder((l) => { wifi = l; if (alive()) paint(); }, alive);
    S.finders.push(f);
    f.start(key).catch(() => { if (alive()) { wifi = 'off'; paint(); } });
  });
}

/* ---------------------------------------------------------------- crear partida
   mode: 'code' (por internet: el código, en la lista de partidas abiertas salvo que sea privada), 'link' (juntos: un
   código también, nunca en la lista de internet, enseñado como un QR con el enlace del juego) o 'qr' (juntos y sin
   internet: los dos QR) */
async function hostRoom(mode) {
  if (mode === 'link' && navigator.onLine === false) mode = 'qr';
  const net = newNet('host');
  net.mode = mode === 'qr' ? 'qr' : 'code';
  net.public = mode === 'code' && lsGet('wpk_p3d_public') !== '0';
  net.onjoin = () => connected(net);
  const qr = mode === 'qr', link = mode === 'link';
  const el = screen(`<h2>${qr ? T.net.createQR : T.net.create}</h2>
    ${qr ? `<div class="p3d-qrwrap">
      <div class="p3d-qrcol"><p class="p3d-step"><b>1</b>${T.net.qrStep1}</p><div class="p3d-qrbox" data-k="qr"><i class="p3d-spin" aria-hidden="true"></i></div></div>
      <div class="p3d-qrcol"><p class="p3d-step"><b>2</b>${T.net.qrStep2}</p><div class="p3d-cam"><video playsinline muted></video></div></div>
    </div>` : link ? `<p class="p3d-code-label">${T.net.linkLabel}</p>
      <div class="p3d-qrbox p3d-linkqr" data-k="qr"><i class="p3d-spin" aria-hidden="true"></i></div>
      <p class="p3d-code-small" data-k="codesm" hidden>${T.net.codeSmall} <b data-k="code"></b></p>`
      : `<p class="p3d-code-label">${T.net.codeLabel}</p><p class="p3d-code" data-k="code" aria-live="polite">····</p>
      <div class="p3d-vis" role="group" aria-label="${esc(T.net.visible)}"><span>${T.net.visible}</span><div class="p3d-seg">${[['1', T.net.visAll], ['0', T.net.visCode]].map(([v, l]) => `<button type="button" data-a="vis" data-v="${v}" aria-pressed="${(net.public ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>`}
    <p class="p3d-lobby-help" data-k="msg" aria-live="polite">${qr ? '' : T.net.preparing}</p>
    <p class="p3d-waiting"><i class="p3d-spin" aria-hidden="true"></i>${T.net.waitingRival}</p>
    <div class="p3d-lobby-foot"><button class="btn btn-ghost" data-a="back">${T.net.cancel}</button></div>`, link ? ' is-link' : '');
  const msg = $('[data-k=msg]', el);
  // (con el servidor de PeerJS, si el del juego no nos atiende, no hay lista de internet: ni se elige quién la ve)
  const helpCode = () => { if (net.code) msg.innerHTML = !serverState.own ? T.net.codeHelpNoList : net.public ? T.net.codeHelpPublic : T.net.codeHelpPrivate; };
  bind(el, {
    back: () => home(),
    vis: (b) => {
      net.public = b.dataset.v === '1';
      lsSet('wpk_p3d_public', net.public ? '1' : '0');
      el.querySelectorAll('[data-a=vis]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      net.publish(); helpCode();
    },
  });
  if (qr) {
    const scanner = (S.scanner = net.scanner = new QRScanner($('video', el)));
    let camMsg = '';
    // la cámara primero: con su permiso dado, Chrome pone en la oferta la dirección de verdad del móvil en la WiFi
    await scanner.start().catch((e) => { camMsg = e.message === 'nocamera' ? T.net.err.nocameraQR : netError(e); msg.innerHTML = camMsg; });
    if (!S || S.net !== net || !el.isConnected) { scanner.stop(); return; }
    const text = await net.hostQR();
    if (!S || S.net !== net || !el.isConnected || !text) return;
    const box = $('[data-k=qr]', el);
    box.innerHTML = ''; box.appendChild(qrCanvas(text, 300)); box.dataset.text = text;
    msg.innerHTML = camMsg || T.net.qrNoNet;
    let reading = false;
    scanner.onresult = async (t) => {
      if (reading || t === box.dataset.text) return;   // (su propio QR, visto en un reflejo)
      reading = true;
      msg.textContent = T.net.connecting;
      try { await net.acceptQR(t); } catch (e) { if (S && S.net === net) msg.innerHTML = netError(e); }
      reading = false;
    };
    return;
  }
  try {
    await net.hostCode();
    if (!S || S.net !== net || !el.isConnected) return;
    $('[data-k=code]', el).textContent = net.code;
    if (link) {
      const box = $('[data-k=qr]', el);
      box.innerHTML = ''; box.appendChild(qrCanvas(joinLink(net.code), 300)); box.dataset.text = joinLink(net.code);
      $('[data-k=codesm]', el).hidden = false;
      msg.innerHTML = T.net.linkHelp;
    } else {
      const vis = $('.p3d-vis', el); if (vis) vis.hidden = !serverState.own;
      helpCode();
    }
    net.announce();   // (los móviles de esta WiFi la ven en su lista)
  } catch (e) {
    if (!S || S.net !== net || !el.isConnected) return;
    if (link && e.message !== 'closed') { hostRoom('qr'); return; }   // (sin servidor, ¿sin internet?: los dos QR)
    const c = $('[data-k=code]', el); if (c) c.textContent = '—';
    msg.innerHTML = netError(e);
    $('.p3d-waiting', el).hidden = true;
  }
}

/* ---------------------------------------------------------------- unirse con código
   (o tocando una partida de la lista, o leyendo el QR de «Juntos», que traen el código puesto). cam: la cámara que ha
   leído el QR, encendida hasta que se conectan: con la cámara encendida el navegador da al otro móvil la dirección de
   verdad de este en la WiFi, y dos móviles en la misma WiFi se encuentran directamente */
function joinCode(preset, cam = null) {
  if (S.cam && S.cam !== cam) S.cam.stop();
  S.cam = cam;
  const camOff = () => { if (cam) cam.stop(); if (S && S.cam === cam) S.cam = null; };
  const el = screen(`<h2>${T.net.joinCode}</h2>
    <label class="p3d-code-label" for="p3dCodeIn">${T.net.codeAsk}</label>
    <input class="p3d-codein" id="p3dCodeIn" data-k="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000">
    <p class="p3d-lobby-help" data-k="msg" aria-live="polite"></p>
    <div class="p3d-lobby-row"><button class="btn btn-primary" data-a="ok">${T.net.join}</button><button class="btn btn-ghost" data-a="back">${T.back}</button></div>`);
  const input = $('input', el), msg = $('[data-k=msg]', el);
  let busy = false;
  // (una conexión que no entra lo intenta una vez más ella sola antes de rendirse)
  const go = async (again = false) => {
    const code = input.value.replace(/\D/g, '');
    if ((busy && !again) || code.length !== 4) return;
    busy = true; input.disabled = true;
    msg.innerHTML = `<i class="p3d-spin" aria-hidden="true"></i>${again ? T.net.retrying(code) : T.net.joining(code)}`;
    const net = newNet('guest');
    try {
      await net.joinCode(code);
      camOff();
      if (!S || S.net !== net) return;
      connected(net);
    } catch (e) {
      if (!S || S.net !== net) { camOff(); return; }
      net.log('join failed:', e.message);
      net.close(); S.net = null;
      if (e.message === 'nolink' && !again && el.isConnected) { go(true); return; }
      camOff();
      busy = false; input.disabled = false; input.value = '';
      msg.innerHTML = netError(e);
      input.focus();
    }
  };
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, 4);
    if (input.value.length === 4) go();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  bind(el, { ok: () => go(), back: () => { camOff(); home(); } });
  if (preset) { input.value = preset; go(); } else input.focus();
}

/* ---------------------------------------------------------------- juntos: unirse leyendo el QR
   Su enlace (con internet): a esa partida con su código. Una oferta entera (ese móvil no tenía internet): la nuestra
   en un QR para que la lea él */
async function scanJoin() {
  const net = newNet('guest');
  const el = screen(`<h2>${T.net.join}</h2>
    <div class="p3d-qrwrap is-one">
      <div class="p3d-qrcol" data-k="cam"><p class="p3d-step">${T.net.scanStep}</p><div class="p3d-cam"><video playsinline muted></video></div></div>
      <div class="p3d-qrcol" data-k="mine" hidden><p class="p3d-step"><b>2</b>${T.net.qrJoin2}</p><div class="p3d-qrbox" data-k="qr"></div></div>
    </div>
    <p class="p3d-lobby-help" data-k="msg" aria-live="polite"></p>
    <div class="p3d-lobby-row"><button class="btn btn-ghost" data-a="code">${T.net.typeCode}</button><button class="btn btn-ghost" data-a="back">${T.net.cancel}</button></div>`);
  const msg = $('[data-k=msg]', el);
  const scanner = (S.scanner = net.scanner = new QRScanner($('video', el)));
  bind(el, { code: () => { stopAll(); joinCode(''); }, back: () => home() });
  let reading = false;
  scanner.onresult = async (t) => {
    if (reading) return;
    const code = codeFromQR(t);
    if (code) {
      reading = true;
      scanner.onresult = null; scanner.running = false;   // (no lee más, pero la cámara sigue encendida: joinCode)
      S.scanner = null;
      net.close(); S.net = null;
      joinCode(code, scanner);
      return;
    }
    reading = true;
    try {
      const answer = await net.joinQR(t);
      if (!S || S.net !== net) return;
      scanner.stop();
      $('[data-k=cam]', el).hidden = true;
      $('[data-k=mine]', el).hidden = false;
      const box = $('[data-k=qr]', el);
      box.innerHTML = ''; box.appendChild(qrCanvas(answer, 300)); box.dataset.text = answer;
      msg.innerHTML = `<i class="p3d-spin" aria-hidden="true"></i>${T.net.qrWait}`;
      await net.waitOpen(180000, 'nolink');
      if (!S || S.net !== net) return;
      connected(net);
    } catch (e) {
      if (!S || S.net !== net) return;
      msg.innerHTML = netError(e);
      const m = e.message || '';
      if (m.startsWith('version') || m === 'notours') reading = false;   // (el bueno puede venir después)
    }
  };
  try { await scanner.start(); } catch (e) { if (S && S.net === net) msg.innerHTML = e.message === 'nocamera' ? T.net.err.nocamera : netError(e); }
}
