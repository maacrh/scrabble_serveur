const http = require('http');
const fs = require('fs');
const path = require('path');

const KEY = process.env.API_KEY;
if (!KEY) { console.error('Variable API_KEY manquante'); process.exit(1); }
const FILE = path.join(process.env.DATA_DIR || __dirname, 'games.json');
let games = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : [];

const NAMES = path.join(path.dirname(FILE), 'groups.json');
const names = fs.existsSync(NAMES) ? JSON.parse(fs.readFileSync(NAMES)) : {};
const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const valid = g => g && typeof g.id === 'string' && Array.isArray(g.players) &&
  g.players.length >= 2 && g.players.length <= 4 && Array.isArray(g.totals) &&
  g.totals.length === g.players.length && Array.isArray(g.moves) &&
  typeof g.group === 'string' && typeof g.date === 'number';

function groups(req, res, url) {
  if (req.headers['x-api-key'] !== KEY) return send(res, 401, { error: 'clé invalide' });
  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    return Object.hasOwn(names, id) ? send(res, 200, { name: names[id] }) : send(res, 404, { error: 'groupe inconnu' });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode refusée' });
  let body = '';
  req.on('data', d => { body += d; if (body.length > 1000) req.destroy(); });
  req.on('end', () => {
    let g;
    try { g = JSON.parse(body); } catch { return send(res, 400, { error: 'JSON invalide' }); }
    if (!g || !/^[0-9a-f-]{36}$/.test(g.id) || typeof g.name !== 'string' || !g.name) {
      return send(res, 400, { error: 'groupe invalide' });
    }
    names[g.id] = g.name;
    fs.writeFileSync(NAMES + '.tmp', JSON.stringify(names));
    fs.renameSync(NAMES + '.tmp', NAMES);
    send(res, 200, { ok: true });
  });
}

function joinPage(res, id) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Invitation ScrabbleCounter</title>
<body style="font-family:sans-serif;text-align:center;background:#FFF1CC;color:#4E1F00;padding:32px">
<h1>ScrabbleCounter</h1><p>Vous êtes invité à rejoindre un groupe.</p>
<p><a href="scrabblecounter://join/${id}" style="display:inline-block;padding:16px 24px;background:#E65100;color:#fff;border-radius:16px;text-decoration:none">Ouvrir l’application</a></p>
<p>Sinon, saisissez ce code dans Groupes :</p><p><b>${id}</b></p></body></html>`);
}

// Permet à Android d'ouvrir directement l'application depuis le lien
function assetLinks(res) {
  const prints = (process.env.ANDROID_SHA256 || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!prints.length) return send(res, 404, { error: 'non configuré' });
  send(res, 200, [{ relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.scrabblecounter', sha256_cert_fingerprints: prints } }]);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') return send(res, 200, { ok: true });
  const invite = url.pathname.match(/^\/join\/([0-9a-f-]{36})$/);
  if (invite) return joinPage(res, invite[1]);
  if (url.pathname === '/.well-known/assetlinks.json') return assetLinks(res);
  if (url.pathname === '/api/groups') return groups(req, res, url);
  if (url.pathname !== '/api/games') return send(res, 404, { error: 'introuvable' });
  if (req.headers['x-api-key'] !== KEY) return send(res, 401, { error: 'clé invalide' });
  if (req.method === 'GET') return send(res, 200, games.filter(g => g.group && g.group === url.searchParams.get('group')));
  if (req.method !== 'POST') return send(res, 405, { error: 'méthode refusée' });
  let body = '';
  req.on('data', d => { body += d; if (body.length > 100000) req.destroy(); });
  req.on('end', () => {
    let g;
    try { g = JSON.parse(body); } catch { return send(res, 400, { error: 'JSON invalide' }); }
    if (!valid(g)) return send(res, 400, { error: 'partie invalide' });
    if (!games.some(x => x.id === g.id)) {
      games.push(g);
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(games));
      fs.renameSync(FILE + '.tmp', FILE);
    }
    send(res, 200, { ok: true });
  });
}).listen(process.env.PORT || 3000);
