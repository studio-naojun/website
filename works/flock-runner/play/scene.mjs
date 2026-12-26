// 遊んでいる最中の画面。中身(logic.mjs)は読むだけで、書きかえない。
import { CONFIG as C, SKIES, PHASE_NAMES, CARDS, CARD_RECTS, skyOf, lapOf, stageName, getHero, flockSize, countType, multiplier, novaMax, meteorAt, phaseX, phaseMultiplier, flockMode, phaseMode, relic, holeRects, clamp, lerp, TAU } from './logic.mjs?v=20261226b';
import { bake, put, putCentered, star, drawBird, drawPhaseBird, scarfColors, INK, CREAM, GOLD, HOT } from './art.mjs?v=20261226b';
import { drawBackdrop, drawMotes, prepare, keepOnly } from './scenery.mjs?v=20261226b';
import { drawGate, drawCaster, drawCharger, drawFoeLife, drawProjectile, drawAllyShot, drawItem, drawDangerStar, drawIcon, featherSprite, warmBoss } from './foes.mjs?v=20261226b';
import { drawLord, warmLord } from './lords.mjs?v=20261226b';
import { write, figures, label, wrap, NIGHT, SHEET, SUB, RED, LIGHT, AMBER } from './type.mjs?v=20261226b';

const W = C.W, H = C.H, X = C.HERO_X, memo = new Map();
function once(key, make) { let v = memo.get(key); if (!v) { v = make(); memo.set(key, v); } return v; }
const ALARM = 'rgba(255,38,84,';
let calm = false; export function setCalm(v) { calm = v; }

/* ---- 群れの動き ---- */
const pose = { data: null, birds: new Map(), trail: [] };
function animateFlock(d, dt, time, idle) {
  const hero = getHero(d); if (pose.data !== d) { pose.data = d; pose.birds.clear(); pose.trail = Array.from({ length: 40 }, () => hero.y); }
  for (const r of d.runners) {
    let b = pose.birds.get(r.id); if (!b) { b = { y: r.y, vy: 0, flap: r.phase, up: .5, tilt: 0 }; pose.birds.set(r.id, b); }
    const lead = r === hero, vy = lead ? hero.v : (r.y - b.y) / Math.max(dt, .004); b.y = r.y; b.vy = lerp(b.vy, clamp(vy, -420, 420), 1 - Math.exp(-dt * 11)); const rising = lead ? (idle ? .6 : clamp(-hero.v / 220 + (hero.v < 60 ? .35 : 0), 0, 1)) : clamp(-b.vy / 200 + .3, idle ? .55 : .12, 1);
    b.flap += dt * lerp(5.5, 27, rising); b.up = lerp(.56 + .07 * Math.sin(time * 3 + r.phase), .5 + .5 * Math.sin(b.flap), clamp(rising * 1.5, .12, 1)); b.tilt = lerp(b.tilt, clamp(b.vy / 380, -1, 1) * .36, 1 - Math.exp(-dt * 12));
  }
  pose.trail.unshift(hero.y); pose.trail.length = 40;
}
function drawRibbon(g, hero, time) { // えりまきの端。直前に通った高さをなぞる
  const c = scarfColors(), n = 15, pts = []; for (let i = 0; i < n; i += 1) { const t = i / (n - 1); pts.push([hero.x - 15 - i * 4.8, pose.trail[Math.min(39, Math.floor(i * 1.5))] - 2 + Math.sin(time * 9 - i * .62) * 5.5 * t]); }
  g.lineCap = 'round'; g.lineJoin = 'round'; const path = (from, to) => { g.beginPath(); for (let i = from; i <= to; i += 1) g[i === from ? 'moveTo' : 'lineTo'](pts[i][0], pts[i][1]); g.stroke(); };
  g.strokeStyle = CREAM; g.lineWidth = 11; path(0, n - 1); if (c.length === 2) { g.strokeStyle = c[1]; g.lineWidth = 7.5; path(0, n - 1); g.strokeStyle = c[0]; g.lineWidth = 5; path(0, n - 1); } else { g.lineWidth = 7.5; g.lineCap = 'butt'; for (let i = 0; i < n - 1; i += 1) { g.strokeStyle = c[Math.floor(i / 2.9) % c.length]; path(i, i + 1); } }
}
const glow = (name, inner) => once('glow' + name, () => bake(80, 80, 1, (g) => { const l = g.createRadialGradient(40, 40, 2, 40, 40, 40); l.addColorStop(0, inner); l.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = l; g.fillRect(0, 0, 80, 80); }));
export function drawFlock(g, d, dt, time, idle = false) {
  animateFlock(d, dt, time, idle); const hero = getHero(d), warm = clamp((d.chain - 20) / 80, 0, 1);
  if (warm > 0 && !idle) { g.globalAlpha = .25 + warm * .5; putCentered(g, glow('chain', 'rgba(255,224,130,.95)'), hero.x, hero.y, 2.4 + warm * 2 + d.chainPulse * .3); g.globalAlpha = 1; }
  for (let i = d.runners.length - 1; i > 0; i -= 1) {
    const r = d.runners[i], b = pose.birds.get(r.id); g.save(); g.translate(r.x, r.y + Math.sin(time * 4.6 + r.phase) * 2.6); g.rotate(b.tilt * .85 + Math.sin(time * 2.2 + r.phase) * .04); drawBird(g, r.type, b.up, { alert: r.type === 'ears' && (d.shots.length > 0 || d.bands.length > 0), flash: r.flash }); g.restore();
  }
  if (d.over) return; drawRibbon(g, hero, time); if (d.invuln > 0 && !idle) g.globalAlpha = .5 + .45 * Math.sin(time * 34);
  g.save(); g.translate(hero.x, hero.y + (idle ? Math.sin(time * 3) * 3 : 0)); g.rotate(pose.birds.get(hero.id).tilt); drawBird(g, 'hero', pose.birds.get(hero.id).up); g.restore(); g.globalAlpha = 1;
}

