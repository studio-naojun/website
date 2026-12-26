// 門、敵、弾、拾いもの。門の絵の外周は当たり判定(幅92)とぴったり同じ。
import { seeded, bake, putCentered, star, INK, CREAM, PAPER, GOLD, HOT } from './art.mjs?v=20261226b';
const TAU = Math.PI * 2, GW = 92, GH = 600;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const memo = new Map();
function once(key, make) { let v = memo.get(key); if (!v) { v = make(); memo.set(key, v); } return v; }
function lin(g, x0, y0, x1, y1, stops) { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function rad(g, x, y, r0, r1, stops) { const l = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; }
function disc(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }

/* ---- 門：y=0 が通り道に面した端。下の門をそのまま、上の門は上下を返した向きで描く ---- */
const GATES = [
  (g, up) => { // 竹
    const n = 4, w = GW / n, tone = [['#5d9a3f', '#a9d468', '#4b8234'], ['#6fae48', '#bfe27a', '#578f39'], ['#639f42', '#b0da6e', '#4e8636'], ['#558f3b', '#9dc95f', '#447a30']];
    for (let i = 0; i < n; i += 1) { const [m, l, d] = tone[i]; g.fillStyle = lin(g, i * w, 0, (i + 1) * w, 0, [[0, m], [.28, l], [.55, m], [1, d]]); g.fillRect(i * w, 0, w, GH); g.fillStyle = 'rgba(30,60,30,.45)'; g.fillRect((i + 1) * w - 1.4, 0, 1.4, GH);
      for (let y = 58 + (i * 37) % 60; y < GH; y += 104) { g.fillStyle = 'rgba(40,80,36,.65)'; g.fillRect(i * w, y, w, 3); g.fillStyle = 'rgba(244,255,214,.75)'; g.fillRect(i * w, y + 3, w, 2.4); } }
    // しゅろ縄の結び
    g.fillStyle = '#5a4230'; g.fillRect(0, 14, GW, 15); g.strokeStyle = '#8a6847'; g.lineWidth = 1.5; for (let x = -8; x < GW; x += 7) { g.beginPath(); g.moveTo(x, 29); g.lineTo(x + 9, 14); g.stroke(); }
    g.fillStyle = '#eaf6c9'; g.fillRect(0, 0, GW, 5); g.fillStyle = '#cfe39a'; for (let i = 0; i < n; i += 1) g.fillRect(i * w + 5, 1.4, w - 10, 2.2);
  },
  (g, up) => { // 灯籠の柱
    g.fillStyle = '#4b2430'; g.fillRect(0, 0, GW, GH); g.fillStyle = '#6c3540'; g.fillRect(0, 0, 9, GH); g.fillRect(GW - 9, 0, 9, GH); g.fillStyle = '#8a4748'; g.fillRect(0, 0, 3, GH); 
    for (let y = 26; y < GH; y += 74) { g.fillStyle = lin(g, 0, y, 0, y + 62, [[0, '#ffb65e'], [.5, '#ffe6a4'], [1, '#ffae58']]); g.beginPath(); g.roundRect(13, y + 4, GW - 26, 58, 16); g.fill(); g.strokeStyle = 'rgba(170,70,40,.45)'; g.lineWidth = 1.5; for (let k = 1; k < 6; k += 1) { g.beginPath(); g.moveTo(14, y + 4 + k * 9.7); g.lineTo(GW - 14, y + 4 + k * 9.7); g.stroke(); } g.fillStyle = '#3a1b28'; g.fillRect(28, y + 1, GW - 56, 6); g.fillRect(28, y + 60, GW - 56, 6); g.fillStyle = 'rgba(200,70,40,.85)'; g.beginPath(); g.arc(46, y + 33, 10, 0, TAU); g.fill(); g.fillStyle = '#ffe6a4'; g.beginPath(); g.arc(46 + 3.4, y + 31, 7.6, 0, TAU); g.fill(); }
    g.fillStyle = '#d9503a'; g.fillRect(0, 0, GW, 16); g.fillStyle = '#ffd9a0'; g.fillRect(0, 0, GW, 4.5); g.fillStyle = '#9d3230'; g.fillRect(0, 13, GW, 4);
  },
  (g, up) => { // 柱状の岩
    const xs = [0, 21, 44, 68, GW], tone = ['#6f8ea6', '#8fb0c2', '#7b9cb2', '#5b7a94'];
    for (let i = 0; i < 4; i += 1) { const x = xs[i], w = xs[i + 1] - x; g.fillStyle = tone[i]; g.fillRect(x, 0, w, GH); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x + 1.5, 0, 3, GH); g.fillStyle = 'rgba(25,50,80,.42)'; g.fillRect(x + w - 2.4, 0, 2.4, GH); const r = seeded(i + 4); for (let y = 60 + r() * 40; y < GH; y += 70 + r() * 50) { g.fillStyle = 'rgba(25,50,80,.4)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + 5); g.lineTo(x + w, y + 7.5); g.lineTo(x, y + 2.4); g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y + 5, w - 2, 1.6); } }
    // 苔と白い縁
    g.fillStyle = '#4fa07a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(GW, 0); g.lineTo(GW, 24); const r = seeded(6); for (let x = GW; x >= 0; x -= 11.5) g.quadraticCurveTo(x - 3, 34 + r() * 16, x - 11.5, 16 + r() * 9); g.closePath(); g.fill(); g.fillStyle = '#86cf98'; g.fillRect(0, 4, GW, 6); g.fillStyle = '#f2fff4'; g.fillRect(0, 0, GW, 4.5);
  },
  (g, up) => { // 祭りの幕
    const n = 4, w = GW / n; for (let i = 0; i < n; i += 1) { const red = i % 2 === 0; g.fillStyle = lin(g, i * w, 0, (i + 1) * w, 0, red ? [[0, '#c2323a'], [.4, '#ee5a4e'], [1, '#b02a38']] : [[0, '#e9dccb'], [.4, '#fffaf0'], [1, '#d9cabd']]); g.fillRect(i * w, 0, w, GH); }
    for (let y = 90; y < GH; y += 150) { g.fillStyle = '#26295c'; g.fillRect(0, y, GW, 20); g.fillStyle = '#ffd36b'; g.fillRect(0, y, GW, 2.5); g.fillRect(0, y + 17.5, GW, 2.5); for (let x = 11.5; x < GW; x += 23) { star(g, x, y + 10, 5.4, 2.3, 5); g.fill(); } }
    g.fillStyle = '#26295c'; g.fillRect(0, 0, GW, 24); g.fillStyle = '#ffd36b'; g.fillRect(0, 0, GW, 5); g.fillRect(0, 21, GW, 3); for (let x = 11.5; x < GW; x += 23) { star(g, x, 13, 5.2, 2.2, 5); g.fill(); }
    g.fillStyle = 'rgba(12,16,60,.22)'; g.fillRect(GW - 7, 0, 7, GH);
  },
  (g, up) => { // 氷の岩
    g.fillStyle = '#3c3a86'; g.fillRect(0, 0, GW, GH); const r = seeded(12);
    for (let y = -20; y < GH; y += 92) { const a = 30 + r() * 24, b = y + 30 + r() * 30; for (const [pts, c] of [[[[0, y], [a, b], [0, y + 92]], '#5a5ab4'], [[[0, y], [GW, y], [a, b]], '#8a8fdc'], [[[GW, y], [GW, y + 92], [a, b]], '#33307a'], [[[0, y + 92], [a, b], [GW, y + 92]], '#4a499f']]) { g.fillStyle = c; g.beginPath(); pts.forEach(([x, q], i) => g[i ? 'lineTo' : 'moveTo'](x, q)); g.closePath(); g.fill(); } g.strokeStyle = 'rgba(220,228,255,.5)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, y); g.lineTo(a, b); g.lineTo(GW, y); g.stroke(); }
    g.fillStyle = '#cfd6f8'; g.beginPath(); g.moveTo(0, 0); g.lineTo(GW, 0); g.lineTo(GW, 20); for (let x = GW; x > 0; x -= 15.4) { g.lineTo(x - 7.7, 26 + r() * 22); g.lineTo(x - 15.4, 15 + r() * 6); } g.closePath(); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(0, 0, GW, 8);
  }
];
export function gateSprite(theme) {
  return once('gate' + theme, () => bake(GW, GH, 2, (g) => { GATES[theme](g); // 左右の紙の縁も幅92の内側に収める
    g.fillStyle = 'rgba(255,250,236,.78)'; g.fillRect(0, 0, 2.6, GH); g.fillStyle = 'rgba(22,24,56,.55)'; g.fillRect(GW - 2, 0, 2, GH); }));
}
/** 門。上の端、すきまのあいだの仕切り、下の端を、判定とぴったり同じ形で描く。 */
export function drawGate(g, x, w, holes, theme) {
  const s = gateSprite(theme), k = 2, list = holes.slice().sort((a, b) => a.top - b.top);
  const down = (top, bottom) => { const h = Math.min(GH, bottom - top); if (h > 0) g.drawImage(s.c, 0, 0, GW * k, h * k, x, top, w, h); };
  const up = (top, bottom) => { const h = Math.min(GH, bottom - top); if (h <= 0) return; g.save(); g.translate(x, bottom); g.scale(1, -1); g.drawImage(s.c, 0, 0, GW * k, h * k, 0, 0, w, h); g.restore(); };
  g.fillStyle = 'rgba(18,20,54,.13)'; let from = 0; for (const h of [...list, { top: 720, bottom: 720 }]) { g.fillRect(x + w, from, 5, h.top - from); from = h.bottom; }
  up(0, list[0].top); for (let i = 1; i < list.length; i += 1) { const a = list[i - 1].bottom, b = list[i].top, m = (a + b) / 2; down(a, m); up(m, b); } down(list.at(-1).bottom, 720);
}

/* ---- 敵 ---- */
function cloudPath(g, s, blobs) { g.beginPath(); for (const [x, y, r] of blobs) { g.moveTo(x * s + r * s, y * s); g.arc(x * s, y * s, r * s, 0, TAU); } }
const IMP = [[-15, 3, 11], [-6, -8, 12], [7, -9, 11], [16, 2, 11], [6, 7, 12], [-6, 8, 11]];
function impSprite(flash, warn) {
  return once(`imp:${flash}:${warn}`, () => bake(96, 96, 3, (g) => {
    g.translate(48, 46); g.shadowColor = 'rgba(16,16,48,.55)'; g.shadowBlur = 9; cloudPath(g, 1.14, IMP); g.fillStyle = CREAM; g.fill(); g.shadowColor = 'transparent';
    cloudPath(g, 1, IMP); g.fillStyle = flash ? '#fff' : lin(g, 0, -20, 0, 20, warn ? [[0, '#8c5a9e'], [1, '#4a2f6b']] : [[0, '#7682a8'], [1, '#454d78']]); g.fill();
    if (!flash) { g.save(); cloudPath(g, 1, IMP); g.clip(); g.fillStyle = 'rgba(255,255,255,.2)'; for (const [x, y, r] of [[-8, -13, 9], [6, -14, 8], [-17, -2, 7]]) disc(g, x, y, r, 'rgba(255,255,255,.17)'); g.restore(); }
    // いたずら顔：つり目と片側だけ上がった口
    g.fillStyle = '#fff6cf'; for (const [x, a] of [[-10, .42], [4, -.42]]) { g.save(); g.translate(x, -2); g.rotate(a); g.beginPath(); g.moveTo(-5.4, -1.6); g.lineTo(5.4, -1.6); g.quadraticCurveTo(4.4, 5, 0, 5); g.quadraticCurveTo(-4.4, 5, -5.4, -1.6); g.fill(); g.restore(); }
    g.strokeStyle = '#1f2145'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-16, -7); g.lineTo(-5.6, -2.6); g.moveTo(10, -7); g.lineTo(-.4, -2.6); g.stroke();
    g.lineWidth = 2; if (warn) { g.fillStyle = '#1f2145'; g.beginPath(); g.ellipse(-3, 10, 4.4, 5, 0, 0, TAU); g.fill(); disc(g, -3, 11.4, 2.4, HOT); } else { g.beginPath(); g.moveTo(-9, 8.6); g.quadraticCurveTo(-2, 13.6, 5, 6.6); g.stroke(); }
  }));
}
export function drawCaster(g, e, hero, time) {
  const warn = e.warn;
  g.save(); g.translate(e.x, e.y); const p = 1 + Math.sin(e.phase * 3) * .04;
  // 雨つぶ
  g.strokeStyle = 'rgba(235,243,255,.85)'; g.lineWidth = 2.4; g.lineCap = 'round'; for (let i = 0; i < 4; i += 1) { const t = (time * 1.9 + i * .27) % 1; g.globalAlpha = 1 - t; g.beginPath(); g.moveTo(-13 + i * 9 + t * 5, 21 + t * 17); g.lineTo(-11.6 + i * 9 + t * 5, 26 + t * 17); g.stroke(); } g.globalAlpha = 1;
  g.scale(p * (1 + warn * .07), p * (1 - warn * .05)); putCentered(g, impSprite(e.flash > 0 && e.flash <= .18 ? 1 : 0, warn > .35 ? 1 : 0), 0, 2);
  if (warn > .02) { g.strokeStyle = HOT; g.globalAlpha = .3 + warn * .7; g.lineWidth = 2.6; g.beginPath(); g.arc(-24, 2, 6 + (1 - warn) * 15, 0, TAU); g.stroke(); disc(g, -24, 2, 2 + warn * 5, '#fff'); g.globalAlpha = 1; }
  if (hero) { const dy = cl((hero.y - e.y) / 160, -1, 1); g.fillStyle = '#1f2145'; for (const x of [-10.8, 2.4]) disc(g, x, 2 + dy * 1.1, 1.9, '#1f2145'); }
  g.restore();
}
export function crowSprite(up, flash) {
  return once(`crow:${up}:${flash}`, () => bake(132, 112, 2.6, (g) => {
    const shape = (h) => {
      h.beginPath(); h.moveTo(-38, 2); h.quadraticCurveTo(-28, -6, -22, -10); h.bezierCurveTo(-14, -21, 6, -21, 16, -11); h.quadraticCurveTo(30, -8, 47, -15); h.quadraticCurveTo(40, -6, 34, -3); h.quadraticCurveTo(42, -1, 50, 4); h.quadraticCurveTo(38, 5, 30, 6); h.quadraticCurveTo(34, 11, 36, 18); h.quadraticCurveTo(24, 13, 14, 14); h.bezierCurveTo(4, 20, -12, 19, -20, 10); h.quadraticCurveTo(-28, 8, -38, 2); h.closePath();
      const w = [-34, -14, 22][up]; h.moveTo(-8, -6); h.quadraticCurveTo(4, w * .7 - 8, 22, w - 6); h.quadraticCurveTo(19, w * .75, 28, w * .72 + 2); h.quadraticCurveTo(20, w * .4, 26, w * .36 + 4); h.quadraticCurveTo(16, 4, 6, 6); h.closePath();
    };
    g.translate(62, 56); g.lineJoin = 'round'; g.shadowColor = 'rgba(16,16,48,.55)'; g.shadowBlur = 9; shape(g); g.strokeStyle = CREAM; g.lineWidth = 6; g.stroke(); g.shadowColor = 'transparent';
    shape(g); g.fillStyle = flash ? '#fff' : lin(g, 0, -34, 0, 24, [[0, '#4b3a78'], [1, '#231c48']]); g.fill();
    if (!flash) { g.strokeStyle = 'rgba(190,170,255,.55)'; g.lineWidth = 1.8; g.lineCap = 'round'; const w = [-34, -14, 22][up]; g.beginPath(); g.moveTo(-3, -5); g.quadraticCurveTo(6, w * .6 - 4, 17, w * .8 - 4); g.moveTo(3, 0); g.quadraticCurveTo(10, w * .4, 19, w * .5 + 1); g.moveTo(-14, -13); g.quadraticCurveTo(0, -18, 12, -10); g.stroke(); }
    // くちばしと目
    g.fillStyle = '#ffb43c'; g.beginPath(); g.moveTo(-21, -8); g.quadraticCurveTo(-32, -6, -42, 4); g.quadraticCurveTo(-30, 5, -20, 6); g.closePath(); g.fill(); g.strokeStyle = '#a85a1c'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-40, 3); g.lineTo(-21, -.5); g.stroke();
    g.fillStyle = '#ffe25a'; g.beginPath(); g.moveTo(-18, -10); g.lineTo(-6, -7); g.quadraticCurveTo(-8, 1, -13, 0); g.quadraticCurveTo(-18, -2, -18, -10); g.fill(); disc(g, -13, -4.6, 2.3, '#c01f2f');
  }));
}
export function drawCharger(g, e, time) {
  const rush = e.state === 'go' ? 1 : 0;
  g.save(); g.translate(e.x, e.y); g.rotate(-.06 + Math.sin(e.phase * 6) * .06);
  if (rush > .4) { g.strokeStyle = CREAM; g.lineCap = 'round'; for (let i = 0; i < 4; i += 1) { const y = -18 + i * 12, l = 34 + (i * 37 + time * 300) % 40; g.globalAlpha = (rush - .3) * .8; g.lineWidth = 3 - i * .4; g.beginPath(); g.moveTo(40, y); g.quadraticCurveTo(40 + l * .5, y + 5, 40 + l, y - 3); g.stroke(); } g.globalAlpha = 1; }
  const f = Math.sin(time * (12 + rush * 8) + e.phase); putCentered(g, crowSprite(f > .35 ? 0 : f > -.35 ? 1 : 2, e.flash > 0 ? 1 : 0), 4, 0);
  g.restore();
}
export function drawFoeLife(g, e) { // 傷ついた敵だけ、残りを短い線で
  if (e.hp >= e.maxHp) return; const w = 44, x = e.x - w / 2, y = e.y - e.r - 20;
  g.fillStyle = INK; g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, 9, 4.5); g.fill(); g.fillStyle = '#ffd45e'; g.beginPath(); g.roundRect(x, y, Math.max(4, w * cl(e.hp / e.maxHp, 0, 1)), 5, 2.5); g.fill();
}

