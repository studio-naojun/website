/**
 * こはる (apprentice rain-and-sun shrine maiden) and てるまる (teruteru-bozu spirit).
 * Original designs, drawn as cel-shaded vector rigs: every line is a path, every
 * cloth and hair tip is a spring. Units: feet at (0,0), y up is negative, 220 units
 * from sole to crown. The rig is given a mood and its own screen position only; it
 * never sees the target, the vine length or the release window.
 */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const UNITS = 224;

const C = {
  ink: '#4A2036', inkSoft: '#7B3E4C', hairLine: '#512038',
  hair0: '#C67C5C', hair1: '#A85B4C', hair2: '#813F45', hairShade: '#6B2E46', hairTip: '#F6AE74', hairLight: '#FFCF9E',
  skin: '#FFEDE1', skinShade: '#F9C6B4', blush: '#FF7F7C',
  white: '#FFFDF9', whiteShade: '#CFD3EC', whiteDeep: '#A9AFD6',
  red: '#EA4A33', redLight: '#FF8459', redShade: '#BF2B45', redDeep: '#8F1D42',
  gold: '#FFD36B', goldDeep: '#C27F2C', leaf: '#9BD769', leafDeep: '#3F9660'
};

// ---------------------------------------------------------------- path tools
function fillLine(ctx, path, fill, lw, line = C.ink) {
  ctx.fillStyle = fill; ctx.fill(path);
  if (lw) { ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.stroke(path); }
}
/** Tint the part of `path` left uncovered when the same path is shifted by (dx, dy). */
function crescent(ctx, path, dx, dy, color, alpha = 1) {
  const q = new Path2D(); q.rect(-600, -600, 1200, 1200);
  q.addPath(path, new DOMMatrix([1, 0, 0, 1, dx, dy]));
  ctx.save(); ctx.clip(path); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.fill(q, 'evenodd'); ctx.restore();
}
function vgrad(ctx, y0, y1, ...stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
/** A tapering ribbon of hair or cloth. ang 0 = straight down, positive = toward +x. */
function strand(x, y, ang, len, w0, w1, bend, curl = 0, blunt = 0) {
  const at = (t) => {
    const a = ang + bend * t;
    return [x + Math.sin(a) * len * t + Math.cos(a) * curl * Math.sin(Math.PI * t), y + Math.cos(a) * len * t - Math.sin(a) * curl * Math.sin(Math.PI * t)];
  };
  const L = [], R = [], n = 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n, [px, py] = at(t), [qx, qy] = at(Math.min(1, t + .02)), [ox, oy] = at(Math.max(0, t - .02));
    const dx = qx - ox, dy = qy - oy, d = Math.hypot(dx, dy) || 1;
    const body = lerp(w0, w1, Math.sin(Math.min(1, t * 1.35) * Math.PI * .5));
    const w = body * (blunt ? 1 : Math.pow(Math.max(0, 1 - t * t * t), .8)) * .5;
    L.push([px + dy / d * w, py - dx / d * w]); R.push([px - dy / d * w, py + dx / d * w]);
  }
  const p = new Path2D(), pts = [...L, ...R.reverse()];
  curveThrough(p, L, true);
  if (blunt) { const [a, b] = [L[n], R[0]]; p.lineTo((a[0] + b[0]) / 2 + (blunt > 0 ? 0 : 0), (a[1] + b[1]) / 2 - blunt); p.lineTo(b[0], b[1]); }
  curveThrough(p, R, false); p.closePath();
  p.tip = at(1); p.mid = at(.55); p.pts = pts;
  return p;
}
function curveThrough(p, a, move) {
  if (move) p.moveTo(a[0][0], a[0][1]); else p.lineTo(a[0][0], a[0][1]);
  for (let i = 1; i < a.length - 1; i++) {
    const mx = (a[i][0] + a[i + 1][0]) / 2, my = (a[i][1] + a[i + 1][1]) / 2;
    p.quadraticCurveTo(a[i][0], a[i][1], mx, my);
  }
  p.lineTo(a.at(-1)[0], a.at(-1)[1]);
}

// ---------------------------------------------------------------- moods
// hands: [x outward, y] for (screen-left, screen-right). lean/tilt in radians.
const MOODS = {
  idle: {eyes: 'open', mouth: 'smile', brow: 0, L: [37, -71], R: [37, -71], tilt: .03},
  title: {eyes: 'open', mouth: 'grin', brow: .15, L: [36, -72], R: [67, -124], tilt: -.07},
  focus: {eyes: 'focus', mouth: 'line', brow: -.35, L: [7, -80], R: [7, -80], tilt: 0},
  swing: {eyes: 'open', mouth: 'o', brow: .3, L: [50, -92], R: [50, -92], tilt: 0},
  land: {eyes: 'open', mouth: 'smile', brow: .1, L: [46, -84], R: [46, -84], tilt: 0},
  clean: {eyes: 'wink', mouth: 'grin', brow: .2, L: [34, -72], R: [68, -122], tilt: .09},
  cheer: {eyes: 'happy', mouth: 'laugh', brow: .35, L: [66, -126], R: [66, -126], tilt: .04},
  edge: {eyes: 'shock', mouth: 'wave', brow: .7, L: [62, -108], R: [60, -92], tilt: -.08},
  fall: {eyes: 'squeeze', mouth: 'cry', brow: .6, L: [66, -128], R: [66, -118], tilt: .1},
  pout: {eyes: 'teary', mouth: 'pout', brow: .55, L: [9, -82], R: [9, -82], tilt: -.06, puff: 1},
  record: {eyes: 'sparkle', mouth: 'laugh', brow: .4, L: [67, -128], R: [67, -128], tilt: .06},
  sleep: {eyes: 'closed', mouth: 'sleep', brow: .1, L: [33, -68], R: [33, -68], tilt: .15}
};
export const MOOD_NAMES = Object.keys(MOODS);

const spring = (x = 0) => ({x, v: 0});
function pull(s, target, k, d, dt) {
  s.v += ((target - s.x) * k - s.v * d) * dt; s.x += s.v * dt;
  return s.x;
}

export function createKoharu() {
  return {
    t: 0, px: null, py: null, mood: 'idle', moodAt: 0, turn: spring(), tilt: spring(), squash: spring(),
    hair: spring(), hair2: spring(), lift: spring(), cloth: spring(), cloth2: spring(), sprout: spring(), bell: spring(),
    lx: spring(37), ly: spring(-71), rx: spring(37), ry: spring(-71), nextBlink: 3.2, blinkAt: -9, puff: spring()
  };
}
export function setMood(k, mood) { if (k.mood !== mood && MOODS[mood]) { k.mood = mood; k.moodAt = k.t; } }
export function kick(k, squash, sway = 0) { k.squash.v += squash; k.cloth.v += sway; k.hair.v += sway; k.sprout.v += squash * 1.6 + sway; k.bell.v += 9; }

