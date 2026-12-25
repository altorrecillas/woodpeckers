// Lo único que cambia de un juego a otro: el resto de js/petanca3d/net/ es el de Puños de Barrio (con su servidor en
// Cloudflare, 08-12-2026), salvo servidor.js (la vuelta a PeerJS si el servidor del juego no nos acepta). Dos juegos
// con el mismo APP_ID verían las salas del otro en el servidor, así que este tiene el suyo.

// El servidor de los juegos (servidor-multijugador, en Cloudflare; el mismo que el de Puños de Barrio): presenta a los
// dos móviles (con el idioma del servidor de PeerJS, en /peerjs), guarda la lista de partidas abiertas (/peerjs/salas),
// da el relé TURN de Cloudflare (/turn) y hace de relé él mismo si la conexión directa no se abre (/rele/<id>). La
// partida va de móvil a móvil. OJO: solo atiende a las webs que tiene permitidas; woodpeckers.es tiene que estar entre
// ellas (si no, servidor.js vuelve al servidor público de PeerJS: código y WiFi, sin lista de internet ni relé).
export const SERVER = 'multijugador.servidor-multijugador.workers.dev';

// los ids de este juego en el servidor de PeerJS empiezan así (letras y números, palabras unidas con un solo '-')
export const APP_ID = 'woodpetankers';
// Los dos móviles simulan cada tirada con el mismo código (physics.js), así que tienen que llevar la misma versión del
// juego: un móvil con otra versión recibe un aviso para recargar. SÚBELA al cambiar la física, las reglas o los mensajes
// de la partida en red (js/petanca3d/main.js, «PARTIDA EN RED»).
// La versión del juego: la pone main.js al arrancar (VERSION, allí), una sola para todo. Para jugar en red, los dos móviles tienen que
// llevar la misma; si no, se les pide que actualicen. (Hasta el 25-12-2026 el modo en red llevaba la suya: 1.0, 1.1 y 1.2.)
export let VERSION = '';
export const ponVersion = (v) => { VERSION = v; };
// el texto de un QR de este juego empieza así (y el de otro juego se rechaza con un aviso); sin '|'
export const QR_TAG = 'WPT';
// la petanca en red es un mano a mano: el anfitrión y un invitado
export const MAX_PLAYERS = 2;
