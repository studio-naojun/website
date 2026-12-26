/**
 * こはる (a twenty-year-old rain-and-sun shrine idol) and てるまる (teruteru-bozu spirit).
 * こはる is a set of rendered pictures (chara-art.mjs) brought to life with breath, sway,
 * squash and blinks; while the vine carries her she plays a loop of turned three-quarter frames; てるまる is drawn as paths. She is given a mood and her own screen
 * position only; the pictures never see the target, the vine length or the release window.
 */
import {ART} from './chara-art.mjs?v=20261226-shino-d';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const C = {
  ink: '#3A1A2C', white: '#FFFEFC', whiteShade: '#DADBF0', red: '#DC3B33', redLight: '#F77055', redShade: '#AE2340',
  gold: '#F6CD6E', goldDeep: '#B4752C'
};

// ---------------------------------------------------------------- こはる
/** Crown to soles, in the metres the pictures were rendered in. */
const TALL = 1.64;
const pictures = {};
if (typeof Image === 'function') for (const [name, art] of Object.entries(ART)) { // tests import this module without a page
  const load = src => { const im = new Image(); im.decoding = 'async'; im.src = src; im.decode?.().catch(() => {}); return im; };
  pictures[name] = {img: load(art.src), shut: art.blink ? load(art.blink) : null};
}
// Mood -> picture: on the climb, and waist-up for the result and the card.
const CLIMB = {idle: 'sidle', sleep: 'sidle', focus: 'sgrow2', swing: 'sswingR1', land: 'sland1', clean: 'swink', cheer: 'scheer', edge: 'sedge', fall: 'sfall'};
const BUST = {idle: 'bcalm', pray: 'bpray', heart: 'bheart', warm: 'bwarm'};
export const MOOD_NAMES = [...new Set([...Object.keys(CLIMB), ...Object.keys(BUST)])];
const CALM = new Set(['idle', 'title', 'sleep', 'focus', 'clean', 'pray', 'heart', 'warm']);
const TITLE_ABOVE = 90; // the title picture shrinks into place; the climbing pictures are made for about 60 px

// The ride: a loop of frames from the 3D figure, turning through three-quarter views on bent knees.
const RIDE = 24, RIDE_FPS = 25, FADE_S = .05, SETTLE_S = .15;
/** Which picture a climbing こはる shows now. dir: the side the next foothold is on, so she turns that way first. */
function climbPicture(k, reduced) {
  const side = k.dir < 0 ? 'L' : 'R';
  if (k.mood === 'focus') { const from = k.dir < 0 ? RIDE / 2 : 0; return 'sgrow' + (reduced ? from + 2 : (from + Math.floor(k.held * RIDE_FPS)) % RIDE); }
  if (k.mood === 'swing') return 'sswing' + side + (reduced || k.held > .1 ? 1 : 0);
  if (!reduced && k.touched && k.held < SETTLE_S && (k.mood === 'land' || k.mood === 'clean' || k.mood === 'cheer')) return 'sland0';
  return CLIMB[k.mood] || 'sidle';
}

const spring = (x = 0) => ({x, v: 0});
function pull(s, target, k, d, dt) {
  s.v += ((target - s.x) * k - s.v * d) * dt; s.x += s.v * dt;
  return s.x;
}
export function createKoharu() { return {t: 0, px: null, py: null, mood: 'idle', moodAt: 0, squash: spring(), sway: spring(), lean: spring(), nextBlink: 3.2, blinkAt: -9, dir: 1, held: 0, touched: false, bob: 0, name: null, was: null, fade: 1}; }
/** dir is read only when a mood begins, so she never flips halfway. */
export function setMood(k, mood, dir = k.dir) {
  if (k.mood === mood || !MOOD_NAMES.includes(mood)) return;
  k.touched = k.mood === 'swing'; k.mood = mood; k.moodAt = k.t; k.held = 0; k.dir = dir;
}
export function kick(k, squash, sway = 0) { k.squash.v += squash * .6; k.sway.v += sway * .3; }

