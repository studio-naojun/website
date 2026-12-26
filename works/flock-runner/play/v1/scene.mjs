// 遊んでいる最中の画面。中身(logic.mjs)は読むだけで、書きかえない。
import { CONFIG, stageTheme, getHero, aliveCount, countType, hasType, missingCompanions, sparkTier, comboMultiplier, gimmickName, phaseMultiplier, LIVE_DRAFT_RECTS, flockMode, phaseMode, clamp, lerp, TAU } from './logic.mjs';
import { bake, put, putCentered, star, drawBird, drawPhaseBird, FONT, INK, CREAM, PAPER, GOLD, VERMILION } from './art.mjs';
import { drawBackdrop, drawMotes, prepare, keepOnly } from './scenery.mjs';
import { drawGate, drawCaster, drawCharger, drawFoeLife, drawBoss, drawProjectile, drawAllyShot, drawItem, drawDangerStar, drawIcon, featherSprite, warmBoss } from './foes.mjs';

const W = CONFIG.W, H = CONFIG.H;
const memo = new Map();
function once(key, make) { let v = memo.get(key); if (!v) { v = make(); memo.set(key, v); } return v; }

export function text(g, str, x, y, size, { color = INK, align = 'left', weight = 800, stroke = null, width = 0, max } = {}) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  if (stroke) { g.lineJoin = 'round'; g.strokeStyle = stroke; g.lineWidth = width || size * .22; g.strokeText(str, x, y, max); }
  g.fillStyle = color; g.fillText(str, x, y, max);
}
export function plate(g, x, y, w, h, r = 14, fill = 'rgba(255,250,240,.93)', shade = 'rgba(28,30,66,.28)') {
  g.fillStyle = shade; g.beginPath(); g.roundRect(x, y + 3, w, h, r); g.fill();
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}

/* ---- 群れの動き ---- */
const pose = { data: null, birds: [], trail: [], marks: new WeakMap(), fade: 1 };
function resetPose(data) { pose.data = data; pose.birds = data.runners.map((r) => ({ y: r.y, vy: 0, flap: r.phase, up: .5, tilt: 0 })); pose.trail = Array.from({ length: 40 }, () => getHero(data).y); pose.marks = new WeakMap(); pose.fade = 1; }
function animateFlock(data, dt, time, idle) {
  if (pose.data !== data) resetPose(data);
  const hero = getHero(data);
  data.runners.forEach((r, i) => {
    const b = pose.birds[i], vy = i === 0 ? hero.v : (r.y - b.y) / Math.max(dt, .004); b.y = r.y; b.vy = lerp(b.vy, clamp(vy, -420, 420), 1 - Math.exp(-dt * 11));
    const rising = i === 0 ? (idle ? .6 : clamp(-hero.v / 220 + (hero.v < 60 ? .35 : 0), 0, 1)) : clamp(-b.vy / 200 + .3, idle ? .55 : .12, 1);
    b.flap += dt * lerp(5.5, 27, rising); const flapUp = .5 + .5 * Math.sin(b.flap), glide = .56 + .07 * Math.sin(time * 3 + r.phase);
    b.up = lerp(glide, flapUp, clamp(rising * 1.5, .12, 1)); b.tilt = lerp(b.tilt, clamp(b.vy / 340, -1, 1) * .34, 1 - Math.exp(-dt * 12));
  });
  pose.trail.unshift(hero.y); pose.trail.length = 40;
}
function drawRibbon(g, hero, time) {
  // えりまきの端。直前に通った高さをなぞってなびく
  for (const [off, w, col, n] of [[3, 7, '#b8392a', 13], [0, 8, VERMILION, 15]]) {
    const top = [], bot = [];
    for (let i = 0; i < n; i += 1) { const t = i / (n - 1), y = pose.trail[Math.min(39, Math.floor(i * 1.5))] - 3 + off + Math.sin(time * 9 - i * .62) * 5.5 * t, x = hero.x - 15 - i * 4.6; const hw = w * (1 - t * .45) / 2; top.push([x, y - hw]); bot.unshift([x + (i === n - 1 ? 5 : 0), y + hw]); }
    g.beginPath(); [...top, ...bot].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = CREAM; g.lineWidth = 3.4; g.stroke(); g.fillStyle = col; g.fill();
  }
}
function threat(data, r) { for (const p of data.projectiles) if (!p.dead && Math.hypot(p.x - r.x, p.y - r.y) < 230) return true; return false; }
const glow = (name, inner) => once('glow' + name, () => bake(80, 80, 1, (g) => { const l = g.createRadialGradient(40, 40, 2, 40, 40, 40); l.addColorStop(0, inner); l.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = l; g.fillRect(0, 0, 80, 80); }));