/* ---- 雷雲の主 ---- */
const LORD = [[-46, 14, 26], [-52, -10, 20], [-30, -36, 26], [0, -48, 28], [32, -36, 26], [53, -8, 21], [46, 16, 26], [20, 36, 28], [-18, 38, 28], [0, 0, 46]];
export function lordSprite(state, flash) { // state 0:元気 1:ほころび 2:怒り
  return once(`lord:${state}:${flash}`, () => bake(224, 216, 2.4, (g) => {
    g.translate(112, 112); g.shadowColor = 'rgba(10,8,40,.6)'; g.shadowBlur = 24; cloudPath(g, 1.055, LORD); g.fillStyle = state === 2 ? '#ffd0c4' : CREAM; g.fill(); g.shadowColor = 'transparent';
    cloudPath(g, 1, LORD); const tones = [['#6f7fb6', '#2f3768'], ['#675f9f', '#2c2658'], ['#a6476a', '#3f1a45']][state]; g.fillStyle = flash ? '#ffffff' : lin(g, 0, -74, 0, 64, [[0, tones[0]], [1, tones[1]]]); g.fill();
    if (!flash) { g.save(); cloudPath(g, 1, LORD); g.clip(); for (const [x, y, r, a] of [[-32, -44, 20, .16], [0, -58, 22, .2], [33, -44, 19, .14], [-56, -14, 14, .13], [-20, -20, 30, .06], [30, -8, 34, .05]]) disc(g, x, y, r, `rgba(255,255,255,${a})`); g.fillStyle = 'rgba(12,8,44,.24)'; for (const [x, y, r] of [[-20, 58, 26], [22, 58, 26], [-54, 32, 18], [54, 32, 18]]) disc(g, x, y, r, 'rgba(12,8,44,.24)');
      if (state >= 1) { // 雲のほころびから光がもれる
        for (const pts of state === 1 ? [[[-44, -34], [-30, -24], [-37, -12], [-22, -2]], [[44, 14], [34, 26], [41, 36]]] : [[[-46, -36], [-30, -26], [-38, -12], [-24, -2]], [[44, 12], [34, 24], [42, 36], [30, 48]], [[10, -66], [4, -52], [15, -44]], [[-52, 18], [-40, 28], [-46, 40]]]) { for (const [w, c] of [[9, 'rgba(255,214,102,.35)'], [4.4, '#ffd666'], [1.8, '#fffbe2']]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); } } }
      g.restore(); }
    // 稲妻の角
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.beginPath(); g.moveTo(16, -62); g.lineTo(28, -82); g.lineTo(31, -74); g.lineTo(state === 2 && s > 0 ? 36 : 46, state === 2 && s > 0 ? -86 : -100); g.lineTo(42, -74); g.lineTo(38, -78); g.lineTo(32, -54); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = CREAM; g.lineWidth = 5; g.stroke(); g.fillStyle = lin(g, 0, -100, 0, -54, [[0, '#fff0a6'], [1, '#f5a623']]); g.fill(); g.restore(); }
    // まゆ雲とほおひげ雲
    g.fillStyle = state === 2 ? '#ffe3d8' : '#e9edfb'; for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.translate(25, -21); g.rotate(-.34); g.beginPath(); for (const [x, y, r] of [[-13, 2, 6], [-4, -1, 7.4], [6, -2, 7], [15, 0, 5.4]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); g.restore(); g.save(); g.scale(s, 1); g.beginPath(); for (const [x, y, r] of [[40, 28, 9], [50, 21, 8], [57, 11, 6], [32, 36, 7]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.globalAlpha = .9; g.fill(); g.restore(); }
    // 目の器
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.fillStyle = '#17132f'; g.beginPath(); g.moveTo(9, -4); g.quadraticCurveTo(24, -20, 43, -12); g.quadraticCurveTo(42, 7, 25, 7); g.quadraticCurveTo(13, 6, 9, -4); g.fill(); g.fillStyle = state === 2 ? '#ff6a4d' : '#ffe066'; g.beginPath(); g.moveTo(12.5, -3.6); g.quadraticCurveTo(25, -15.6, 39.5, -9.6); g.quadraticCurveTo(38, 4, 25, 4); g.quadraticCurveTo(15.5, 3.4, 12.5, -3.6); g.fill(); g.restore(); }
    // 口
    g.fillStyle = '#17132f'; g.beginPath(); if (state === 2) { g.moveTo(-26, 19); g.quadraticCurveTo(0, 12, 26, 19); g.quadraticCurveTo(24, 46, 0, 46); g.quadraticCurveTo(-24, 46, -26, 19); } else { g.moveTo(-28, 17); g.quadraticCurveTo(0, 30, 28, 17); g.quadraticCurveTo(20, 42, 0, 42); g.quadraticCurveTo(-20, 42, -28, 17); } g.fill();
    g.fillStyle = '#fff8e6'; for (const s of [-1, 1]) { g.beginPath(); const y = state === 2 ? 17 : 21; g.moveTo(s * 20, y); g.lineTo(s * 14, y + 12); g.lineTo(s * 8, y + 2); g.closePath(); g.fill(); g.beginPath(); g.moveTo(s * 5, y + 3); g.lineTo(s * 1, y + 10); g.lineTo(s * -1, y + 3.4); g.closePath(); g.fill(); }
    if (state === 2) { g.fillStyle = '#ff5a55'; g.beginPath(); g.ellipse(0, 41, 12, 5, 0, 0, TAU); g.fill(); }
  }));
}
export function drumSprite(broken, hot) {
  return once(`drum:${broken}:${hot}`, () => bake(52, 52, 2.4, (g) => { g.translate(26, 26); g.shadowColor = 'rgba(10,8,40,.5)'; g.shadowBlur = 8; disc(g, 0, 0, 20, broken ? '#59506e' : CREAM); g.shadowColor = 'transparent'; disc(g, 0, 0, 17.6, broken ? '#3a3350' : '#c23a34'); disc(g, 0, 0, 13, broken ? '#6b637e' : hot ? '#fff3b0' : '#fff4dc');
    g.fillStyle = broken ? '#3a3350' : hot ? '#e2502f' : '#3b3f78'; for (let i = 0; i < 3; i += 1) { g.save(); g.rotate(i * TAU / 3); g.beginPath(); g.arc(0, -5.4, 3.9, 0, TAU); g.fill(); g.beginPath(); g.moveTo(3.9, -5.6); g.quadraticCurveTo(5.8, 2, -.4, 6.2); g.quadraticCurveTo(2.2, 0, -1.4, -2.6); g.closePath(); g.fill(); g.restore(); }
    if (broken) { g.strokeStyle = '#17132f'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-16, -8); g.lineTo(-4, -2); g.lineTo(-7, 6); g.lineTo(6, 15); g.moveTo(-4, -2); g.lineTo(8, -14); g.stroke(); }
    else for (let i = 0; i < 10; i += 1) disc(g, Math.cos(i / 10 * TAU) * 15.3, Math.sin(i / 10 * TAU) * 15.3, 1.2, '#ffd98a'); }));
}
export function drawThunder(g, boss, hero, time) {
  const hp = cl(boss.hp / boss.maxHp, 0, 1), rage = 1 - hp, state = hp < .34 ? 2 : hp < .68 ? 1 : 0, warn = boss.warn;
  g.save(); g.translate(boss.x, boss.y);
  g.fillStyle = rad(g, 0, 0, 40, 165, [[0, state === 2 ? 'rgba(255,90,90,.42)' : 'rgba(255,226,130,.32)'], [1, 'rgba(255,200,120,0)']]); g.beginPath(); g.arc(0, 0, 165, 0, TAU); g.fill();
  // 背の太鼓：残りの体力だけ鳴る
  const lit = Math.ceil(hp * 8); g.save(); g.rotate(Math.sin(boss.t * .5) * .1); g.strokeStyle = '#d8a13a'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 104, 0, TAU); g.stroke();
  for (let i = 0; i < 8; i += 1) { const a = -Math.PI / 2 + (i + .5) * TAU / 8; const on = i < lit; g.save(); g.translate(Math.cos(a) * 104, Math.sin(a) * 104); const s = on ? 1 + warn * .14 * (i % 2 ? 1 : .5) : .92; if (!on) g.rotate(.3 + i); putCentered(g, drumSprite(on ? 0 : 1, on && warn > .4 ? 1 : 0), 0, 0, s); g.restore(); } g.restore();
  // 稲妻
  if (warn > .25 || state === 2) { const n = state === 2 ? 4 : 2, r = seeded(Math.floor(time * 14)); g.lineCap = 'round'; g.lineJoin = 'round'; for (let i = 0; i < n; i += 1) { const a = r() * TAU; let x = Math.cos(a) * 60, y = Math.sin(a) * 60; const pts = [[x, y]]; for (let k = 1; k < 4; k += 1) pts.push([Math.cos(a + (r() - .5) * .5) * (60 + k * 17), Math.sin(a + (r() - .5) * .5) * (60 + k * 17)]); for (const [w, c] of [[6, 'rgba(255,214,90,.5)'], [2.4, '#fffbe0']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], q) => g[q ? 'lineTo' : 'moveTo'](px, py)); g.stroke(); } } }
  const p = 1 + Math.sin(boss.t * (3 + rage * 3)) * (.03 + rage * .02); g.rotate(Math.sin(boss.t * .8) * (.03 + rage * .03)); g.scale(p * (1 + warn * .03), p * (1 - warn * .03));
  putCentered(g, lordSprite(state, 0), 0, -4); if (boss.flash > .06) { g.globalAlpha = .38; putCentered(g, lordSprite(state, 1), 0, -4); g.globalAlpha = 1; }
  const gx = hero ? cl((hero.x - boss.x) / 520, -1, 1) : -.5, gy = hero ? cl((hero.y - boss.y) / 220, -1, 1) : 0; for (const x of [-25, 25]) disc(g, x + gx * 6, -9 + gy * 3.4, 4.6, '#2a0f2f');
  g.restore();
}

