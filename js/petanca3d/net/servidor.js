// Woodpetanker's: ¿nos atiende el servidor del juego (config.js SERVER)? Solo atiende a las webs que tiene
// permitidas; a las demás les contesta 403 («Origen no permitido») sin las cabeceras CORS, así que el navegador no ve
// ese 403: la petición falla igual que sin internet. Para distinguirlo se pregunta otra vez «a ciegas» (no-cors): si esa
// llega, el servidor está ahí pero no nos acepta. Entonces el código y la WiFi pasan por el servidor público de PeerJS,
// como antes (sin lista de partidas de internet, sin su relé ni el TURN de Cloudflare): la partida en red sigue
// funcionando. Se mira una vez, antes de emparejar (y otra vez si no hubo respuesta de ningún tipo, ¿sin internet?).
// Las pruebas (?sig=…) usan su propio servidor y no miran nada; ?servidor=peerjs fuerza la vuelta a PeerJS.
import { SERVER } from './config.js?v=2';
import { setCloud, PEERJS_CLOUD } from './signal.js?v=2';

export const serverState = { own: true, checked: false };
let asking = null;
const ask = async (opts) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try { return await fetch(`https://${SERVER}/turn`, { cache: 'no-store', signal: ctl.signal, ...opts }); } finally { clearTimeout(t); }
};
function toPeerJS(why) {
  serverState.own = false; serverState.checked = true;
  setCloud(PEERJS_CLOUD);
  console.warn('[net] servidor público de PeerJS:', why);
}
export function chooseServer() {
  const q = new URLSearchParams(location.search);
  if (q.get('servidor') === 'peerjs' && !serverState.checked) toPeerJS('?servidor=peerjs');
  if (serverState.checked || q.get('sig')) return Promise.resolve(serverState.own);
  return (asking = asking || (async () => {
    try {
      const r = await ask({});
      if (r.status === 403) toPeerJS('el servidor del juego no atiende a esta web');
      else serverState.checked = true;
    } catch (e) {
      // (sin respuesta legible: o no hay internet, o el servidor no nos acepta y el navegador esconde su respuesta)
      try { await ask({ mode: 'no-cors' }); toPeerJS('el servidor del juego no atiende a esta web (CORS)'); } catch (e2) { /* sin internet: otra vez la próxima */ }
    }
    asking = null;
    return serverState.own;
  })());
}
