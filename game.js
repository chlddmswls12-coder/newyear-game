'use strict';

/* =====================================================================
   1. 설정 - 숫자를 바꾸고 저장한 뒤 새로고침하면 바로 적용됩니다
   길이 단위: 화면 가로 전체가 360 (휴대폰 크기와 상관없이 같음)
   ===================================================================== */
const CONFIG = {
  // ---------- 자주 조절하는 값 ----------
  jumpHeight: 202.8,    // 점프 높이. 클수록 높이 뜀 (중력을 바꿔도 이 높이는 유지됨)
  gravity: 1500,        // 중력. 클수록 빠르게 뛰고 빠르게 떨어짐, 작을수록 둥실둥실
  dragRatio: 1,         // 드래그 감도. 1 = 손가락과 똑같이, 1.5 = 1.5배 많이 이동
  gapEasy: [60, 100],   // 출발 지점의 구름 세로 간격 [최소, 최대]
  gapHard: [100, 150],  // 도착 지점의 구름 세로 간격 [최소, 최대]. 최대값은 jumpHeight보다 작아야 함
  volume: 0.5,          // 효과음 크기. 0 = 무음, 1 = 최대

  // ---------- 그 밖의 값 ----------
  goal: 2027,           // 목표 높이(m)
  unitsPerMeter: 10,    // 1m의 길이. 작을수록 빨리 도착
  boostHeight: 750,     // 복주머니를 먹으면 날아오르는 높이
  cloudWidth: [90, 66], // 구름 폭 [출발, 도착]
  movingFrom: 80,       // 움직이는 구름이 나오는 높이(m)
  vanishFrom: 200,      // 사라지는 구름이 나오는 높이(m)
  bagEvery: [170, 260], // 복주머니 간격(m) [최소, 최대]
  sheepHalf: 17,        // 양 발 판정 폭의 절반
  sheepLine: 0.42,      // 양이 넘지 않는 화면 위치 (위에서부터 비율)
  idleJump: 520,        // 시작/도착 화면에서 가볍게 뛰는 속도
  width: 360,           // 좌표 기준 가로 길이 (바꾸지 마세요)
};

// 원하는 높이까지 뛰는 데 필요한 출발 속도
const speedFor = height => Math.sqrt(2 * CONFIG.gravity * height);
const JUMP_SPEED = speedFor(CONFIG.jumpHeight);
const BOOST_SPEED = speedFor(CONFIG.boostHeight);

if (Math.max(CONFIG.gapEasy[1], CONFIG.gapHard[1]) >= CONFIG.jumpHeight) {
  console.warn('구름 간격이 점프 높이보다 커서 닿지 못하는 구름이 생길 수 있습니다.');
}

/* 높이에 따른 하늘색: at은 0(출발)~1(목표), colors는 위/중간/아래 */
const SKY = [
  { at: 0.00, colors: ['#0b1030', '#1a2350', '#2f3a72'] }, // 밤
  { at: 0.35, colors: ['#141a48', '#33336f', '#6a4c8c'] },
  { at: 0.65, colors: ['#3a3f86', '#8a5f9e', '#f09a8c'] }, // 새벽
  { at: 0.90, colors: ['#6d8fd0', '#f0b0a4', '#ffb36b'] },
  { at: 1.00, colors: ['#8fc0ee', '#ffd6a8', '#ff9a55'] }, // 일출
];

/* =====================================================================
   2. 그래픽 - 그림을 바꾸려면 image.src의 파일 경로만 바꾸세요
   asset/web은 asset의 원본에서 여백을 자르고 줄인 가벼운 사본입니다.
   여기 값은 보이는 모습만 바꿉니다. 충돌 판정에는 영향이 없습니다.

   image.src   : 이미지 경로
   image.crop  : 투명 여백을 뺀 실제 그림 영역 [x, y, 너비, 높이]. 없으면 전체 사용
   image.w     : 화면에 그릴 너비 (높이는 비율대로). 구름은 게임에서 정한 폭을 씀
   image.tint  : 이미지에 입힐 색,  image.fade: 투명도
   ax, ay      : 기준점 비율 (0.5, 1 = 아래쪽 가운데). 구름의 ay는 발이 닿는 높이
   mark        : 이미지 위에 덧그리는 표시
   w, h, draw  : 이미지가 없거나 불러오지 못했을 때 대신 그리는 도형
   ===================================================================== */
const CLOUD_IMAGE = { src: 'asset/web/cloud.webp', w: 150 };