/* ---- 予告と危険。赤＝これから来る、白い芯＝いま当たる ---- */
function stripes(g, y0, y1, a, time, x0 = 0, x1 = W) { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.fillStyle = `${ALARM}${.1 + a * .2})`; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeStyle = `${ALARM}${.14 + a * .22})`; g.lineWidth = 13; const s = 46, off = (time * 60) % s; g.beginPath(); for (let x = x0 - (y1 - y0) - s + off; x < x1 + s; x += s) { g.moveTo(x, y1); g.lineTo(x + (y1 - y0), y0); } g.stroke(); g.restore(); g.fillStyle = `${ALARM}${.5 + a * .5})`; g.fillRect(x0, y0 - 1.5, x1 - x0, 3); g.fillRect(x0, y1 - 1.5, x1 - x0, 3); }
function drawBand(g, b, time) {
  const a = clamp(b.t / b.warn, 0, 1), live = b.t >= b.warn, q = clamp((b.t - b.warn) / b.live, 0, 1.5), y0 = b.y - b.half, y1 = b.y + b.half, fade = clamp((1.5 - q) * 2.4, 0, 1);
  if (b.style === 'burst') {
    if (!live) { g.fillStyle = `${ALARM}${.1 + a * .2})`; g.beginPath(); g.arc(X, b.y, b.half, 0, TAU); g.fill(); g.strokeStyle = `${ALARM}${.55 + a * .45})`; g.lineWidth = 3.4; g.beginPath(); g.arc(X, b.y, b.half, 0, TAU); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(X, b.y, b.half * (1.9 - a * .9), -Math.PI / 2, -Math.PI / 2 + TAU * a); g.stroke(); return; }
    g.save(); g.globalAlpha = fade; const e = 1 - (1 - Math.min(1, q * 1.7)) ** 3, hue = [GOLD, '#ff7f9e', '#7fd6ff'][b.id % 3]; g.fillStyle = 'rgba(255,250,225,.9)'; g.beginPath(); g.arc(X, b.y, b.half * .5 * (1 - q * .6), 0, TAU); g.fill(); g.lineCap = 'round'; for (let i = 0; i < 20; i += 1) { const t = i / 20 * TAU + b.id, l = b.half * (i % 2 ? 1 : .76) * e; g.strokeStyle = i % 2 ? hue : '#fff6d8'; g.lineWidth = 6 - q * 3; g.beginPath(); g.moveTo(X + Math.cos(t) * l * .4, b.y + Math.sin(t) * l * .4); g.lineTo(X + Math.cos(t) * l, b.y + Math.sin(t) * l); g.stroke(); } g.restore(); return;
  }
  if (b.style === 'water') {
    const x0 = X - 86, x1 = X + 86; if (!live) { stripes(g, Math.max(0, y0), Math.min(H, y1), a, time, x0, x1); const s = b.top ? 1 : -1, ey = b.top ? y1 : y0; g.fillStyle = `${ALARM}${.6 + a * .4})`; for (let i = 0; i < 3; i += 1) { const y = ey - s * (34 + i * 30) + s * ((time * 70) % 30); g.beginPath(); g.moveTo(X - 17, y); g.lineTo(X, y + s * 15); g.lineTo(X + 17, y); g.lineTo(X, y + s * 7); g.closePath(); g.fill(); } return; }
    const e = 1 - (1 - Math.min(1, q * 3.4)) ** 2; g.save(); g.globalAlpha = fade; const from = b.top ? 0 : H, to = lerp(from, b.top ? y1 : y0, e), top = Math.min(from, to), h = Math.abs(to - from), l = g.createLinearGradient(x0, 0, x1, 0); l.addColorStop(0, '#2f78b0'); l.addColorStop(.3, '#bfeaff'); l.addColorStop(.6, '#5cb4e0'); l.addColorStop(1, '#2a6aa4'); g.fillStyle = l; g.fillRect(x0 + 8, top, x1 - x0 - 16, h); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; for (let i = 0; i < 4; i += 1) { const x = x0 + 30 + i * 36; g.setLineDash([46, 34]); g.lineDashOffset = (b.top ? -1 : 1) * time * 900 + i * 25; g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + h); g.stroke(); } g.setLineDash([]); g.fillStyle = '#f2fbff'; for (let i = 0; i < 9; i += 1) { g.beginPath(); g.arc(x0 + i * 21.5, to + Math.sin(time * 26 + i * 2) * 7, 15 + (i % 3) * 5, 0, TAU); g.fill(); } g.restore(); return;
  }
  if (!live) { stripes(g, y0, y1, a, time); return; }
  g.save(); g.globalAlpha = fade; const wob = Math.sin(time * 50) * 3;
  if (b.style === 'bolt') { for (const [w, c, o] of [[b.half * 1.7, 'rgba(255,214,90,.42)', 0], [26, '#ffd666', 0], [11, '#fffdf0', 0]]) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); for (let i = 0; i <= 16; i += 1) { const x = W - i * 80, y = b.y + (i % 2 ? -1 : 1) * b.half * .34 + Math.sin(i * 7 + b.id + Math.floor(time * 30)) * 9 + o; g[i ? 'lineTo' : 'moveTo'](x, y); } g.stroke(); } }
  else { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, 'rgba(255,110,50,.2)'); l.addColorStop(.3, '#ff8a3c'); l.addColorStop(.5, '#fff0b8'); l.addColorStop(.7, '#ff8a3c'); l.addColorStop(1, 'rgba(255,110,50,.2)'); g.fillStyle = l; g.beginPath(); g.moveTo(0, b.y); for (let i = 0; i <= 20; i += 1) g.lineTo(i * 64, y0 + 8 + Math.sin(i * 1.9 - time * 34) * 8 + wob); for (let i = 20; i >= 0; i -= 1) g.lineTo(i * 64, y1 - 8 - Math.sin(i * 2.3 - time * 30) * 8 + wob); g.closePath(); g.fill(); }
  g.restore();
}
function drawMeteor(g, m, time) {
  const a = clamp(m.t / m.warn, 0, 1); if (m.t < m.warn) { g.strokeStyle = `${ALARM}${.28 + a * .5})`; g.lineWidth = 3; g.setLineDash([16, 12]); g.lineDashOffset = -time * 90; g.beginPath(); g.moveTo(X + 820, m.y - 410); g.lineTo(X - 90, m.y + 45); g.stroke(); g.setLineDash([]); g.strokeStyle = `${ALARM}${.6 + a * .4})`; g.lineWidth = 4; g.beginPath(); g.arc(X, m.y, m.r + 34 * (1 - a) + 4, 0, TAU); g.stroke(); return; }
  const p = meteorAt(m); g.save(); g.translate(p.x, p.y); g.rotate(-.464); const l = g.createLinearGradient(0, 0, 210, 0); l.addColorStop(0, 'rgba(255,240,170,.95)'); l.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(0, -13); g.lineTo(210, 0); g.lineTo(0, 13); g.closePath(); g.fill(); g.rotate(time * 9); g.fillStyle = CREAM; star(g, 0, 0, 25, 12, 5); g.fill(); g.fillStyle = GOLD; star(g, 0, 0, 19, 8.5, 5); g.fill(); g.restore();
}
function drawWind(g, w, time) {
  const up = w.force < 0; g.save(); g.beginPath(); g.rect(w.x, 0, w.w, H); g.clip(); const l = g.createLinearGradient(w.x, 0, w.x + w.w, 0); for (const [t, a] of [[0, 0], [.12, .26], [.88, .26], [1, 0]]) l.addColorStop(t, up ? `rgba(190,240,255,${a})` : `rgba(120,140,220,${a})`); g.fillStyle = l; g.fillRect(w.x, 0, w.w, H); g.lineCap = 'round';
  for (let i = 0; i < 15; i += 1) { const x = w.x + 26 + (i * 73) % Math.max(1, w.w - 50), v = 420 + (i % 4) * 90, y = up ? H - ((time * v + i * 131) % (H + 160)) + 80 : ((time * v + i * 131) % (H + 160)) - 80, s = up ? 1 : -1, len = 60 + (i % 3) * 26; g.strokeStyle = `rgba(255,255,255,${.4 + (i % 3) * .18})`; g.lineWidth = 3 + i % 2; g.beginPath(); g.moveTo(x, y + s * len); g.lineTo(x, y); g.moveTo(x - 9, y + s * 12); g.lineTo(x, y); g.lineTo(x + 9, y + s * 12); g.stroke(); } g.restore();
}
function drawAim(g, d, time) { // からすと主の突進の線
  for (const e of d.foes) if (e.kind === 'crow' && e.state === 'lock') { const a = e.warn; g.strokeStyle = `${ALARM}${.35 + a * .6})`; g.lineWidth = 3 + a * 2; g.setLineDash([22, 12]); g.lineDashOffset = time * 160; g.beginPath(); g.moveTo(0, e.y); g.lineTo(e.x - 40, e.y); g.stroke(); g.setLineDash([]); g.fillStyle = `${ALARM}${.07 + a * .12})`; g.fillRect(0, e.y - 22, e.x - 40, 44); }
  const q = d.boss?.dash; if (q && q.state === 'aim') stripes(g, q.y - 58, q.y + 58, clamp(q.t / q.warn, 0, 1), time);
}

