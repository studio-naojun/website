/**
 * てるこ: a small girl under a round てるてる坊主 hood. Flat shapes, one soft outline, dot eyes.
 * Everything is drawn from vectors in a box 100 units tall, feet at (0, 0), so she stays
 * crisp from 44 px on a leaf to the title. The small bird of the game lives here too.
 */
import {HOODS} from './hoods.mjs?v=20261226-teruko-a';
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const INK = '#51465F', RED = '#D9402F', DEEP = '#B4302A', SKIN = '#FFE8D6', HAIR = '#5A4348';

const spring = () => ({x: 0, v: 0});
function pull(s, to, k, c, dt) { for (let left = dt; left > 0; left -= .008) { const d = Math.min(left, .008); s.v += ((to - s.x) * k - s.v * c) * d; s.x += s.v * d; } }
export function createTeruko() { return {t: 0, mood: 'idle', moodAt: 0, dir: 1, squash: spring(), hem: spring(), arm: spring(), look: spring(), up: spring(), px: null, py: null, blinkAt: -9, nextBlink: 2.4}; }
export function setMood(k, mood, dir = k.dir) { k.dir = dir; if (k.mood !== mood) { k.mood = mood; k.moodAt = k.t; } }
export const kick = (k, v) => { k.squash.v += v; };
const ARMS = {idle: 0, grow: .35, swing: 1, land: .3, perfect: 1.25, edge: .95, fall: .7, quiet: 0, title: 0, sleep: 0};
export function stepTeruko(k, dtMs, {x, y, H, reduced = false}) {
  const dt = Math.min(dtMs, 60) / 1000; k.t += dt; if (k.px === null) { k.px = x; k.py = y; }
  const vx = dt ? (x - k.px) / dt / H : 0, vy = dt ? (y - k.py) / dt / H : 0; k.px = x; k.py = y; k.reduced = reduced;
  pull(k.squash, 0, 240, 13, dt); pull(k.hem, reduced ? 0 : clamp(-vx * .12, -.5, .5), 120, 11, dt); pull(k.arm, ARMS[k.mood] ?? 0, 210, 20, dt);
  pull(k.look, k.mood === 'quiet' || k.mood === 'title' ? 0 : k.dir, 90, 16, dt); pull(k.up, k.mood === 'grow' ? 1 : k.mood === 'swing' ? -.4 : 0, 120, 18, dt); k.vy = reduced ? 0 : clamp(vy, -6, 6);
  if (k.t > k.nextBlink) { k.blinkAt = k.t; k.nextBlink = k.t + 2.2 + ((k.t * 7919) % 1) * 2.6; }
}
/** A still pose for cards and pickers. */
export function poseTeruko(mood, over = {}) { const k = createTeruko(); Object.assign(k, {mood, t: 5, moodAt: 0, nextBlink: 1e9}, over); k.arm.x = ARMS[mood] ?? 0; return k; }

