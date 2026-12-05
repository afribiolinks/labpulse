#!/usr/bin/env node
/*
  LabPulse server: serves the app and relays encrypted sync data.
  Zero dependencies. Node.js 18 or newer.

  The server never sees lab data in readable form. Each phone encrypts its
  snapshot with a key derived from the lab's sync code before sending it.
  The server stores, per lab "room", the latest encrypted snapshot of each
  device, and checks a token derived from the same code.

  Settings (environment variables):
    PORT          port to listen on (default 8080)
    DATA_DIR      folder for encrypted room files (default ./data)
    PUBLIC_DIR    folder with the website and app (default ./docs)
    ALLOW_ORIGIN  CORS origin allowed to call the sync API (default *)
    MAX_MB        largest snapshot accepted, in MB (default 8)
*/
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC = path.resolve(process.env.PUBLIC_DIR || path.join(__dirname, 'docs'));
const ORIGIN = process.env.ALLOW_ORIGIN || '*';
const MAX_BODY = (Number(process.env.MAX_MB) || 8) * 1024 * 1024;
const MAX_DEVICES = 50, VERSION = '0.4.0';
fs.mkdirSync(DATA, {recursive:true});

const CORS = {'access-control-allow-origin':ORIGIN, 'access-control-allow-methods':'GET,PUT,OPTIONS', 'access-control-allow-headers':'content-type,x-lp-token', 'access-control-max-age':'86400'};
const MIME = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.txt':'text/plain; charset=utf-8'};
const SECURITY = {'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer', 'permissions-policy':'camera=(self)'};

const rooms = new Map();
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const roomFile = id => path.join(DATA, id + '.json');
function loadRoom(id){
  if (rooms.has(id)) return rooms.get(id);
  try { const r = JSON.parse(fs.readFileSync(roomFile(id), 'utf8')); rooms.set(id, r); return r } catch (e) { return null }
}
function saveRoom(id, r){ const f = roomFile(id), tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(r)); fs.renameSync(tmp, f) }
function send(res, code, obj){ res.writeHead(code, {'content-type':'application/json', 'cache-control':'no-store', ...CORS, ...SECURITY}); res.end(JSON.stringify(obj)) }
function readBody(req){
  return new Promise((ok, no) => { let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { no(Object.assign(new Error('too large'), {code:413})); req.destroy() } else parts.push(c) });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no) });
}
function tokenOk(r, token){ const a = Buffer.from(r.tokenHash, 'hex'), b = Buffer.from(sha(token), 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b) }
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

async function api(req, res, url){
  if (url.pathname === '/v1/health') return send(res, 200, {ok:true, version:VERSION});
  const m = /^\/v1\/rooms\/([a-f0-9]{32})\/devices(?:\/([A-Za-z0-9_-]{8,40}))?$/.exec(url.pathname);
  if (!m) return send(res, 404, {error:'not found'});
  const [, room, device] = m, token = String(req.headers['x-lp-token'] || '');
  if (token.length < 20 || token.length > 200) return send(res, 401, {error:'missing token'});
  let r = loadRoom(room);
  if (r && !tokenOk(r, token)) return send(res, 403, {error:'token does not match this room'});
  if (req.method === 'GET' && !device) {
    if (!r) return send(res, 200, {rev:0, devices:[]});
    const since = Number(url.searchParams.get('since')) || 0;
    const devices = Object.entries(r.devices).filter(([, d]) => d.rev > since).map(([id, d]) => ({device:id, rev:d.rev, at:d.at, iv:d.iv, ct:d.ct}));
    return send(res, 200, {rev:r.rev, devices});
  }
  if (req.method === 'PUT' && device) {
    let body; try { body = JSON.parse(await readBody(req)) } catch (e) { return send(res, e.code === 413 ? 413 : 400, {error:e.code === 413 ? 'snapshot too large' : 'bad json'}) }
    const {iv, ct, at} = body || {};
    if (typeof iv !== 'string' || typeof ct !== 'string' || !B64.test(iv) || !B64.test(ct) || iv.length > 64) return send(res, 400, {error:'bad payload'});
    if (!r) { r = {tokenHash:sha(token), created:new Date().toISOString(), rev:0, devices:{}}; rooms.set(room, r) }
    if (!r.devices[device] && Object.keys(r.devices).length >= MAX_DEVICES) return send(res, 429, {error:'too many devices in this lab'});
    r.rev += 1; r.devices[device] = {rev:r.rev, at:typeof at === 'string' ? at.slice(0, 40) : new Date().toISOString(), iv, ct};
    saveRoom(room, r);
    return send(res, 200, {rev:r.rev});
  }
  return send(res, 405, {error:'method not allowed'});
}

function serveStatic(req, res, url){
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
  let rel; try { rel = decodeURIComponent(url.pathname) } catch (e) { res.writeHead(400); return res.end() }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(PUBLIC, '.' + rel);
  if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) { res.writeHead(403); return res.end() }
  fs.stat(file, (err, st) => {
    const target = !err && st.isFile() ? file : path.join(PUBLIC, 'index.html');
    fs.readFile(target, (e2, buf) => {
      if (e2) { res.writeHead(404, {'content-type':'text/plain'}); return res.end('Not found') }
      const ext = path.extname(target).toLowerCase();
      const cache = /sw\.js$|index\.html$|\.webmanifest$/.test(target) ? 'no-cache' : 'public, max-age=86400';
      res.writeHead(200, {'content-type':MIME[ext] || 'application/octet-stream', 'cache-control':cache, ...SECURITY});
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/v1/')) {
      if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
      return await api(req, res, url);
    }
    serveStatic(req, res, url);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, {error:'server error'}) }
}).listen(PORT, () => console.log(`LabPulse ${VERSION} on http://localhost:${PORT}  (app: ${PUBLIC}, data: ${DATA})`));