const SPRITES = {
  // 양: 모두 오른쪽을 보는 그림. 왼쪽으로 갈 때는 자동으로 뒤집힘
  sheepIdle:  { w: 62, h: 56, ax: 0.5,  ay: 1, draw: drawSheep,   // 시작 화면, 내려올 때
                image: { src: 'asset/web/sheep-idle.webp', w: 58 } },
  sheepJump:  { w: 62, h: 56, ax: 0.54, ay: 1, draw: drawSheep,   // 튀어 오를 때
                image: { src: 'asset/web/sheep-jump.webp', w: 63 } },
  sheepRun:   { w: 62, h: 56, ax: 0.54, ay: 1, draw: drawSheep,   // 내려오면서 좌우로 밀 때
                image: { src: 'asset/web/sheep-run.webp', w: 64 } },
  sheepBoost: { w: 62, h: 56, ax: 0.48, ay: 1, draw: drawSheep,   // 복주머니를 먹고 날아오를 때
                image: { src: 'asset/web/sheep-boost.webp', w: 59 } },
  sheepBack:  { w: 62, h: 56, ax: 0.5,  ay: 1, draw: drawSheep,   // 도착해서 해를 바라볼 때
                image: { src: 'asset/web/sheep-back.webp', w: 55 } },

  // 구름: 같은 이미지에 색과 표시를 더해 종류를 구분
  cloudNormal: { h: 34, ax: 0.5, ay: 0.3, draw: (c, w, h) => drawCloud(c, w, h, '#ffffff', '#bccbeb'), image: CLOUD_IMAGE },
  cloudMoving: { h: 34, ax: 0.5, ay: 0.3, draw: (c, w, h) => drawCloud(c, w, h, '#8fdcf5', '#3f8fc0'), mark: markMoving,
                 image: { ...CLOUD_IMAGE, tint: '#86d6f7' } },
  cloudVanish: { h: 34, ax: 0.5, ay: 0.3, draw: drawVanishCloud, mark: markVanish,
                 image: { ...CLOUD_IMAGE, tint: '#d2abf5', fade: 0.72 } },
  // 출발점과 도착점의 넓은 구름 바다 (구름 이미지를 이어 붙여 그림)
  cloudBank:   { w: 400, h: 520, ax: 0.5, ay: 0.04, draw: drawBank },

  bag:  { w: 38, h: 42, ax: 0.5, ay: 0.5, draw: drawBag,
          image: { src: 'asset/web/bag.webp', w: 42 } },
  moon: { w: 64, h: 64, ax: 0.5, ay: 0.5, draw: drawMoon },
  sun:  { w: 170, h: 170, ax: 0.5, ay: 0.5, draw: drawSun },
};

/* 원본이 커서 매 프레임 그리면 느리므로, 여백을 자르고 줄인 사본을 한 번만 만들어 씀 */
function prepareImage(img, { crop, w, tint }) {
  const [x, y, cw, ch] = crop || [0, 0, img.naturalWidth, img.naturalHeight];
  const copy = document.createElement('canvas'), c = copy.getContext('2d');
  copy.width = Math.min(cw, w * 4);
  copy.height = Math.round(copy.width * ch / cw);
  const paint = () => c.drawImage(img, x, y, cw, ch, 0, 0, copy.width, copy.height);
  c.imageSmoothingQuality = 'high';
  paint();
  if (tint) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = tint;
    c.fillRect(0, 0, copy.width, copy.height);
    c.globalCompositeOperation = 'destination-in';   // 투명한 부분은 다시 투명하게
    paint();
  }
  return copy;
}
for (const s of Object.values(SPRITES)) {
  if (!s.image) continue;
  const img = new Image();
  s.loading = true;
  img.onload = () => { s.img = prepareImage(img, s.image); s.loading = false; };
  img.onerror = () => { s.loading = false; console.warn('이미지를 불러오지 못했습니다:', s.image.src); };
  img.src = s.image.src;
}

function sprite(name, x, y, o = {}) {
  const s = SPRITES[name];
  if (s.loading) return;
  const w = o.w || (s.img ? s.image.w : s.w);
  const h = s.img ? w * s.img.height / s.img.width : s.h;
  ctx.save();
  ctx.translate(x, y);
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  if (o.angle) ctx.rotate(o.angle);
  ctx.scale(o.sx || 1, o.sy || 1);
  ctx.translate(-w * s.ax, -h * s.ay);
  if (s.img) {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * (s.image.fade || 1);
    ctx.drawImage(s.img, 0, 0, w, h);
    ctx.globalAlpha = alpha;
  } else s.draw(ctx, w, h);
  if (s.mark) s.mark(ctx, w, h);
  ctx.restore();
}

function circles(c, color, list) {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y, r] of list) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
  c.fill();
}
function oval(c, color, x, y, rx, ry, rot = 0) {
  c.fillStyle = color;
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
}

