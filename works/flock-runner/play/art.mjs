// 切り絵ふうの絵をその場で描き、一度だけ小さな画像に焼いて使い回す。外部の素材は使わない。
export const INK = '#2b3050', CREAM = '#fff8ea', PAPER = '#fffaf0', GOLD = '#f6b93b', VERMILION = '#e2502f', HOT = '#ff1f4f';
/** 見出しと数字は Kaisei Decol、小さな文字は Zen Kaku Gothic New。どちらも同じ場所に置いた部分フォント(OFL)。 */
export const DISPLAY = '"FR Display","Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif', TEXT = '"FR Text","Hiragino Sans","Yu Gothic UI","Noto Sans CJK JP",sans-serif';
const TAU = Math.PI * 2, W = 1280, H = 720;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

export function seeded(seed) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** Bake a drawing into an offscreen canvas. k is the resolution factor. */
export function bake(w, h, k, draw) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'); g.scale(k, k); draw(g);
  return { c, w, h };
}
export function put(g, s, x, y) { g.drawImage(s.c, x, y, s.w, s.h); }
export function putCentered(g, s, x = 0, y = 0, scale = 1) { g.drawImage(s.c, x - s.w * scale / 2, y - s.h * scale / 2, s.w * scale, s.h * scale); }

let scarf = [VERMILION, '#b8392a'];
/** えりまきの色。変えたら先頭の鳥だけ描き直す。 */
export function setScarf(colors) { if (colors[0] === scarf[0] && colors.length === scarf.length) return; scarf = colors; for (const k of [...memo.keys()]) if (/^(bird:hero|white:hero|phase:)/.test(k)) memo.delete(k); }
export const scarfColors = () => scarf;
const memo = new Map();
function once(key, make) { let v = memo.get(key); if (!v) { v = make(); memo.set(key, v); } return v; }