export function drawFlock(g, data, dt, time, idle = false) {
  animateFlock(data, dt, time, idle);
  const hero = getHero(data), tier = sparkTier(data);
  for (let i = data.runners.length - 1; i > 0; i -= 1) {
    const r = data.runners[i], b = pose.birds[i]; if (!r.alive) continue;
    g.save(); g.translate(r.x, r.y + Math.sin(time * 4.6 + r.phase) * 2.6);
    if (r.diveTarget) { g.rotate(Math.atan2(r.diveTarget.y - r.y, r.diveTarget.x - r.x)); g.strokeStyle = 'rgba(200,225,255,.85)'; g.lineCap = 'round'; for (let k = 0; k < 3; k += 1) { g.lineWidth = 4 - k; g.beginPath(); g.moveTo(-24, -9 + k * 9); g.lineTo(-62 - k * 9, -9 + k * 9); g.stroke(); } drawBird(g, 'ears', .92, { alert: true, flash: r.flash }); g.restore(); continue; }
    g.rotate(b.tilt * .85 + Math.sin(time * 2.2 + r.phase) * .04);
    if (r.type === 'spark') { const charge = clamp(1 - (r.fire || 0) / .58, 0, 1), s = .35 + charge * (tier >= 2 ? .75 : .5); putCentered(g, glow('spark', 'rgba(255,205,90,.95)'), -27, 0, s); }
    drawBird(g, r.type, b.up, { alert: r.type === 'ears' && threat(data, r), flash: r.flash });
    g.restore();
  }
  drawBarrier(g, data, time);
  if (!hero.alive) return;
  drawRibbon(g, hero, time);
  if (data.invuln > 0 && !idle) { g.globalAlpha = .55 + .45 * Math.sin(time * 32); }
  g.save(); g.translate(hero.x, hero.y + (idle ? Math.sin(time * 3) * 3 : 0)); g.rotate(pose.birds[0].tilt); drawBird(g, 'hero', pose.birds[0].up, { flash: hero.flash }); g.restore(); g.globalAlpha = 1;
}
function drawBarrier(g, data, time) {
  const n = countType(data, 'round'); if (n <= 0 || !getHero(data).alive) return; const hero = getHero(data);
  g.save(); g.translate(hero.x + 55, hero.y);
  const arc = once('barrier', () => bake(120, 120, 2, (h) => { h.translate(60, 60); const l = h.createRadialGradient(-6, 0, 22, 0, 0, 50); l.addColorStop(0, 'rgba(236,224,255,0)'); l.addColorStop(.8, 'rgba(226,208,255,.32)'); l.addColorStop(1, 'rgba(255,250,255,.72)'); h.fillStyle = l; h.beginPath(); h.arc(0, 0, 47, -1.45, 1.45); h.quadraticCurveTo(-4, 0, 47 * Math.cos(-1.45), 47 * Math.sin(-1.45)); h.fill(); h.strokeStyle = '#ffffff'; h.lineWidth = 3; h.lineCap = 'round'; h.beginPath(); h.arc(0, 0, 47, -1.4, 1.4); h.stroke(); h.strokeStyle = 'rgba(138,99,199,.75)'; h.lineWidth = 1.6; h.beginPath(); h.arc(0, 0, 50.4, -1.3, 1.3); h.stroke(); }));
  g.globalAlpha = .82 + Math.sin(time * 5) * .14; putCentered(g, arc); g.globalAlpha = 1;
  const f = featherSprite('round'); for (let i = 0; i < n; i += 1) { const a = n === 1 ? 0 : -1.05 + i * 2.1 / (n - 1); g.save(); g.rotate(a); g.translate(48, 0); g.rotate(Math.PI / 2 + Math.sin(time * 3 + i) * .12); putCentered(g, f, 0, 0, .86); g.restore(); }
  g.restore();
}