function drawSheep(c) {
  c.strokeStyle = '#4a1a20'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath();
  for (const x of [17, 25, 36, 43]) { c.moveTo(x, 40); c.lineTo(x, 53); }
  c.stroke();
  const wool = [[13, 28, 10], [19, 17, 10], [31, 13, 11], [42, 19, 10], [44, 31, 10], [34, 38, 10], [21, 37, 10], [30, 26, 15]];
  circles(c, '#a61e22', wool.map(([x, y, r]) => [x, y + 2, r]));
  circles(c, '#e23c37', wool);
  circles(c, '#f2645a', [[21, 17, 5], [32, 12, 5]]);
  oval(c, '#ffe3c8', 49, 26, 10, 12, -0.15);              // 얼굴
  circles(c, '#e23c37', [[43, 14, 6], [51, 14, 5]]);      // 앞머리
  c.strokeStyle = '#ffc94d'; c.lineWidth = 4.5;           // 뿔
  c.beginPath(); c.arc(39, 24, 5.5, -1.9, 2.6); c.stroke();
  circles(c, '#33151a', [[49, 25, 1.9], [56, 25, 1.9]]);
  oval(c, '#ff9d8f', 47, 31, 2.6, 1.7);
  c.strokeStyle = '#33151a'; c.lineWidth = 1.6;
  c.beginPath(); c.arc(53, 29.5, 2.6, 0.3, 2.8); c.stroke();
}

function cloudPath(c, w, h) {
  c.beginPath();
  for (const [px, py, r] of [[.14, .62, .28], [.32, .42, .38], [.55, .38, .38], [.76, .48, .34], [.89, .64, .25], [.5, .64, .36], [.3, .66, .33], [.7, .66, .33]]) {
    const x = Math.min(Math.max(px * w, r * h), w - r * h);
    c.moveTo(x + r * h, py * h); c.arc(x, py * h, r * h, 0, Math.PI * 2);
  }
}
function drawCloud(c, w, h, color, shade) {
  c.save(); c.translate(0, 3); c.fillStyle = shade; cloudPath(c, w, h); c.fill(); c.restore();
  c.fillStyle = color; cloudPath(c, w, h - 2); c.fill();
}
function drawVanishCloud(c, w, h) {
  c.save(); c.globalAlpha *= 0.62; c.fillStyle = '#d9b8f5'; cloudPath(c, w, h); c.fill(); c.restore();
}
function markMoving(c, w, h) {   // 좌우 화살표
  const y = h * .57;
  c.strokeStyle = '#17567f'; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (const d of [-1, 1]) {
    c.moveTo(w / 2 + d * 8, y - 6); c.lineTo(w / 2 + d * 14, y); c.lineTo(w / 2 + d * 8, y + 6);
  }
  c.stroke();
}
function markVanish(c, w, h) {   // 점선 = 곧 사라짐
  c.strokeStyle = '#5b3691'; c.lineWidth = 2.5; c.lineCap = 'round'; c.setLineDash([5, 6]);
  c.beginPath(); c.ellipse(w / 2, h * .56, w * .34, h * .25, 0, 0, Math.PI * 2); c.stroke();
}
function drawBank(c, w, h) {
  const top = h * SPRITES.cloudBank.ay;
  const cloud = SPRITES.cloudNormal;
  if (cloud.loading) return;
  if (cloud.img) {
    const ratio = cloud.img.height / cloud.img.width;
    c.fillStyle = '#f1e6e3';
    c.fillRect(0, top + 40, w, h - top - 40);
    // [시작 x, 윗면에서의 거리, 구름 폭, 간격]
    for (const [x0, dy, cw, gap] of [[-60, -14, 150, 88], [-110, 24, 190, 128]]) {
      for (let x = x0; x < w; x += gap) c.drawImage(cloud.img, x, top + dy, cw, cw * ratio);
    }
    const mist = c.createLinearGradient(0, top + 50, 0, top + 125);   // 아래로 갈수록 안개처럼
    mist.addColorStop(0, 'rgba(241, 230, 227, 0)');
    mist.addColorStop(1, '#f1e6e3');
    c.fillStyle = mist;
    c.fillRect(0, top + 50, w, h - top - 50);
    return;
  }
  const row = (color, dy, r, step) => {
    const list = [];
    for (let x = 0, i = 0; x <= w + step; x += step, i++) list.push([x, top + dy + r + (i % 2) * 7 - 6, r]);
    circles(c, color, list);
    c.fillRect(0, top + dy + r, w, h - top - dy - r);
  };
  row('#ffffff', 0, 34, 42);
  row('#dfe7f8', 38, 40, 56);
  row('#c3d0ee', 88, 48, 68);
}
function drawBag(c) {
  circles(c, 'rgba(255,220,110,.35)', [[19, 23, 19]]);
  oval(c, '#d3263a', 19, 27, 15, 13);
  c.fillStyle = '#d3263a';
  c.beginPath(); c.moveTo(9, 4); c.lineTo(15, 7); c.lineTo(19, 3); c.lineTo(23, 7); c.lineTo(29, 4); c.lineTo(25, 16); c.lineTo(13, 16); c.fill();
  c.strokeStyle = '#ffd45c'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(12, 14); c.lineTo(26, 14); c.stroke();
  circles(c, '#ffd45c', [[19, 28, 8]]);
  c.fillStyle = '#a3172a'; c.font = '900 12px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('복', 19, 28.5);
}
function drawMoon(c, w) {
  circles(c, 'rgba(255,244,205,.14)', [[w / 2, w / 2, 32]]);
  circles(c, '#fff1c4', [[w / 2, w / 2, 23]]);
  circles(c, '#ecdaa2', [[25, 27, 4.5], [38, 36, 6], [35, 21, 2.5]]);
}
function drawSun(c, w) {
  const r = w / 2;
  circles(c, 'rgba(255,238,170,.35)', [[r, r, r]]);
  circles(c, 'rgba(255,224,130,.55)', [[r, r, r * .84]]);
  circles(c, '#ff6a3d', [[r, r, r * .7]]);
  circles(c, '#ff8350', [[r, r, r * .58]]);
}