/** x, y: feet in px; H: on-screen height. Motion of the feet sways the figure above them. */
export function stepKoharu(k, dtMs, {x, y, H, reduced = false, still = false}) {
  const dt = clamp(dtMs, 0, 48) / 1000, sub = dt / 3, real = clamp(dtMs, 0, 400) / 1000; k.t += dt; k.held += real;
  const vx = k.px !== null && dt > 0 && !still ? clamp((x - k.px) / dt / H, -7, 7) : 0; k.px0 = k.px; k.px = x; k.py = y;
  const breeze = reduced ? 0 : Math.sin(k.t * 1.25) * .010 + Math.sin(k.t * 2.1 + 1) * .005;
  for (let i = 0; i < 3; i++) { pull(k.sway, reduced ? 0 : clamp(-vx * .05, -.09, .09) + breeze, 90, 9, sub); pull(k.squash, 0, 420, 19, sub); }
  if (k.t > k.nextBlink) { k.blinkAt = k.t; k.nextBlink = k.t + 2.1 + ((k.t * 7.13) % 1) * 3.4; }
  // Weight on the rising tip: she leans into each turn and gives at the knees, once per half turn.
  const riding = k.mood === 'focus' && !reduced, turn = riding ? (k.held * RIDE_FPS / RIDE + (k.dir < 0 ? .5 : 0)) * TAU : 0, ease = clamp(k.held / .18, 0, 1);
  for (let i = 0; i < 3; i++) pull(k.lean, riding ? Math.sin(turn - .35) * .075 * ease : 0, 160, 20, sub);
  k.bob = riding ? Math.cos(turn * 2 + .3) * .022 * ease : k.bob * Math.exp(-dt * 14);
  // A change of pose melts for a moment so nothing pops; frames of the ride follow each other closely enough to simply cut.
  const name = climbPicture(k, reduced); if (name !== k.name) { const cut = reduced || k.px0 === null || k.mood === 'focus' && k.name?.startsWith('sgrow'); if (!cut) { k.was = k.name; k.fade = 0; } else if (k.px0 === null || reduced) k.was = null; k.name = name; }
  k.fade = Math.min(1, k.fade + real / FADE_S);
  k.calm = reduced;
}
/** Pose instantly: used by the share card and the sheet. */
export function poseKoharu(mood, t = 1.1) { return Object.assign(createKoharu(), {mood, t, nextBlink: 1e9}); }

