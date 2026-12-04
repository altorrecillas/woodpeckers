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