/* =====================================================================
   3. 상태
   ===================================================================== */
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const W = CONFIG.width;
const GOAL_Y = CONFIG.goal * CONFIG.unitsPerMeter;
const BEST_KEY = 'red-sheep-best';

let H = 640, scale = 1, pixelRatio = 1;
let state = 'start';            // start | play | over | win
let paused = false;
let sheep, clouds, puffs, camera, topY, nextBagY, maxY, winTime, clock = 0;
let best = loadBest();

function loadBest() {
  try { return Math.min(CONFIG.goal, Math.max(0, parseInt(localStorage.getItem(BEST_KEY), 10) || 0)); }
  catch { return 0; }
}
function saveBest() {
  try { localStorage.setItem(BEST_KEY, best); } catch { /* 저장이 막힌 브라우저에서도 게임은 진행 */ }
}

const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = x => ((x % W) + W) % W;
const wrapDist = (a, b) => { const d = Math.abs(a - b) % W; return Math.min(d, W - d); };
const meters = () => Math.min(CONFIG.goal, Math.floor(maxY / CONFIG.unitsPerMeter));

function reset() {
  sheep = { x: W / 2, y: 0, vy: JUMP_SPEED, face: 1, squash: 0, boosting: false, running: 0 };
  clouds = [{ type: 'bank', x: W / 2, y: 0, w: W * 2 }];
  puffs = [];
  camera = 170;                 // sheepLine에 놓이는 월드 높이
  topY = 0; maxY = 0; winTime = 0;
  nextBagY = rand(60, 90) * CONFIG.unitsPerMeter;
  spawnClouds();
}

/* 다음 구름은 항상 한 번의 점프로 닿는 간격 안에 생김 */
function spawnClouds() {
  const limit = camera + H;
  while (topY < limit && topY < GOAL_Y - CONFIG.gapHard[1]) {
    const m = topY / CONFIG.unitsPerMeter, d = m / CONFIG.goal;
    const gap = rand(lerp(CONFIG.gapEasy[0], CONFIG.gapHard[0], d), lerp(CONFIG.gapEasy[1], CONFIG.gapHard[1], d));
    const prev = clouds[clouds.length - 1];
    topY = Math.min(topY + gap, GOAL_Y - 60);

    const w = lerp(CONFIG.cloudWidth[0], CONFIG.cloudWidth[1], d);
    const half = w / 2 + 4;
    const roll = Math.random();
    let type = 'normal';
    if (m > CONFIG.movingFrom && roll < 0.12 + 0.24 * d) type = 'moving';
    else if (m > CONFIG.vanishFrom && roll > 0.9 - 0.24 * d) type = 'vanish';

    // 엄지로 따라가기 무리 없는 가로 거리
    const cloud = { type, x: clamp(prev.x + rand(-140, 140), half, W - half), y: topY, w, half, vx: 0, gone: 0 };
    if (type === 'moving') cloud.vx = lerp(45, 95, d) * (Math.random() < 0.5 ? -1 : 1);
    if (topY >= nextBagY && type !== 'vanish') {
      cloud.bag = true;
      nextBagY = topY + rand(...CONFIG.bagEvery) * CONFIG.unitsPerMeter;
    }
    clouds.push(cloud);
  }
  if (limit > GOAL_Y - 200 && !clouds.some(c => c.goal)) {
    clouds.push({ type: 'bank', goal: true, x: W / 2, y: GOAL_Y, w: W * 2 });
  }
}