/** x, y: feet in px; H: on-screen height. Motion of the feet drives hair and cloth. */
export function stepKoharu(k, dtMs, {x, y, H, turn = 0, reduced = false, still = false}) {
  const dt = clamp(dtMs, 0, 48) / 1000, sub = dt / 3, m = MOODS[k.mood];
  k.t += dt;
  let vx = 0, vy = 0;
  if (k.px !== null && dt > 0 && !still) { vx = clamp((x - k.px) / dt / H, -7, 7); vy = clamp((y - k.py) / dt / H, -7, 7); }
  k.px = x; k.py = y;
  const breeze = reduced ? 0 : Math.sin(k.t * 1.35) * .07 + Math.sin(k.t * 2.3 + 1) * .035;
  for (let i = 0; i < 3; i++) {
    const drag = reduced ? 0 : clamp(-vx * .34, -1.05, 1.05), up = reduced ? 0 : clamp(vy * .3, -.35, 1.3);
    pull(k.hair, drag + breeze, 90, 9, sub); pull(k.hair2, k.hair.x * 1.25 + breeze, 60, 6.5, sub);
    pull(k.lift, up, 80, 9, sub); pull(k.cloth, drag * .8 + breeze * .8, 110, 9, sub); pull(k.cloth2, k.cloth.x * 1.3, 70, 7, sub);
    pull(k.sprout, drag * .8 + breeze * 1.7, 130, 6, sub); pull(k.bell, drag, 160, 5, sub);
    pull(k.squash, 0, 420, 17, sub); pull(k.turn, turn, 120, 20, sub); pull(k.tilt, m.tilt, 120, 16, sub);
    pull(k.lx, m.L[0], 210, 20, sub); pull(k.ly, m.L[1], 210, 20, sub);
    pull(k.rx, m.R[0], 210, 20, sub); pull(k.ry, m.R[1], 210, 20, sub); pull(k.puff, m.puff ? 1 : 0, 150, 16, sub);
  }
  if (k.t > k.nextBlink) { k.blinkAt = k.t; k.nextBlink = k.t + 1.9 + ((k.t * 7.13) % 1) * 3.1; }
}
/** Pose instantly: used by the share card, the sheet and reduced motion. */
export function poseKoharu(mood, turn = 0, t = 1.1, wind = .1) {
  const k = createKoharu(), m = MOODS[mood];
  Object.assign(k, {mood, t, nextBlink: 1e9});
  k.lx.x = m.L[0]; k.ly.x = m.L[1]; k.rx.x = m.R[0]; k.ry.x = m.R[1]; k.tilt.x = m.tilt; k.turn.x = turn; k.puff.x = m.puff ? 1 : 0;
  k.hair.x = wind; k.hair2.x = wind * 1.6; k.cloth.x = wind * .8; k.cloth2.x = wind * 1.3; k.sprout.x = wind;
  return k;
}