/** Draws こはる with her soles at (x, y). bust: a picture that ends below the waist, for frames that hide her legs. ground: strength of the soft shadow under her soles. */
export function drawKoharu(ctx, k, {x, y, H, lean = 0, alpha = 1, bust = false, ground = 0}) {
  const climb = !bust && H <= TITLE_ABOVE, name = bust ? BUST[k.mood] || 'bcalm' : climb ? k.name || CLIMB[k.mood] || 'sidle' : 'title', ready = n => pictures[n]?.img.complete && pictures[n].img.naturalWidth > 0; if (!ready(name)) return;
  const sq = clamp(k.squash.x, -.16, .16), breath = CALM.has(k.mood) && !k.calm ? Math.sin(k.t * 1.9) * .0045 : 0, bob = climb ? k.bob : 0;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.translate(x, y);
  if (ground > 0) { const rx = H * .17 * (1 + sq * .6 - bob * 2); ctx.save(); ctx.scale(rx, rx * .26); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(20,26,58,${.62 * ground})`); g.addColorStop(.55, `rgba(20,26,58,${.36 * ground})`); g.addColorStop(1, 'rgba(20,26,58,0)'); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore(); }
  ctx.rotate(lean + (climb ? k.lean.x : 0)); ctx.transform(1, 0, -k.sway.x, 1, 0, 0); ctx.scale(1 + sq * .5 - bob * .6, 1 - sq * .6 + breath + bob);
  const paint = (n, a) => { const art = ART[n], pic = pictures[n], s = H / TALL / art.s; ctx.save(); ctx.globalAlpha *= a; ctx.scale(s, s); ctx.drawImage(pic.img, -art.x, -art.y);
    // On the result her lids lower and lift slowly instead of flicking shut.
    const since = k.t - k.blinkAt, lid = k.mood === 'sleep' ? 1 : bust ? clamp(Math.sin(Math.PI * clamp(since / .42, 0, 1)) * 1.5, 0, 1) : since < .13 ? 1 : 0;
    if (lid && pic.shut?.complete && pic.shut.naturalWidth) { ctx.globalAlpha *= lid; ctx.drawImage(pic.shut, art.bx - art.x, art.by - art.y); }
    ctx.restore(); };
  // The old picture stays solid until the new one covers it, then lets go: her body never turns see-through.
  const melt = climb && k.was && k.fade < 1 && ready(k.was); if (melt) paint(k.was, Math.min(1, 2 - 2 * k.fade));
  if (!melt || k.fade > 0) paint(name, melt ? Math.min(1, 2 * k.fade) : 1);
  ctx.restore();
}

// ---------------------------------------------------------------- drawing tools
function fillLine(ctx, path, fill, lw, line = C.ink) {
  ctx.fillStyle = fill; ctx.fill(path);
  if (lw) { ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.stroke(path); }
}
function crescent(ctx, path, dx, dy, color, alpha = 1) {
  const q = new Path2D(); q.rect(-1600, -1600, 3200, 3200);
  q.addPath(path, new DOMMatrix([1, 0, 0, 1, dx, dy]));
  ctx.save(); ctx.clip(path); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.fill(q, 'evenodd'); ctx.restore();
}
function grad(ctx, x0, y0, x1, y1, ...stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
const vgrad = (ctx, y0, y1, ...stops) => grad(ctx, 0, y0, 0, y1, ...stops);
function through(p, a, first) {
  p[first ? 'moveTo' : 'lineTo'](a[0][0], a[0][1]);
  for (let i = 1; i < a.length - 1; i++) p.quadraticCurveTo(a[i][0], a[i][1], (a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2);
  p.lineTo(a.at(-1)[0], a.at(-1)[1]);
}
const at = (w, t) => { const f = clamp(t, 0, 1) * (w.length - 1), i = Math.min(w.length - 2, Math.floor(f)), u = f - i; return lerp(w[i], w[i + 1], u * u * (3 - 2 * u)); };
function ribbon(pts, widths, off = null) {
  const n = pts.length - 1, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, t = i / n;
    const nx = dy / d, ny = -dx / d, w = at(widths, t) / 2, o = off ? off(t) : 0, x = pts[i][0] + nx * o, y = pts[i][1] + ny * o;
    L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]);
  }
  const p = new Path2D(); through(p, L, true); through(p, R.reverse(), false); p.closePath(); return p;
}
function flow(x, y, a, L, {bend = 0, S = 0, ph = 0, sway = 0, lift = 0, out = 1, curl = 0, n = 12} = {}) {
  const pts = [[x, y]], st = L / n;
  for (let i = 1; i <= n; i++) {
    const t = i / n, q = a + bend * t + S * Math.sin(t * 4.4 + ph) + sway * (.2 + .8 * t) + curl * t ** 4 + lift * out * 1.5 * Math.min(1, t * 1.6);
    x += Math.sin(q) * st; y += Math.cos(q) * st; pts.push([x, y]);
  }
  return pts;
}
function jingle(ctx, x, y, r, a, lw) {
  ctx.save(); ctx.translate(x, y - r * .6); ctx.rotate(clamp(a, -1, 1) * .6); ctx.translate(0, r);
  const g = ctx.createRadialGradient(-r * .35, -r * .4, 0, 0, 0, r * 1.1); g.addColorStop(0, '#FFFBE0'); g.addColorStop(.4, C.gold); g.addColorStop(1, C.goldDeep);
  const p = new Path2D(); p.arc(0, 0, r, 0, TAU); fillLine(ctx, p, g, lw, '#7A4726');
  ctx.strokeStyle = '#7A4726'; ctx.lineWidth = lw * .8; ctx.beginPath(); ctx.moveTo(-r * .92, r * .1); ctx.quadraticCurveTo(0, r * .5, r * .92, r * .1); ctx.moveTo(0, r * .34); ctx.lineTo(0, r * .86); ctx.stroke(); ctx.restore();
}

// ---------------------------------------------------------------- てるまる
export function createTerumaru() { return {t: 0, x: null, y: 0, vx: 0, vy: 0, sway: spring(), mood: 'idle'}; }
export function stepTerumaru(r, dtMs, tx, ty, reduced) {
  const dt = clamp(dtMs, 0, 48) / 1000; r.t += dt;
  if (r.x === null || reduced) { r.x = tx; r.y = ty; }
  else for (let i = 0; i < 3; i++) { const s = dt / 3; r.vx += ((tx - r.x) * 34 - r.vx * 8.5) * s; r.vy += ((ty - r.y) * 34 - r.vy * 8.5) * s; r.x += r.vx * s; r.y += r.vy * s; }
  pull(r.sway, reduced ? 0 : clamp(-r.vx * .004, -.9, .9) + Math.sin(r.t * 1.7) * .1, 70, 7, dt);
}
/** H: height of the whole spirit; (x, y) is the centre of his head. */
export function drawTerumaru(ctx, r, {x = r.x, y = r.y, H, look = 0, alpha = 1}) {
  const s = H / 100, lw = clamp(.9 + H * .011, 1, 3.4) / s, t = r.t, a = r.sway.x;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y + Math.sin(t * 2.2) * 2.4 * s); ctx.scale(s, s); ctx.rotate(a * .28); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Cloth skirt: scalloped hem in five folds that ripple.
  const p = new Path2D(), hem = [], sk = a * 22;
  for (let i = 0; i <= 5; i++) { const u = i / 5; hem.push([lerp(-27, 27, u) + sk * 1.3, 66 + Math.sin(t * 3 + i * 1.3) * 2.6 - Math.abs(u - .5) * 11]); }
  p.moveTo(-9, 18); p.bezierCurveTo(-15, 32, -22 + sk * .6, 46, hem[0][0], hem[0][1]);
  for (let i = 1; i <= 5; i++) { const [ax, ay] = hem[i - 1], [bx, by] = hem[i]; p.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 9, bx, by); }
  p.bezierCurveTo(22 + sk * .6, 46, 15, 32, 9, 18); p.closePath();
  fillLine(ctx, p, vgrad(ctx, 18, 72, C.whiteShade, C.white, C.white), lw);
  ctx.save(); ctx.clip(p); ctx.fillStyle = C.whiteShade; ctx.globalAlpha *= .85;
  for (const [i, w] of [[0, 9], [1, 6], [3, 7], [4, 6]]) { const [hx, hy] = hem[i]; ctx.beginPath(); ctx.moveTo(lerp(-6, 6, i / 5), 20); ctx.quadraticCurveTo(hx * .6, 42, hx + 2, hy + 8); ctx.lineTo(hx + w + 4, hy + 8); ctx.quadraticCurveTo(hx * .6 + 5, 42, lerp(-6, 6, i / 5) + 2, 20); ctx.fill(); }
  ctx.restore(); crescent(ctx, p, -2.4, 1, '#FFF0C8', 1);
  // Head
  ctx.save(); ctx.translate(0, 3); ctx.scale(.86, .86);
  const hd = new Path2D(); hd.moveTo(-28, -2); hd.bezierCurveTo(-29, -23, -15, -31, 0, -31); hd.bezierCurveTo(15, -31, 29, -23, 28, -2); hd.bezierCurveTo(27, 14, 14, 22, 0, 22); hd.bezierCurveTo(-14, 22, -27, 14, -28, -2); hd.closePath();
  fillLine(ctx, hd, C.white, lw); crescent(ctx, hd, 6, -7, C.whiteShade, .8); crescent(ctx, hd, -2.6, 3, '#FFF0C8', 1);
  // A curl of cloth on top, tied by a tiny leaf
  const cu = ribbon(flow(0, -28, Math.PI + .4 + a * .5, 15, {bend: -1.6, n: 8}), [8, 6, 0]); fillLine(ctx, cu, C.white, lw * .9);
  ctx.restore();
  // Collar cord, bow and bell
  const nk = new Path2D(); nk.roundRect(-14, 17, 28, 7, 3.5); fillLine(ctx, nk, vgrad(ctx, 17, 24, C.redLight, C.redShade), lw * .85);
  for (const sd of [-1, 1]) { const l = new Path2D(); l.moveTo(0, 21); l.bezierCurveTo(sd * 6, 12, sd * 18, 13, sd * 17, 21); l.bezierCurveTo(sd * 16, 29, sd * 5, 28, 0, 21); l.closePath(); fillLine(ctx, l, C.red, lw * .85); crescent(ctx, l, -1.4, 2, '#FFC39B', .8); }
  jingle(ctx, 0, 23, 5.6, a * 2, lw * .85);
  // Face: two brush dabs and a small mouth
  ctx.translate(0, 3); ctx.scale(.86, .86);
  const f = look * 4, mood = r.mood, blink = (t % 3.7) < .12;
  for (const sd of [-1, 1]) {
    const ex = sd * 10.5 + f, g = ctx.createRadialGradient(ex + sd * 7, 5, 0, ex + sd * 7, 5, 6.5); g.addColorStop(0, 'rgba(255,122,120,.38)'); g.addColorStop(1, 'rgba(255,140,130,0)'); ctx.fillStyle = g; ctx.fillRect(ex + sd * 7 - 7, -2, 14, 14);
    ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink; ctx.lineWidth = 2.6;
    if (mood === 'happy') { ctx.beginPath(); ctx.moveTo(ex - 4.4, -1); ctx.quadraticCurveTo(ex, -7.4, ex + 4.4, -1); ctx.stroke(); }
    else if (mood === 'sleep' || blink) { ctx.beginPath(); ctx.moveTo(ex - 4, -3); ctx.quadraticCurveTo(ex, .6, ex + 4, -3); ctx.stroke(); }
    else if (mood === 'panic') { ctx.beginPath(); ctx.moveTo(ex + sd * 3.6, -7); ctx.lineTo(ex - sd * 3, -3.4); ctx.lineTo(ex + sd * 3.6, .2); ctx.stroke(); }
    else if (mood === 'quiet') { ctx.beginPath(); ctx.moveTo(ex - 4.2, -2.6); ctx.quadraticCurveTo(ex, 1.2, ex + 4.2, -2.6); ctx.stroke(); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex - sd * 3.4, -11); ctx.lineTo(ex + sd * 3, -9); ctx.stroke(); }
    else { ctx.beginPath(); ctx.ellipse(ex, -3, 2.3, 4.1, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.arc(ex - .6, -4.8, .9, 0, TAU); ctx.fill(); }
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
  if (mood === 'panic') { ctx.ellipse(f * 1.2, 6.4, 2.6, 3.2, 0, 0, TAU); ctx.fillStyle = '#A02B45'; ctx.fill(); ctx.stroke(); }
  else if (mood === 'happy') { ctx.moveTo(-4.4 + f * 1.2, 3); ctx.quadraticCurveTo(f * 1.2, 5, 4.4 + f * 1.2, 3); ctx.quadraticCurveTo(3.4 + f * 1.2, 9.4, f * 1.2, 9.4); ctx.quadraticCurveTo(-3.4 + f * 1.2, 9.4, -4.4 + f * 1.2, 3); ctx.closePath(); ctx.fillStyle = '#C23A50'; ctx.fill(); ctx.stroke(); }
  else if (mood === 'quiet') { ctx.moveTo(-2.8 + f * 1.2, 7); ctx.quadraticCurveTo(f * 1.2, 4.8, 2.8 + f * 1.2, 7); ctx.stroke(); }
  else { ctx.moveTo(-3.6 + f * 1.2, 3); ctx.quadraticCurveTo(-1.8 + f * 1.2, 5.6, f * 1.2, 3.6); ctx.quadraticCurveTo(1.8 + f * 1.2, 5.6, 3.6 + f * 1.2, 3); ctx.stroke(); }
  ctx.restore();
}