/* =====================================================================
   4. 게임 진행
   ===================================================================== */
function startGame() {
  reset();
  state = 'play';
  drag = null;
  showScreen();
}

function showMain() {
  reset();
  clouds.length = 1;            // 시작 화면은 글자가 잘 보이게 바닥 구름만 남김
  sheep.vy = CONFIG.idleJump;
  state = 'start';
  drag = null;
  showScreen();
  loadRanking();
}

function finish(win) {
  state = win ? 'win' : 'over';
  const m = meters(), isRecord = m > best;
  if (isRecord) { best = m; saveBest(); }
  $('result').classList.toggle('win', win);
  $('resultTitle').textContent = win ? '새해 복 많이 받으세요' : '게임 오버';
  $('resultHeight').textContent = m + 'm' + (win ? ' 도착' : '');
  $('record').hidden = !isRecord;
  // 드래그하던 엄지가 실수로 누르지 않도록 잠깐 잠금
  $('retryBtn').disabled = $('mainBtn').disabled = true;
  setTimeout(() => { $('retryBtn').disabled = $('mainBtn').disabled = false; }, win ? 1500 : 500);
  showScreen();
  playSound(win ? 'win' : 'over');
  if (isRecord && !win) playSound('record');
  submitScore(nickname, m);
}

function showScreen() {
  $('start').hidden = state !== 'start';
  $('hud').hidden = state !== 'play';
  $('result').hidden = state !== 'over' && state !== 'win';
  $('pause').hidden = !paused;
  const text = best ? `최고 ${best}m` : '';
  $('hudBest').textContent = $('startBest').textContent = $('resultBest').textContent = text;
}

function moveSheep(dx) {
  sheep.x = wrap(sheep.x + dx);
  if (Math.abs(dx) > 0.4) { sheep.face = Math.sign(dx); sheep.running = 0.15; }
}

function puff(x, y, color, n) {
  for (let i = 0; i < n; i++) puffs.push({ x: x + rand(-24, 24), y, vx: rand(-60, 60), vy: rand(-30, 50), r: rand(3, 7), life: 1, color });
}

function step(dt) {
  clock += dt;
  if (keys) moveSheep(keys * 330 * dt);

  const prevY = sheep.y;
  sheep.vy -= CONFIG.gravity * dt;
  sheep.y += sheep.vy * dt;
  sheep.squash = Math.max(0, sheep.squash - dt * 5);
  sheep.running = Math.max(0, sheep.running - dt);
  if (sheep.vy <= 0) sheep.boosting = false;
  if (sheep.boosting && Math.random() < dt * 50) puff(sheep.x, sheep.y, '#ffd45c', 1);

  for (const c of clouds) {
    if (c.vx) {
      c.x += c.vx * dt;
      if (c.x < c.half || c.x > W - c.half) { c.x = clamp(c.x, c.half, W - c.half); c.vx *= -1; }
    }
    if (c.gone) { c.gone += dt * 4; continue; }

    // 내려오면서 구름 윗면을 지날 때만 튀어 오름
    const over = c.type === 'bank' || wrapDist(c.x, sheep.x) < c.w / 2 + CONFIG.sheepHalf;
    if (sheep.vy < 0 && prevY >= c.y && sheep.y <= c.y && over) {
      sheep.y = c.y;
      sheep.vy = state === 'play' ? JUMP_SPEED : CONFIG.idleJump;
      sheep.squash = 1;
      if (state === 'play') playSound(c.type === 'vanish' ? 'vanish' : 'jump');
      if (c.type === 'vanish') { c.gone = 0.01; puff(c.x, c.y, '#d9b8f5', 7); }
      else puff(sheep.x, c.y, '#ffffff', 3);
    }
    if (c.bag && state === 'play' && wrapDist(c.x, sheep.x) < 38 && Math.abs(c.y + 34 - (sheep.y + 26)) < 42) {
      c.bag = false;
      sheep.vy = BOOST_SPEED;
      sheep.boosting = true;
      playSound('bag');
      puff(c.x, c.y + 34, '#ffd45c', 14);
    }
  }

  for (const p of puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2; }
  puffs = puffs.filter(p => p.life > 0);

  if (state === 'play') {
    maxY = Math.max(maxY, sheep.y);
    camera = Math.max(camera, sheep.y);
    spawnClouds();
    const bottom = camera - H * (1 - CONFIG.sheepLine);
    clouds = clouds.filter(c => !(c.gone >= 1) && c.y > bottom - 60);
    if (maxY >= GOAL_Y) { sheep.vy = Math.min(sheep.vy, 600); sheep.boosting = false; finish(true); }
    else if (sheep.y < bottom - 60) finish(false);
  } else if (state === 'win') {
    winTime += dt;
    camera = lerp(camera, GOAL_Y + H * 0.24, 1 - Math.exp(-dt * 2.5));
  }
}