/* ---- 小さな演出 ---- */
const LIFE = { nova: .85, shieldHit: .65, bossFlash: 1.1, muzzle: .22, spark: .4, bigSpark: 1.8, enemyBurst: .95, heroBurst: 1.5, leaf: .9, ears: 1.05, round: .9 };
function drawEffects(g, data) {
  const cloud = once('puffs', () => bake(60, 60, 1.5, (h) => { h.fillStyle = CREAM; for (const [x, y, r] of [[30, 30, 15], [20, 34, 10], [41, 33, 11], [32, 22, 10]]) { h.beginPath(); h.arc(x, y, r, 0, TAU); h.fill(); } }));
  for (const e of data.effects) {
    const a = clamp(e.t, 0, 1), life = LIFE[e.type] || 1, q = clamp(1 - e.t / life, 0, 1); g.save();
    if (e.type === 'nova') {
      const r = (1 - e.t) * 900; g.globalAlpha = a; g.lineWidth = 26; g.strokeStyle = 'rgba(255,232,150,.55)'; g.beginPath(); g.arc(e.x, e.y, Math.max(1, r), 0, TAU); g.stroke(); g.lineWidth = 7; g.strokeStyle = '#fffdf0'; g.beginPath(); g.arc(e.x, e.y, r + 9, 0, TAU); g.stroke(); g.fillStyle = GOLD; for (let i = 0; i < 22; i += 1) { const t = i / 22 * TAU + r * .0016; star(g, e.x + Math.cos(t) * (r - 14), e.y + Math.sin(t) * (r - 14), 15, 6.4, 5, t); g.fill(); }
    } else if (e.type === 'shieldHit') {
      g.globalAlpha = a; const f = featherSprite('round'); for (let i = 0; i < 9; i += 1) { const t = i / 9 * TAU; g.save(); g.translate(e.x + Math.cos(t) * (18 + q * 62), e.y + Math.sin(t) * (18 + q * 62)); g.rotate(t + q * 3); putCentered(g, f); g.restore(); } g.strokeStyle = '#efe4ff'; g.lineWidth = 8 * e.t; g.beginPath(); g.arc(e.x, e.y, 40 + q * 40, 0, TAU); g.stroke();
    } else if (e.type === 'bossFlash') { g.globalAlpha = clamp(e.t * .5, 0, .55); g.fillStyle = '#fff8e2'; g.fillRect(0, 0, W, H); }
    else if (e.type === 'enemyBurst') {
      for (let i = 0; i < 7; i += 1) { const t = i / 7 * TAU + .3, d = (1 - (1 - q) ** 3) * 54; g.globalAlpha = (1 - q) * .95; putCentered(g, cloud, e.x + Math.cos(t) * d, e.y + Math.sin(t) * d - q * 12, .9 * (1 - q * .55)); } g.globalAlpha = 1 - q; g.fillStyle = GOLD; for (let i = 0; i < 5; i += 1) { const t = i / 5 * TAU - .5, d = 20 + q * 78; star(g, e.x + Math.cos(t) * d, e.y + Math.sin(t) * d, 8 * (1 - q * .5), 3.4 * (1 - q * .5), 5, q * 3); g.fill(); }
    } else if (e.type === 'muzzle') { g.globalAlpha = clamp(e.t / .22, 0, 1); putCentered(g, glow('spark', 'rgba(255,205,90,.95)'), e.x + 10, e.y, .6); }
    else if (e.type === 'bigSpark' || (e.type === 'spark' && e.vx !== undefined)) { g.globalAlpha = a; g.translate(e.x + (e.vx || 0) * (1 - e.t), e.y + (e.vy || 0) * (1 - e.t)); if (e.type === 'bigSpark') { g.fillStyle = CREAM; star(g, 0, 0, 19, 8.6, 5, e.t * 4); g.fill(); g.fillStyle = GOLD; star(g, 0, 0, 14, 6, 5, e.t * 4); g.fill(); } else putCentered(g, cloud, 0, 0, .55 + a * .3); }
    else if (e.type === 'spark' && e.t <= .4) { g.globalAlpha = e.t / .4; g.strokeStyle = '#fffbe0'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 6; i += 1) { const t = i / 6 * TAU; g.beginPath(); g.moveTo(e.x + Math.cos(t) * (4 + q * 10), e.y + Math.sin(t) * (4 + q * 10)); g.lineTo(e.x + Math.cos(t) * (10 + q * 20), e.y + Math.sin(t) * (10 + q * 20)); g.stroke(); } }
    else { // 群れを離れる鳥：羽を散らして、風に流されていく
      const type = e.type === 'heroBurst' ? 'hero' : e.type, f = featherSprite(type), n = type === 'hero' ? 14 : 6; g.globalAlpha = a; for (let i = 0; i < n; i += 1) { const t = i / n * TAU + 1, d = (1 - (1 - q) ** 2) * (type === 'hero' ? 120 : 52); g.save(); g.translate(e.x + Math.cos(t) * d - q * 30, e.y + Math.sin(t) * d * .7 + q * q * 46); g.rotate(t + q * 4); putCentered(g, f); g.restore(); }
      g.save(); g.translate(e.x - q * (type === 'hero' ? 70 : 210), e.y - Math.sin(q * 2.4) * (type === 'hero' ? 20 : 90)); g.rotate(type === 'hero' ? q * 5 : -q * .7); g.scale(type === 'hero' ? 1 : -1, 1); drawBird(g, type, .5 + .5 * Math.sin(q * 26), { scale: 1 - q * .25 }); g.restore();
    }
    g.restore();
  }
}

