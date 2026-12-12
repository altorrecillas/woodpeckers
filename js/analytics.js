/* ============================================================
   Analítica sin cookies — Cloudflare Web Analytics
   ------------------------------------------------------------
   Desactivada hasta que se rellene TOKEN. Para activarla:
     1. En Cloudflare: Web Analytics → Add a site → «woodpeckers.es».
     2. En «Manage site» copia el valor de "token" del código que
        enseña (data-cf-beacon='{"token": "…"}') y pégalo abajo.
     3. Sube la versión ?v= de este archivo en los HTML y publica.
   Cuenta visitas, páginas, procedencia, país, dispositivo y tiempos
   de carga. No registra clics: los atributos data-umami-event de los
   HTML se quedan sin uso (por si algún día se vuelve a Umami).
   Solo se carga en el dominio real (nunca en local ni en *.github.io)
   y respeta «Do Not Track», como dice la política de privacidad.
============================================================ */
(function () {
  'use strict';
  var BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
  var TOKEN = '771be053b15941959102a37735341957'; // token de Cloudflare Web Analytics (es público, va en la página)
  var DOMAINS = ['woodpeckers.es', 'www.woodpeckers.es'];

  if (!TOKEN || DOMAINS.indexOf(location.hostname) === -1) return;

  var dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
  if (dnt === '1' || dnt === 'yes') return;

  var s = document.createElement('script');
  s.type = 'module'; // así lo da Cloudflare en su código (type='module')
  s.src = BEACON_SRC;
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN }));
  document.head.appendChild(s);
})();