/* ---- 小さな演出 ---- */
function drawEffects(g, d) {
  const cloud = once('puffs', () => bake(60, 60, 1.5, (h) => { h.fillStyle = CREAM; for (const [x, y, r] of [[30, 30, 15], [20, 34, 10], [41, 33, 11], [32, 22, 10]]) { h.beginPath(); h.arc(x, y, r, 0, TAU); h.fill(); } }));
  for (const e of d.effects) {
    const q = clamp(1 - e.t / e.life, 0, 1), a = 1 - q; g.save();
    if (e.type === 'nova') { const r = q * 900; g.globalAlpha = a; g.lineWidth = 26; g.strokeStyle = 'rgba(255,232,150,.55)'; g.beginPath(); g.arc(e.x, e.y, r + 1, 0, TAU); g.stroke(); g.lineWidth = 7; g.strokeStyle = '#fffdf0'; g.beginPath(); g.arc(e.x, e.y, r + 9, 0, TAU); g.stroke(); g.fillStyle = GOLD; for (let i = 0; i < 22; i += 1) { const t = i / 22 * TAU + r * .0016; star(g, e.x + Math.cos(t) * r, e.y + Math.sin(t) * r, 15, 6.4, 5, t); g.fill(); } }
    else if (e.type === 'guard') { const f = featherSprite('round'); g.globalAlpha = a; for (let i = 0; i < 9; i += 1) { const t = i / 9 * TAU; g.save(); g.translate(e.x + Math.cos(t) * (18 + q * 62), e.y + Math.sin(t) * (18 + q * 62)); g.rotate(t + q * 3); putCentered(g, f); g.restore(); } g.strokeStyle = '#efe4ff'; g.lineWidth = 7 * a; g.beginPath(); g.arc(e.x, e.y, 40 + q * 44, 0, TAU); g.stroke(); }
    else if (e.type === 'flash') { g.globalAlpha = a * .5; g.fillStyle = '#fff8e2'; g.fillRect(0, 0, W, H); }
    else if (e.type === 'burst') { for (let i = 0; i < 7; i += 1) { const t = i / 7 * TAU + .3, r = (1 - a ** 3) * 54; g.globalAlpha = a * .95; putCentered(g, cloud, e.x + Math.cos(t) * r, e.y + Math.sin(t) * r - q * 12, .9 * (1 - q * .55)); } g.globalAlpha = a; g.fillStyle = GOLD; for (let i = 0; i < 5; i += 1) { const t = i / 5 * TAU - .5, r = 20 + q * 78; star(g, e.x + Math.cos(t) * r, e.y + Math.sin(t) * r, 8, 3.4, 5, q * 3); g.fill(); } }
    else if (e.type === 'graze') { g.globalAlpha = a; g.strokeStyle = '#fffbe0'; g.lineWidth = 3.4; g.lineCap = 'round'; for (let i = 0; i < 8; i += 1) { const t = i / 8 * TAU + .2, r0 = 8 + q * 22, r1 = 18 + q * 42; g.beginPath(); g.moveTo(e.x + Math.cos(t) * r0, e.y + Math.sin(t) * r0); g.lineTo(e.x + Math.cos(t) * r1, e.y + Math.sin(t) * r1); g.stroke(); } }
    else if (e.type === 'tick' || e.type === 'twinkle') { g.globalAlpha = a; g.fillStyle = e.type === 'tick' ? '#fff3b8' : GOLD; star(g, e.x, e.y, 10 + q * 16, 3 + q * 2, 4, q); g.fill(); }
    else if (e.type === 'bigSpark' || e.type === 'puff') { g.globalAlpha = a; g.translate(e.x + e.vx * q * e.life, e.y + e.vy * q * e.life); if (e.type === 'bigSpark') { g.fillStyle = GOLD; star(g, 0, 0, 17, 7, 5, q * 4); g.fill(); } else putCentered(g, cloud, 0, 0, .8); }
    else { const type = e.type === 'fall' ? 'hero' : e.bird, f = featherSprite(type), lead = type === 'hero', n = lead ? 14 : 6; g.globalAlpha = a; for (let i = 0; i < n; i += 1) { const t = i / n * TAU + 1, r = (1 - a ** 2) * (lead ? 130 : 52); g.save(); g.translate(e.x + Math.cos(t) * r - q * 30, e.y + Math.sin(t) * r * .7 + q * q * 46); g.rotate(t + q * 4); putCentered(g, f); g.restore(); } g.save(); g.translate(e.x - q * (lead ? 60 : 230), e.y + (lead ? q * q * 260 - Math.sin(q * 3) * 60 : -Math.sin(q * 2.4) * 90)); g.rotate(lead ? q * 5 : -q * .7); g.scale(lead ? 1 : -1, 1); drawBird(g, type, .5 + .5 * Math.sin(q * 26)); g.restore(); }
    g.restore();
  }
}
function drawStray(g, s, time) { const pulse = .5 + .5 * Math.sin(time * 9); g.save(); g.translate(s.x, s.y); g.strokeStyle = `rgba(255,248,234,${.55 + pulse * .45})`; g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, 33 + pulse * 5, 0, TAU); g.stroke(); g.rotate(Math.sin(s.phase) * .3); g.scale(-1, 1); drawBird(g, s.type, .5 + .5 * Math.sin(time * 30)); g.restore(); }
function drawGift(g, i, time) { if (i.type !== 'bird') { drawItem(g, { ...i, type: 'nova' }); return; } g.save(); g.translate(i.x, i.y + Math.sin(i.phase) * 3); g.fillStyle = 'rgba(255,250,236,.92)'; g.strokeStyle = '#6cbf4a'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.fill(); g.stroke(); drawBird(g, i.bird, .5 + .4 * Math.sin(time * 10), { scale: .84 }); g.restore(); }