const HEAD = new Map();
function headPath() {
  if (HEAD.has('h')) return HEAD.get('h');
  const p = new Path2D(); // round, a little heavier at the cheeks, drawn into the neck
  p.moveTo(-9, -37); p.bezierCurveTo(-24, -38, -33, -48, -33, -62); p.bezierCurveTo(-33, -80, -19, -92, 0, -92); p.bezierCurveTo(19, -92, 33, -80, 33, -62); p.bezierCurveTo(33, -48, 24, -38, 9, -37); p.closePath();
  HEAD.set('h', p); return p;
}
function star(g, x, y, r, n = 5, q = .45) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, s = i % 2 ? r * q : r; g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } g.closePath(); g.fill(); }
/** Hood patterns: a few large marks that still read at 48 px. Drawn inside the hood shape only. */
const ART = {
  cloud(g) { for (const [x, y, s] of [[-19, -80, 1], [17, -84, .85], [27, -60, .7], [-28, -52, .7]]) { g.beginPath(); g.arc(x - 5 * s, y, 4 * s, 0, TAU); g.arc(x + 1 * s, y - 2 * s, 5.4 * s, 0, TAU); g.arc(x + 7 * s, y, 4 * s, 0, TAU); g.fill(); } },
  dots(g) { for (const [x, y] of [[-10, -85], [10, -86], [-24, -74], [24, -75], [0, -80], [-29, -58], [29, -58], [-23, -44], [23, -44]]) { g.beginPath(); g.arc(x, y, 3.3, 0, TAU); g.fill(); } },
  leaf(g) { for (const [x, y, a] of [[-20, -80, -.7], [4, -86, .5], [23, -77, .9], [-29, -57, -.2], [29, -55, .3]]) { g.save(); g.translate(x, y); g.rotate(a); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo(s * 1, -5, s * 8, -5); g.quadraticCurveTo(s * 8, 3, 0, 4); g.fill(); } g.restore(); } },
  flower(g) { for (const [x, y] of [[-20, -79], [2, -86], [23, -78], [-29, -56], [29, -56]]) { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + Math.cos(i * TAU / 4 + .78) * 3.2, y + Math.sin(i * TAU / 4 + .78) * 3.2, 3, 0, TAU); g.fill(); } } },
  wing(g) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 34, -70); g.quadraticCurveTo(s * 23, -62, s * 25, -50); g.quadraticCurveTo(s * 32, -46, s * 34, -52); g.fill(); } },
  bands(g, h) { g.fillRect(-40, -78, 80, 7); g.fillStyle = '#F9D3AC'; g.fillRect(-40, -92, 80, 7); g.fillStyle = h.ink; g.fillRect(-40, -52, 80, 16); },
  petal(g) { for (const [x, y, a] of [[-19, -82, .3], [8, -86, 1.2], [24, -74, 2], [-29, -62, 2.6], [28, -52, .6], [-24, -45, 1.7]]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 5); g.bezierCurveTo(-5.5, 1, -4, -5, -1.2, -4.6); g.lineTo(0, -3); g.lineTo(1.2, -4.6); g.bezierCurveTo(4, -5, 5.5, 1, 0, 5); g.fill(); g.restore(); } },
  stripes(g) { for (const x of [-27, -13.5, 0, 13.5, 27]) { g.beginPath(); g.moveTo(x * .1 - 1, -95); g.quadraticCurveTo(x * 1.25 - 4, -78, x * 1.18 - 3, -36); g.lineTo(x * 1.18 + 3, -36); g.quadraticCurveTo(x * 1.25 + 4, -78, x * .1 + 1, -95); g.fill(); } },
  stars(g) { for (const [x, y, r] of [[-19, -80, 4.6], [6, -86, 3.4], [23, -77, 4.8], [-29, -58, 3.4], [29, -56, 3.2], [-23, -45, 3]]) star(g, x, y, r); },
  rainbow(g) { ['#EE8F7F', '#F6C56F', '#A9CF8B', '#8FC3DD'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 3.6; g.beginPath(); g.ellipse(0, -62, 31.5 - i * 3.4, 28.4 - i * 3.3, 0, Math.PI, TAU); g.stroke(); }); },
  sun(g) { g.beginPath(); g.arc(0, -84, 5, 0, TAU); g.fill(); for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + .2; g.save(); g.translate(0, -84); g.rotate(a); g.fillRect(7, -1.1, 26, 2.2); g.restore(); } }
};