/* ---- 仕掛け ---- */
function drawGimmick(g, data) {
  if (data.gimmick === 'shadow') { const hero = getHero(data), s = once('shadow', () => bake(2560, 1440, .25, (h) => { const l = h.createRadialGradient(1280, 720, 80, 1280, 720, 270); l.addColorStop(0, 'rgba(7,7,34,0)'); l.addColorStop(1, 'rgba(7,7,34,.78)'); h.fillStyle = l; h.fillRect(0, 0, 2560, 1440); })); put(g, s, hero.x - 1280, hero.y - 720); if (hero.x < 0 || hero.x > 0) { g.fillStyle = 'rgba(7,7,34,.78)'; const r = hero.x + 1280, t = hero.y - 720, b = hero.y + 720; if (r < W) g.fillRect(r, 0, W - r, H); if (t > 0) g.fillRect(0, 0, r, t); if (b < H) g.fillRect(0, b, r, H - b); } }
  if (data.gimmick === 'wind' || data.gimmick === 'speed') {
    const fast = data.gimmick === 'speed'; g.lineCap = 'round';
    for (let i = 0; i < 16; i += 1) { const y = 100 + (i * 37) % 540, x = ((i * 97 - data.elapsed * (fast ? 760 : 330)) % 1500 + 1500) % 1500, l = (fast ? 130 : 90) + (i % 3) * 26; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.28)'; g.lineWidth = 2 + i % 2; g.beginPath(); if (fast) { g.moveTo(x, y); g.lineTo(x - l, y); } else { g.moveTo(x, y); g.bezierCurveTo(x - l * .4, y - 16, x - l * .7, y + 14, x - l, y); g.bezierCurveTo(x - l - 16, y - 8, x - l - 12, y - 22, x - l + 2, y - 17); } g.stroke(); }
  }
}