/* ---- 計器。上の暗がりに置き、枠は使わない ---- */
const shade = () => once('shade', () => bake(W, 128, .5, (g) => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(16,18,46,.82)'); l.addColorStop(.52, 'rgba(16,18,46,.5)'); l.addColorStop(1, 'rgba(16,18,46,0)'); g.fillStyle = l; g.fillRect(0, 0, W, 128); }));
function drawChain(g, d, mult, per) {
  if (d.chain > 0) { const k = 1 + d.chainPulse * .1, hot = d.chain >= 50; g.save(); g.translate(640, 50); g.scale(k, k); const w = figures(g, d.chain, 0, 0, 46, { color: hot ? AMBER : LIGHT, align: 'center' }); g.restore(); write(g, 'つながり', 640 - w / 2 - 14, 46, 21, { color: 'rgba(255,248,234,.82)', align: 'right' }); write(g, `${mult.toFixed(1)}倍`, 640 + w / 2 + 14, 47, 25, { color: AMBER, face: 'd' }); g.fillStyle = 'rgba(255,248,234,.24)'; g.fillRect(560, 63, 160, 3); g.fillStyle = AMBER; g.fillRect(560, 63, 160 * (d.chain % per) / per, 3); }
  else if (d.lostChainT > 0 && d.lostChain > 4) { g.globalAlpha = clamp(d.lostChainT * 1.6, 0, 1); write(g, `つながり ${d.lostChain} でとぎれた`, 640, 48, 23, { color: '#ffb9ac', align: 'center' }); g.globalAlpha = 1; }
}
function drawHud(g, d, state, time) {
  put(g, shade(), 0, 0); figures(g, flockMode.score(state), 30, 52, 44, { color: LIGHT }); drawChain(g, d, multiplier(d), 25);
  // 群れ：いる鳥をそのまま並べる
  const n = flockSize(d), order = ['round', 'spark', 'ears', 'leaf']; let x = 1010; const nw = Math.min(25, 250 / Math.max(1, n)); for (const t of order.slice().reverse()) for (let i = 0; i < countType(d, t); i += 1) { g.save(); g.translate(x, 37); drawBird(g, t, .56, { scale: .56 }); g.restore(); x -= nw; } if (n === 0) write(g, 'ルミ ひとり', 1022, 46, 22, { color: '#ffb9ac', align: 'right' });
  // ほしかぜ：たまり具合の輪
  const max = novaMax(d); for (let i = 0; i < max; i += 1) { const cx = 1056 + i * 42, cy = 37, full = i < d.nova, now = i === d.nova; g.lineWidth = 4; g.strokeStyle = 'rgba(255,248,234,.28)'; g.beginPath(); g.arc(cx, cy, 16, 0, TAU); g.stroke(); if (now) { g.strokeStyle = AMBER; g.lineCap = 'butt'; g.beginPath(); g.arc(cx, cy, 16, -Math.PI / 2, -Math.PI / 2 + TAU * d.gauge / C.NOVA_COST); g.stroke(); } if (full) { g.save(); g.translate(cx, cy); const s = 1 + Math.sin(time * 5 + i) * .06; g.scale(s, s); drawIcon(g, 'nova', 1.12); g.restore(); } }
  if (d.nova > 0) { g.save(); g.globalAlpha = .9; g.fillStyle = 'rgba(16,18,46,.42)'; g.beginPath(); g.arc(NOVA_BUTTON.x, NOVA_BUTTON.y, NOVA_BUTTON.r, 0, TAU); g.fill(); g.strokeStyle = AMBER; g.lineWidth = 3; g.beginPath(); g.arc(NOVA_BUTTON.x, NOVA_BUTTON.y, NOVA_BUTTON.r - 4, 0, TAU); g.stroke(); g.translate(NOVA_BUTTON.x, NOVA_BUTTON.y - 8); drawIcon(g, 'nova', 2.1); g.restore(); write(g, 'ほしかぜ', NOVA_BUTTON.x, NOVA_BUTTON.y + 42, 18, { color: LIGHT, align: 'center' }); }
  // この空の道のり
  const last = d.plan.events.at(-1).at; g.fillStyle = 'rgba(255,248,234,.2)'; g.fillRect(0, 0, W, 5); g.fillStyle = d.boss ? '#ff6a5c' : SKIES[skyOf(d.stage)].glow; g.fillRect(0, 0, W * (d.boss ? clamp(1 - d.boss.t / C.BOSS_SECONDS, 0, 1) : clamp(d.clock / last, 0, 1)), 5);
  if (d.boss) { const k = clamp(d.boss.hp / d.boss.maxHp, 0, 1); label(g, SKIES[d.boss.kind].lord, 420, 104, 25, { align: 'right' }); g.fillStyle = 'rgba(16,18,46,.6)'; g.fillRect(436, 90, 424, 14); g.fillStyle = k < .35 ? '#ff6a5c' : AMBER; g.fillRect(438, 92, 420 * k, 10); }
}
export const NOVA_BUTTON = Object.freeze({ x: 1184, y: 612, r: 62 });
const TONE = { plain: [LIGHT, 28], gold: [AMBER, 30], alert: ['#ffb9ac', 30], big: [LIGHT, 50] }, spots = new WeakMap();
function drawPopups(g, d, day = false) {
  const boxes = []; for (const p of d.popups) { const [color, size] = TONE[p.tone] || TONE.plain, age = p.life - p.t, big = p.tone === 'big' || (p.x === 640 && p.y < 300); let m = spots.get(p); if (!m) { let y = clamp(p.y, 140, 690), x = clamp(p.x, 130, W - 130); for (let i = 0; i < 5 && boxes.some((b) => Math.abs(b.x - x) < 190 && Math.abs(b.y - y) < size * 1.15); i += 1) y += size * 1.2; m = { x, y }; spots.set(p, m); } boxes.push(m); const pop = calm ? 1 : age < .14 ? .82 + age / .14 * .18 : 1; label(g, p.text, m.x, m.y - (big || calm ? 0 : age * 26), size, { ...(day ? { color: p.tone === 'gold' ? '#8a5200' : INK, shade: 'rgba(255,250,236,.95)' } : { color }), align: 'center', scale: pop, alpha: clamp(p.t * 4, 0, 1) }); }
}
const NUM = ['一', '二', '三', '四', '五'];
function drawTitleCard(g, t, life, main, sub, tone = {}) { if (t <= 0) return; const a = clamp(Math.min((life - t) * 4, t * 2.2), 0, 1), slide = calm ? 0 : (1 - clamp((life - t) * 3, 0, 1)) ** 3 * 60; g.globalAlpha = a; label(g, sub, 640 - slide, 236, 27, { face: 't', align: 'center', track: 4, ...tone }); label(g, main, 640 + slide, 316, 74, { align: 'center', ...tone }); g.globalAlpha = 1; }

/* ---- とまり木：枝から下がる三枚の札 ---- */
const KIND = { bird: ['なかま', '#3f7d34'], gift: ['身につける', '#23478f'], dare: ['賭け', RED] };
function relicMark(g, id) {
  const c = CARDS[id]; if (c.bird) { drawBird(g, c.bird, .62, { scale: 2 }); return; } g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 5; const go = (list) => { g.beginPath(); list.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); };
  if (id === 'slim') { drawBird(g, 'hero', .6, { scale: 1.05 }); g.beginPath(); g.moveTo(-52, -40); g.lineTo(-52, 40); g.moveTo(52, -40); g.lineTo(52, 40); g.stroke(); for (const s of [-1, 1]) { go([[s * 74, -11], [s * 60, 0], [s * 74, 11]]); g.stroke(); } }
  else if (id === 'keen') { g.beginPath(); g.moveTo(-50, 0); g.quadraticCurveTo(0, -44, 50, 0); g.quadraticCurveTo(0, 44, -50, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill(); g.fillStyle = GOLD; star(g, 0, 0, 10, 4, 4); g.fill(); }
  else if (id === 'thread') { g.strokeStyle = RED; g.beginPath(); g.moveTo(-54, 14); g.bezierCurveTo(-20, -50, 4, 44, 14, 0); g.bezierCurveTo(20, -30, -14, -30, -6, 0); g.bezierCurveTo(4, 34, 34, 20, 54, -14); g.stroke(); }
  else if (id === 'stars') { g.fillStyle = GOLD; for (const [x, y, r] of [[-28, 14, 22], [22, 20, 16], [6, -24, 26]]) { star(g, x, y, r, r * .44, 5, x); g.fill(); } }
  else if (id === 'jar') { g.beginPath(); g.moveTo(-18, -40); g.lineTo(18, -40); g.moveTo(-14, -38); g.quadraticCurveTo(-46, -14, -34, 22); g.quadraticCurveTo(-26, 42, 0, 42); g.quadraticCurveTo(26, 42, 34, 22); g.quadraticCurveTo(46, -14, 14, -38); g.stroke(); g.translate(0, 8); drawIcon(g, 'nova', 1.5); }
  else if (id === 'call') { g.beginPath(); g.arc(4, 4, 32, -2.4, 2.1); g.stroke(); go([[-30, -34], [-20, -18], [-38, -14]]); g.stroke(); drawBird(g, 'ears', .6, { scale: .8 }); }
  else if (id === 'tail') { for (const [y, l] of [[-22, 70], [0, 100], [22, 60]]) { g.beginPath(); g.moveTo(-50, y); g.lineTo(-50 + l, y); g.lineTo(-50 + l - 14, y - 11); g.moveTo(-50 + l, y); g.lineTo(-50 + l - 14, y + 11); g.stroke(); } }
  else if (id === 'vow') { g.translate(16, 0); drawBird(g, 'hero', .7, { scale: 1.3 }); g.globalAlpha = .4; g.translate(-62, -14); g.scale(-1, 1); drawBird(g, 'spark', .7, { scale: .8 }); g.translate(-8, 38); drawBird(g, 'ears', .5, { scale: .8 }); }
  else if (id === 'edge') { g.fillStyle = '#6b5a4a'; go([[-60, 46], [-60, 6], [-2, 2], [4, 16], [-6, 28], [2, 46]]); g.closePath(); g.fill(); g.translate(18, -18); drawBird(g, 'hero', .8, { scale: 1.1 }); }
  g.restore();
}
function drawPerch(g, d, time, focus) {
  const t = d.perch.t, e = calm ? 1 : 1 - (1 - clamp(t / .45, 0, 1)) ** 3; g.fillStyle = `rgba(16,18,46,${.62 * e})`; g.fillRect(0, 0, W, H); g.save(); g.translate(0, (1 - e) * -90); g.globalAlpha = e;
  label(g, 'とまり木', 110, 96, 50); label(g, `札を ひとつ選んで、${stageName(d.stage + 1)}へ`, 330, 92, 26, { face: 't' });
  g.strokeStyle = '#5b4230'; g.lineCap = 'round'; g.lineWidth = 17; g.beginPath(); g.moveTo(-20, 142); g.bezierCurveTo(300, 122, 620, 158, 1300, 128); g.stroke(); g.strokeStyle = '#7d5e44'; g.lineWidth = 6; g.beginPath(); g.moveTo(-20, 138); g.bezierCurveTo(300, 118, 620, 154, 1300, 124); g.stroke(); g.fillStyle = '#6fae48'; for (const [x, y, a] of [[1130, 116, -.6], [1160, 142, .7], [88, 150, 2.4], [470, 126, -.9]]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(16, -12, 36, 0); g.quadraticCurveTo(16, 12, 0, 0); g.fill(); g.restore(); }
  d.perch.cards.forEach((id, i) => {
    const r = CARD_RECTS[i], c = CARDS[id], [kind, color] = KIND[c.kind], cx = r.x + r.w / 2; g.save(); g.translate(cx, 140); g.rotate(calm ? 0 : Math.sin(time * 1.4 + i * 1.7) * .008 * (1 + (1 - e) * 8)); g.translate(-cx, -140);
    g.strokeStyle = '#d9cfb8'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 138); g.lineTo(cx, r.y + 20); g.stroke(); g.fillStyle = 'rgba(8,10,34,.4)'; g.fillRect(r.x + 7, r.y + 9, r.w, r.h); g.fillStyle = SHEET; g.fillRect(r.x, r.y, r.w, r.h); g.fillStyle = color; g.fillRect(r.x, r.y + r.h - 10, r.w, 10); g.fillStyle = 'rgba(16,18,46,.75)'; g.beginPath(); g.arc(cx, r.y + 20, 6, 0, TAU); g.fill();
    if (focus === i) { g.strokeStyle = AMBER; g.lineWidth = 7; g.strokeRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10); }
    g.save(); g.translate(cx, r.y + 98); relicMark(g, id); g.restore(); write(g, c.name, cx, r.y + 208, 37, { face: 'd', align: 'center', max: r.w - 30 }); wrap(g, c.text, 23, r.w - 44).forEach((l, k) => write(g, l, cx, r.y + 251 + k * 33, 23, { color: SUB, align: 'center' })); const own = relic(d, id); write(g, own ? `${kind}　${own + 1}つめ` : kind, cx, r.y + r.h - 26, 20, { color, align: 'center' }); g.restore();
  });
  const rate = d.relics; const have = Object.keys(rate).length; if (have) { label(g, 'いまの力', 110, 668, 22, { face: 't' }); let x = 236; for (const id of Object.keys(rate)) { if (CARDS[id].bird) continue; const s = CARDS[id].name + (rate[id] > 1 ? ` ${rate[id]}` : ''); x += label(g, s, x, 668, 24, { color: CARDS[id].kind === 'dare' ? '#ffb9ac' : LIGHT }) + 30; } }
  g.restore();
}

