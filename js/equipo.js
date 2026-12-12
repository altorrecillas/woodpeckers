// Página del equipo: imágenes que se abren en grande en un <dialog> (la foto de humor del grupo).
// Uso: <a href="imagen.webp" data-dialogo="idDelDialogo">…</a> y <dialog id="idDelDialogo">…<button data-cerrar>…</dialog>.
// Sin JavaScript (o sin <dialog>), el enlace abre la imagen sin más. Se cierra con Esc, con la × o tocando fuera.
document.querySelectorAll('a[data-dialogo]').forEach((a) => {
  const dlg = document.getElementById(a.dataset.dialogo);
  if (!dlg || typeof dlg.showModal !== 'function') return;
  a.addEventListener('click', (e) => { e.preventDefault(); dlg.showModal(); });
  if (dlg.dataset.listo) return;
  dlg.dataset.listo = '1';
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-cerrar]')) dlg.close(); });
});

// Secciones de temporada (la foto de Navidad): con data-hasta (fecha y hora ISO), desaparecen solas cuando pasa.
document.querySelectorAll('section[data-hasta]').forEach((el) => { if (Date.parse(el.dataset.hasta) < Date.now()) el.remove(); });

// Próximos torneos: cuando pasa la fecha de uno (data-hasta: fecha y hora ISO), pasa solo a «Torneos celebrados» (en gris
// y con el sello; sin la inscripción). Si no queda ninguno próximo, en su lugar sale el aviso de que pronto habrá otro.
const proximos = document.querySelector('.wp-torneos-lista--proximos'), pasados = document.querySelector('.wp-torneos-lista--pasados');
if (proximos) {
  proximos.querySelectorAll('[data-hasta]').forEach((el) => {
    if (Date.parse(el.dataset.hasta) >= Date.now()) return;
    el.classList.add('wp-torneo--pasado');
    if (pasados) pasados.prepend(el); else el.remove();
  });
  if (!proximos.children.length) {
    proximos.hidden = true;
    const nada = proximos.parentElement.querySelector('.wp-torneos-nada'); if (nada) nada.hidden = false;
  }
}

// Botón «Copiar el número» (para el Bizum): sin JavaScript no aparece. Si el navegador no deja copiar, se selecciona el
// número para que se pueda copiar a mano.
document.querySelectorAll('[data-copiar]').forEach((b) => {
  const aviso = b.parentElement.querySelector('[role="status"]');
  b.hidden = false;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copiar); }
    catch { const r = document.createRange(); r.selectNodeContents(b.parentElement.querySelector('b')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; }
    if (aviso) { aviso.textContent = b.dataset.ok; clearTimeout(b._t); b._t = setTimeout(() => { aviso.textContent = ''; }, 2600); }
  });
});