/* ---- 計器。左＝記録、右＝群れ、まん中＝つながり。決まった枠から出ない ---- */
function drawHud(g, data, state, time) {
  const theme = stageTheme(data.stage), score = flockMode.score(state).toLocaleString('en-US');
  plate(g, 14, 12, 190, 44); text(g, score, 190, 43, 29, { align: 'right', max: 162 });
  const name = `${data.stage}  ${theme.name}`; g.font = `800 19px ${FONT}`; const nw = g.measureText(name).width; plate(g, 212, 12, nw + 30 + (data.easy ? 60 : 0), 44); text(g, name, 227, 41, 19);
  if (data.easy) { g.fillStyle = '#3e8f86'; g.beginPath(); g.roundRect(236 + nw, 23, 53, 23, 11.5); g.fill(); text(g, 'EASY', 262.5 + nw, 40, 14, { color: '#fff', align: 'center' }); }
  // 右：群れの数・まもり・ひのこ・ほしかぜ
  plate(g, 786, 12, 410, 44); g.fillStyle = 'rgba(43,48,80,.14)'; for (const x of [910, 990, 1090]) g.fillRect(x, 20, 1.5, 28);
  g.save(); g.translate(812, 35); if (hasType(data, 'leaf') && missingCompanions(data) > 0) { g.strokeStyle = '#6cbf4a'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(0, -1, 18, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(data.leafRecruitTimer / CONFIG.LEAF_RECRUIT_SECONDS, 0, 1)); g.stroke(); } drawBird(g, 'leaf', .55, { scale: .6 }); g.restore();
  text(g, `${aliveCount(data) - (getHero(data).alive ? 1 : 0)}`, 868, 43, 25, { align: 'right' }); text(g, '/19', 871, 42, 15, { color: '#7a7f9c' });
  const guard = countType(data, 'round'); g.save(); g.globalAlpha = guard ? 1 : .35; g.translate(932, 34); drawIcon(g, 'round', .92); g.restore(); text(g, String(guard), 966, 43, 24, { align: 'center', color: guard ? INK : '#9a9db2' });
  const tier = sparkTier(data); g.save(); g.globalAlpha = tier ? 1 : .35; g.translate(1012, 33); drawIcon(g, 'spark', .9); g.restore(); for (let i = 0; i < 3; i += 1) { g.fillStyle = i < tier ? '#ef6a34' : 'rgba(43,48,80,.18)'; g.beginPath(); g.roundRect(1030 + i * 17, 40 - i * 6, 12, 8 + i * 6, 3); g.fill(); }
  for (let i = 0; i < CONFIG.NOVA_MAX; i += 1) { g.save(); g.translate(1112 + i * 30, 34); if (i < data.nova) { g.scale(1 + Math.sin(time * 5 + i) * .05, 1 + Math.sin(time * 5 + i) * .05); drawIcon(g, 'nova', .86); } else { star(g, 0, 1, 12, 5.5, 5); g.strokeStyle = 'rgba(43,48,80,.3)'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); } g.restore(); }
  if (data.combo > 0 || data.comboFade > 0) { const x = 612, hot = data.fever; g.globalAlpha = data.combo > 0 ? 1 : data.comboFade; plate(g, x - 92, 12, 184, 44, 22, hot ? '#ffcf4d' : 'rgba(255,250,240,.93)'); text(g, `${data.combo}`, x - 42, 43, 27, { align: 'center' }); text(g, hot ? 'FEVER' : 'れんぞく', x + 4, 41, 14, { align: 'center', color: hot ? '#a3330f' : '#666b8a' }); text(g, `×${comboMultiplier(data)}`, x + 58, 42, 21, { align: 'center', color: VERMILION }); g.globalAlpha = 1; }
  if (data.boss) { const k = clamp(data.boss.hp / data.boss.maxHp, 0, 1); plate(g, 392, 66, 496, 24, 12, 'rgba(35,28,66,.9)'); text(g, '雷雲の主', 408, 83, 14, { color: '#ffe7b0' }); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(484, 73, 392, 10, 5); g.fill(); g.fillStyle = k < .34 ? '#ff5a55' : k < .68 ? '#ff9d3c' : '#ffd45e'; g.beginPath(); g.roundRect(484, 73, Math.max(6, 392 * k), 10, 5); g.fill(); }
  if (data.gimmick) { const label = data.gimmick === 'reverse' ? 'さかさ風：長押しで下へ' : gimmickName(data.gimmick); g.font = `800 16px ${FONT}`; const w = g.measureText(label).width + 28; plate(g, 1196 - w, 64, w, 28, 14, data.gimmick === 'reverse' ? '#ffd45e' : 'rgba(255,250,240,.93)'); text(g, label, 1196 - w / 2, 84, 16, { align: 'center' }); }
}
/** 文字の知らせ。中央の大きな知らせは段に並べ、その場の小さな知らせは空いた場所へずらす。 */
function drawPopups(g, data) {
  const big = data.popups.filter((p) => p.x === 640 && p.y < 240), small = data.popups.filter((p) => !(p.x === 640 && p.y < 240));
  const lines = big.map((p) => ({ key: p, text: p.text, t: p.t, color: p.color }));
  if (data.gimmickBanner > 0) lines.push({ key: data, text: data.gimmick === 'reverse' ? 'さかさ風！ 長押しで 下へ' : `${gimmickName(data.gimmick)}`, t: data.gimmickBanner, color: '#ffe9a0' });
  lines.forEach((l, i) => { const to = 148 + i * 52; let m = pose.marks.get(l.key); if (!m || (l.key === data && m.text !== l.text)) { m = { y: to, age: 0, text: l.text }; pose.marks.set(l.key, m); } m.y = lerp(m.y, to, .2); m.age += 1; const pop = m.age < 9 ? .8 + m.age * .025 : 1; g.save(); g.globalAlpha = clamp(l.t * 2, 0, 1); g.translate(640, m.y); g.scale(pop, pop); text(g, l.text, 0, 0, 40, { align: 'center', color: l.color, stroke: '#2b2450', width: 9 }); g.restore(); });
  const boxes = [];
  for (const p of small) {
    g.font = `800 25px ${FONT}`; let m = pose.marks.get(p); const w = g.measureText(p.text).width + 10;
    if (!m) { let x = clamp(p.x, w / 2 + 12, W - w / 2 - 12), y = clamp(p.y, 126, 690); const hit = () => boxes.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < 30); for (let i = 0; i < 6 && hit(); i += 1) y += 31; m = { x, y, w }; pose.marks.set(p, m); }
    const y = Math.max(112, m.y - (1 - Math.min(1, p.t)) * 26); boxes.push({ x: m.x, y, w }); g.globalAlpha = clamp(p.t * 1.8, 0, 1); text(g, p.text, m.x, y, 25, { align: 'center', color: p.color || '#fff', stroke: '#2b2450', width: 6.5 });
  }
  g.globalAlpha = 1;
}
const HELP = { spark: 'じどうで ひのこを飛ばす', round: '前からの弾を ふせぐ', leaf: '10秒ごとに なかまを呼ぶ', seed: 'はぐれた なかまが もどる', ears: '弾に とびこんで 守る', nova: 'ダブルタップで 雲をはらう', mixed: 'まもりと ひのこを 1羽ずつ', score: 'いますぐ スコアに' };
function drawDraft(g, data, dt, focus) {
  // 群れが低く飛んでいるあいだは、札をうすくして前を見せる
  const low = getHero(data).y > 520; pose.fade = lerp(pose.fade, low ? .5 : 1, 1 - Math.exp(-dt * 9)); g.save(); g.globalAlpha = pose.fade;
  plate(g, 490, 526, 300, 32, 16, 'rgba(43,48,80,.92)', 'rgba(0,0,0,0)'); text(g, `助けをえらぶ　あと ${Math.max(1, Math.ceil(data.draftTimer))}`, 640, 548, 17, { color: '#fff4d2', align: 'center' });
  data.draftPair.forEach((c, i) => {
    const r = LIVE_DRAFT_RECTS[i]; plate(g, r.x, r.y, r.w, r.h, 20, PAPER, 'rgba(20,22,56,.45)'); g.lineWidth = focus === i ? 5 : 2.5; g.strokeStyle = focus === i ? VERMILION : 'rgba(43,48,80,.22)'; g.beginPath(); g.roundRect(r.x + 7, r.y + 7, r.w - 14, r.h - 14, 14); g.stroke();
    g.save(); g.translate(r.x + 74, r.y + 60); g.fillStyle = ['#dff0ea', '#efe6fb'][i]; g.beginPath(); g.arc(0, 0, 42, 0, TAU); g.fill();
    if (c.type === 'mixed') { g.save(); g.translate(-12, 10); drawBird(g, 'round', .6, { scale: 1 }); g.restore(); g.translate(14, -12); drawBird(g, 'spark', .6, { scale: 1 }); } else if (c.type === 'nova' || c.type === 'seed') drawIcon(g, c.type, 1.9); else if (c.type === 'score') { drawIcon(g, 'nova', 1.3); } else { g.translate(2, 2); drawBird(g, c.type, .62, { scale: 1.36 }); }
    g.restore(); text(g, c.label, r.x + 132, r.y + 56, 27, { max: 280 }); text(g, HELP[c.type], r.x + 132, r.y + 85, 16, { color: '#5d6284', weight: 700, max: 284 });
  });
  g.restore();
}
function drawFever(g, data, time) {
  const v = once('fever', () => bake(W, H, .5, (h) => { for (const [x0, y0, x1, y1] of [[0, 0, 110, 0], [W, 0, W - 110, 0], [0, 0, 0, 80], [0, H, 0, H - 80]]) { const l = h.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, 'rgba(255,205,80,.75)'); l.addColorStop(1, 'rgba(255,205,80,0)'); h.fillStyle = l; h.fillRect(0, 0, W, H); } }));
  g.globalAlpha = .6 + .25 * Math.sin(time * 6); put(g, v, 0, 0); g.globalAlpha = .5; const hero = getHero(data); putCentered(g, glow('fever', 'rgba(255,226,130,.9)'), hero.x, hero.y, 5); g.globalAlpha = 1;
}

