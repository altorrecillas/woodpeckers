/* ============================================================
   Analítica sin cookies — Umami Cloud
   ------------------------------------------------------------
   Desactivada hasta que se rellene WEBSITE_ID. Para activarla:
     1. Crea una cuenta en https://cloud.umami.is (plan Hobby, gratis)
        y elige la región UE: después no se puede cambiar, y la
        política de privacidad dice que los datos están en la UE.
     2. Settings → Websites → Add website → dominio «woodpeckers.es».
     3. Copia su «Website ID» y pégalo abajo. Si el «Tracking code»
        que te enseña Umami usa otra URL de script, cópiala en UMAMI_SRC.
     4. Sube la versión ?v= de este archivo en los HTML y publica.
   Los clics importantes (llamar, cómo llegar, Maps, reseñas, juegos,
   idioma…) se registran solos con los atributos data-umami-event.
   Solo se carga en el dominio real (nunca en local ni en *.github.io),
   respeta «Do Not Track» y etiqueta cada visita con el idioma (es / ca).
============================================================ */
(function () {
  'use strict';
  var UMAMI_SRC = 'https://cloud.umami.is/script.js';
  var WEBSITE_ID = ''; // ← pega aquí el Website ID de Umami Cloud
  var DOMAINS = ['woodpeckers.es', 'www.woodpeckers.es'];

  if (!WEBSITE_ID || DOMAINS.indexOf(location.hostname) === -1) return;

  var s = document.createElement('script');
  s.defer = true;
  s.src = UMAMI_SRC;
  s.setAttribute('data-website-id', WEBSITE_ID);
  s.setAttribute('data-domains', DOMAINS.join(','));
  s.setAttribute('data-do-not-track', 'true');
  s.setAttribute('data-tag', (document.documentElement.lang || 'es').slice(0, 2));
  document.head.appendChild(s);
})();