/* =====================================================================
   5. 그리기
   ===================================================================== */
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const SKY_RGB = SKY.map(s => ({ at: s.at, colors: s.colors.map(rgb) }));
const stars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: Math.random(), r: rand(.6, 1.7), p: rand(0, 6), z: rand(.02, .06) }));

function drawSky(progress) {
  let i = 0;
  while (i < SKY_RGB.length - 2 && progress > SKY_RGB[i + 1].at) i++;
  const a = SKY_RGB[i], b = SKY_RGB[i + 1], t = clamp((progress - a.at) / (b.at - a.at), 0, 1);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  [0, .55, 1].forEach((pos, k) => {
    g.addColorStop(pos, `rgb(${a.colors[k].map((v, n) => Math.round(lerp(v, b.colors[k][n], t))).join()})`);
  });
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const night = clamp(1 - progress / 0.6, 0, 1);
  if (night > 0) {
    ctx.fillStyle = '#fff';
    for (const s of stars) {
      ctx.globalAlpha = night * (.55 + .4 * Math.sin(clock * 2 + s.p));
      ctx.beginPath(); ctx.arc(s.x, (s.y * H + camera * s.z) % H, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    sprite('moon', W * .8, H * .5 + progress * H * .8, { alpha: night });
  }
  if (state === 'win') {
    const e = 1 - Math.pow(1 - clamp(winTime / 3, 0, 1), 3);
    const x = W / 2, y = lerp(H * .85, H * .44, e);
    const glow = ctx.createRadialGradient(x, y, 20, x, y, H * .6);
    glow.addColorStop(0, `rgba(255,240,180,${.85 * e})`); glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    sprite('sun', x, y);
  }
}

const CLOUD_SPRITE = { normal: 'cloudNormal', moving: 'cloudMoving', vanish: 'cloudVanish' };

/* 상황에 맞는 양 그림 고르기 */
function sheepSprite() {
  if (state === 'start') return 'sheepIdle';
  if (state === 'win') return 'sheepBack';
  if (sheep.boosting) return 'sheepBoost';
  if (sheep.vy > 0) return 'sheepJump';
  return sheep.running ? 'sheepRun' : 'sheepIdle';
}

function render() {
  ctx.setTransform(scale * pixelRatio, 0, 0, scale * pixelRatio, 0, 0);
  drawSky(clamp(maxY / GOAL_Y, 0, 1));
  const sy = y => H * CONFIG.sheepLine - (y - camera);

  // 구름 바다를 나중에 그려 그 아래 구름을 가림
  const isBank = c => c.type === 'bank';
  for (const c of [...clouds.filter(c => !isBank(c)), ...clouds.filter(isBank)]) {
    const y = sy(c.y);
    if (y < -60 || y > H + 60) continue;
    if (c.type === 'bank') { sprite('cloudBank', c.x, y); continue; }
    sprite(CLOUD_SPRITE[c.type], c.x, y + c.gone * 14, { w: c.w, alpha: clamp(1 - c.gone, 0, 1) });
    if (c.bag) sprite('bag', c.x, y - 34 + Math.sin(clock * 4) * 3);
  }
  for (const p of puffs) {
    ctx.globalAlpha = p.life * .8;
    circles(ctx, p.color, [[p.x, sy(p.y), p.r]]);
  }
  ctx.globalAlpha = 1;

  const stretch = clamp(sheep.vy / 9000, -.05, .12), q = sheep.squash * .22;
  const pose = { sx: sheep.face * (1 - stretch + q), sy: 1 + stretch - q, angle: sheep.boosting ? Math.sin(clock * 25) * .08 : 0 };
  // 화면 끝에 걸치면 반대편에도 그려서 자연스럽게 이어짐
  for (const x of [sheep.x, sheep.x - W, sheep.x + W]) if (x > -40 && x < W + 40) sprite(sheepSprite(), x, sy(sheep.y) + 2, pose);

  if (state === 'play') $('hudHeight').textContent = meters() + 'm';
}

function resize() {
  const r = $('stage').getBoundingClientRect();
  if (!r.width || !r.height) return;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * pixelRatio);
  canvas.height = Math.round(r.height * pixelRatio);
  scale = r.width / W;
  H = r.height / scale;
}

const STEP = 1 / 120;
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  acc += Math.min((now - last) / 1000 || 0, 0.05);
  last = now;
  while (acc >= STEP) {
    acc -= STEP;
    if (!paused && state !== 'over') step(STEP);
  }
  render();
}

