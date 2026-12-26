// 五つの空と、昼と夜の空。奥から手前へ重ねた切り絵の層を、速さを変えて流す。
import { seeded, bake, star } from './art.mjs?v=20261226b';
const TAU = Math.PI * 2, W = 1280, H = 720, TILE = 1600;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
function lin(g, x0, y0, x1, y1, stops) { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function rad(g, x, y, r0, r1, stops) { const l = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function disc(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }

/** Periodic ridge line: seamless at TILE. sharp=1 gives pointed peaks, 0 soft hills. */
function ridge(seed, waves, sharp = 0) {
  const r = seeded(seed), ws = waves.map(([n, a]) => [n, a, r() * TAU]);
  return (x) => ws.reduce((y, [n, a, p]) => { const t = Math.sin(x / TILE * TAU * n + p); return y - a * (sharp ? 1 - 2 * Math.abs(Math.asin(Math.sin(x / TILE * Math.PI * n + p)) / (Math.PI / 2)) : t); }, 0);
}
function land(g, f, base, fill, { rim = null, shadow = true, step = 6, bottom = H } = {}) {
  g.save(); if (shadow) { g.shadowColor = 'rgba(24,26,60,.28)'; g.shadowBlur = 22; g.shadowOffsetY = -3; }
  g.beginPath(); g.moveTo(-20, bottom + 20); for (let x = -20; x <= TILE + 20; x += step) g.lineTo(x, base + f(x)); g.lineTo(TILE + 20, bottom + 20); g.closePath(); g.fillStyle = fill; g.fill(); g.restore();
  if (rim) { g.beginPath(); for (let x = -20; x <= TILE + 20; x += step) g[x === -20 ? 'moveTo' : 'lineTo'](x, base + f(x) + 1); g.strokeStyle = rim; g.lineWidth = 2; g.stroke(); }
}
/** Things that cross the seam are drawn twice so the tile stays seamless. */
function wrap(g, x, reach, draw) { for (const o of [-TILE, 0, TILE]) if (x + o > -reach && x + o < TILE + reach) { g.save(); g.translate(x + o, 0); draw(g); g.restore(); } }

function cedar(g, y, h, w, fill, light) {
  g.fillStyle = fill;
  for (let i = 0; i < 5; i += 1) { const t = i / 5, hw = w * (.24 + t * .76) / 2, top = y - h + t * h * .8, bot = top + h * .36; g.beginPath(); g.moveTo(0, top); g.quadraticCurveTo(hw * .35, bot - h * .1, hw, bot); g.quadraticCurveTo(0, bot - h * .05, -hw, bot); g.quadraticCurveTo(-hw * .35, bot - h * .1, 0, top); g.fill(); }
  g.fillRect(-w * .05, y - h * .2, w * .1, h * .24);
  if (light) { g.fillStyle = light; for (let i = 0; i < 5; i += 1) { const t = i / 5, hw = w * (.24 + t * .76) / 2, top = y - h + t * h * .8, bot = top + h * .36; g.beginPath(); g.moveTo(0, top); g.quadraticCurveTo(hw * .35, bot - h * .1, hw, bot); g.quadraticCurveTo(hw * .3, bot - h * .06, 0, top); g.fill(); } }
}
function puff(g, x, y, w, h, top, bottom, seed) {
  const r = seeded(seed), n = Math.max(4, Math.round(w / 34));
  g.beginPath(); for (let i = 0; i < n; i += 1) { const t = i / (n - 1), px = x + (t - .5) * w * .86, lift = Math.sin(t * Math.PI); const rr = h * (.24 + lift * .26 + r() * .1); g.moveTo(px + rr, y - lift * h * .34); g.arc(px, y - lift * h * .34, rr, 0, TAU); }
  g.roundRect(x - w / 2, y - h * .24, w, h * .48, h * .24); g.fillStyle = lin(g, 0, y - h * .8, 0, y + h * .3, [[0, top], [1, bottom]]); g.fill();
}
function hut(g, y, s, wall, roof, light) {
  g.fillStyle = wall; g.fillRect(-26 * s, y - 24 * s, 52 * s, 30 * s);
  g.fillStyle = light; for (const x of [-18, -4, 10]) g.fillRect(x * s, y - 16 * s, 9 * s, 12 * s);
  g.fillStyle = wall; for (const x of [-14.2, -.2, 13.8]) g.fillRect(x * s, y - 16 * s, 1.4 * s, 12 * s);
  g.fillStyle = roof; g.beginPath(); g.moveTo(-40 * s, y - 20 * s); g.quadraticCurveTo(-16 * s, y - 40 * s, -9 * s, y - 68 * s); g.lineTo(9 * s, y - 68 * s); g.quadraticCurveTo(16 * s, y - 40 * s, 40 * s, y - 20 * s); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,225,190,.16)'; g.beginPath(); g.moveTo(9 * s, y - 68 * s); g.quadraticCurveTo(16 * s, y - 40 * s, 40 * s, y - 20 * s); g.lineTo(20 * s, y - 20 * s); g.quadraticCurveTo(6 * s, y - 42 * s, 3 * s, y - 68 * s); g.closePath(); g.fill();
  g.fillStyle = roof; g.fillRect(-13 * s, y - 72 * s, 26 * s, 6 * s);
}
function pampas(g, x, y, h, stem, plume, lean, r) {
  g.strokeStyle = stem; g.lineWidth = 2.2; g.lineCap = 'round'; const tx = x + lean, ty = y - h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * .6, tx, ty); g.stroke();
  // 穂：垂れる細い筋を重ねる
  g.strokeStyle = plume; for (let i = 0; i < 16; i += 1) { const t = i / 15, sx = tx - lean * t * .3, sy = ty + t * h * .34, l = (9 + 13 * Math.sin((t * .8 + .15) * Math.PI)) * (h / 100); for (const d of [1, -.55]) { g.globalAlpha = .55 + r() * .45; g.lineWidth = 2.1; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + d * l * .5, sy + 1, sx + d * l * .72 + lean * .16, sy + l * .85); g.stroke(); } } g.globalAlpha = 1;
}
function torii(g, y, s, col, dark) {
  g.fillStyle = dark; g.fillRect(-25 * s, y - 60 * s, 7 * s, 62 * s); g.fillRect(18 * s, y - 60 * s, 7 * s, 62 * s);
  g.fillStyle = col; g.fillRect(-25 * s, y - 60 * s, 5 * s, 58 * s); g.fillRect(18 * s, y - 60 * s, 5 * s, 58 * s); g.fillRect(-32 * s, y - 50 * s, 64 * s, 6 * s);
  g.beginPath(); g.moveTo(-42 * s, y - 74 * s); g.quadraticCurveTo(0, y - 65 * s, 42 * s, y - 74 * s); g.lineTo(39 * s, y - 63 * s); g.quadraticCurveTo(0, y - 57 * s, -39 * s, y - 63 * s); g.closePath(); g.fill();
  g.fillStyle = dark; g.beginPath(); g.moveTo(-43 * s, y - 77 * s); g.quadraticCurveTo(0, y - 68 * s, 43 * s, y - 77 * s); g.lineTo(42 * s, y - 73 * s); g.quadraticCurveTo(0, y - 64 * s, -42 * s, y - 73 * s); g.closePath(); g.fill();
}
function sky(stops, extra) { return (g) => { g.fillStyle = lin(g, 0, 0, 0, H, stops); g.fillRect(0, 0, W, H); if (extra) extra(g); }; }
function stars(g, n, seed, maxY, col = '#fff') { const r = seeded(seed); for (let i = 0; i < n; i += 1) { g.globalAlpha = .25 + r() * .7; disc(g, r() * W, r() * maxY, .6 + r() * r() * 1.9, col); } g.globalAlpha = 1; }
function layer(top, speed, draw, bottom = H) { return { top, bottom, speed, draw }; }