const world = { shown: 0, prev: 0, mix: 1 };
export function resetWorld(stage = 1) { world.shown = (stage - 1) % 5; world.prev = world.shown; world.mix = 1; keepOnly([world.shown]); prepare((world.shown + 1) % 5); }
export function drawSky(g, stage, dist, time, dt) {
  const id = (stage - 1) % 5; if (id !== world.shown) { world.prev = world.shown; world.shown = id; world.mix = 0; }
  if (world.mix < 1) { drawBackdrop(g, world.prev, dist, time); world.mix = Math.min(1, world.mix + dt / .8); g.save(); const x = W * 1.2 * (1 - (1 - (1 - world.mix)) ** 1.6); g.beginPath(); g.moveTo(x - 160, H); g.lineTo(x, 0); g.lineTo(W + 10, 0); g.lineTo(W + 10, H); g.closePath(); g.clip(); drawBackdrop(g, id, dist, time); g.restore(); if (world.mix >= 1) { keepOnly([id]); prepare((id + 1) % 5); if (id === 3) warmBoss(); } }
  else drawBackdrop(g, id, dist, time);
}
export function drawFlockPlay(g, state, dt, time, focus) {
  const data = state.modeData, theme = (data.stage - 1) % 5, hero = getHero(data);
  drawSky(g, data.stage, data.distance, time, dt); drawMotes(g, theme, data.distance, time);
  if (data.fever) drawFever(g, data, time);
  for (const gate of data.gates) drawGate(g, gate, skinOf(gate, theme));
  for (const s of data.dangerStars) drawDangerStar(g, s);
  for (const i of data.items) drawItem(g, i);
  for (const e of data.enemies) { if (e.kind === 'caster') drawCaster(g, e, hero, time); else drawCharger(g, e, time); drawFoeLife(g, e); }
  if (data.boss) drawBoss(g, data.boss, hero, time);
  for (const s of data.allyShots) drawAllyShot(g, s);
  drawFlock(g, data, dt, time);
  for (const p of data.projectiles) drawProjectile(g, p, time);
  drawEffects(g, data); drawGimmick(g, data); drawPopups(g, data); drawHud(g, data, state, time);
  if (Array.isArray(data.draftPair)) drawDraft(g, data, dt, focus); else pose.fade = 1;
}
// 門は生まれた面の姿のまま通りすぎる
const skins = new WeakMap(); function skinOf(gate, theme) { let s = skins.get(gate); if (s === undefined) { s = theme; skins.set(gate, s); } return s; }