/** x, y: her feet. H: height in CSS px. lean: radians around her feet. */
export function drawTeruko(ctx, k, {x, y, H, lean = 0, hood = HOODS[0], shadow = 0}) {
  const u = H / 100, t = k.reduced ? 0 : k.t, since = k.t - k.moodAt, m = k.mood, lw = Math.max(1.7, 1.2 / u), arm = k.arm.x, g = ctx;
  const calm = m === 'idle' || m === 'title' || m === 'quiet' || m === 'sleep', breath = calm ? Math.sin(t * (m === 'quiet' ? 1.3 : 2.4)) * .012 : m === 'grow' ? Math.sin(t * 38) * .005 : 0;
  const sq = clamp(k.squash.x, -.3, .3) + breath + (m === 'grow' ? -.045 : 0) - clamp((k.vy || 0) * .02, -.1, .1), hop = k.reduced ? 0 : m === 'perfect' ? Math.sin(Math.PI * clamp(since / .34, 0, 1)) * 17 : m === 'land' ? Math.sin(Math.PI * clamp(since / .22, 0, 1)) * 6 : 0;
  const tilt = m === 'edge' && !k.reduced ? Math.sin(since * 15) * .13 * Math.exp(-since * 2.6) : 0;
  if (shadow > 0) { g.save(); g.globalAlpha *= .2 * shadow; g.fillStyle = '#23304A'; g.beginPath(); g.ellipse(x, y + 1.2, H * (.2 - hop * .004), H * .028, 0, 0, TAU); g.fill(); g.restore(); }
  g.save(); g.translate(x, y - hop * u); g.rotate(lean + tilt); g.scale(u * (1 + sq * .8), u * (1 - sq)); g.lineJoin = g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = INK;
  const drift = k.hem.x * 16, puff = m === 'fall' ? 7 : 0, flut = calm || k.reduced ? 0 : Math.sin(t * 17) * 1.2, look = k.look.x, up = k.up.x;

  // feet, then the short red hem
  const kickLeg = m === 'perfect' && since < .34 || m === 'fall' ? 1 : 0;
  g.fillStyle = SKIN; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * (6.6 + kickLeg * 1.4), -3.4 - (kickLeg && s === k.dir ? 2.6 : 0), 4.8, 3.6, 0, 0, TAU); g.fill(); g.stroke(); }
  g.fillStyle = RED; g.beginPath(); g.moveTo(-13, -25); g.lineTo(13, -25); g.quadraticCurveTo(17 + drift * .5, -14, 18 + drift * .7, -8.4); g.quadraticCurveTo(drift * .7, -4.6, -18 + drift * .7, -8.4); g.quadraticCurveTo(-17 + drift * .5, -14, -13, -25); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = DEEP; g.lineWidth = lw * .7; g.beginPath(); for (const s of [-6, 6]) { g.moveTo(s, -20); g.lineTo(s * 1.25 + drift * .6, -8); } g.stroke(); g.strokeStyle = INK; g.lineWidth = lw;

  // hands peek out only when she reaches for balance or is glad
  if (arm > .12) for (const s of [-1, 1]) { const a = clamp(arm, 0, 1.4); const hx = s * lerp(15, 26, Math.min(1, a)), hy = lerp(-26, -31, a) - Math.max(0, a - .9) * 30; g.fillStyle = SKIN; g.beginPath(); g.arc(hx, hy, 3.7, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(s * 9, -35); g.lineTo(hx - s * 6, hy + .8 + Math.max(0, a - .9) * 6); g.lineWidth = 7.6 + lw * 2; g.stroke(); g.strokeStyle = hood.base; g.lineWidth = 7.6; g.stroke(); g.strokeStyle = INK; g.lineWidth = lw; }

  // cape
  const w = 21 + puff + arm * 3.5, hy = -17 - puff - arm * 3; const cape = new Path2D(); g.fillStyle = hood.base; cape.moveTo(-9, -42); cape.quadraticCurveTo(-15, -34, -w + drift, hy + flut);
  for (let i = 0; i < 4; i++) { const a = lerp(-w, w, i / 4) + drift, b = lerp(-w, w, (i + 1) / 4) + drift; cape.quadraticCurveTo((a + b) / 2, hy + 6.4 - flut * (i % 2 ? 1 : -1) * .5, b, hy - (i === 3 ? flut : 0)); } cape.quadraticCurveTo(15, -34, 9, -42); cape.closePath(); g.fill(cape);
  g.save(); g.clip(cape); g.fillStyle = hood.shade; g.globalAlpha *= .8; g.beginPath(); g.moveTo(-12, -42); g.lineTo(12, -42); g.lineTo(20, -33.5); g.quadraticCurveTo(0, -30.5, -20, -33.5); g.fill(); g.restore(); g.stroke(cape);
  g.strokeStyle = hood.shade; g.lineWidth = lw * .8; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(s * 5, -31); g.quadraticCurveTo(s * 7, -26, s * w * .46 + drift * .7, hy + .5); } g.stroke(); g.strokeStyle = INK; g.lineWidth = lw;

  // everything above the neck nods together
  g.save(); g.translate(0, -40); g.rotate(-k.hem.x * .16 - lean * .3 + (m === 'title' ? Math.sin(t * 1.1) * .03 : m === 'quiet' ? .06 : m === 'grow' ? -look * .02 : 0)); g.translate(0, 40);
  // the gathered knot on top
  g.fillStyle = hood.knot; g.save(); g.translate(0, -91); g.rotate(-k.hem.x * .7 + (calm ? Math.sin(t * 1.7) * .05 : 0)); g.beginPath(); g.moveTo(-4, 2); g.bezierCurveTo(-5.5, -3, -11, -7, -8, -10.4); g.quadraticCurveTo(-4, -9, -1.6, -11.4); g.quadraticCurveTo(2, -9.4, 6.4, -11); g.bezierCurveTo(10, -7, 5, -3, 4, 2); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = RED; g.lineWidth = lw * 1.25; g.beginPath(); g.moveTo(-4.6, .2); g.quadraticCurveTo(0, 1.8, 4.6, .2); g.stroke(); g.restore(); g.lineWidth = lw; g.strokeStyle = INK;
  const hp = headPath(); g.fillStyle = hood.base; g.fill(hp); g.save(); g.clip(hp);
  if (hood.art) { g.fillStyle = hood.ink; ART[hood.art](g, hood); }
  g.fillStyle = hood.shade; g.globalAlpha *= .55; g.beginPath(); g.moveTo(-36, -52); g.bezierCurveTo(-26, -38, 26, -38, 36, -52); g.lineTo(36, -30); g.lineTo(-36, -30); g.fill(); g.restore(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke(hp);

  // face: she turns by sliding it inside the hood
  const fx = look * 2.6, fy = -up * 1.8; g.save(); g.translate(fx, fy); const face = new Path2D(); face.moveTo(-22, -60); face.bezierCurveTo(-22, -74, -12, -79.5, 0, -79.5); face.bezierCurveTo(12, -79.5, 22, -74, 22, -60); face.bezierCurveTo(22, -48.5, 13, -43, 0, -43); face.bezierCurveTo(-13, -43, -22, -48.5, -22, -60); face.closePath();
  g.fillStyle = SKIN; g.fill(face); g.save(); g.clip(face); g.fillStyle = HAIR; g.beginPath(); g.moveTo(-24, -82); g.lineTo(24, -82); g.lineTo(23.5, -61); g.quadraticCurveTo(18.6, -65, 17.4, -70.4); g.quadraticCurveTo(12, -66.2, 6.4, -67.4); g.lineTo(5, -71.4); g.quadraticCurveTo(-4, -66, -16.6, -69.2); g.quadraticCurveTo(-18.4, -64.6, -23.5, -61); g.closePath(); g.fill(); g.restore();
  g.lineWidth = lw * .85; g.stroke(face);
  g.save(); g.translate(look * 1.7, -up * 1.6);
  g.fillStyle = '#F6A9A0'; g.globalAlpha *= m === 'perfect' ? .85 : .55; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 14.2, -52.4, 3.5, 2.3, 0, 0, TAU); g.fill(); } g.restore();
  g.translate(look * 1.9, -up * 1.6); g.strokeStyle = g.fillStyle = '#3B2E3C'; g.lineWidth = Math.max(1.9, 1.1 / u);
  const ey = -57.6, ex = 8.8, blink = k.t - k.blinkAt < .12 || m === 'sleep';
  const arc = (bend, w2 = 3.7) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * ex - w2, ey + (bend < 0 ? 1.4 : -.6)); g.quadraticCurveTo(s * ex, ey + bend * 4, s * ex + w2, ey + (bend < 0 ? 1.4 : -.6)); g.stroke(); } };
  if (m === 'quiet' || m === 'fall') { // eyes closed, brows a little raised in the middle: at peace, and sad
    arc(1); g.lineWidth *= .66; g.globalAlpha *= .5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * (ex + 3), ey - 5.6); g.lineTo(s * (ex - 2.2), ey - 6.9); g.stroke(); } g.globalAlpha /= .5; g.lineWidth /= .66;
    g.beginPath(); g.moveTo(-2.4, -50.4); g.quadraticCurveTo(0, -48.9, 2.4, -50.4); g.stroke();
  } else {
    if (m === 'perfect') arc(-1); else if (blink) arc(.55); else for (const s of [-1, 1]) { const r = m === 'edge' ? 1.12 : 1; g.beginPath(); g.ellipse(s * ex, ey, 2.55 * r, 3.3 * r, 0, 0, TAU); g.fill(); g.save(); g.fillStyle = '#FFF'; g.beginPath(); g.arc(s * ex + .8, ey - 1.2, .85, 0, TAU); g.fill(); g.restore(); }
    if (m === 'edge' || m === 'swing') { g.beginPath(); g.ellipse(0, -49.6, 1.7, m === 'edge' ? 2.1 : 1.5, 0, 0, TAU); g.fill(); }
    else if (m === 'perfect') { g.fillStyle = '#C8473F'; g.beginPath(); g.moveTo(-3.4, -51.6); g.quadraticCurveTo(0, -45.4, 3.4, -51.6); g.closePath(); g.fill(); g.lineWidth *= .7; g.stroke(); }
    else if (m === 'grow') { g.beginPath(); g.moveTo(-2, -50.5); g.quadraticCurveTo(0, -49, 2, -50.5); g.stroke(); }
    else { g.beginPath(); g.moveTo(-3, -51); g.quadraticCurveTo(0, -48.2, 3, -51); g.stroke(); }
  }
  g.restore(); g.restore();

  // the red ribbon at her neck
  const rb = drift * .6 + flut * .6; g.lineWidth = lw * .85; g.strokeStyle = INK; g.fillStyle = RED; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -38.5); g.lineTo(s * 7 + rb, -26); g.lineTo(s * 2.4 + rb, -27.6); g.closePath(); g.fill(); g.stroke(); }
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -39); g.bezierCurveTo(s * 5, -46, s * 13, -46, s * 12, -39.4); g.bezierCurveTo(s * 13, -33.4, s * 5, -33, 0, -39); g.fill(); g.stroke(); }
  g.fillStyle = DEEP; g.beginPath(); g.ellipse(0, -39, 3, 3.3, 0, 0, TAU); g.fill(); g.stroke();
  g.restore();
}