const SKIES = [
  { // 朝もやの森
    edge: '#1c4a4c', mote: 'leaf',
    sky: sky([[0, '#86c3c4'], [.35, '#bfe0cf'], [.68, '#fbeccb'], [1, '#f6d9ae']], (g) => { for (const [r, a] of [[250, .16], [180, .22], [122, .3]]) disc(g, 930, 268, r, `rgba(255,248,222,${a})`); disc(g, 930, 268, 74, '#fffaea'); }),
    layers: [
      layer(180, .03, (g) => { puff(g, 260, 262, 300, 62, '#fffdf2', '#f3ead2', 3); puff(g, 860, 226, 210, 46, '#fffdf2', '#f3ead2', 5); puff(g, 1330, 290, 330, 60, '#fffdf2', '#f3ead2', 7); }, 420),
      layer(270, .06, (g) => { land(g, ridge(11, [[2, 46], [5, 22], [9, 8]]), 392, lin(g, 0, 310, 0, 600, [[0, '#93c3b6'], [1, '#d5e6cf']]), { rim: 'rgba(255,255,255,.4)' }); }),
      layer(340, .12, (g) => { land(g, ridge(23, [[3, 38], [7, 15]]), 468, lin(g, 0, 400, 0, 680, [[0, '#66a597'], [1, '#b8d6bd']]), { rim: 'rgba(255,255,255,.28)' }); const r = seeded(4); g.globalAlpha = .55; for (let i = 0; i < 5; i += 1) wrap(g, i * 330 + r() * 80, 260, (h) => puff(h, 0, 560, 380, 44, '#fffbea', '#eef0d8', 40 + i)); g.globalAlpha = 1; }),
      layer(370, .24, (g) => { const r = seeded(9), f = ridge(31, [[2, 16], [6, 9]]); g.save(); g.shadowColor = 'rgba(20,50,60,.3)'; g.shadowBlur = 14; for (let i = 0; i < 44; i += 1) { const x = i * TILE / 44 + r() * 22, h = 92 + r() * 78; wrap(g, x, 70, (q) => cedar(q, 612 + f(x), h, h * .5, i % 3 ? '#3c8174' : '#347467', 'rgba(214,240,196,.16)')); } g.restore(); land(g, f, 604, lin(g, 0, 590, 0, 700, [[0, '#347467'], [1, '#5c9a83']]), { shadow: false }); }),
      layer(450, .5, (g) => { const r = seeded(77), f = ridge(41, [[3, 12], [8, 6]]); g.save(); g.shadowColor = 'rgba(10,36,44,.4)'; g.shadowBlur = 16; for (let i = 0; i < 15; i += 1) { const x = i * TILE / 15 + r() * 60, h = 110 + r() * 90; if (r() < .72) wrap(g, x, 90, (q) => cedar(q, 700 + f(x), h, h * .54, '#1f5757', 'rgba(170,220,190,.12)')); } g.restore(); land(g, f, 676, '#1c4a4c', { shadow: false }); for (let i = 0; i < 26; i += 1) { const x = r() * TILE; wrap(g, x, 40, (q) => { q.strokeStyle = i % 3 ? '#2f6f5c' : '#4b8f63'; q.lineWidth = 3; q.lineCap = 'round'; for (let k = -2; k <= 2; k += 1) { q.beginPath(); q.moveTo(0, 706); q.quadraticCurveTo(k * 5, 684, k * 13, 676 + Math.abs(k) * 6); q.stroke(); } }); } })
    ]
  },
  { // 夕やけの里
    edge: '#2a1a40', mote: 'maple',
    sky: sky([[0, '#54468a'], [.3, '#b2587c'], [.55, '#f08a5c'], [.78, '#ffc978'], [1, '#ffdc9a']], (g) => { for (const [r, a] of [[260, .14], [190, .18], [140, .26]]) disc(g, 820, 420, r, `rgba(255,232,170,${a})`); disc(g, 820, 420, 98, '#ffedb6'); }),
    layers: [
      layer(90, .025, (g) => { for (const [x, y, w, h, s] of [[240, 190, 420, 40, 1], [880, 140, 340, 32, 2], [1330, 240, 480, 42, 3], [560, 286, 300, 26, 8]]) puff(g, x, y, w, h, '#ffb487', '#e87873', s); }, 330),
      layer(290, .05, (g) => land(g, ridge(6, [[3, 54], [7, 20], [12, 6]], 1), 440, lin(g, 0, 340, 0, 620, [[0, '#a7567e'], [1, '#e08f78']]), { rim: 'rgba(255,226,190,.35)' })),
      layer(380, .11, (g) => land(g, ridge(14, [[2, 32], [5, 16]]), 508, lin(g, 0, 440, 0, 680, [[0, '#7d4277'], [1, '#b8647a']]), { rim: 'rgba(255,220,190,.22)' })),
      layer(410, .23, (g) => { const r = seeded(5), f = ridge(19, [[2, 14], [5, 8]]); land(g, f, 598, lin(g, 0, 580, 0, 720, [[0, '#583060'], [1, '#7c4470']]), { rim: 'rgba(255,205,170,.25)' }); for (let i = 0; i < 9; i += 1) { const x = i * TILE / 9 + r() * 60; wrap(g, x, 120, (q) => { if (i % 3 === 2) { q.fillStyle = '#4a2757'; q.fillRect(-4, 552 + f(x), 8, 52); for (const [dx, dy, rr] of [[-20, -62, 22], [6, -78, 26], [26, -56, 20], [0, -52, 24]]) disc(q, dx, 604 + f(x) + dy, rr, '#5c2f5e'); for (let k = 0; k < 8; k += 1) disc(q, -26 + r() * 54, 604 + f(x) - 86 + r() * 44, 3.6, '#ff9a4a'); } else hut(q, 602 + f(x), .92 + r() * .5, '#4a2757', '#3a1f4b', '#ffd27a'); }); } }),
      layer(520, .48, (g) => { const r = seeded(63), f = ridge(29, [[3, 12], [7, 6]]); g.save(); g.shadowColor = 'rgba(30,10,40,.35)'; g.shadowBlur = 10; for (let i = 0; i < 34; i += 1) { const x = r() * TILE, h = 60 + r() * 74, l = 10 + r() * 18; wrap(g, x, 60, (q) => pampas(q, 0, 710, h, '#4a2a52', i % 3 ? '#e9a878' : '#f7c994', l, r)); } g.restore(); land(g, f, 688, '#2a1a40', { shadow: false }); })
    ]
  },
  { // 水かがみの空
    edge: '#1d5a80', mote: 'glint',
    sky: sky([[0, '#3a93cf'], [.32, '#7cc7e8'], [.6, '#d5f1ee'], [.655, '#f6f8e4'], [.66, '#9ad9df'], [1, '#2f86b4']], (g) => { disc(g, 1010, 170, 130, 'rgba(255,255,255,.18)'); disc(g, 1010, 170, 86, 'rgba(255,255,255,.25)'); disc(g, 1010, 170, 50, '#fffef2'); }),
    layers: [
      layer(120, .035, (g) => { const c = (x, y, w, h, s) => wrap(g, x, w, (q) => { puff(q, 0, y, w, h, '#ffffff', '#cfe9f4', s); puff(q, w * .1, y - h * .42, w * .56, h * .8, '#ffffff', '#e3f3f8', s + 9); }); c(300, 418, 420, 150, 2); c(1010, 430, 520, 120, 4); c(1500, 410, 300, 180, 6); g.globalAlpha = .7; c(700, 236, 230, 46, 8); g.globalAlpha = 1; g.clearRect(0, 474, TILE, 300); }, 476),
      layer(400, .07, (g) => { const isle = (x, w, h, s, t) => wrap(g, x, w, (q) => { const r = seeded(s); const up = (sgn, a, b) => { q.beginPath(); q.moveTo(-w / 2, 476); for (let i = 0; i <= 12; i += 1) { const u = i / 12; q.lineTo(-w / 2 + u * w, 476 - sgn * Math.sin(u * Math.PI) * h * (.75 + r() * .3)); } q.lineTo(w / 2, 476); q.closePath(); q.fillStyle = a; q.globalAlpha = b; q.fill(); q.globalAlpha = 1; }; up(1, '#4d9aa0', 1); up(-.55, '#4d9aa0', .3); if (t) { torii(q, 480, .8, '#e2502f', '#a5342a'); q.save(); q.globalAlpha = .28; q.translate(0, 960); q.scale(1, -1); torii(q, 480, .8, '#e2502f', '#a5342a'); q.restore(); } }); isle(210, 250, 44, 3, 0); isle(660, 90, 8, 5, 1); isle(1120, 340, 58, 7, 0); }, 540),
      layer(476, .16, (g) => { const r = seeded(33); for (let i = 0; i < 74; i += 1) { const y = 486 + r() * r() * 220, w = 24 + (y - 476) * .7 * (.5 + r()); g.globalAlpha = .18 + r() * .38; g.fillStyle = i % 4 ? '#ffffff' : '#d2f5f2'; wrap(g, r() * TILE, 200, (q) => { q.beginPath(); q.ellipse(0, y, w, 1.2 + (y - 476) * .012, 0, 0, TAU); q.fill(); }); } g.globalAlpha = 1; }),
      layer(570, .3, (g) => { const r = seeded(8); for (let i = 0; i < 15; i += 1) { const x = i * TILE / 15 + r() * 50, y = 640 + r() * 40, s = .8 + r() * .6; wrap(g, x, 80, (q) => { q.fillStyle = 'rgba(20,80,110,.25)'; q.beginPath(); q.ellipse(4, y + 6, 40 * s, 9 * s, 0, 0, TAU); q.fill(); q.fillStyle = i % 2 ? '#3f9a86' : '#4fae92'; q.beginPath(); q.ellipse(0, y, 40 * s, 10 * s, 0, .25, TAU - .1); q.lineTo(0, y); q.fill(); if (i % 3 === 0) { for (const [a, c] of [[-.9, '#f7b6c9'], [.9, '#f7b6c9'], [-.45, '#fcd3de'], [.45, '#fcd3de'], [0, '#fff0f3']]) { q.save(); q.translate(6, y - 3); q.rotate(a); q.fillStyle = c; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(-8 * s, -14 * s, 0, -28 * s); q.quadraticCurveTo(8 * s, -14 * s, 0, 0); q.fill(); q.restore(); } } }); } }),
      layer(560, .5, (g) => { const r = seeded(12); g.save(); g.shadowColor = 'rgba(10,40,70,.35)'; g.shadowBlur = 8; for (let i = 0; i < 9; i += 1) { const x = i * TILE / 9 + r() * 90; wrap(g, x, 80, (q) => { for (let k = 0; k < 7; k += 1) { const h = 50 + r() * 88, dx = (k - 3) * 9, l = (r() - .3) * 34; q.strokeStyle = k % 2 ? '#1f6f7c' : '#2b8583'; q.lineWidth = 4.5; q.lineCap = 'round'; q.beginPath(); q.moveTo(dx, 724); q.quadraticCurveTo(dx, 724 - h * .6, dx + l, 724 - h); q.stroke(); if (k % 3 === 1) { q.strokeStyle = '#7a4a34'; q.lineWidth = 8; q.beginPath(); q.moveTo(dx + l * .9, 724 - h - 2); q.lineTo(dx + l * 1.05, 724 - h - 22); q.stroke(); } } }); } g.restore(); g.fillStyle = '#1d5a80'; g.beginPath(); g.moveTo(-10, 730); for (let x = -10; x <= TILE + 10; x += 10) g.lineTo(x, 706 + Math.sin(x / TILE * TAU * 8) * 4); g.lineTo(TILE + 10, 730); g.fill(); })
    ]
  },
  { // 花火の夜
    edge: '#0c1234', mote: 'spark', fireworks: true,
    sky: sky([[0, '#0f1540'], [.42, '#2a2f72'], [.72, '#6a4b91'], [.9, '#c4707f'], [1, '#e59a76']], (g) => { stars(g, 130, 21, 380); }),
    layers: [
      layer(330, .05, (g) => land(g, ridge(7, [[2, 44], [5, 24], [11, 6]]), 456, lin(g, 0, 380, 0, 640, [[0, '#2c2f74'], [1, '#5f4488']]), { rim: 'rgba(190,190,255,.22)' })),
      layer(410, .11, (g) => land(g, ridge(17, [[3, 30], [8, 10]]), 530, lin(g, 0, 470, 0, 700, [[0, '#1f2560'], [1, '#43366f']]), { rim: 'rgba(170,175,255,.18)' })),
      layer(470, .22, (g) => { const r = seeded(15); g.save(); g.shadowColor = 'rgba(5,8,35,.5)'; g.shadowBlur = 12; for (let i = 0; i < 22; i += 1) { const x = i * TILE / 22 + r() * 20, s = .62 + r() * .5; wrap(g, x, 100, (q) => hut(q, 612, s, '#1b2158', '#141a49', i % 4 ? '#ffcf74' : '#ff9f66')); } g.restore(); g.fillStyle = '#141a49'; g.fillRect(0, 610, TILE, 120); g.fillStyle = lin(g, 0, 618, 0, 720, [[0, '#2a3375'], [1, '#141a49']]); g.fillRect(0, 622, TILE, 100); for (let i = 0; i < 70; i += 1) { g.globalAlpha = .2 + r() * .5; g.fillStyle = r() < .6 ? '#ffcf74' : '#ff8f8a'; const y = 628 + r() * 70; g.beginPath(); g.ellipse(r() * TILE, y, 6 + r() * 22, 1.3, 0, 0, TAU); g.fill(); } g.globalAlpha = 1; }),
      layer(500, .5, (g) => { const r = seeded(3); const posts = 8; for (let i = 0; i < posts; i += 1) { const x = (i + .5) * TILE / posts, nx = TILE / posts; wrap(g, x, nx + 60, (q) => { q.fillStyle = '#0c1234'; q.fillRect(-5, 560, 10, 170); q.beginPath(); q.roundRect(-9, 553, 18, 9, 3); q.fill(); q.strokeStyle = '#0c1234'; q.lineWidth = 2.5; q.beginPath(); q.moveTo(0, 566); q.quadraticCurveTo(nx / 2, 640, nx, 566); q.stroke(); for (let k = 1; k < 5; k += 1) { const t = k / 5, lx = nx * t, ly = 566 + 148 * t * (1 - t) + 4, c = k % 2 ? '#ff8a4c' : '#ffd06a'; disc(q, lx, ly + 11, 25, 'rgba(255,180,90,.14)'); q.fillStyle = c; q.beginPath(); q.ellipse(lx, ly + 11, 9, 11, 0, 0, TAU); q.fill(); q.fillStyle = '#0c1234'; q.fillRect(lx - 5, ly - 2, 10, 3); q.fillRect(lx - 5, ly + 20, 10, 3); q.fillStyle = 'rgba(255,255,255,.4)'; q.beginPath(); q.ellipse(lx - 3, ly + 9, 2, 6, 0, 0, TAU); q.fill(); } }); } land(g, ridge(9, [[4, 7], [9, 4]]), 694, '#0c1234', { shadow: false }); })
    ]
  },
  { // 星ふる峰
    edge: '#1a1547', mote: 'snow', meteors: true,
    sky: sky([[0, '#100d36'], [.3, '#2c2370'], [.56, '#6d4fae'], [.74, '#c58cc0'], [.88, '#f6c4b6'], [1, '#f6c4b6']], (g) => { const r = seeded(50); g.save(); g.translate(640, 190); g.rotate(-.32); for (let i = 0; i < 26; i += 1) { const px = (r() - .5) * 1500, py = (r() - .5) * 90, pr = 90 + r() * 110; disc(g, px, py, pr, rad(g, px, py, 0, pr, [[0, i % 3 ? 'rgba(185,165,255,.2)' : 'rgba(255,217,240,.18)'], [1, 'rgba(185,165,255,0)']])); } for (let i = 0; i < 420; i += 1) { g.globalAlpha = .2 + r() * .6; const q = (r() + r() + r()) / 3 - .5; disc(g, (r() - .5) * 1560, q * 300, .4 + r() * 1.1, '#fff'); } g.restore(); stars(g, 170, 8, 420); g.globalAlpha = 1; disc(g, 1010, 150, 66, 'rgba(255,246,214,.12)'); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(1010, 150, 40, -1.95, 2.35); g.arc(990, 138, 36, 1.92, -1.5, true); g.closePath(); g.fill(); }),
    layers: [
      layer(230, .045, (g) => peaks(g, 470, [[120, 190, 250], [470, 150, 220], [800, 220, 300], [1190, 170, 260], [1480, 130, 200]], '#7c68bd', '#5b4a9f', '#f4eaff', '#c9bbec')),
      layer(330, .1, (g) => { peaks(g, 580, [[300, 190, 250], [690, 150, 230], [1040, 210, 280], [1420, 170, 250]], '#53449a', '#3a2f7c', '#e6defc', '#a99bdb'); for (let i = 0; i < 6; i += 1) wrap(g, i * TILE / 6, 300, (q) => puff(q, 0, 572, 420, 62, '#d9c6ee', '#a58ccd', 60 + i)); }),
      layer(470, .22, (g) => { for (let i = 0; i < 7; i += 1) wrap(g, i * TILE / 7 + 60, 300, (q) => puff(q, 0, 640, 400, 100, '#b9a4e0', '#7862b5', 80 + i)); g.fillStyle = '#7862b5'; g.fillRect(0, 650, TILE, 80); }),
      layer(520, .48, (g) => { const f = ridge(3, [[5, 30], [9, 14]], 1); g.save(); land(g, f, 676, '#241c5c'); g.restore(); for (let i = 0; i < 8; i += 1) wrap(g, i * TILE / 8, 260, (q) => puff(q, 0, 704, 330, 64, '#5a489c', '#382b78', 100 + i)); g.fillStyle = '#382b78'; g.fillRect(0, 708, TILE, 20); })
    ]
  }
];
function peaks(g, base, list, light, dark, snowL, snowD) {
  g.save(); g.shadowColor = 'rgba(16,10,60,.35)'; g.shadowBlur = 18;
  for (const [x, h, w] of list) wrap(g, x, w * 1.3, (q) => {
    const T = base - h; q.fillStyle = dark; q.beginPath(); q.moveTo(-w, base + 60); q.lineTo(-w * .34, T + h * .42); q.lineTo(-w * .2, T + h * .34); q.lineTo(0, T); q.lineTo(w * .24, T + h * .33); q.lineTo(w * .36, T + h * .36); q.lineTo(w, base + 60); q.closePath(); q.fill();
    q.save(); q.shadowColor = 'transparent'; q.fillStyle = light; q.beginPath(); q.moveTo(0, T); q.lineTo(w * .24, T + h * .33); q.lineTo(w * .36, T + h * .36); q.lineTo(w, base + 60); q.lineTo(w * .16, base + 60); q.lineTo(w * .1, T + h * .7); q.lineTo(-w * .04, T + h * .4); q.closePath(); q.fill();
    q.fillStyle = snowD; q.beginPath(); q.moveTo(0, T); q.lineTo(-w * .2, T + h * .34); q.lineTo(-w * .13, T + h * .36); q.lineTo(-w * .09, T + h * .3); q.lineTo(-w * .04, T + h * .4); q.closePath(); q.fill();
    q.fillStyle = snowL; q.beginPath(); q.moveTo(0, T); q.lineTo(w * .24, T + h * .33); q.lineTo(w * .17, T + h * .37); q.lineTo(w * .13, T + h * .31); q.lineTo(w * .06, T + h * .46); q.lineTo(-w * .04, T + h * .4); q.closePath(); q.fill(); q.restore();
  });
  g.restore(); g.fillStyle = dark; g.fillRect(0, base + 40, TILE, H - base);
}