/* ---- 空と、全体の重ね順 ---- */
const world = { shown: 0, prev: 0, mix: 1 };
export function resetWorld(stage = 1) { world.shown = skyOf(stage); world.prev = world.shown; world.mix = 1; keepOnly([world.shown]); prepare((world.shown + 1) % 5); warmLord(world.shown); }
export function drawSky(g, stage, dist, time, dt) {
  const id = skyOf(stage); if (id !== world.shown) { world.prev = world.shown; world.shown = id; world.mix = 0; }
  if (world.mix < 1) { drawBackdrop(g, world.prev, dist, time); world.mix = Math.min(1, world.mix + dt / .8); g.save(); const x = W * 1.2 * (1 - (1 - (1 - world.mix)) ** 1.6); g.beginPath(); g.moveTo(x - 160, H); g.lineTo(x, 0); g.lineTo(W + 10, 0); g.lineTo(W + 10, H); g.closePath(); g.clip(); drawBackdrop(g, id, dist, time); g.restore(); if (world.mix >= 1) { keepOnly([id]); prepare((id + 1) % 5); if (id === 4) warmBoss(); else warmLord(id); } }
  else drawBackdrop(g, id, dist, time);
}
export function drawFlockPlay(g, state, dt, time, { focus = -1, far = 0 } = {}) {
  const d = state.modeData, hero = getHero(d), moving = d.perch ? 0 : 1; g.save(); if (d.shake > 0 && !calm) g.translate(Math.sin(time * 91) * 26 * d.shake, Math.cos(time * 77) * 18 * d.shake);
  drawSky(g, d.stage, d.distance, time, dt); drawMotes(g, skyOf(d.stage), d.distance, time); for (const w of d.winds) drawWind(g, w, time);
  if (far > 0) { const x = X + far - d.distance; if (x > -60 && x < W + 60) { g.strokeStyle = 'rgba(255,248,234,.85)'; g.lineWidth = 3; g.setLineDash([3, 13]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 90); g.lineTo(x, H); g.stroke(); g.setLineDash([]); label(g, 'これまでの最遠', x + 12, 700, 22, { face: 't' }); } }
  for (const b of d.bands) if (b.t < b.warn) drawBand(g, b, time); drawAim(g, d, time);
  for (const q of d.gates) { drawGate(g, q.x, C.GATE_W, q.now || holeRects(q, d.clock), q.sky); }
  for (const s of d.stars) drawDangerStar(g, s); for (const i of d.items) drawGift(g, i, time);
  for (const e of d.foes) { if (e.kind === 'imp') drawCaster(g, e, hero, time); else drawCharger(g, e, time); drawFoeLife(g, e); }
  if (d.boss) drawLord(g, d.boss, hero, time); for (const s of d.allyShots) drawAllyShot(g, s); for (const f of d.feathers) { g.save(); g.translate(f.x, f.y); g.rotate(f.t * 14); putCentered(g, featherSprite('hero'), 0, 0, 1.3); g.restore(); }
  for (const s of d.strays) drawStray(g, s, time); drawFlock(g, d, dt * moving, time); for (const b of d.bands) if (b.t >= b.warn) drawBand(g, b, time); for (const m of d.meteors) drawMeteor(g, m, time); for (const p of d.shots) drawProjectile(g, p, time);
  drawEffects(g, d); g.restore(); if (!d.perch) { drawHud(g, d, state, time); drawTitleCard(g, d.title, 2.4, SKIES[skyOf(d.stage)].name, lapOf(d.stage) ? `${lapOf(d.stage) + 1}巡目　${NUM[skyOf(d.stage)]}つめの空` : `${NUM[skyOf(d.stage)]}つめの空`); drawPopups(g, d); } else drawPerch(g, d, time, focus);
}