/** The small bird: round, cream and brown. flap 0..1 while flying; perched when flap is 0. */
export function drawBird(ctx, x, y, s, {dir = 1, flap = 0, t = 0, glow = 0} = {}) {
  const g = ctx; g.save(); g.translate(x, y); g.scale(s * dir, s); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(.9, 1.2 / s);
  if (glow > 0) { const r = g.createRadialGradient(0, -5, 0, 0, -5, 17); r.addColorStop(0, `rgba(255,240,180,${.85 * glow})`); r.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = r; g.fillRect(-18, -23, 36, 36); }
  g.translate(0, flap ? Math.sin(t * .02) * .8 : -Math.abs(Math.sin(t * .006)) * .7);
  g.fillStyle = '#A9764E'; g.beginPath(); g.moveTo(-5, -5); g.lineTo(-11, -7.4); g.lineTo(-10, -3.6); g.closePath(); g.fill(); g.stroke();
  const body = new Path2D(); body.ellipse(0, -5.4, 7, 5.8, -.12, 0, TAU); g.fillStyle = '#FFF6E4'; g.fill(body); g.save(); g.clip(body); g.fillStyle = '#B9835A'; g.beginPath(); g.ellipse(-1.4, -9.6, 9, 4.6, -.1, 0, TAU); g.fill(); g.restore(); g.stroke(body);
  g.fillStyle = '#A9764E'; g.save(); g.translate(-1.6, -6); g.rotate(flap ? -.9 + Math.sin(t * .045) * 1 : .1); g.beginPath(); g.ellipse(-2.6, 0, 4.6, 2.5, 0, 0, TAU); g.fill(); g.stroke(); g.restore();
  g.fillStyle = '#EFA83C'; g.beginPath(); g.moveTo(6.4, -7); g.lineTo(9.8, -5.8); g.lineTo(6.6, -4.8); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#3B2E3C'; g.beginPath(); g.arc(3.8, -6.8, 1.05, 0, TAU); g.fill(); g.fillStyle = '#F6A9A0'; g.beginPath(); g.arc(2.8, -4.4, 1.1, 0, TAU); g.fill();
  if (!flap) { g.beginPath(); g.moveTo(-1.4, .4); g.lineTo(-1.4, 1.6); g.moveTo(1.4, .4); g.lineTo(1.4, 1.6); g.stroke(); }
  g.restore();
}