const DAY = { edge: '#e9dcc0', sky: sky([[0, '#bfe3f2'], [.5, '#fbf6e6'], [1, '#fdebc6']], (g) => { for (const [r, a] of [[270, .25], [190, .35], [130, .5]]) disc(g, 960, 230, r, `rgba(255,255,255,${a})`); disc(g, 960, 230, 82, '#ffe9a8'); disc(g, 960, 230, 70, '#fff3cb'); }),
  layers: [layer(50, .04, (g) => { for (const [x, y, w, h, s] of [[180, 190, 300, 70, 1], [720, 130, 240, 54, 2], [1240, 250, 380, 84, 3]]) puff(g, x, y, w, h, '#ffffff', '#f2efe2', s); }, 340), layer(440, .1, (g) => land(g, ridge(4, [[2, 40], [5, 16]]), 560, '#ece6cf', { rim: '#fff' })), layer(540, .25, (g) => land(g, ridge(8, [[3, 22], [7, 9]]), 640, '#dfd8bb', { rim: '#fffbe8' }))] };
const NIGHT = { edge: '#070918', sky: sky([[0, '#0a0c22'], [.6, '#171b3f'], [1, '#242a58']], (g) => { stars(g, 210, 14, 560); disc(g, 960, 230, 150, 'rgba(210,220,255,.05)'); disc(g, 960, 230, 104, 'rgba(210,220,255,.07)'); disc(g, 960, 230, 70, '#e9ecfa'); g.fillStyle = 'rgba(160,170,210,.35)'; for (const [x, y, r] of [[938, 214, 14], [982, 246, 19], [972, 200, 8]]) disc(g, x, y, r, 'rgba(160,170,210,.35)'); }),
  layers: [layer(50, .04, (g) => { g.globalAlpha = .5; for (const [x, y, w, h, s] of [[180, 190, 300, 70, 1], [720, 130, 240, 54, 2], [1240, 250, 380, 84, 3]]) puff(g, x, y, w, h, '#2b3163', '#1a1f45', s); g.globalAlpha = 1; }, 340), layer(440, .1, (g) => land(g, ridge(4, [[2, 40], [5, 16]]), 560, '#10132e', { rim: '#3a4175' })), layer(540, .25, (g) => land(g, ridge(8, [[3, 22], [7, 9]]), 640, '#090b1e', { rim: '#2b3160' }))] };