// ---------------------------------------------------------------- face
function eye(ctx, x, y, side, sq, type, t, lw) {
  ctx.save(); ctx.translate(x, y); ctx.scale(side * sq, 1);
  const lash = C.ink;
  if (type === 'happy' || type === 'closed' || type === 'squeeze') {
    ctx.strokeStyle = lash; ctx.lineWidth = Math.max(3, lw * 1.35); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    if (type === 'happy') { ctx.moveTo(-9.5, 5); ctx.bezierCurveTo(-6, -7, 6, -8, 11, 4); ctx.stroke(); ctx.lineWidth *= .62; ctx.beginPath(); ctx.moveTo(10.3, 2); ctx.lineTo(14, 1); }
    else if (type === 'closed') { ctx.moveTo(-9.5, 1); ctx.bezierCurveTo(-5, 8.5, 6, 8.5, 11, 0); ctx.stroke(); ctx.lineWidth *= .62; ctx.beginPath(); ctx.moveTo(8.6, 4); ctx.lineTo(12.5, 6.8); ctx.moveTo(4, 6.4); ctx.lineTo(6, 10); }
    else { ctx.moveTo(10, -7); ctx.lineTo(-7, 1); ctx.lineTo(10, 8); }
    ctx.stroke(); ctx.restore(); return;
  }
  const shock = type === 'shock', focus = type === 'focus', top = focus ? -9.6 : shock ? -14.6 : -13.8;
  const white = new Path2D();
  white.moveTo(-9.8, 2); white.bezierCurveTo(-10, top * .62, -4.5, top, 1.4, top);
  white.bezierCurveTo(8, top, 11.6, top * .55, 11.4, 1); white.bezierCurveTo(11.2, 9.5, 6.5, 13.4, .8, 13.4);
  white.bezierCurveTo(-5, 13.4, -9.6, 9.5, -9.8, 2); white.closePath();
  ctx.fillStyle = vgrad(ctx, top, 8, '#C9CBE8', '#FFFFFF', '#FFFFFF'); ctx.fill(white);
  ctx.save(); ctx.clip(white);
  const rx = shock ? 5.6 : 9.1, ry = shock ? 7.4 : 13;
  // Rain at the top of the iris, sunshine at the bottom.
  const iris = vgrad(ctx, -ry + 1, ry + 1, '#1B2468', '#2350B4', '#2F9BDB', '#7FE0CF', '#FFDf7A');
  ctx.fillStyle = iris; ctx.beginPath(); ctx.ellipse(.8, .6, rx, ry, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1B2458'; ctx.lineWidth = 1.5; ctx.stroke();
  if (!shock) {
    ctx.fillStyle = 'rgba(20,22,72,.82)'; ctx.beginPath(); ctx.ellipse(.8, -.6, 4.1, 6.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(16,18,60,.42)'; ctx.beginPath(); ctx.ellipse(.8, -10.5, 11, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,241,176,.85)'; ctx.beginPath(); ctx.ellipse(.8, 8.6, 5.6, 2.9, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // Highlights keep one light source, so undo the mirror.
  ctx.save(); ctx.scale(side, 1); ctx.fillStyle = '#FFFFFF';
  if (type === 'sparkle') {
    for (const [sx, sy, r] of [[-1.8, -4, 6.2], [4.4, 5.4, 3]]) { star(ctx, sx, sy, r); ctx.fill(); }
  } else {
    ctx.beginPath(); ctx.ellipse(-3 + side * .8, focus ? -3.4 : -5.8, shock ? 1.8 : 3.7, shock ? 2.2 : 4.8, -.25, 0, TAU); ctx.fill();
    if (!shock) { ctx.beginPath(); ctx.arc(4.4 + side * .8, 4.2, 1.9, 0, TAU); ctx.fill(); ctx.globalAlpha = .8; ctx.beginPath(); ctx.arc(-4.2 + side * .8, 5.6, 1, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  }
  if (type === 'teary') {
    const w = Math.sin(t * 6) * .6; ctx.fillStyle = 'rgba(206,240,255,.92)';
    ctx.beginPath(); ctx.ellipse(w, 11, 9, 3.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.arc(-4 + w, 10.2, 1.7, 0, TAU); ctx.arc(3.6 + w, 11.2, 1.1, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // Upper lash: one tapered shape with a wing, plus a soft fold line.
  ctx.fillStyle = lash; ctx.beginPath();
  ctx.moveTo(-11, 2.6); ctx.bezierCurveTo(-11, top * .66, -5, top - 1.6, 1.4, top - 2.2);
  ctx.bezierCurveTo(8.4, top - 2.4, 12.2, top * .62, 12.9, top * .22);
  ctx.quadraticCurveTo(14.6, top * .22 - .4, 16.4, top * .3 - 1.6); ctx.quadraticCurveTo(15.6, top * .06, 13, 1.6);
  ctx.quadraticCurveTo(12.4, 3.4, 11.4, 4); ctx.bezierCurveTo(11.6, top * .3, 8, top + 3, 1.4, top + 2.5);
  ctx.bezierCurveTo(-4.6, top + 2.4, -9.2, top * .52, -11, 2.6); ctx.fill();
  ctx.strokeStyle = C.inkSoft; ctx.lineCap = 'round'; ctx.lineWidth = 1.1; ctx.globalAlpha *= .75;
  ctx.beginPath(); ctx.moveTo(-5.4, top - 4); ctx.quadraticCurveTo(2, top - 7, 8.8, top - 2.6); ctx.stroke();
  ctx.globalAlpha /= .75; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(4.6, 13.9); ctx.quadraticCurveTo(8, 12.9, 9.8, 10.4); ctx.stroke();
  ctx.restore();
}
export function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 - Math.PI / 2, b = a + Math.PI / 4;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(b) * r * .32, y + Math.sin(b) * r * .32);
  }
  ctx.closePath();
}
function mouth(ctx, x, y, type, t, lw) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = C.ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.7, lw * .72);
  const open = (p, tongueY) => {
    ctx.fillStyle = '#A02B45'; ctx.fill(p); ctx.save(); ctx.clip(p);
    ctx.fillStyle = '#FF8E8B'; ctx.beginPath(); ctx.ellipse(0, tongueY, 6.5, 4.6, 0, 0, TAU); ctx.fill(); ctx.restore(); ctx.stroke(p);
  };
  if (type === 'smile') { ctx.beginPath(); ctx.moveTo(-5.4, -1); ctx.quadraticCurveTo(-2.7, 2.4, 0, .3); ctx.quadraticCurveTo(2.7, 2.4, 5.4, -1); ctx.stroke(); }
  else if (type === 'line') { ctx.beginPath(); ctx.moveTo(-3.6, .8); ctx.quadraticCurveTo(0, -1, 3.6, .8); ctx.stroke(); }
  else if (type === 'grin' || type === 'laugh') {
    const w = type === 'laugh' ? 9.4 : 7.2, d = type === 'laugh' ? 12 : 8.4, p = new Path2D();
    p.moveTo(-w, -2.4); p.quadraticCurveTo(0, .8, w, -2.4); p.bezierCurveTo(w * .95, d * .62, w * .45, d, 0, d); p.bezierCurveTo(-w * .45, d, -w * .95, d * .62, -w, -2.4); p.closePath();
    open(p, d); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.moveTo(w * .36, -1.4); ctx.lineTo(w * .74, -2); ctx.lineTo(w * .52, 1.9); ctx.closePath(); ctx.fill();
  } else if (type === 'o') { const p = new Path2D(); p.ellipse(0, 2, 3.6, 4.6, 0, 0, TAU); open(p, 6); }
  else if (type === 'wave') { const p = new Path2D(); p.moveTo(-8, 1); p.quadraticCurveTo(-5, -4.4, -2.4, -1.6); p.quadraticCurveTo(0, .4, 2.6, -1.8); p.quadraticCurveTo(5.4, -4.2, 8, 1); p.bezierCurveTo(7, 8, -7, 8, -8, 1); p.closePath(); open(p, 7); }
  else if (type === 'cry') { const p = new Path2D(); p.moveTo(-7.4, 7); p.bezierCurveTo(-8.6, -4, 8.6, -4, 7.4, 7); p.quadraticCurveTo(0, 4.4, -7.4, 7); p.closePath(); open(p, 5.4); }
  else if (type === 'pout') { ctx.beginPath(); ctx.moveTo(-3.4, 2.2); ctx.quadraticCurveTo(0, -2.4, 3.4, 2.2); ctx.stroke(); }
  else if (type === 'sleep') { const p = new Path2D(); p.ellipse(0, 1.4, 2.4 + Math.sin(t * 1.6) * .7, 2.6 + Math.sin(t * 1.6) * .9, 0, 0, TAU); open(p, 5); }
  ctx.restore();
}

// ---------------------------------------------------------------- parts
function bow(ctx, x, y, s, rot, lw, tailL, tailR, bell) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); lw /= s;
  for (const [a, sd] of [[tailL, -1], [tailR, 1]]) {
    const p = strand(sd * 2, 2, a + sd * .32, 40, 6, 12, a * .5 - sd * .25, sd * 3, 6);
    fillLine(ctx, p, vgrad(ctx, 0, 40, C.redShade, C.red, C.redLight), lw); crescent(ctx, p, -2, 1, '#FFB48C', .7);
  }
  for (const sd of [-1, 1]) {
    ctx.save(); ctx.scale(sd, 1);
    const p = new Path2D();
    p.moveTo(2, 0); p.bezierCurveTo(8, -15, 24, -22, 30, -13); p.bezierCurveTo(34, -5, 33, 7, 27, 12); p.bezierCurveTo(19, 15, 8, 8, 2, 0); p.closePath();
    fillLine(ctx, p, vgrad(ctx, -18, 13, C.redLight, C.red, C.redShade), lw);
    const fold = new Path2D(); fold.moveTo(3, 0); fold.quadraticCurveTo(14, -6, 23, -4); fold.quadraticCurveTo(16, 3, 3, 0); fold.closePath();
    ctx.fillStyle = C.redDeep; ctx.globalAlpha *= .6; ctx.fill(fold); ctx.globalAlpha /= .6;
    crescent(ctx, p, -2.4 * sd, 3, '#FFD0A8', .75); ctx.restore();
  }
  const knot = new Path2D(); knot.roundRect(-6, -7, 12, 14, 5); fillLine(ctx, knot, C.red, lw); crescent(ctx, knot, -1.6, 1.6, '#FFC39B', .8);
  if (bell !== undefined) jingle(ctx, 0, 9, 7, bell, lw);
  ctx.restore();
}
function jingle(ctx, x, y, r, a, lw) {
  ctx.save(); ctx.translate(x, y - r * .6); ctx.rotate(clamp(a, -1, 1) * .6); ctx.translate(0, r);
  const g = ctx.createRadialGradient(r * .35, -r * .4, 0, 0, 0, r * 1.1); g.addColorStop(0, '#FFF6CC'); g.addColorStop(.45, C.gold); g.addColorStop(1, C.goldDeep);
  const p = new Path2D(); p.arc(0, 0, r, 0, TAU); fillLine(ctx, p, g, lw);
  ctx.strokeStyle = C.ink; ctx.lineWidth = lw * .7; ctx.beginPath(); ctx.moveTo(-r * .55, r * .3); ctx.lineTo(r * .55, r * .3); ctx.moveTo(0, r * .3); ctx.lineTo(0, r * .85); ctx.stroke();
  ctx.restore();
}
function hand(ctx, x, y, a, side, open, lw) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.lineCap = 'round';
  const palm = new Path2D(); palm.ellipse(1, 0, 6.4, 6, 0, 0, TAU);
  const f = new Path2D(), n = -side;
  if (!open) f.moveTo(1, n * 4); if (open) for (const [q, l] of [[-.62, 10], [-.2, 12], [.22, 11.6], [.62, 9.4]]) { f.moveTo(2 + Math.cos(q) * 3, Math.sin(q) * 5); f.lineTo(2 + Math.cos(q) * l, Math.sin(q) * l); }
  f.moveTo(0, n * 3); f.lineTo(3, n * (open ? 9.4 : 4.6));
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.4 + lw * 1.7; ctx.stroke(f); ctx.lineWidth = lw * 1.7; ctx.stroke(palm);
  ctx.strokeStyle = C.skin; ctx.lineWidth = 4.4; ctx.stroke(f); ctx.fillStyle = C.skin; ctx.fill(palm);
  crescent(ctx, palm, side * 1.6, -2, C.skinShade, .8); ctx.restore();
}
function sleeve(ctx, side, hx, hy, k, lw) {
  // side -1: screen left, +1: screen right
  const sx = side * 13, sy = -97, X = side * hx, dx = X - sx, dy = hy - sy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const nx = -uy * side, ny = ux * side, sway = k.cloth2.x * 13, lift = clamp(k.lift.x, -.3, 1);
  const inward = hx < 16, bx = inward ? side * 22 + sway : X + nx * 8 + sway + side * 2, by = inward ? hy + 27 : hy + ny * 6 + 28 * (1 - lift * 1.25);
  const tx = X - nx * 9, ty = hy - ny * 9;
  if (inward) { // hands folded in front of her chest, sleeves draped to the sides
    const q = new Path2D();
    q.moveTo(side * 12, -106); q.bezierCurveTo(side * 25, -103, side * 29, -90, side * 27 + sway * .5, by - 6);
    q.quadraticCurveTo(side * 26 + sway, by + 3, side * 18 + sway, by + 1); q.bezierCurveTo(side * 10 + sway * .6, by - 4, side * 1, hy + 17, -side * 1, hy + 7);
    q.quadraticCurveTo(-side * 3, hy - 3, side * 2, hy - 7); q.quadraticCurveTo(side * 9, -92, side * 12, -106); q.closePath();
    fillLine(ctx, q, vgrad(ctx, -106, by, C.white, C.white, '#E6E8F7'), lw); crescent(ctx, q, side * 5, -6, C.whiteShade, .9);
    ctx.save(); ctx.clip(q); ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.setLineDash([4.5, 4]); ctx.beginPath(); ctx.moveTo(side * 5, hy - 10); ctx.quadraticCurveTo(side * 9, hy + 10, side * 20 + sway, by - 4); ctx.stroke(); ctx.restore();
    if (side > 0) {
      const a = new Path2D(); a.moveTo(-7, hy + 7); a.bezierCurveTo(-9, hy - 3, -4, hy - 12, 0, hy - 13); a.bezierCurveTo(4, hy - 12, 9, hy - 3, 7, hy + 7); a.quadraticCurveTo(0, hy + 11, -7, hy + 7); a.closePath();
      fillLine(ctx, a, C.skin, lw * .85); ctx.strokeStyle = C.inkSoft; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, hy - 12); ctx.lineTo(0, hy + 6); ctx.stroke();
    }
    return;
  }
  const p = new Path2D();
  p.moveTo(sx - nx * 7 - ux * 5, sy - ny * 7 - uy * 5);
  p.quadraticCurveTo((sx + tx) / 2 - nx * 5, (sy + ty) / 2 - ny * 5, tx, ty);
  p.bezierCurveTo(tx + ux * 4 + nx * 6, ty + uy * 4 + ny * 6, bx + side * 6, by - 13, bx + side * 3, by - 3);
  p.quadraticCurveTo(bx, by + 2, bx - side * 6, by);
  p.bezierCurveTo(bx - side * 17, by - 3, sx + nx * 16 + ux * 9, sy + ny * 16 + uy * 9 + 5, sx + nx * 12, sy + ny * 12 + 3);
  p.closePath();
  fillLine(ctx, p, vgrad(ctx, Math.min(ty, by) - 4, Math.max(ty, by), C.white, C.white, '#E6E8F7'), lw);
  crescent(ctx, p, side * 6, -7, C.whiteShade, .9);
  if (side > 0) crescent(ctx, p, -2, 2, '#FFF3D6', .9);
  // Red lining at the mouth of the sleeve and the stitched cord.
  const o = new Path2D(); o.moveTo(tx, ty); o.bezierCurveTo(tx + ux * 4 + nx * 6, ty + uy * 4 + ny * 6, bx + side * 6, by - 13, bx + side * 3, by - 3);
  o.quadraticCurveTo(lerp(tx, bx, .55) - side * 4, lerp(ty, by, .55), tx, ty); o.closePath(); fillLine(ctx, o, vgrad(ctx, ty, by, C.red, C.redShade), lw * .7);
  ctx.save(); ctx.clip(p); ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.setLineDash([4.5, 4]);
  ctx.beginPath(); ctx.moveTo(tx - ux * 9, ty - uy * 9); ctx.quadraticCurveTo(lerp(tx, bx, .5) - side * 9 - ux * 4, lerp(ty, by, .5), bx - side * 8, by - 3); ctx.stroke(); ctx.restore();
  hand(ctx, X + ux * 3, hy + uy * 3, Math.atan2(uy, ux), side, hy < -112, lw * .85);
}
function sproutAhoge(ctx, k, lw) {
  const a = k.sprout.x * .5, tipx = 3 + Math.sin(a) * 24, tipy = -23 * Math.cos(a);
  ctx.save(); ctx.translate(-4, -101); ctx.lineCap = 'round';
  // The hair tuft her sprout grows from.
  const tuft = strand(-2, 4, Math.PI - .95 + a * .5, 22, 7, 6, .95, -3); fillLine(ctx, tuft, vgrad(ctx, -14, 4, C.hairLight, C.hair0), lw * .85, C.hairLine);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3 + lw * 1.5; ctx.beginPath(); ctx.moveTo(0, 3); ctx.quadraticCurveTo(-3, -12, tipx, tipy); ctx.stroke();
  ctx.strokeStyle = '#6DB85A'; ctx.lineWidth = 3; ctx.stroke();
  for (const [r, s] of [[-.32 + a * .9, 1], [Math.PI + .5 + a * .9, .84]]) {
    ctx.save(); ctx.translate(tipx, tipy); ctx.rotate(r); ctx.scale(s, s);
    const l = new Path2D(); l.moveTo(0, 0); l.bezierCurveTo(4, -11, 17, -12, 25, -2); l.bezierCurveTo(19, 8, 6, 9, 0, 0); l.closePath();
    fillLine(ctx, l, vgrad(ctx, -10, 8, '#C6F08A', C.leaf, C.leafDeep), lw * .9 / s); crescent(ctx, l, -1.5, 2.2, '#F2FFC9', .8);
    ctx.strokeStyle = C.leafDeep; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(2, 0); ctx.quadraticCurveTo(11, -3.4, 20, -1.8); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function backHair(ctx, k, lw) {
  const h = k.hair.x, h2 = k.hair2.x, up = clamp(k.lift.x, -.3, 1.4);
  for (const s of [-1, 1]) {
    // Low side tails, tied with a white paper cord.
    const p = strand(s * 38, -18, s * (.5 + up * 1.25) + h * .75, 70, 17, 30, h2 * .5 - s * .42 + s * up * .3, s * 9);
    fillLine(ctx, p, vgrad(ctx, -20, 48, C.hair2, C.hair1, C.hair0, C.hairTip), lw, C.hairLine);
    crescent(ctx, p, s * 5, -5, C.hairShade, .5); crescent(ctx, p, -2.6, 2, C.hairLight, s > 0 ? .85 : .3);
    ctx.save(); ctx.clip(p); ctx.strokeStyle = C.hairShade; ctx.lineWidth = 1.5; ctx.globalAlpha *= .7;
    ctx.beginPath(); ctx.moveTo(s * 38, -14); ctx.quadraticCurveTo(p.mid[0] - s * 4, p.mid[1], p.tip[0], p.tip[1]); ctx.stroke(); ctx.restore();
  }
  const b = new Path2D(); // the bob behind the neck
  b.moveTo(-49, -60); b.bezierCurveTo(-55, -36, -51, -16, -56 + h * 6, -5); b.quadraticCurveTo(-45 + h * 4, 3, -32 + h * 5, -1); b.quadraticCurveTo(-34 + h * 5, 5, -40 + h * 6, 8); b.quadraticCurveTo(-20 + h * 6, 11, 0 + h * 6, 7);
  b.quadraticCurveTo(20 + h * 6, 11, 40 + h * 6, 8); b.quadraticCurveTo(34 + h * 5, 5, 32 + h * 5, -1); b.quadraticCurveTo(45 + h * 4, 3, 56 + h * 6, -5); b.bezierCurveTo(51, -16, 55, -36, 49, -60); b.closePath();
  fillLine(ctx, b, vgrad(ctx, -60, 10, C.hairShade, C.hairShade, C.hair2, C.hair1), lw, C.hairLine);
}
function body(ctx, k, lw) {
  const c = k.cloth.x, c2 = k.cloth2.x, up = clamp(k.lift.x, -.3, 1.2), fl = 34 + up * 9, hem = -9 - up * 5;
  for (const s of [-1, 1]) { // tabi and zori
    ctx.save(); ctx.translate(s * 11 + c * 2, 0);
    const z = new Path2D(); z.roundRect(-10, -5, 20, 5.4, 2.6); fillLine(ctx, z, vgrad(ctx, -5, 1, '#F2C77F', '#A9643A'), lw * .85);
    const f = new Path2D(); f.moveTo(-8, -4.6); f.bezierCurveTo(-9, -13, -5, -17, 0, -17); f.bezierCurveTo(5, -17, 9, -13, 8, -4.6); f.closePath();
    fillLine(ctx, f, C.white, lw * .85); crescent(ctx, f, 0, -4, C.whiteShade, 1);
    ctx.strokeStyle = C.red; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-6.6, -6); ctx.quadraticCurveTo(0, -13, 6.6, -6); ctx.stroke(); ctx.restore();
  }
  // Hakama: a long bell of pleats.
  const sh = c2 * 13, wv = c * 5, p = new Path2D();
  p.moveTo(-16, -78); p.bezierCurveTo(-22, -58, -fl + sh * .4, -36, -fl - 2 + sh, hem);
  p.quadraticCurveTo(-fl * .72 + sh, hem + 6 + wv, -fl * .4 + sh, hem + 2); p.quadraticCurveTo(-fl * .12 + sh, hem + 6 - wv, 0 + sh, hem + 2.4);
  p.quadraticCurveTo(fl * .3 + sh, hem + 6 + wv, fl * .5 + sh, hem + 2); p.quadraticCurveTo(fl * .78 + sh, hem + 6 - wv, fl + 2 + sh, hem);
  p.bezierCurveTo(fl + sh * .4, -36, 22, -58, 16, -78); p.closePath();
  fillLine(ctx, p, vgrad(ctx, -80, -4, C.redShade, C.red, C.red, C.redLight), lw);
  ctx.save(); ctx.clip(p); // pleat shadows
  for (const [a, b, w0, w1, al] of [[-10, -.74, 2, 9, .5], [-3, -.2, 1.5, 9, .55], [5, .28, 1.5, 8, .5], [12, .74, 2, 10, .62]]) {
    ctx.fillStyle = C.redDeep; ctx.globalAlpha = al * .8; ctx.beginPath(); ctx.moveTo(a, -78); ctx.quadraticCurveTo(lerp(a, b * fl, .4), -44, b * fl + sh, 4);
    ctx.lineTo(b * fl + w1 + sh, 4); ctx.quadraticCurveTo(lerp(a + w0, b * fl + w1, .42), -44, a + w0, -78); ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,16,58,.42)'; ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(0, -80, 40, 13, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,.9)'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(-fl - 2 + sh, hem - 6); ctx.quadraticCurveTo(sh, hem + 3, fl + 2 + sh, hem - 6); ctx.stroke();
  ctx.fillStyle = '#FFDf9A'; // ivy leaves dyed above the hem
  for (const [u, r] of [[-.68, .5], [-.24, -.3], [.24, .4], [.7, -.4]]) { ctx.save(); ctx.translate(u * fl + sh, hem - 13 + Math.abs(u) * -1.6); ctx.rotate(r); ctx.globalAlpha = .92; ctx.beginPath(); ctx.moveTo(0, -4.6); ctx.quadraticCurveTo(4.6, -4.4, 4, .4); ctx.quadraticCurveTo(1.8, 3.6, 0, 4.4); ctx.quadraticCurveTo(-1.8, 3.6, -4, .4); ctx.quadraticCurveTo(-4.6, -4.4, 0, -4.6); ctx.fill(); ctx.restore(); }
  ctx.restore(); crescent(ctx, p, -3, 1.5, '#FFC08C', .85);
  // Kosode
  const o = new Path2D(); o.moveTo(-11, -108); o.bezierCurveTo(-18, -106, -20, -98, -18.5, -76); o.lineTo(18.5, -76); o.bezierCurveTo(20, -98, 18, -106, 11, -108); o.closePath();
  fillLine(ctx, o, C.white, lw); ctx.save(); ctx.clip(o);
  ctx.fillStyle = C.whiteShade; ctx.beginPath(); ctx.ellipse(-3, -109, 27, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = C.whiteShade; ctx.globalAlpha = .7; ctx.fillRect(-20, -100, 7, 26); ctx.globalAlpha = 1;
  const collar = (w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'miter'; ctx.beginPath(); ctx.moveTo(-10, -112); ctx.lineTo(3, -88); ctx.lineTo(1, -74); ctx.moveTo(11, -112); ctx.lineTo(0, -90); ctx.lineTo(-9, -76); ctx.stroke(); };
  collar(10.4, C.whiteDeep); collar(8.6, C.white); collar(3.4, C.red);
  ctx.restore();
  // Waist sash with a small front bow
  const sash = new Path2D(); sash.roundRect(-19, -82, 38, 8, 3); fillLine(ctx, sash, vgrad(ctx, -82, -74, C.redLight, C.redShade), lw * .8);
  for (const s of [-1, 1]) {
    const t = strand(s * 2, -77, s * .2 + c2 * .5, 34, 5, 8, c2 * .3, s * 2, 3); fillLine(ctx, t, vgrad(ctx, -78, -44, C.white, '#F4F1FA', C.whiteShade), lw * .75);
    const l = new Path2D(); l.moveTo(0, -78); l.bezierCurveTo(s * 5, -89, s * 17, -88, s * 16, -79); l.bezierCurveTo(s * 15, -71, s * 5, -72, 0, -78); l.closePath(); fillLine(ctx, l, C.white, lw * .8); crescent(ctx, l, 0, -3, C.whiteShade, 1);
  }
  const kn = new Path2D(); kn.roundRect(-4, -82.5, 8, 9, 3); fillLine(ctx, kn, C.gold, lw * .8);
}

function head(ctx, k, lw) {
  const m = MOODS[k.mood], tn = clamp(k.turn.x, -1, 1), fx = tn * 6.4, h = k.hair.x, puff = k.puff.x;
  const age = k.t - k.moodAt, face = new Path2D(), pf = puff * 6.5;
  face.moveTo(-44, -54); face.bezierCurveTo(-47 - pf, -31, -42 - pf, -9 + puff, -22 + fx * .3, -1.6); face.quadraticCurveTo(-9 + fx * .5, 3.4, fx * .6, 3.4);
  face.quadraticCurveTo(9 + fx * .5, 3.4, 22 + fx * .3, -1.6); face.bezierCurveTo(42 + pf, -9 + puff, 47 + pf, -31, 44, -54);
  face.bezierCurveTo(44, -84, 22, -96, 0, -96); face.bezierCurveTo(-22, -96, -44, -84, -44, -54); face.closePath();
  fillLine(ctx, face, vgrad(ctx, -60, 4, '#FFF3EA', C.skin, '#FFE3D4'), lw);
  crescent(ctx, face, 5, -4, C.skinShade, .55);
  // Shade that the fringe drops on the forehead.
  ctx.save(); ctx.clip(face); ctx.fillStyle = C.skinShade; ctx.globalAlpha = .85;
  ctx.beginPath(); ctx.moveTo(-50, -100); ctx.lineTo(50, -100); ctx.lineTo(50, -44); ctx.quadraticCurveTo(30, -50, 16, -46); ctx.quadraticCurveTo(2, -52, -14, -46); ctx.quadraticCurveTo(-34, -48, -50, -36); ctx.fill();
  ctx.globalAlpha = 1;
  const warm = k.mood === 'sleep' ? .5 : ['clean', 'cheer', 'record', 'pout', 'title'].includes(k.mood) ? .95 : .7;
  for (const s of [-1, 1]) {
    const bx = s * 30 + fx * 1.1, g = ctx.createRadialGradient(bx, -11, 0, bx, -11, 13);
    g.addColorStop(0, `rgba(255,122,120,${.62 * warm})`); g.addColorStop(.5, `rgba(255,132,128,${.4 * warm})`); g.addColorStop(1, 'rgba(255,140,132,0)');
    ctx.fillStyle = g; ctx.fillRect(bx - 14, -25, 28, 28);
    ctx.strokeStyle = `rgba(232,84,92,${.6 * warm})`; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
    for (const q of [-3.6, 0, 3.6]) { ctx.moveTo(bx + q + 1, -11.6); ctx.lineTo(bx + q - 1, -7.8); } ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(bx + 5, -14.6, 2.2, 1.2, -.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
  if (puff > .1) for (const s of [-1, 1]) { ctx.save(); ctx.clip(face); ctx.globalAlpha *= puff; const px = s * 35 + fx, g = ctx.createRadialGradient(px, -10, 0, px, -10, 15); g.addColorStop(0, 'rgba(255,120,120,.62)'); g.addColorStop(.7, 'rgba(255,134,130,.3)'); g.addColorStop(1, 'rgba(255,140,132,0)'); ctx.fillStyle = g; ctx.fillRect(px - 16, -26, 32, 32); ctx.restore(); }
  const blink = k.t - k.blinkAt < .13 && ['open', 'focus', 'teary', 'sparkle'].includes(m.eyes);
  for (const s of [-1, 1]) {
    let type = blink ? 'closed' : m.eyes;
    if (type === 'wink') type = s < 0 ? 'open' : 'happy';
    ctx.save(); ctx.translate(s * 21 + fx, -29); ctx.scale(1.2, 1.17); eye(ctx, 0, 0, s, 1 - .1 * Math.max(0, s * tn), type, k.t, lw / 1.18); ctx.restore();
  }
  ctx.fillStyle = 'rgba(224,120,104,.85)'; ctx.beginPath(); ctx.ellipse(fx * 1.35, -15.6, 1.4, .9, 0, 0, TAU); ctx.fill();
  mouth(ctx, fx * 1.25, -8.2, m.mouth, k.t, lw);

  // Side locks in front of the cheeks
  for (const s of [-1, 1]) {
    const p = strand(s * 45, -70, s * .02 + h * .4 + s * clamp(k.lift.x, 0, 1) * .8, 76, 12, 16, h * .5 - s * .13, s * 3.4);
    fillLine(ctx, p, vgrad(ctx, -66, 6, C.hair0, C.hair1, C.hair0, C.hairTip), lw, C.hairLine); crescent(ctx, p, s * 4, -2, C.hairShade, .45); crescent(ctx, p, -2, 1, C.hairLight, .8);
    ctx.save(); ctx.clip(p); // paper cord
    ctx.strokeStyle = C.white; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(p.mid[0] - 14, p.mid[1] + 3); ctx.lineTo(p.mid[0] + 14, p.mid[1]); ctx.stroke();
    ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.mid[0] - 14, p.mid[1] + 3); ctx.lineTo(p.mid[0] + 14, p.mid[1]); ctx.stroke(); ctx.restore();
  }
  // Fringe: a soft crown cut into swept locks, then light and shade inside it.
  const b = new Path2D(), g = h * 2.6;
  b.moveTo(-51, -50); b.bezierCurveTo(-59, -82, -38, -108, -3, -108.5); b.bezierCurveTo(39, -108.5, 59, -82, 51, -50);
  b.bezierCurveTo(52, -40, 51, -31, 45 + g, -23); b.bezierCurveTo(46, -36, 42, -49, 36, -58);
  b.bezierCurveTo(37, -49, 35, -41, 29.5 + g, -36); b.bezierCurveTo(29, -48, 25, -57, 18, -65);
  b.bezierCurveTo(19, -56, 18, -48, 12.5 + g, -43); b.bezierCurveTo(12, -51, 9, -58, 5, -64);
  b.bezierCurveTo(6, -51, 3, -40, -5.5 + g, -33.5); b.bezierCurveTo(-3.6, -44, -5, -55, -10, -65);
  b.bezierCurveTo(-11, -55, -15, -46, -22.5 + g, -41.5); b.bezierCurveTo(-20, -50, -21, -57, -23, -63);
  b.bezierCurveTo(-25, -51, -29, -42, -36 + g, -36); b.bezierCurveTo(-34, -46, -35, -52, -37, -58);
  b.bezierCurveTo(-41, -46, -44, -34, -46 + g, -23); b.bezierCurveTo(-52, -31, -52, -40, -51, -50); b.closePath();
  fillLine(ctx, b, vgrad(ctx, -108, -26, C.hair1, C.hair0, C.hair0, C.hairTip), lw, C.hairLine);
  ctx.save(); ctx.clip(b);
  // Cel shade: the side turned from the light, and a wedge under every lock.
  ctx.fillStyle = C.hair2; ctx.globalAlpha = .5; ctx.beginPath(); ctx.moveTo(-64, -10); ctx.lineTo(-64, -112); ctx.lineTo(-26, -112); ctx.bezierCurveTo(-49, -98, -46, -62, -43, -10); ctx.fill();
  ctx.globalAlpha = .62;
  for (const [x0, cx, cy, x1, y1, w] of [[-7, -36, -92, -37.6, -52, 5], [-6, -23, -90, -23.6, -56, 5], [-4, -10, -88, -10.6, -57, 5], [0, 5, -88, 5.4, -56, 5], [3, 18, -90, 18.6, -57, 5], [6, 36, -92, 36.8, -51, 5]]) {
    ctx.beginPath(); ctx.moveTo(x0, -106); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.lineTo(x1 + (x1 < 0 ? 1 : -1) * 1, y1 - 2); ctx.quadraticCurveTo(cx + w * .8, cy + 14, x0, -106); ctx.fill();
  }
  // Angel ring: broken by the parting, pointed teeth below.
  ctx.globalAlpha = 1; ctx.fillStyle = vgrad(ctx, -92, -70, '#FFF0CF', C.hairLight, '#F0A578');
  const ring = [[-42, -68], [-38, -76, -33.5, -70], [-30, -82, -25, -74], [-22, -86, -13.5, -72], [-9, -86, -3.6, -75.6], [-2, -86, 2, -73.6], [9, -87, 16, -72.6], [21, -85, 26, -73.6], [31, -80, 35, -69.6], [38, -76, 43, -67]];
  ctx.beginPath(); ctx.moveTo(ring[0][0], ring[0][1]); for (const q of ring.slice(1)) ctx.quadraticCurveTo(q[0], q[1], q[2], q[3]);
  ctx.bezierCurveTo(34, -85, 16, -91, 0, -91); ctx.bezierCurveTo(-16, -91, -34, -85, -42, -68); ctx.fill();
  ctx.restore();
  crescent(ctx, b, -2.6, 2.6, '#FFE9BE', .9);
  // Brows sit over the fringe, as drawn animation does.
  ctx.strokeStyle = C.hairLine; ctx.lineWidth = Math.max(2, lw * .8); ctx.lineCap = 'round'; ctx.globalAlpha *= .8;
  for (const s of [-1, 1]) { const by = -52 - Math.max(0, m.brow) * 5; ctx.beginPath(); ctx.moveTo(s * 14 + fx, by - m.brow * -4 - (m.brow > 0 ? m.brow * 4 : 0)); ctx.quadraticCurveTo(s * 21 + fx, by - 3, s * 27 + fx, by + (m.brow < 0 ? -2 : 1.4)); ctx.stroke(); }
  ctx.globalAlpha /= .8;
  bow(ctx, 39, -92, .92, .42, lw, k.hair2.x * .8 - .1, k.hair2.x * .9 + .1, k.bell.x);
  sproutAhoge(ctx, k, lw);
  if (k.mood === 'fall' || k.mood === 'edge') { // flying sweat drops
    ctx.fillStyle = '#D6F3FF'; ctx.strokeStyle = '#4C7FB0'; ctx.lineWidth = lw * .6;
    for (const [x, y, r] of [[-60, -84, -.8], [-66, -62, -1.2], [66, -56, 1.2]]) { const u = (age * 1.9 + x * .01) % 1; ctx.save(); ctx.translate(x + r * 9 * u, y - 5 * u); ctx.rotate(r); ctx.globalAlpha *= 1 - u * .7; ctx.beginPath(); ctx.moveTo(0, -8); ctx.bezierCurveTo(5, -1, 4, 5, 0, 5); ctx.bezierCurveTo(-4, 5, -5, -1, 0, -8); ctx.fill(); ctx.stroke(); ctx.restore(); }
  }
  if (k.mood === 'sleep') { // sleep bubble
    const r = 7 + Math.sin(k.t * 1.6) * 2.6; ctx.fillStyle = 'rgba(214,240,255,.72)'; ctx.strokeStyle = 'rgba(92,140,190,.9)'; ctx.lineWidth = lw * .6; ctx.beginPath(); ctx.arc(12 + r * .7, -12 + r * .3, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.ellipse(10 + r * .6, -14, r * .22, r * .3, .5, 0, TAU); ctx.fill();
  }
}

/** Draws こはる with her soles at (x, y). */
export function drawKoharu(ctx, k, {x, y, H, lean = 0, alpha = 1, flip = 1}) {
  const s = H / UNITS, lw = clamp(1 + H * .0042, 1.2, 4) / s;
  const sq = clamp(k.squash.x, -.3, .3), idle = ['idle', 'title', 'sleep', 'pout'].includes(k.mood) ? Math.sin(k.t * 2.1) * .012 : 0;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.translate(x, y); ctx.rotate(lean); ctx.scale(s * flip * (1 + sq * .8 - idle), s * (1 - sq + idle));
  const headAt = () => { ctx.translate(0, -101 - idle * 90); ctx.rotate(k.tilt.x + k.hair.x * -.05); ctx.scale(1.07, 1.07); };
  ctx.save(); headAt(); backHair(ctx, k, lw); ctx.restore();
  body(ctx, k, lw);
  sleeve(ctx, -1, k.lx.x, k.ly.x, k, lw); sleeve(ctx, 1, k.rx.x, k.ry.x, k, lw);
  ctx.save(); headAt(); head(ctx, k, lw); ctx.restore();
  ctx.restore();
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
  for (let i = 0; i <= 5; i++) { const u = i / 5; hem.push([lerp(-30, 30, u) + sk, 54 + Math.sin(t * 3 + i * 1.3) * 2.6 - Math.abs(u - .5) * 11]); }
  p.moveTo(-11, 20); p.bezierCurveTo(-19, 30, -27 + sk * .6, 42, hem[0][0], hem[0][1]);
  for (let i = 1; i <= 5; i++) { const [ax, ay] = hem[i - 1], [bx, by] = hem[i]; p.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 9, bx, by); }
  p.bezierCurveTo(27 + sk * .6, 42, 19, 30, 11, 20); p.closePath();
  fillLine(ctx, p, vgrad(ctx, 18, 66, '#EEF0FB', C.white, C.white), lw);
  ctx.save(); ctx.clip(p); ctx.fillStyle = C.whiteShade; ctx.globalAlpha *= .85;
  for (const [i, w] of [[0, 9], [1, 6], [3, 7], [4, 6]]) { const [hx, hy] = hem[i]; ctx.beginPath(); ctx.moveTo(lerp(-6, 6, i / 5), 20); ctx.quadraticCurveTo(hx * .6, 42, hx + 2, hy + 8); ctx.lineTo(hx + w + 4, hy + 8); ctx.quadraticCurveTo(hx * .6 + 5, 42, lerp(-6, 6, i / 5) + 2, 20); ctx.fill(); }
  ctx.restore(); crescent(ctx, p, -2.4, 1, '#FFF0C8', 1);
  // Head
  const hd = new Path2D(); hd.moveTo(-28, -2); hd.bezierCurveTo(-29, -23, -15, -31, 0, -31); hd.bezierCurveTo(15, -31, 29, -23, 28, -2); hd.bezierCurveTo(27, 14, 14, 22, 0, 22); hd.bezierCurveTo(-14, 22, -27, 14, -28, -2); hd.closePath();
  fillLine(ctx, hd, C.white, lw); crescent(ctx, hd, 6, -7, C.whiteShade, .8); crescent(ctx, hd, -2.6, 3, '#FFF0C8', 1);
  // A curl of cloth on top, tied by a tiny leaf
  const cu = strand(0, -29, Math.PI + .5 + a * .5, 15, 9, 8, -1.5, 2); fillLine(ctx, cu, C.white, lw * .9);
  // Collar cord, bow and bell
  const nk = new Path2D(); nk.roundRect(-14, 17, 28, 7, 3.5); fillLine(ctx, nk, vgrad(ctx, 17, 24, C.redLight, C.redShade), lw * .85);
  for (const sd of [-1, 1]) { const l = new Path2D(); l.moveTo(0, 21); l.bezierCurveTo(sd * 6, 12, sd * 18, 13, sd * 17, 21); l.bezierCurveTo(sd * 16, 29, sd * 5, 28, 0, 21); l.closePath(); fillLine(ctx, l, C.red, lw * .85); crescent(ctx, l, -1.4, 2, '#FFC39B', .8); }
  jingle(ctx, 0, 23, 5.6, a * 2, lw * .85);
  // Face
  const f = look * 4, mood = r.mood, blink = (t % 3.7) < .12;
  for (const sd of [-1, 1]) {
    const ex = sd * 10.5 + f, g = ctx.createRadialGradient(ex + sd * 7, 5, 0, ex + sd * 7, 5, 6.5); g.addColorStop(0, 'rgba(255,122,120,.7)'); g.addColorStop(1, 'rgba(255,140,130,0)'); ctx.fillStyle = g; ctx.fillRect(ex + sd * 7 - 7, -2, 14, 14);
    ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink; ctx.lineWidth = 2.6;
    if (mood === 'happy') { ctx.beginPath(); ctx.moveTo(ex - 4.4, -1); ctx.quadraticCurveTo(ex, -7.4, ex + 4.4, -1); ctx.stroke(); }
    else if (mood === 'sleep' || blink) { ctx.beginPath(); ctx.moveTo(ex - 4, -3); ctx.quadraticCurveTo(ex, .6, ex + 4, -3); ctx.stroke(); }
    else if (mood === 'panic') { ctx.beginPath(); ctx.moveTo(ex + sd * 3.6, -7); ctx.lineTo(ex - sd * 3, -3.4); ctx.lineTo(ex + sd * 3.6, .2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.ellipse(ex, -3, 3.4, 4.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.arc(ex - 1, -5, 1.5, 0, TAU); ctx.arc(ex + 1.3, -1, .8, 0, TAU); ctx.fill(); }
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
  if (mood === 'panic') { ctx.ellipse(f * 1.2, 6.4, 2.6, 3.2, 0, 0, TAU); ctx.fillStyle = '#A02B45'; ctx.fill(); ctx.stroke(); }
  else if (mood === 'happy') { ctx.moveTo(-4.4 + f * 1.2, 3); ctx.quadraticCurveTo(f * 1.2, 5, 4.4 + f * 1.2, 3); ctx.quadraticCurveTo(3.4 + f * 1.2, 9.4, f * 1.2, 9.4); ctx.quadraticCurveTo(-3.4 + f * 1.2, 9.4, -4.4 + f * 1.2, 3); ctx.closePath(); ctx.fillStyle = '#C23A50'; ctx.fill(); ctx.stroke(); }
  else { ctx.moveTo(-3.6 + f * 1.2, 3); ctx.quadraticCurveTo(-1.8 + f * 1.2, 5.6, f * 1.2, 3.6); ctx.quadraticCurveTo(1.8 + f * 1.2, 5.6, 3.6 + f * 1.2, 3); ctx.stroke(); }
  ctx.restore();
}
