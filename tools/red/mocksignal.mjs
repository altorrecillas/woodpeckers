// Un sustituto del servidor de los juegos (servidor-multijugador, en Cloudflare) para las pruebas, sin internet: un
// servidor WebSocket mínimo con el módulo http de Node que hace lo mismo que el de verdad:
//  - /peerjs (el idioma del servidor de PeerJS): cada id se registra en un WebSocket (OPEN, o ID-TAKEN) y los mensajes
//    OFFER, ANSWER, CANDIDATE y LEAVE se pasan a `dst` con el remitente en `src`;
//  - LISTAR / NO-LISTAR: la lista de partidas abiertas, que se pide con GET /peerjs/salas?prefijo=… ({ salas: [...] });
//    una sala deja de salir cuando lo pide o cuando se cierra su WebSocket;
//  - GET /turn: { turn: false } (sin relé TURN: como el servidor sin clave de Cloudflare);
//  - /rele/<id>: el relé. Los dos extremos de un intento llaman a la misma sala; cuando están los dos, '@listo' a
//    cada uno y después cada mensaje (texto o binario) pasa tal cual al otro; un tercero recibe '@lleno'; si uno se va,
//    el otro se cierra.
// Uso: const sig = await mockSignal(); en la página ...&sig=<sig.url>. sig.relays cuenta las salas del relé usadas.
import http from 'http';
import crypto from 'crypto';

function frame(data, op) {
  const len = data.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); } else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, data]);
}
// lee los marcos que van llegando de un socket: onframe(op, payload)
function reader(socket, onframe) {
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mask = masked ? buf.subarray(off, off + 4) : null;
      if (masked) off += 4;
      if (buf.length < off + len) return;
      const payload = Buffer.from(buf.subarray(off, off + len));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      buf = buf.subarray(off + len);
      onframe(op, payload);
    }
  });
}

export function mockSignal() {
  const clients = new Map();   // id → send(obj)
  const rooms = new Map();     // id → lo que dice la sala para la lista de partidas abiertas
  const relays = new Map();    // id de la sala del relé → [socket, socket]
  const log = [];
  const stats = { relays: 0 };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/turn') return json(res, 200, { turn: false, iceServers: [] });
    if (u.pathname === '/peerjs/salas') {
      const pre = u.searchParams.get('prefijo') || '';
      return json(res, 200, { salas: [...rooms].filter(([id]) => id.startsWith(pre)).map(([, info]) => info) });
    }
    res.writeHead(404); res.end();
  });
  server.on('upgrade', (req, socket) => {
    const u = new URL(req.url, 'http://x');
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const raw = (data, op) => { if (!socket.destroyed) socket.write(frame(data, op)); };

    // ---- el relé
    if (u.pathname.startsWith('/rele/')) {
      const rid = decodeURIComponent(u.pathname.slice(6));
      const ends = relays.get(rid) || [];
      if (ends.length >= 2) { raw(Buffer.from('@lleno'), 1); socket.end(); return; }
      ends.push(socket); relays.set(rid, ends);
      log.push(`relé ${rid}: ${ends.length}`);
      socket._raw = raw;
      if (ends.length === 2) { stats.relays++; for (const s of ends) s._raw(Buffer.from('@listo'), 1); }
      reader(socket, (op, payload) => {
        if (op === 8) { socket.end(); return; }
        if (op !== 1 && op !== 2) return;
        const other = (relays.get(rid) || []).find((s) => s !== socket);
        if (other) other._raw(payload, op);
      });
      const gone = () => {
        const list = relays.get(rid) || [];
        relays.set(rid, list.filter((s) => s !== socket));
        for (const s of list) if (s !== socket && !s.destroyed) s.end();
      };
      socket.on('close', gone); socket.on('error', gone);
      return;
    }

    // ---- /peerjs
    const id = u.searchParams.get('id');
    const send = (obj) => raw(Buffer.from(JSON.stringify(obj)), 1);
    if (clients.has(id)) { send({ type: 'ID-TAKEN' }); socket.end(); return; }
    clients.set(id, send);
    send({ type: 'OPEN' });
    reader(socket, (op, payload) => {
      if (op === 8) { socket.end(); return; }
      if (op !== 1) return;
      let m;
      try { m = JSON.parse(payload.toString()); } catch (e) { return; }
      if (m.type === 'HEARTBEAT') return;
      if (m.type === 'LISTAR') { rooms.set(id, m.payload); log.push(`${id}: LISTAR`); return; }
      if (m.type === 'NO-LISTAR') { rooms.delete(id); log.push(`${id}: NO-LISTAR`); return; }
      log.push(`${id} -> ${m.dst}: ${m.type}${m.payload && m.payload.relay ? ' (relé)' : ''}`);
      const dst = clients.get(m.dst);
      if (dst && ['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE'].includes(m.type)) dst({ ...m, src: id });
    });
    const gone = () => { if (clients.get(id) === send) { clients.delete(id); rooms.delete(id); } };
    socket.on('close', gone);
    socket.on('error', gone);
  });
  return new Promise((resolve) => server.listen(0, () => resolve({
    url: `ws://localhost:${server.address().port}/peerjs`, clients, rooms, log, stats,
    close: () => server.close(),
  })));
}