const ALL = { 0: SKIES[0], 1: SKIES[1], 2: SKIES[2], 3: SKIES[3], 4: SKIES[4], day: DAY, night: NIGHT };
export const edgeColor = (id) => ALL[id].edge;

const K = 1.25, baked = new Map(), queue = [];
function bakeOne(id, i) {
  let b = baked.get(id); if (!b) { b = { sky: null, layers: [] }; baked.set(id, b); }
  const def = ALL[id];
  if (i < 0) { if (!b.sky) b.sky = bake(W, H, K, def.sky); }
  else if (!b.layers[i]) { const l = def.layers[i]; b.layers[i] = bake(TILE, l.bottom - l.top, K, (g) => { g.translate(0, -l.top); l.draw(g); }); }
}
/** Bake now (needed this frame) or later (one layer per frame, so a new stage never stutters). */
export function prepare(id, now = false) {
  const n = ALL[id].layers.length;
  for (let i = -1; i < n; i += 1) if (now) bakeOne(id, i); else if (!(baked.get(id)?.[i < 0 ? 'sky' : 'layers'] && (i < 0 || baked.get(id).layers[i])) && !queue.some(([a, b]) => a === id && b === i)) queue.push([id, i]);
}
export function idle() { const job = queue.shift(); if (job) bakeOne(...job); return !!job; }
/** iPhoneのメモリを守るため、使わない空は手放す。 */
export function keepOnly(ids) { for (const id of [...baked.keys()]) if (!ids.includes(id)) { for (const s of [baked.get(id).sky, ...baked.get(id).layers]) if (s) { s.c.width = 1; s.c.height = 1; } baked.delete(id); } for (let i = queue.length - 1; i >= 0; i -= 1) if (!ids.includes(queue[i][0])) queue.splice(i, 1); }

