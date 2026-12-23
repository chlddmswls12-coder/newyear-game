// 게임을 보여주고 순위 기록을 모으는 작은 서버
// 실행: node server.js   (끄기: Ctrl+C)
// 기록은 같은 폴더의 scores.json에 저장됩니다. 순위를 초기화하려면 서버를 끄고 이 파일을 지우세요.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');

const PORT = Number(process.env.PORT) || 8000;
const SCORES_FILE = process.env.SCORES_FILE || path.join(__dirname, 'scores.json');
const MAX_HEIGHT = 2027, MAX_NAME = 8, MAX_PLAYERS = 5000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp' };

// { 닉네임: { height, at } } - 닉네임마다 최고 높이 하나만 보관
let scores = new Map();
if (fs.existsSync(SCORES_FILE)) scores = new Map(Object.entries(JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8'))));

function save() {
  const temp = SCORES_FILE + '.tmp';   // 저장 중에 꺼져도 기존 기록이 깨지지 않게
  fs.writeFileSync(temp, JSON.stringify(Object.fromEntries(scores), null, 2));
  fs.renameSync(temp, SCORES_FILE);
}

// 높은 순서, 같은 높이면 먼저 기록한 사람이 위
const topThree = () => [...scores].map(([name, s]) => ({ name, ...s }))
  .sort((a, b) => b.height - a.height || a.at - b.at).slice(0, 3)
  .map(({ name, height }) => ({ name, height }));

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}

function addScore(body) {
  const { name: raw, height } = JSON.parse(body);
  if (typeof raw !== 'string') return false;
  const name = raw.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim();
  if (!name || [...name].length > MAX_NAME) return false;
  if (!Number.isInteger(height) || height < 1 || height > MAX_HEIGHT) return false;
  const old = scores.get(name);
  if (!old && scores.size >= MAX_PLAYERS) return false;
  if (!old || height > old.height) { scores.set(name, { height, at: Date.now() }); save(); }
  return true;
}

http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { return send(res, 400, '{}'); }

  if (url === '/api/scores') {
    if (req.method === 'GET') return send(res, 200, JSON.stringify(topThree()));
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 405, '{}');
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      let ok = false;
      try { ok = addScore(body); } catch (e) { if (!(e instanceof SyntaxError || e instanceof TypeError)) { console.error(e); return send(res, 500, '{}'); } }
      send(res, ok ? 200 : 400, JSON.stringify(topThree()));
    });
    return;
  }

  // 게임에 필요한 파일만 공개 (기록 파일과 서버 코드는 제외)
  const file = url === '/' ? '/index.html' : url;
  if (req.method !== 'GET' || !/^\/(index\.html|style\.css|game\.js|asset\/web\/[^/\\:]+\.webp)$/.test(file)) return send(res, 404, '', 'text/plain');
  fs.readFile(path.join(__dirname, file), (err, data) => err ? send(res, 404, '', 'text/plain') : send(res, 200, data, TYPES[path.extname(file)]));
}).listen(PORT, () => console.log(`http://localhost:${PORT} 에서 실행 중`));