function lin(g, x0, y0, x1, y1, stops) { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function rad(g, x, y, r0, r1, stops) { const l = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
export function star(g, x, y, outer, inner, points = 5, turn = 0) {
  g.beginPath();
  for (let i = 0; i < points * 2; i += 1) { const r = i % 2 ? inner : outer, a = turn - Math.PI / 2 + i * Math.PI / points; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath();
}

/* ------------------------------------------------------------------ 鳥 ---- */

const BIRDS = {
  hero: { body: '#fffdf7', shade: '#d5deee', belly: '#ffffff', wing: '#eef2fa', wingTip: '#f4c65a', far: '#c6d1e6', tail: '#dfe6f3', beak: '#f2a33a', cheek: 'rgba(240,120,110,.5)', size: 1.24 },
  leaf: { body: '#8cc152', shade: '#5f9a3c', belly: '#f6f3d4', wing: '#6bab42', wingTip: '#3f7d34', far: '#4c8a37', tail: '#4c8a37', beak: '#4a4038', cheek: 'rgba(240,150,90,.45)', size: .9 },
  ears: { body: '#5b93e6', shade: '#3565bd', belly: '#f1f6ff', wing: '#3f73cd', wingTip: '#23478f', far: '#2c569f', tail: '#2c569f', beak: '#3b3a4c', cheek: 'rgba(255,150,150,.45)', size: .88 },
  spark: { body: '#f47c3c', shade: '#cf4a24', belly: '#ffe0a6', wing: '#db5528', wingTip: '#8f2d22', far: '#a83a22', tail: '#ffb43c', beak: '#54322a', cheek: 'rgba(255,230,140,.6)', size: .88 },
  round: { body: '#9a75d8', shade: '#6a47ac', belly: '#f2e7ff', wing: '#7b56bf', wingTip: '#4b3085', far: '#573a96', tail: '#573a96', beak: '#f0a63f', cheek: 'rgba(255,160,190,.5)', size: 1 }
};
const BW = 112, BH = 104, CX = 58, CY = 56, FLAPS = 9;
export const BIRD_K = 3;

function bodyPath(g, type) {
  g.beginPath();
  if (type === 'round') { g.moveTo(-19, 7); g.bezierCurveTo(-19, -10, -8, -19, 3, -19); g.bezierCurveTo(15, -19, 21, -9, 20, 1); g.bezierCurveTo(20, 13, 10, 19, -1, 19); g.bezierCurveTo(-12, 19, -19, 15, -19, 7); }
  else if (type === 'leaf') { g.moveTo(-20, 6); g.bezierCurveTo(-14, -5, -7, -15, 4, -15.5); g.bezierCurveTo(13, -16, 18.5, -9, 18, -2); g.bezierCurveTo(17.5, 8, 9, 14.5, -1, 14.5); g.bezierCurveTo(-10, 14, -16, 11, -20, 6); }
  else { g.moveTo(-20, 5); g.bezierCurveTo(-15, -7, -8, -17, 4, -17); g.bezierCurveTo(14, -17, 19.5, -9, 18.8, -1); g.bezierCurveTo(18.2, 10, 9, 16.5, -1, 16); g.bezierCurveTo(-10, 15.5, -16, 11, -20, 5); }
  g.closePath();
}

function tail(g, type, c) {
  if (type === 'spark') {
    // 尾は小さなほのお
    for (const [s, col] of [[1, '#e23d28'], [.74, '#ff8a2b'], [.46, '#ffe07a']]) {
      const X = (x) => -10 + (x + 10) * s, Y = (y) => 3 + (y - 3) * s;
      g.fillStyle = col; g.beginPath(); g.moveTo(-10, -4);
      g.bezierCurveTo(X(-20), Y(-6), X(-30), Y(-8), X(-37), Y(-19)); g.bezierCurveTo(X(-35), Y(-9), X(-33), Y(-6), X(-28), Y(-3));
      g.bezierCurveTo(X(-36), Y(-3), X(-42), Y(-5), X(-47), Y(-2)); g.bezierCurveTo(X(-40), Y(1), X(-35), Y(4), X(-28), Y(5));
      g.bezierCurveTo(X(-32), Y(8), X(-35), Y(10), X(-39), Y(14)); g.bezierCurveTo(X(-28), Y(15), X(-20), Y(13), -10, 10); g.closePath(); g.fill();
    }
    return;
  }
  const long = type === 'leaf' ? 1.12 : type === 'round' ? .72 : 1;
  g.fillStyle = c.tail;
  for (const [a, l] of [[.34, 18], [.06, 21], [-.2, 18]]) { g.save(); g.translate(-15, 5); g.rotate(a); g.beginPath(); g.moveTo(4, -4); g.lineTo(-l * long, -4.4); g.quadraticCurveTo(-l * long - 5, 0, -l * long, 3.6); g.lineTo(4, 4); g.closePath(); g.fill(); g.strokeStyle = 'rgba(30,35,70,.16)'; g.lineWidth = .8; g.stroke(); g.restore(); }
}

function wing(g, c, angle, far) {
  // 羽は後ろ向き(-x)を基準に、上げ下げの角度だけ回す
  g.save(); g.translate(far ? 3 : -1, far ? -6 : -2.5); g.rotate(angle); const open = 1 - Math.abs(angle) * .06; g.scale(open, 1);
  const col = far ? c.far : c.wing, tip = far ? c.far : c.wingTip;
  g.fillStyle = tip;
  for (const [a, l] of [[-.3, 23], [-.13, 28], [.06, 30]]) { g.save(); g.rotate(-a); g.beginPath(); g.moveTo(-6, -4); g.quadraticCurveTo(-l * .7, -6.5, -l, -.5); g.quadraticCurveTo(-l * .7, 4.8, -6, 5); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = .7; g.stroke(); g.restore(); }
  g.fillStyle = col; g.beginPath(); g.moveTo(5, -4); g.bezierCurveTo(-3, -10, -15, -8, -21, -2.5); g.quadraticCurveTo(-19, 2, -15, 2); g.quadraticCurveTo(-14, 6, -9, 5.4); g.quadraticCurveTo(-6, 9, -1, 7.4); g.bezierCurveTo(5, 6, 8, 0, 5, -4); g.closePath(); g.fill();
  if (!far) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(1, -5); g.quadraticCurveTo(-8, -8, -16, -4.4); g.stroke(); }
  g.restore();
}

function birdParts(g, type, up, alert) {
  const c = BIRDS[type], angle = -0.75 + up * 2.05; // up: 0=振りおろし 1=振りあげ
  wing(g, c, angle + .16, true);
  tail(g, type, c);
  if (type === 'ears') {
    // 耳のように長い冠羽。弾が近いと立てる
    for (const [a, l, col] of [[alert ? .1 : .62, 25, c.shade], [alert ? -.22 : .34, 27, c.body]]) { g.save(); g.translate(2.5, -13); g.rotate(-a); g.fillStyle = col; g.beginPath(); g.moveTo(4, 3); g.bezierCurveTo(6, -10, 3, -l * .8, -1.5, -l); g.bezierCurveTo(-7, -l * .75, -6, -7, -4.5, 3); g.closePath(); g.fill(); g.fillStyle = '#ffd3cf'; g.beginPath(); g.moveTo(1.2, -2); g.bezierCurveTo(2.6, -10, 1, -l * .66, -1.3, -l * .78); g.bezierCurveTo(-4, -l * .6, -3, -7, -2, -2); g.closePath(); g.fill(); g.restore(); }
  }
  if (type === 'spark') { g.fillStyle = c.shade; poly(g, [[-3, -14], [-7, -27], [2, -21], [5, -29], [9, -15]]); g.fill(); g.fillStyle = '#ffb43c'; poly(g, [[1, -15], [0, -21], [3.5, -18], [5, -23], [7, -15]]); g.fill(); }
  if (type === 'round') { g.fillStyle = c.shade; g.beginPath(); g.moveTo(-6, -15); g.quadraticCurveTo(-8, -24, -3, -25); g.quadraticCurveTo(0, -20, 3, -18); g.closePath(); g.fill(); }
  bodyPath(g, type); g.save();
  g.fillStyle = lin(g, 0, -18, 0, 18, [[0, c.body], [.5, c.body], [1, c.shade]]); g.fill(); g.clip();
  g.fillStyle = c.belly; g.beginPath(); g.ellipse(9, 9, type === 'round' ? 14 : 13, type === 'leaf' ? 9 : 10.5, -.35, 0, TAU); g.fill();
  if (type === 'round') { g.strokeStyle = 'rgba(122,86,190,.55)'; g.lineWidth = 1.2; for (let r = 0; r < 3; r += 1) for (let i = -1; i < 4; i += 1) { g.beginPath(); g.arc(1 + i * 6 + (r % 2) * 3, 6 + r * 4.6, 3, 0, Math.PI); g.stroke(); } }
  if (type === 'ears') { g.fillStyle = c.shade; g.beginPath(); g.ellipse(4, -15, 12, 5, -.1, 0, TAU); g.fill(); }
  if (type === 'spark') { g.fillStyle = c.shade; g.beginPath(); g.ellipse(3, -14, 11, 5, -.1, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(2.5, .5, 16, 15.6, 0, -2.2, -1.2); g.stroke();
  g.restore();
  // 顔
  g.fillStyle = c.cheek; g.beginPath(); g.ellipse(6.5, .8, 3.4, 2.4, 0, 0, TAU); g.fill();
  if (type === 'leaf') { g.fillStyle = '#fffdf0'; circle(g, 10, -5, 4.6); g.fill(); }
  g.fillStyle = '#23263c'; g.beginPath(); g.ellipse(10.2, -5, 2.7, 3.1, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff'; circle(g, 11.1, -6.2, 1.05); g.fill();
  if (type === 'round') { g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(5.5, -10.5); g.lineTo(12.5, -9.4); g.stroke(); }
  if (type === 'ears') { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(7, -10); g.quadraticCurveTo(10, -11.4, 13, -9.8); g.stroke(); }
  g.fillStyle = c.beak; g.beginPath(); g.moveTo(17, -5.4); g.quadraticCurveTo(22, -4.8, 25.6, -1.4); g.quadraticCurveTo(21, .4, 17.4, .6); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(40,30,30,.35)'; g.lineWidth = .8; g.beginPath(); g.moveTo(17.6, -1.9); g.lineTo(23.6, -1.5); g.stroke();
  if (type === 'leaf') {
    // くちばしに若葉
    g.save(); g.translate(23, -1); g.rotate(-.5); g.strokeStyle = '#3f7d34'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1, 1); g.quadraticCurveTo(4, 0, 7, -1); g.stroke();
    for (const [a, l, col] of [[-.75, 12, '#a8db5a'], [.45, 14, '#c9ee74']]) { g.save(); g.translate(4, 0); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(3, -6, l - 3, -6, l, -.5); g.bezierCurveTo(l - 3, 4.6, 3, 4.6, 0, 0); g.fill(); g.strokeStyle = 'rgba(50,110,40,.6)'; g.lineWidth = .8; g.beginPath(); g.moveTo(1, 0); g.lineTo(l - 2, -.4); g.stroke(); g.restore(); }
    g.restore();
  }
  if (type === 'hero') {
    // えりまき
    g.save(); bodyPath(g, type); g.clip(); g.fillStyle = scarf[0]; g.beginPath(); g.moveTo(-14, -9); g.bezierCurveTo(-5, 3, 8, 7, 21, 1.5); g.lineTo(20, 7.6); g.bezierCurveTo(8, 13.5, -8, 8, -18, -3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(-14, -9); g.bezierCurveTo(-5, 3, 8, 7, 21, 1.5); g.lineTo(21, 3.4); g.bezierCurveTo(8, 9, -6, 5, -15.5, -7); g.closePath(); g.fill(); g.restore();
    // 小さな金の冠
    g.save(); g.translate(3.6, -16.6); g.rotate(-.1); g.fillStyle = '#f5b52e'; g.beginPath(); g.moveTo(-7, 2); g.lineTo(-8.4, -7.5); g.lineTo(-3.7, -3.6); g.lineTo(0, -10); g.lineTo(3.7, -3.6); g.lineTo(8.4, -7.5); g.lineTo(7, 2); g.quadraticCurveTo(0, 4.4, -7, 2); g.closePath(); g.fill();
    g.fillStyle = '#ffe08a'; g.beginPath(); g.moveTo(-7, 1.6); g.quadraticCurveTo(0, 4, 7, 1.6); g.lineTo(7.2, -.6); g.quadraticCurveTo(0, 1.8, -7.2, -.6); g.closePath(); g.fill();
    for (const [x, y] of [[-8.4, -7.8], [0, -10.4], [8.4, -7.8]]) { g.fillStyle = '#fff1be'; circle(g, x, y, 1.5); g.fill(); } g.restore();
  }
  wing(g, c, angle, false);
}

/** 紙のふちどり(クリーム)と淡い影をつけて焼く。どの背景でも輪郭が立つ。 */
function sticker(w, h, k, rim, draw, rimColor = CREAM) {
  const plain = bake(w, h, k, draw), tint = bake(w, h, k, (g) => { g.drawImage(plain.c, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = rimColor; g.fillRect(0, 0, w, h); });
  const edge = bake(w, h, k, (g) => { for (let i = 0; i < 16; i += 1) g.drawImage(tint.c, Math.cos(i / 16 * TAU) * rim, Math.sin(i / 16 * TAU) * rim, w, h); });
  return bake(w, h, k, (g) => { g.shadowColor = 'rgba(28,30,66,.5)'; g.shadowBlur = 4 * k; g.shadowOffsetY = 1.5 * k; g.drawImage(edge.c, 0, 0, w, h); g.shadowColor = 'transparent'; g.drawImage(plain.c, 0, 0, w, h); });
}

export function birdSprite(type, up, alert = false) {
  const f = cl(Math.round(up * (FLAPS - 1)), 0, FLAPS - 1);
  return once(`bird:${type}:${f}:${alert ? 1 : 0}`, () => sticker(BW, BH, type === 'hero' ? 3.4 : 2.6, 2, (g) => { g.translate(CX, CY); birdParts(g, type, f / (FLAPS - 1), alert); }));
}
export function whiteBird(type, up) {
  const f = cl(Math.round(up * (FLAPS - 1)), 0, FLAPS - 1);
  return once(`white:${type}:${f}`, () => { const s = birdSprite(type, f / (FLAPS - 1)); return bake(BW, BH, 1.6, (g) => { put(g, s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, BW, BH); }); });
}
/** Draw a bird centred at (0,0) of the current transform. */
export function drawBird(g, type, up, { alert = false, scale = 1, flash = 0 } = {}) {
  const s = BIRDS[type].size * scale;
  g.drawImage(birdSprite(type, up, alert).c, -CX * s, -CY * s, BW * s, BH * s);
  if (flash > 0) { const a = g.globalAlpha; g.globalAlpha = a * cl(flash * .8, 0, .75); g.drawImage(whiteBird(type, up).c, -CX * s, -CY * s, BW * s, BH * s); g.globalAlpha = a; }
}
export function warmBirds(type) { for (let i = 0; i < FLAPS; i += 1) birdSprite(type, i / (FLAPS - 1)); if (type === 'ears') for (let i = 0; i < FLAPS; i += 1) birdSprite(type, i / (FLAPS - 1), true); }

/** 昼と夜の鳥。昼は白、夜は黒。冠とえりまきは共通。 */
export function phaseBird(light, up) {
  const f = cl(Math.round(up * (FLAPS - 1)), 0, FLAPS - 1);
  return once(`phase:${light}:${f}`, () => {
    if (light) return sticker(BW, BH, 3.4, 2.4, (g) => { g.translate(CX, CY); birdParts(g, 'hero', f / (FLAPS - 1), false); }, '#2b3050');
    const keep = { ...BIRDS.hero };
    Object.assign(BIRDS.hero, { body: '#262b49', shade: '#0d1024', belly: '#1a1e38', wing: '#363d66', wingTip: '#f4c65a', far: '#161a33', tail: '#1b203c', cheek: 'rgba(240,120,110,.45)' });
    const s = sticker(BW, BH, 3.4, 2.4, (g) => { g.translate(CX, CY); birdParts(g, 'hero', f / (FLAPS - 1), false); g.fillStyle = '#ffeaa6'; g.beginPath(); g.ellipse(10.2, -5, 3.2, 3.6, 0, 0, TAU); g.fill(); g.fillStyle = '#14172c'; g.beginPath(); g.ellipse(10.8, -5, 1.9, 2.5, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; circle(g, 11.4, -6.1, .9); g.fill(); }, '#fff8ea');
    Object.assign(BIRDS.hero, keep); return s;
  });
}
export function drawPhaseBird(g, light, up, scale = 1) { const s = BIRDS.hero.size * scale; g.drawImage(phaseBird(light, up).c, -CX * s, -CY * s, BW * s, BH * s); }
