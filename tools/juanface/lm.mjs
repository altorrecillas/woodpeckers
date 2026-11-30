// uso: node lm.mjs salida.json img1 img2 ...   (rutas relativas a esta carpeta)
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd();
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r)); const PORT = srv.address().port;
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] }); const p = await b.newPage();
p.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
await p.goto(`http://127.0.0.1:${PORT}/lm.html`); await p.waitForFunction('window.ready', null, { timeout: 120000 });
const [out, ...files] = process.argv.slice(2);
const res = await p.evaluate(f => window.run(f), files);
fs.writeFileSync(out, JSON.stringify(res));
for (const f in res) console.log(f, res[f].w + 'x' + res[f].h, 'caras:', res[f].faces.length);
await b.close(); srv.close();