/* ---- 弾：敵のものは「赤い芯・白い輪・濃い外縁」で統一。ほかの何にも使わない ---- */
function shotSprite(kind) {
  return once('shot:' + kind, () => bake(kind === 'boss' ? 84 : 92, 84, 3, (g) => {
    if (kind === 'boss') { g.translate(42, 42); g.fillStyle = rad(g, 0, 0, 8, 34, [[0, 'rgba(255,40,80,.75)'], [1, 'rgba(255,40,80,0)']]); g.fillRect(-42, -42, 84, 84); g.lineJoin = 'round'; star(g, 0, 0, 17.5, 8.6, 8); g.strokeStyle = '#240a2c'; g.lineWidth = 8.5; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 4.6; g.stroke(); g.fillStyle = HOT; g.fill(); disc(g, 0, 0, 5.4, '#fff3a8'); return; }
    g.translate(56, 42); g.fillStyle = lin(g, -52, 0, 0, 0, [[0, 'rgba(255,40,80,0)'], [1, 'rgba(255,40,80,.7)']]); g.beginPath(); g.moveTo(-52, 0); g.lineTo(0, -9.5); g.lineTo(0, 9.5); g.closePath(); g.fill();
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(-17, 0); g.quadraticCurveTo(-6, -9, 2, -8.6); g.arc(2, 0, 8.6, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(-6, 9, -17, 0); g.closePath(); g.strokeStyle = '#240a2c'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); g.fillStyle = HOT; g.fill(); g.fillStyle = '#ffd0d8'; g.beginPath(); g.ellipse(4, -2.6, 3.4, 2.2, -.3, 0, TAU); g.fill();
  }));
}
export function drawProjectile(g, p, time) {
  g.save(); g.translate(p.x, p.y);
  if (p.style === 'boss') { g.rotate((p.phase || 0) + time * 3.8); putCentered(g, shotSprite('boss'), 0, 0, p.r / 11 * (1 + Math.sin(time * 12 + p.phase) * .06)); }
  else { g.rotate(Math.atan2(p.vy || 0, p.vx || -1)); const s = shotSprite('gem'), k = p.r / 8; g.drawImage(s.c, -56 * k, -42 * k, s.w * k, s.h * k); }
  g.restore();
}
function allySprite(tier) {
  return once('ally' + tier, () => tier >= 3 ? bake(200, 44, 2.4, (g) => { g.translate(150, 22); g.fillStyle = lin(g, -145, 0, 30, 0, [[0, 'rgba(255,196,64,0)'], [.5, 'rgba(255,190,64,.6)'], [1, 'rgba(255,240,170,.95)']]); g.beginPath(); g.moveTo(-145, 0); g.quadraticCurveTo(-30, -13, 20, -10); g.quadraticCurveTo(36, 0, 20, 10); g.quadraticCurveTo(-30, 13, -145, 0); g.fill(); g.fillStyle = '#fffbe4'; g.beginPath(); g.moveTo(-50, 0); g.quadraticCurveTo(0, -5, 24, -4); g.quadraticCurveTo(30, 0, 24, 4); g.quadraticCurveTo(0, 5, -50, 0); g.fill(); })
    : bake(56, 40, 3, (g) => { g.translate(34, 20); g.fillStyle = rad(g, 0, 0, 3, 18, [[0, tier === 2 ? 'rgba(255,150,50,.7)' : 'rgba(255,215,100,.6)'], [1, 'rgba(255,190,80,0)']]); g.fillRect(-34, -20, 56, 40); g.beginPath(); g.moveTo(13, 0); g.quadraticCurveTo(3, -7, -8, -4.6); g.lineTo(-22, -5.5); g.lineTo(-15, 0); g.lineTo(-22, 5.5); g.lineTo(-8, 4.6); g.quadraticCurveTo(3, 7, 13, 0); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = '#fffaf0'; g.lineWidth = 3; g.stroke(); g.fillStyle = tier === 2 ? '#ff8a2b' : '#f9bd3a'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-14, 0); g.lineTo(9, 0); g.stroke(); }));
}
export function drawAllyShot(g, shot) {
  g.save(); g.translate(shot.x, shot.y); g.rotate(Math.atan2(shot.vy, shot.vx)); const s = allySprite(shot.tier);
  if (shot.tier >= 3) g.drawImage(s.c, -150, -22, s.w, s.h); else { const k = shot.tier === 2 ? 1.05 : .82; g.drawImage(s.c, -34 * k, -20 * k, s.w * k, s.h * k); } g.restore();
}