/* =====================================================================
   6. 닉네임과 순위
   server.js로 열면 모든 유저의 기록을 서버에 모으고,
   서버가 없으면(파일을 직접 연 경우 등) 이 기기의 기록만으로 순위를 보여줌
   ===================================================================== */
const SCORES_URL = 'api/scores';
const NAME_KEY = 'red-sheep-nickname', LOCAL_KEY = 'red-sheep-scores';
let nickname = '';

const cleanName = s => [...s.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 8).join('').trim();

function readLocal() {
  try { const list = JSON.parse(localStorage.getItem(LOCAL_KEY)); return Array.isArray(list) ? list : []; }
  catch { return []; }
}
function writeLocal(list) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch { /* 저장이 막혀도 게임은 진행 */ }
}
function addLocal(name, height) {
  const list = readLocal(), mine = list.find(s => s.name === name);
  if (!mine) list.push({ name, height });
  else if (height > mine.height) { list.splice(list.indexOf(mine), 1); list.push({ name, height }); }
  list.sort((a, b) => b.height - a.height);   // 같은 높이면 먼저 기록한 순서 유지
  writeLocal(list);
}

async function callServer(score) {
  if (location.protocol === 'file:') throw new Error('서버 없이 실행 중');
  const res = await fetch(SCORES_URL, score && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(score),
  });
  if (!res.ok) throw new Error('순위 서버 응답 ' + res.status);
  return res.json();
}

function showRanking(list, isLocal) {
  $('ranking').hidden = !list.length;
  $('rankingNote').hidden = !isLocal;
  $('rankingList').replaceChildren(...list.slice(0, 3).map((s, i) => {
    const li = document.createElement('li'), badge = document.createElement('span');
    badge.className = 'badge rank' + (i + 1);
    badge.textContent = i + 1;
    badge.setAttribute('aria-label', i + 1 + '위');
    li.append(badge, s.name);
    return li;
  }));
}

async function loadRanking() {
  try {
    let list = await callServer();
    showRanking(list, false);
    const unsent = readLocal();               // 연결이 끊겨 못 보낸 기록이 있으면 지금 전송
    if (!unsent.length) return;
    try {
      for (const { name, height } of unsent) list = await callServer({ name, height });
      writeLocal([]);
      showRanking(list, false);
    } catch { /* 다음에 열 때 다시 전송 */ }
  } catch { showRanking(readLocal(), true); }
}

async function submitScore(name, height) {
  if (!name || height < 1) return;
  try { showRanking(await callServer({ name, height }), false); }
  catch { addLocal(name, height); showRanking(readLocal(), true); }
}

function openNameModal() {
  try { $('nameInput').value = nickname || localStorage.getItem(NAME_KEY) || ''; } catch { /* 빈칸으로 시작 */ }
  $('nameError').textContent = '';
  $('nameModal').hidden = false;
  if (!$('nameInput').value) $('nameInput').focus();   // 전에 쓴 닉네임이 있으면 바로 시작할 수 있게 키보드를 띄우지 않음
}
function closeNameModal() {
  $('nameInput').blur();
  $('nameModal').hidden = true;
  scrollTo(0, 0);                             // 키보드 때문에 밀린 화면 되돌리기
}

$('nameForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = cleanName($('nameInput').value);
  if (!name) { $('nameError').textContent = '닉네임을 한 글자 이상 입력해 주세요'; $('nameInput').focus(); return; }
  nickname = name;
  try { localStorage.setItem(NAME_KEY, name); } catch { /* 다음에 다시 입력 */ }
  closeNameModal();
  startGame();
});
$('nameCancel').addEventListener('click', closeNameModal);
$('nameModal').addEventListener('keydown', e => { if (e.key === 'Escape') closeNameModal(); });

/* =====================================================================
   7. 효과음 - 소리 파일 없이 브라우저에서 바로 만들어 냄 (Web Audio)
   tone(시작 음, 끝 음, 길이, { at: 늦게 시작할 시간, type: 음색, vol: 크기 })
   음은 Hz, 시간은 초 단위
   ===================================================================== */
