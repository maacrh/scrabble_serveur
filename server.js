const http = require('http');
const fs = require('fs');
const path = require('path');

const KEY = process.env.API_KEY;
if (!KEY) { console.error('Variable API_KEY manquante'); process.exit(1); }
const FILE = path.join(process.env.DATA_DIR || __dirname, 'games.json');
let games = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : [];

const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const valid = g => g && typeof g.id === 'string' && Array.isArray(g.players) &&
  g.players.length >= 2 && g.players.length <= 4 && Array.isArray(g.totals) &&
  g.totals.length === g.players.length && Array.isArray(g.moves) &&
  typeof g.group === 'string' && typeof g.date === 'number';

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') return send(res, 200, { ok: true });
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