/* ---- 拾いもの：丸いクリーム色の札＝味方。とげとげの赤＝敵 ---- */
export function drawIcon(g, type, s = 1) {
  g.save(); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  if (type === 'seed') { g.fillStyle = '#9a6a3c'; g.beginPath(); g.moveTo(0, -3); g.bezierCurveTo(9, -3, 10, 12, 0, 13); g.bezierCurveTo(-10, 12, -9, -3, 0, -3); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-3, 4, 1.8, 4, .2, 0, TAU); g.fill(); g.strokeStyle = '#4f9a3c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -3); g.lineTo(0, -8); g.stroke(); for (const [a, c] of [[-1, '#6cbf4a'], [1, '#93d95f']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(a * 4, -16, a * 12, -14); g.quadraticCurveTo(a * 10, -5, 0, -7); g.fill(); } }
  else if (type === 'nova') { g.fillStyle = GOLD; star(g, 0, 1, 14.5, 6.6, 5); g.strokeStyle = '#d98a17'; g.lineWidth = 2; g.stroke(); g.fill(); g.fillStyle = '#fff2b8'; star(g, -1, 0, 7, 3.2, 5); g.fill(); }
  else if (type === 'round') { g.fillStyle = '#8a63c7'; g.beginPath(); g.moveTo(0, -13); g.quadraticCurveTo(7, -9, 12, -9); g.quadraticCurveTo(13, 6, 0, 14); g.quadraticCurveTo(-13, 6, -12, -9); g.quadraticCurveTo(-7, -9, 0, -13); g.fill(); g.strokeStyle = '#e9dcff'; g.lineWidth = 2; for (const y of [-4, 1, 6]) { g.beginPath(); g.arc(0, y - 3, 6, .5, Math.PI - .5); g.stroke(); } }
  else if (type === 'spark') { for (const [k, c] of [[1, '#e2452c'], [.7, '#ff8f2f'], [.4, '#ffe37d']]) { g.fillStyle = c; g.beginPath(); g.moveTo(1 * k, 13 - 27 * k); g.bezierCurveTo(3 * k, 13 - 19 * k, 12 * k, 13 - 15 * k, 10 * k, 13 - 6 * k); g.bezierCurveTo(9 * k, 14, -9 * k, 14, -10 * k, 13 - 6 * k); g.bezierCurveTo(-11 * k, 13 - 13 * k, -5 * k, 13 - 14 * k, -5 * k, 13 - 20 * k); g.bezierCurveTo(-1 * k, 13 - 18 * k, 0, 13 - 22 * k, 1 * k, 13 - 27 * k); g.fill(); } }
  g.restore();
}
const RING = { seed: '#6cbf4a', nova: '#f0a820', round: '#8a63c7', spark: '#ef6a34' };
function itemSprite(type) { return once('item:' + type, () => bake(76, 76, 2.6, (g) => { g.translate(38, 38); g.fillStyle = rad(g, 0, 0, 20, 37, [[0, 'rgba(255,250,225,.85)'], [1, 'rgba(255,250,225,0)']]); g.fillRect(-38, -38, 76, 76); disc(g, 0, 0, 23, RING[type]); disc(g, 0, 0, 19.4, PAPER); drawIcon(g, type, type === 'seed' ? .98 : 1); })); }
export function drawItem(g, item) { g.save(); g.translate(item.x, item.y + Math.sin(item.phase) * 3); g.rotate(Math.sin(item.phase) * .1); putCentered(g, itemSprite(item.type)); g.restore(); }
function starSprite() { return once('dstar', () => bake(48, 48, 3, (g) => { g.translate(24, 24); g.fillStyle = rad(g, 0, 0, 3, 23, [[0, 'rgba(255,236,150,.85)'], [1, 'rgba(255,236,150,0)']]); g.fillRect(-24, -24, 48, 48); star(g, 0, 0, 14, 5, 4); g.lineJoin = 'round'; g.strokeStyle = '#c47a12'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#fffdf0'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffd24a'; g.fill(); })); }
export function drawDangerStar(g, s) { g.save(); g.translate(s.x, s.y); g.rotate(Math.sin(s.phase) * .35); putCentered(g, starSprite(), 0, 0, 1 + Math.sin(s.phase * 1.6) * .1); g.restore(); }

/* ---- 小さな演出 ---- */
export function featherSprite(type) {
  const c = { hero: '#ffffff', leaf: '#8cc152', ears: '#5b93e6', spark: '#f47c3c', round: '#9a75d8' }[type];
  return once('feather:' + type, () => bake(34, 18, 3, (g) => { g.translate(17, 9); g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-4, -8, 13, -1); g.quadraticCurveTo(-2, 8, -14, 0); g.lineJoin = 'round'; g.strokeStyle = CREAM; g.lineWidth = 3; g.stroke(); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-14, 0); g.lineTo(10, -1); g.stroke(); }));
}
export function warmFoes() { for (const f of [() => impSprite(0, 0), () => impSprite(0, 1), () => impSprite(1, 0), () => impSprite(1, 1)]) f(); for (let u = 0; u < 3; u += 1) { crowSprite(u, 0); crowSprite(u, 1); } shotSprite('gem'); shotSprite('boss'); [1, 2, 3].forEach(allySprite); ['seed', 'nova', 'round', 'spark'].forEach(itemSprite); starSprite(); ['hero', 'leaf', 'ears', 'spark', 'round'].forEach(featherSprite); }
export function warmBoss() { for (let s = 0; s < 3; s += 1) { lordSprite(s, 0); lordSprite(s, 1); } drumSprite(0, 0); drumSprite(0, 1); drumSprite(1, 0); }