const SOUNDS = {
  jump() { const k = rand(.95, 1.05); tone(300 * k, 620 * k, .13, { vol: .3 }); },
  vanish() { tone(520, 170, .22, { vol: .3 }); hiss(.2, .22); },
  bag() {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, .2, { at: i * .06, type: 'triangle', vol: .4 }));
    tone(260, 1050, .5, { vol: .2 });
    hiss(.5, .12);
  },
  over() { [440, 370, 311, 220].forEach((f, i) => tone(f, f * .94, i === 3 ? .5 : .2, { at: i * .15, type: 'triangle', vol: .45 })); },
  record() { [784, 1047, 1319].forEach((f, i) => tone(f, f, .3, { at: .95 + i * .09, type: 'triangle', vol: .35 })); },
  win() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, .28, { at: i * .14, type: 'triangle', vol: .45 }));
    for (const f of [523, 659, 784, 1047, 1319]) tone(f, f, 1.6, { at: .9, type: 'triangle', vol: .2 });
  },
  tap() { tone(660, 880, .07, { vol: .3 }); },
};

const MUTE_KEY = 'red-sheep-muted';
let audio = null, master = null, noise = null, muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* 소리 켠 채로 시작 */ }

/* 브라우저는 화면을 누른 뒤에만 소리를 허용하므로 그때 준비함 */
function unlockAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!audio) {
    audio = new Audio();
    master = audio.createGain();
    master.gain.value = muted ? 0 : CONFIG.volume;
    master.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audio.state !== 'running') audio.resume().catch(() => { /* 다음에 누를 때 다시 시도 */ });
}

function playSound(name) {
  if (!audio || muted) return;
  // 멈춘 동안의 소리가 쌓였다가 한꺼번에 나지 않게 함. 버튼 소리는 막 켜지는 중이어도 냄
  if (audio.state !== 'running' && name !== 'tap') return;
  SOUNDS[name]();
}

function envelope(source, start, length, vol) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + .01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(g).connect(master);
  source.start(start);
  source.stop(start + length + .02);
}
function tone(from, to, length, { at = 0, type = 'sine', vol = .3 } = {}) {
  const osc = audio.createOscillator(), start = audio.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  envelope(osc, start, length, vol);
}
function hiss(length, vol) {   // 바람 같은 소리
  const source = audio.createBufferSource();
  source.buffer = noise;
  envelope(source, audio.currentTime, length, vol * .4);
}

function showMuted() {
  $('soundBtn').classList.toggle('muted', muted);
  $('soundBtn').setAttribute('aria-pressed', String(!muted));
}
$('soundBtn').addEventListener('click', () => {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : CONFIG.volume;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* 이번에만 적용 */ }
  showMuted();
});
showMuted();

for (const t of ['pointerup', 'click', 'keydown']) addEventListener(t, unlockAudio, true);
document.addEventListener('click', e => { if (e.target.closest('button')) playSound('tap'); });

/* =====================================================================
   8. 입력 - 터치와 마우스 드래그를 함께 처리 (포인터 이벤트)
   누른 위치가 아니라 직전 위치와의 차이만 사용
   ===================================================================== */
let drag = null, keys = 0;

addEventListener('pointerdown', e => {
  if (paused) { paused = false; showScreen(); }
  if (state !== 'play' || drag) return;       // 두 번째 손가락은 무시
  drag = { id: e.pointerId, x: e.clientX };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (state === 'play' && !paused) moveSheep((e.clientX - drag.x) / scale * CONFIG.dragRatio);
  drag.x = e.clientX;
});
const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

// PC 확인용 방향키
addEventListener('keydown', e => {
  if (e.target === $('nameInput')) return;
  if (e.key === 'ArrowLeft') keys = -1;
  else if (e.key === 'ArrowRight') keys = 1;
  else return;
  if (paused) { paused = false; showScreen(); }
});
addEventListener('keyup', e => {
  if ((e.key === 'ArrowLeft' && keys < 0) || (e.key === 'ArrowRight' && keys > 0)) keys = 0;
});

// 스크롤, 당겨서 새로고침, 확대, 길게 누르기 메뉴 막기
const block = e => { if (e.cancelable) e.preventDefault(); };
document.addEventListener('touchstart', e => { if (!e.target.closest('button, input')) block(e); }, { passive: false });
document.addEventListener('touchmove', block, { passive: false });
for (const t of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(t, block, { passive: false });
document.addEventListener('wheel', block, { passive: false });

// 전화가 오거나 앱을 바꾸면 일시정지
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    drag = null; keys = 0;
    if (state === 'play') { paused = true; showScreen(); }
    if (audio) audio.suspend();
  } else if (audio) unlockAudio();
});

$('startBtn').addEventListener('click', openNameModal);
$('retryBtn').addEventListener('click', startGame);
$('mainBtn').addEventListener('click', showMain);
new ResizeObserver(resize).observe($('stage'));

resize();
showMain();
requestAnimationFrame(frame);