/* ---- 昼と夜 ---- */
function sun(g, x, y, r) { g.fillStyle = '#ffb62e'; star(g, x, y, r * 1.42, r * 1.02, 10); g.fill(); g.fillStyle = '#fff3bf'; g.beginPath(); g.arc(x, y, r * .82, 0, TAU); g.fill(); }
function moon(g, x, y, r) { g.fillStyle = '#dfe6ff'; g.beginPath(); g.arc(x, y, r, -1.9, 2.4); g.arc(x - r * .42, y - r * .2, r * .92, 1.95, -1.42, true); g.closePath(); g.fill(); star(g, x - r * .55, y - r * .1, r * .3, r * .1, 4); g.fill(); }
function curtain(kind, pass) { // 幕は幅40ちょうど。昼＝白金、夜＝濃紺。通れる幕はすけて見える
  return once(`curtain:${kind}:${pass}`, () => bake(40, H, 2, (g) => {
    if (kind === 'gray') { g.fillStyle = '#8d93a3'; g.fillRect(0, 0, 40, H); for (let i = 0; i < 15; i += 1) { const y = i * 52; g.fillStyle = i % 2 ? '#b9becb' : '#a5abba'; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(16, y - 22, 26, y + 26, 40, y + 4); g.lineTo(40, y + 26); g.bezierCurveTo(26, y + 48, 14, y, 0, y + 22); g.closePath(); g.fill(); } g.fillStyle = '#5b6072'; g.fillRect(0, 0, 3, H); g.fillRect(37, 0, 3, H);
      g.fillStyle = '#5b6072'; g.beginPath(); g.arc(20, 360, 18, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(20, 360, 14, -Math.PI / 2, Math.PI / 2, true); g.fill(); g.fillStyle = '#14172c'; g.beginPath(); g.arc(20, 360, 14, -Math.PI / 2, Math.PI / 2); g.fill(); return; }
    const day = kind === 'light'; g.globalAlpha = pass ? .5 : 1;
    for (let i = 0; i < 4; i += 1) { const l = g.createLinearGradient(i * 10, 0, i * 10 + 10, 0); const c = day ? ['#ffffff', '#ffe9ad'] : ['#2a3166', '#0b0e25']; l.addColorStop(0, c[1]); l.addColorStop(.45, c[0]); l.addColorStop(1, c[1]); g.fillStyle = l; g.fillRect(i * 10, 0, 10, H); }
    g.globalAlpha = 1; const edge = day ? '#e59a1a' : '#8fa2ff';
    if (pass) { g.strokeStyle = edge; g.lineWidth = 2.4; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(1.2, 0); g.lineTo(1.2, H); g.moveTo(38.8, 0); g.lineTo(38.8, H); g.stroke(); g.setLineDash([]); }
    else { g.fillStyle = day ? '#e59a1a' : '#8fa2ff'; g.fillRect(0, 0, 4, H); g.fillRect(36, 0, 4, H); }
    for (const y of [120, 360, 600]) { g.fillStyle = day ? '#fffdf4' : '#0b0e25'; g.beginPath(); g.arc(20, y, 16.5, 0, TAU); g.fill(); g.strokeStyle = edge; g.lineWidth = 2; g.stroke(); if (day) sun(g, 20, y, 8.4); else moon(g, 21.5, y, 9); }
  }));
}
const flip = { data: null, light: true, flap: 0, t: 1 };
export function drawPhasePlay(g, state, dt, time, calm = false) {
  const d = state.modeData; if (flip.data !== d) { flip.data = d; flip.light = d.light; flip.t = 1; } if (flip.light !== d.light) { flip.light = d.light; flip.t = 0; }
  flip.t = Math.min(1, flip.t + dt / .38); flip.flap += dt * 15; const X = CONFIG.PHASE_HERO_X;
  g.save(); if (d.shake > 0 && !calm) g.translate(Math.sin(d.elapsed * 90) * 8 * (d.shake / .25), Math.cos(d.elapsed * 73) * 5 * (d.shake / .25));
  const now = d.light ? 'day' : 'night', old = d.light ? 'night' : 'day';
  if (flip.t < 1) { drawBackdrop(g, old, d.distance, time); g.save(); g.beginPath(); g.arc(X, 360, 24 + (1 - (1 - flip.t) ** 2) * 1120, 0, TAU); g.clip(); drawBackdrop(g, now, d.distance, time); g.restore(); g.strokeStyle = d.light ? '#ffc648' : '#8fa2ff'; g.lineWidth = 9 * (1 - flip.t) + 1; g.beginPath(); g.arc(X, 360, 24 + (1 - (1 - flip.t) ** 2) * 1120, 0, TAU); g.stroke(); } else drawBackdrop(g, now, d.distance, time);
  for (const w of d.walls) { const pass = !w.gray && (w.affinity === 'light') === d.light; put(g, curtain(w.gray ? 'gray' : w.affinity, pass), w.x, 0); }
  if (d.ring > 0) { g.globalAlpha = d.ring; g.strokeStyle = d.light ? '#f0a820' : '#c5d0ff'; g.lineWidth = 5; g.beginPath(); g.arc(X, 360, (1 - d.ring) * 150 + 25, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  if (!(d.over)) { if (d.invuln > 0 && Math.floor(d.invuln * 12) % 2 === 0) g.globalAlpha = .4; g.save(); g.translate(X, 360 + Math.sin(time * 5) * 4); g.rotate(Math.sin(time * 5 + 1) * .05); drawPhaseBird(g, d.light, .5 + .5 * Math.sin(flip.flap)); g.restore(); g.globalAlpha = 1; }
  else { g.save(); g.globalAlpha = clamp(1 - d.overTimer, 0, 1); g.translate(X - d.overTimer * 90, 360 + d.overTimer * d.overTimer * 260); g.rotate(-d.overTimer * 3); drawPhaseBird(g, d.light, .8); g.restore(); }
  // 計器
  plate(g, 14, 12, 190, 44); text(g, phaseMode.score(state).toLocaleString('en-US'), 190, 43, 29, { align: 'right', max: 162 });
  plate(g, 212, 12, 124, 44); for (let i = 0; i < CONFIG.PHASE_LIVES; i += 1) { g.save(); g.translate(238 + i * 36, 34); g.rotate(-.7); g.globalAlpha = i < d.lives ? 1 : .22; putCentered(g, featherSprite(i < d.lives ? 'spark' : 'hero'), 0, 0, 1.05); g.restore(); }
  if (d.combo > 0) { plate(g, 520, 12, 184, 44, 22); text(g, String(d.combo), 570, 43, 27, { align: 'center' }); text(g, 'れんぞく', 616, 41, 14, { align: 'center', color: '#666b8a' }); text(g, `×${phaseMultiplier(d)}`, 670, 42, 20, { align: 'center', color: VERMILION }); }
  plate(g, 1040, 12, 156, 44, 22, d.light ? '#fffdf4' : '#161a3a'); if (d.light) sun(g, 1070, 34, 9.5); else moon(g, 1072, 34, 11); text(g, d.light ? 'いまは 昼' : 'いまは 夜', 1138, 41, 18, { align: 'center', color: d.light ? INK : '#fff' });
  const note = (s, y, size) => text(g, s, 640, y, size, { align: 'center', color: d.light ? INK : '#fff', stroke: d.light ? '#fffdf4' : '#0b0e25', width: 8 });
  if (d.tutorial > 0) note('霧は 近くで タップ！', 160, 40); else if (d.elapsed < 4.2) { g.globalAlpha = clamp((4.2 - d.elapsed) * 2, 0, 1); note('昼の鳥は 昼の幕を、夜の鳥は 夜の幕を ぬけられる', 150, 27); g.globalAlpha = 1; }
  d.popups.forEach((p, i) => { g.globalAlpha = clamp(p.t * 1.8, 0, 1); text(g, p.text, clamp(p.x, 420, 1000), 214 + i * 38 - (1 - p.t) * 20, 30, { align: 'center', color: '#ffe07a', stroke: '#2b2450', width: 8 }); }); g.globalAlpha = 1;
  g.restore();
}
export { sun, moon };