/* ---- 昼と夜 ---- */
export function sun(g, x, y, r) { g.fillStyle = '#ffb62e'; star(g, x, y, r * 1.42, r * 1.02, 10); g.fill(); g.fillStyle = '#fff3bf'; g.beginPath(); g.arc(x, y, r * .82, 0, TAU); g.fill(); }
export function moon(g, x, y, r) { g.fillStyle = '#dfe6ff'; g.beginPath(); g.arc(x, y, r, -1.9, 2.4); g.arc(x - r * .42, y - r * .2, r * .92, 1.95, -1.42, true); g.closePath(); g.fill(); star(g, x - r * .55, y - r * .1, r * .3, r * .1, 4); g.fill(); }
function curtain(kind, pass) { // 幕は幅40ちょうど。昼＝白金、夜＝濃紺。通れる幕はすけて見える
  return once(`curtain:${kind}:${pass}`, () => bake(40, H, 2, (g) => {
    if (kind === 'fog') { g.fillStyle = '#8d93a3'; g.fillRect(0, 0, 40, H); for (let i = 0; i < 15; i += 1) { const y = i * 52; g.fillStyle = i % 2 ? '#b9becb' : '#a5abba'; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(16, y - 22, 26, y + 26, 40, y + 4); g.lineTo(40, y + 26); g.bezierCurveTo(26, y + 48, 14, y, 0, y + 22); g.closePath(); g.fill(); } g.fillStyle = '#5b6072'; g.fillRect(0, 0, 3, H); g.fillRect(37, 0, 3, H); return; }
    if (kind === 'mirror') { const l = g.createLinearGradient(0, 0, 40, 0); for (const [t, c] of [[0, '#c9a24a'], [.1, '#fff2c4'], [.16, '#8fc7d8'], [.5, '#f4ffff'], [.84, '#8fc7d8'], [.9, '#fff2c4'], [1, '#c9a24a']]) l.addColorStop(t, c); g.fillStyle = l; g.fillRect(0, 0, 40, H); g.fillStyle = 'rgba(255,255,255,.75)'; for (let y = -30; y < H; y += 96) { g.beginPath(); g.moveTo(8, y + 40); g.lineTo(32, y); g.lineTo(32, y + 16); g.lineTo(8, y + 56); g.closePath(); g.fill(); } return; }
    const day = kind === 'light'; g.globalAlpha = pass ? .5 : 1; for (let i = 0; i < 4; i += 1) { const l = g.createLinearGradient(i * 10, 0, i * 10 + 10, 0), c = day ? ['#ffffff', '#ffe9ad'] : ['#2a3166', '#0b0e25']; l.addColorStop(0, c[1]); l.addColorStop(.45, c[0]); l.addColorStop(1, c[1]); g.fillStyle = l; g.fillRect(i * 10, 0, 10, H); }
    g.globalAlpha = 1; const edge = day ? '#e59a1a' : '#8fa2ff'; if (pass) { g.strokeStyle = edge; g.lineWidth = 2.4; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(1.2, 0); g.lineTo(1.2, H); g.moveTo(38.8, 0); g.lineTo(38.8, H); g.stroke(); g.setLineDash([]); } else { g.fillStyle = edge; g.fillRect(0, 0, 4, H); g.fillRect(36, 0, 4, H); }
    for (const y of [180, 360, 540]) { g.fillStyle = day ? '#fffdf4' : '#0b0e25'; g.beginPath(); g.arc(20, y, 16.5, 0, TAU); g.fill(); g.strokeStyle = edge; g.lineWidth = 2; g.stroke(); if (day) sun(g, 20, y, 8.4); else moon(g, 21.5, y, 9); }
  }));
}
const flip = { data: null, light: true, flap: 0, t: 1 };
export function drawPhasePlay(g, state, dt, time) {
  const d = state.modeData; if (flip.data !== d) { flip.data = d; flip.light = d.light; flip.t = 1; } if (flip.light !== d.light) { flip.light = d.light; flip.t = 0; } flip.t = Math.min(1, flip.t + dt / .3); flip.flap += dt * 15; const PX = C.PHASE_X, dark = !d.light;
  g.save(); if (d.shake > 0 && !calm) g.translate(Math.sin(time * 91) * 28 * d.shake, Math.cos(time * 77) * 16 * d.shake); const now = d.light ? 'day' : 'night', old = d.light ? 'night' : 'day', e = 24 + (1 - (1 - flip.t) ** 2) * 1120;
  if (flip.t < 1 && !calm) { drawBackdrop(g, old, d.distance, time); g.save(); g.beginPath(); g.arc(PX, 360, e, 0, TAU); g.clip(); drawBackdrop(g, now, d.distance, time); g.restore(); } else drawBackdrop(g, now, d.distance, time);
  // 拍の印。幕は、この点線の歩みに合わせて来る
  for (let b = Math.ceil(d.beat); b < d.beat + 9; b += 1) { const x = PX + (b - d.beat) * 60 / d.bpm * d.speed; if (x > W) break; g.fillStyle = dark ? 'rgba(223,230,255,.4)' : 'rgba(35,40,74,.28)'; g.beginPath(); g.arc(x, 432, b % 4 ? 4 : 7, 0, TAU); g.fill(); }
  for (const w of d.walls) { const x = phaseX(d, w) - 20; if (x > W + 40) continue; if (w.gone) { g.globalAlpha = clamp(1 - w.gone / .4, 0, 1); put(g, curtain(w.kind === 'fog' ? 'fog' : w.light ? 'light' : 'dark', false), x, w.gone * 160); g.globalAlpha = 1; continue; } if (w.kind === 'wall') put(g, curtain(w.light ? 'light' : 'dark', w.light === d.light), x, 0); else put(g, curtain(w.kind, false), x, 0); }
  if (d.ring > 0) { g.globalAlpha = d.ring; g.strokeStyle = d.light ? '#f0a820' : '#c5d0ff'; g.lineWidth = 5; g.beginPath(); g.arc(PX, 360, (1 - d.ring) * 150 + 25, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  if (!d.over) { if (d.invuln > 0 && Math.floor(d.invuln * 12) % 2 === 0) g.globalAlpha = .4; g.save(); g.translate(PX, 360 + Math.sin(d.beat * Math.PI) * 5); g.rotate(Math.sin(time * 5 + 1) * .05); drawPhaseBird(g, d.light, .5 + .5 * Math.sin(flip.flap), 1.15); g.restore(); g.globalAlpha = 1; } else { g.save(); g.globalAlpha = clamp(1 - d.overT, 0, 1); g.translate(PX - d.overT * 90, 360 + d.overT * d.overT * 260); g.rotate(-d.overT * 3); drawPhaseBird(g, d.light, .8, 1.15); g.restore(); }
  g.restore(); put(g, shade(), 0, 0); figures(g, phaseMode.score(state), 30, 52, 44, { color: LIGHT }); drawChain(g, d, phaseMultiplier(d), 60);
  for (let i = 0; i < C.PHASE_LIVES; i += 1) { g.save(); g.translate(1064 + i * 42, 38); g.rotate(-.7); g.globalAlpha = i < d.lives ? 1 : .25; putCentered(g, featherSprite(i < d.lives ? 'spark' : 'hero'), 0, 0, 1.25); g.restore(); }
  g.fillStyle = 'rgba(255,248,234,.2)'; g.fillRect(0, 0, W, 5); g.fillStyle = d.light ? '#ffc648' : '#8fa2ff'; g.fillRect(0, 0, W * ((d.beat % (C.PHASE_LEVEL_BEATS + 4)) / (C.PHASE_LEVEL_BEATS + 4)), 5);
  const ink = d.light ? { color: INK, shade: 'rgba(255,250,236,.95)' } : {};
  drawTitleCard(g, d.title, 2.4, PHASE_NAMES[Math.min(PHASE_NAMES.length - 1, d.level)] + (d.level >= PHASE_NAMES.length ? ` ${d.level - PHASE_NAMES.length + 2}` : ''), `その${['一', '二', '三', '四', '五', '六', '七', '八'][d.level] || d.level + 1}`, ink);
  if (d.tipT > 0) label(g, d.tip === 'fog' ? '霧は、近づいてから 切りかえると はれる' : '鏡は、ぬけると ひとりでに 色が変わる', 640, 640, 32, { align: 'center', alpha: clamp(d.tipT * 3, 0, 1), ...ink }); else if (d.beat < 5) label(g, '同じ色の幕は ぬけられる。タップで 昼と夜を 切りかえ', 640, 640, 30, { align: 'center', alpha: clamp((5 - d.beat) * 1.5, 0, 1), ...ink });
  drawPopups(g, d, d.light);
}
export { NIGHT, drawBackdrop };