let bursts = null;
function burstSprites() {
  if (!bursts) bursts = [['#ffd76a', '#fff4c8'], ['#ff7f8e', '#ffd3b0'], ['#7fd6ff', '#e6fbff'], ['#c79bff', '#ffe0fb']].map(([a, b], n) => bake(360, 360, 1, (g) => { const r = seeded(n + 2); g.translate(180, 180); g.lineCap = 'round'; for (const [ring, m] of [[165, 30], [112, 22], [62, 14]]) for (let i = 0; i < m; i += 1) { const t = i / m * TAU + ring, l = ring * (.92 + r() * .12); g.strokeStyle = ring > 100 ? a : b; g.globalAlpha = .85; g.lineWidth = 2.4; g.beginPath(); g.moveTo(Math.cos(t) * l * .55, Math.sin(t) * l * .55); g.quadraticCurveTo(Math.cos(t) * l * .85, Math.sin(t) * l * .85, Math.cos(t) * l, Math.sin(t) * l + 8); g.stroke(); disc(g, Math.cos(t) * l, Math.sin(t) * l + 8, 3.4, b); } g.globalAlpha = 1; disc(g, 0, 0, 26, 'rgba(255,255,255,.16)'); }));
  return bursts;
}
function fireworks(g, time, dist) {
  const s = burstSprites();
  for (let i = 0; i < 4; i += 1) {
    const cycle = 4.6, u = (time + i * 1.27) / cycle, n = Math.floor(u), t = (u - n) * cycle; const r = seeded(n * 31 + i * 7 + 5); const x = 160 + r() * 1040 - (dist * .02 % 60), y = 130 + r() * 190, size = .55 + r() * .75, pic = s[Math.floor(r() * 4)];
    if (t < .7) { g.strokeStyle = 'rgba(255,225,160,.55)'; g.lineWidth = 2.5; g.lineCap = 'round'; const q = t / .7, py = 470 + (y - 470) * (1 - (1 - q) ** 2); g.beginPath(); g.moveTo(x, py); g.lineTo(x, py + 26 * (1 - q) + 4); g.stroke(); }
    else if (t < 2.9) { const q = (t - .7) / 2.2, grow = 1 - (1 - Math.min(1, q * 2.6)) ** 3; g.globalAlpha = cl(1.15 - q * 1.15, 0, 1) * .62; const d = 360 * size * (.12 + grow * .88 + q * .05); g.drawImage(pic.c, x - d / 2, y - d / 2 + q * q * 22, d, d); g.globalAlpha = 1; }
  }
}
function meteors(g, time) { for (let i = 0; i < 2; i += 1) { const u = (time + i * 2.9) / 5.3, n = Math.floor(u), t = (u - n) * 5.3; if (t > .8) continue; const r = seeded(n * 17 + i), x = 300 + r() * 900 - t * 520, y = 40 + r() * 160 + t * 230; g.strokeStyle = lin(g, x, y, x + 120, y - 53, [[0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]); g.lineWidth = 2.6; g.lineCap = 'round'; g.globalAlpha = Math.sin(t / .8 * Math.PI); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 120, y - 53); g.stroke(); g.globalAlpha = 1; } }

const MOTES = {
  leaf: (g, i) => { g.fillStyle = i % 3 ? '#c6e07a' : '#fff6cf'; g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(0, -5, 7, 0); g.quadraticCurveTo(0, 5, -7, 0); g.fill(); },
  maple: (g, i) => { g.fillStyle = i % 2 ? '#ff7a45' : '#ffc062'; star(g, 0, 0, 7.5, 3, 5); g.fill(); },
  glint: (g) => { g.fillStyle = '#ffffff'; star(g, 0, 0, 7, 1.7, 4); g.fill(); },
  spark: (g, i) => { g.fillStyle = i % 2 ? '#ffd98a' : '#ffa98a'; disc(g, 0, 0, 2.6, g.fillStyle); },
  snow: (g) => { g.fillStyle = '#ffffff'; star(g, 0, 0, 5.5, 1.4, 4); g.fill(); }
};
export function drawBackdrop(g, id, dist, time) {
  prepare(id, true);
  const def = ALL[id], b = baked.get(id);
  g.drawImage(b.sky.c, 0, 0, W, H);
  if (def.fireworks) fireworks(g, time, dist);
  if (def.meteors) meteors(g, time);
  def.layers.forEach((l, i) => { const s = b.layers[i]; let x = -((dist * l.speed) % TILE); for (; x < W; x += TILE) g.drawImage(s.c, x, l.top, TILE, s.h); });
}
/** Light things drifting between the background and the birds. */
export function drawMotes(g, id, dist, time) {
  const draw = MOTES[ALL[id].mote]; if (!draw) return;
  for (let i = 0; i < 16; i += 1) { const v = .55 + (i % 5) * .12, x = ((i * 173 - dist * v - time * 12) % 1360 + 1360) % 1360 - 40, y = 80 + (i * 97) % 560 + Math.sin(time * .9 + i * 2) * 22; g.save(); g.translate(x, y); g.rotate(time * (.7 + i % 3 * .4) + i); g.globalAlpha = .35 + .35 * Math.sin(time * 2 + i * 1.7) ** 2; draw(g, i); g.restore(); }
}
