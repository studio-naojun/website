/**
 * The climb behind the gameplay layer: six painted zones, from a rainy shrine grove
 * to a palace above the stars. Everything here is decoration: it reads only camera
 * height, display time, the run seed and how the last landings went (`bright`),
 * never hold length, release timing or the target. The camera itself only moves in
 * the fixed post-release tween, so parallax can never become a release cue.
 *
 * Each zone is painted once into three offscreen layers and then only composited,
 * so the pictures can be rich while a frame stays cheap.
 */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = typeof a === 'string' ? hex(a) : a, B = typeof b === 'string' ? hex(b) : b; return [0, 1, 2].map(i => lerp(A[i], B[i], t)); };
const css = (c, a = 1) => { const v = typeof c === 'string' ? hex(c) : c; return `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${clamp(a, 0, 1)})`; };
const NONE = {strength: 0, progress: 0, slot: -1};
function hash(n) {
  let x = n >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45D9F3B); x = Math.imul(x ^ (x >>> 16), 0x45D9F3B);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const rng = seed => { let i = 0; return () => hash(Math.imul(seed + 1, 0x9E3779B1) ^ Math.imul(++i, 0x85EBCA6B)); };

/** `at` is camera height (10 = 1 m). Haze is what distance dissolves into. */
export const ZONES = [
  {id: 'ame', name: '雨の鎮守', yomi: 'あめのちんじゅ', at: 0, haze: '#A9C3C4', ink: '#22394E'},
  {id: 'torii', name: '千本鳥居', yomi: 'せんぼんとりい', at: 100, haze: '#C4D2BE', ink: '#2A4247'},
  {id: 'kiri', name: '霧の峰', yomi: 'きりのみね', at: 250, haze: '#E4E0D2', ink: '#34445C'},
  {id: 'unkai', name: '雲海の朝', yomi: 'うんかいのあさ', at: 450, haze: '#FFD9B0', ink: '#5B4778'},
  {id: 'hare', name: '天晴の空', yomi: 'あっぱれのそら', at: 700, haze: '#D6F1F6', ink: '#1F5C95'},
  {id: 'miya', name: '天つ宮', yomi: 'あまつみや', at: 1000, haze: '#C79BD8', ink: '#2A2560'}
];
export function zoneIndex(height) { let i = 0; while (i + 1 < ZONES.length && height >= ZONES[i + 1].at) i++; return i; }
export const zoneAt = height => ZONES[zoneIndex(height)];

// top, middle, horizon, light
const SKY = [
  [0, '#3D5B7C', '#7DA2B2', '#CBDCD2', '#FFE7BD'],
  [110, '#4C6E80', '#93B3AC', '#E0E4C8', '#FFEFC4'],
  [270, '#7E93A8', '#C6CDC8', '#F1E7D0', '#FFF3D6'],
  [470, '#5B74BC', '#EFA79E', '#FFE1A8', '#FFE9B0'],
  [720, '#1E78CC', '#66BFEE', '#DDF5F0', '#FFFBE0'],
  [1020, '#2C2C78', '#7C5DB4', '#F4ABB8', '#FFD9B8'],
  [1600, '#151A50', '#40399A', '#A974BC', '#FFD0C8']
];
function skyAt(c) {
  if (c <= 0) return SKY[0].slice(1).map(hex);
  for (let i = 1; i < SKY.length; i++) if (c < SKY[i][0]) {
    const a = SKY[i - 1], b = SKY[i], t = smooth((c - a[0]) / (b[0] - a[0]));
    return [1, 2, 3, 4].map(k => mix(a[k], b[k], t));
  }
  return SKY.at(-1).slice(1).map(hex);
}

// ---------------------------------------------------------------- brushes
function lin(g, x0, y0, x1, y1, ...stops) { const l = g.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of stops) l.addColorStop(o, c); return l; }
function rad(g, x, y, r, ...stops) { const l = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) l.addColorStop(o, c); return l; }
function glow(g, x, y, r, c, a) { g.fillStyle = rad(g, x, y, r, [0, css(c, a)], [.35, css(c, a * .42)], [1, css(c, 0)]); g.fillRect(x - r, y - r, r * 2, r * 2); }
function mist(g, W, y, hh, c, a) { g.fillStyle = lin(g, 0, y - hh, 0, y + hh, [0, css(c, 0)], [.5, css(c, a)], [1, css(c, 0)]); g.fillRect(0, y - hh, W, hh * 2); }
function ridge(g, W, H, y, amp, seed, top, bottom, rough = 1) {
  g.beginPath(); g.moveTo(0, H);
  for (let i = 0; i <= 90; i++) {
    const u = i / 90; let v = 0;
    for (let o = 0; o < 6; o++) { const f = 1.7 * 2 ** o; v += Math.sin(u * f * 3.1 + hash(seed * 31 + o) * 9) * (.5 ** o) * (o > 2 ? rough : 1); }
    g.lineTo(u * W, y - v * amp);
  }
  g.lineTo(W, H); g.closePath(); g.fillStyle = lin(g, 0, y - amp * 1.4, 0, y + amp * 2.6, [0, top], [1, bottom]); g.fill();
}
function cedar(g, x, base, ht, col, seed, light) {
  const r = rng(seed), n = Math.max(9, Math.round(ht / 13)), w = ht * .17;
  g.fillStyle = col; g.fillRect(x - ht * .012, base - ht * .4, ht * .024, ht * .42);
  const side = s => { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n, ww = w * Math.pow(u, .8) * (.72 + .5 * r()); pts.push([x + s * ww * .35, base - ht * (1 - u * .86) - ht * .012], [x + s * ww, base - ht * (1 - u * .86) + ht * .03]); } return pts; };
  const L = side(-1), R = side(1);
  g.beginPath(); g.moveTo(x, base - ht);
  for (const p of R) g.lineTo(p[0], p[1]);
  for (const p of L.reverse()) g.lineTo(p[0], p[1]);
  g.closePath(); g.fill();
  if (light) { g.save(); g.clip(); g.strokeStyle = light; g.lineWidth = Math.max(1, ht * .006); g.lineCap = 'round'; for (let i = 2; i < R.length; i += 2) { g.beginPath(); g.moveTo(x + (R[i][0] - x) * .3, R[i][1] - 1); g.lineTo(R[i][0], R[i][1] + 2); g.stroke(); } g.restore(); }
}
function trunk(g, x, w, H, col, lit, seed, moss) {
  const r = rng(seed);
  g.fillStyle = lin(g, x - w / 2, 0, x + w / 2, 0, [0, css(mix(col, '#000000', .28))], [.45, css(col)], [.82, css(lit)], [1, css(mix(col, lit, .4))]);
  g.beginPath(); g.moveTo(x - w * .42, -10); g.lineTo(x + w * .42, -10); g.bezierCurveTo(x + w * .46, H * .5, x + w * .5, H * .86, x + w * .82, H + 6); g.lineTo(x - w * .82, H + 6); g.bezierCurveTo(x - w * .5, H * .86, x - w * .46, H * .5, x - w * .42, -10); g.fill();
  g.save(); g.clip(); g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const xx = x + (r() - .5) * w * .8, y = r() * H, l = 40 + r() * 140; g.strokeStyle = css(mix(col, r() < .5 ? '#0A1626' : lit, .45), .5); g.lineWidth = 1 + r() * 1.8; g.beginPath(); g.moveTo(xx, y); g.quadraticCurveTo(xx + (r() - .5) * 8, y + l / 2, xx + (r() - .5) * 5, y + l); g.stroke(); }
  if (moss) for (let i = 0; i < 16; i++) { const y = r() * H, ww = w * (.2 + r() * .3), xx = x + (r() < .5 ? -1 : 1) * w * (.18 + r() * .22); g.fillStyle = css(moss, .5); g.beginPath(); g.ellipse(xx, y, ww * .6, 5 + r() * 16, 0, 0, TAU); g.fill(); g.fillStyle = css(mix(moss, '#F4FFC8', .4), .5); g.beginPath(); g.ellipse(xx + 2, y - 3, ww * .35, 3 + r() * 6, 0, 0, TAU); g.fill(); }
  g.restore();
}
/** Myōjin torii with a lacquered cap, tie beam, plaque and stone feet. */
export function torii(g, x, base, ht, haze, fog, plaque) {
  const p = ht * .076, sp = ht * .39, m = (c, k = 1) => css(mix(c, haze, clamp(fog * k, 0, 1)));
  const red = [m('#A92A2C'), m('#E8492F'), m('#FF8A5C')];
  const beam = (y, th, ext, lift, fill) => { g.beginPath(); g.moveTo(x - sp - ext, y - lift); g.quadraticCurveTo(x, y + lift * .9, x + sp + ext, y - lift); g.lineTo(x + sp + ext - th * .45, y + th - lift * .8); g.quadraticCurveTo(x, y + th + lift * .8, x - sp - ext + th * .45, y + th - lift * .8); g.closePath(); g.fillStyle = fill; g.fill(); };
  for (const s of [-1, 1]) {
    const bx = x + s * sp, tx = bx - s * ht * .022;
    g.fillStyle = lin(g, bx - p / 2, 0, bx + p / 2, 0, [0, red[0]], [.5, red[1]], [.86, red[2]], [1, red[1]]);
    g.beginPath(); g.moveTo(tx - p * .42, base - ht * .9); g.lineTo(tx + p * .42, base - ht * .9); g.lineTo(bx + p * .5, base); g.lineTo(bx - p * .5, base); g.fill();
    g.fillStyle = lin(g, bx - p * .7, 0, bx + p * .7, 0, [0, m('#1C1B2C')], [.7, m('#3E3B52')], [1, m('#2A283C')]); g.beginPath(); g.roundRect(bx - p * .64, base - ht * .075, p * 1.28, ht * .08, p * .12); g.fill();
    g.fillStyle = m('#7E1F2A'); g.fillRect(tx - p * .42, base - ht * .845, p * .84, ht * .012);
  }
  const ny = base - ht * .72;
  g.fillStyle = lin(g, 0, ny, 0, ny + ht * .055, [0, red[2]], [.25, red[1]], [1, red[0]]); g.fillRect(x - sp - ht * .085, ny, sp * 2 + ht * .17, ht * .052);
  g.fillStyle = m('#7E1F2A'); for (const s of [-1, 1]) g.fillRect(x + s * (sp - ht * .0) - p * .62, ny - ht * .008, p * 1.24, ht * .009);
  beam(base - ht * .895, ht * .055, ht * .13, ht * .014, lin(g, 0, base - ht * .91, 0, base - ht * .83, [0, red[2]], [.3, red[1]], [1, red[0]]));
  beam(base - ht * .955, ht * .062, ht * .185, ht * .024, lin(g, 0, base - ht * .98, 0, base - ht * .88, [0, m('#5B5874')], [.3, m('#2C2A40')], [1, m('#1A1828')]));
  if (plaque !== false) { const w = ht * .085; g.fillStyle = m('#F2C35F'); g.fillRect(x - w / 2, base - ht * .845, w, ht * .13); g.fillStyle = m('#262339'); g.fillRect(x - w * .38, base - ht * .835, w * .76, ht * .11); g.fillStyle = m('#F6D98A'); g.beginPath(); g.arc(x, base - ht * .795, w * .16, 0, TAU); g.fill(); g.fillRect(x - w * .05, base - ht * .775, w * .1, ht * .035); }
}
function shimenawa(g, x0, x1, y, th, haze, fog) {
  const m = c => css(mix(c, haze, fog)), n = Math.round(Math.abs(x1 - x0) / (th * .8)), sag = th * 1.6;
  const at = u => [lerp(x0, x1, u), y + Math.sin(Math.PI * u) * sag];
  for (let i = 0; i < n; i++) { const [px, py] = at((i + .5) / n); g.save(); g.translate(px, py); g.rotate(-.75); g.fillStyle = lin(g, 0, -th * .5, 0, th * .5, [0, m('#FFF0BE')], [.5, m('#E2BE76')], [1, m('#A67A3F')]); g.beginPath(); g.ellipse(0, 0, th * .78, th * .42, 0, 0, TAU); g.fill(); g.restore(); }
  for (const u of [.2, .4, .6, .8]) { const [px, py] = at(u); shide(g, px, py + th * .4, th * 2.3, m('#FFFFFF'), m('#C9CEE4')); }
}
export function shide(g, x, y, s, a, b) {
  g.save(); g.translate(x, y); g.scale(s / 10, s / 10);
  for (const [px, py, c] of [[0, 0, a], [-3, 3.6, b], [0, 7.2, a]]) { g.fillStyle = c; g.beginPath(); g.moveTo(px - 2.6, py); g.lineTo(px + 2.6, py + .8); g.lineTo(px + 2, py + 5); g.lineTo(px - 3.2, py + 4.2); g.fill(); }
  g.restore();
}
function stoneLantern(g, x, base, s, haze, fog) {
  const m = c => css(mix(c, haze, fog)), st = (x0, x1) => lin(g, x0, 0, x1, 0, [0, m('#3C4A5C')], [.55, m('#6E7F8C')], [.9, m('#A7B7B8')], [1, m('#7D8E98')]);
  g.save(); g.translate(x, base); g.scale(s, s);
  g.fillStyle = st(-14, 14); g.beginPath(); g.moveTo(-15, 2); g.lineTo(15, 2); g.lineTo(11, -8); g.lineTo(-11, -8); g.fill(); g.fillRect(-5.5, -46, 11, 40); g.fillRect(-7.5, -28, 15, 4);
  g.beginPath(); g.moveTo(-7, -46); g.lineTo(7, -46); g.lineTo(14, -54); g.lineTo(-14, -54); g.fill();
  g.fillRect(-10.5, -73, 21, 19); g.fillStyle = '#FFE6A3'; g.beginPath(); g.roundRect(-6, -70, 12, 13, 2); g.fill(); g.fillStyle = '#FFFBE6'; g.beginPath(); g.ellipse(0, -62, 3, 4.4, 0, 0, TAU); g.fill(); g.fillStyle = m('#55657A'); g.fillRect(-.7, -70, 1.4, 13);
  g.fillStyle = st(-22, 22); g.beginPath(); g.moveTo(-23, -72); g.quadraticCurveTo(-20, -76, -7, -87); g.lineTo(7, -87); g.quadraticCurveTo(20, -76, 23, -72); g.quadraticCurveTo(0, -77, -23, -72); g.fill();
  g.beginPath(); g.moveTo(0, -101); g.quadraticCurveTo(8, -92, 4, -87); g.lineTo(-4, -87); g.quadraticCurveTo(-8, -92, 0, -101); g.fill();
  g.fillStyle = css(mix('#7FAE62', haze, fog * .8), .85); g.beginPath(); g.ellipse(-9, -76, 8, 2.6, .3, 0, TAU); g.ellipse(6, 1, 10, 3, 0, 0, TAU); g.fill();
  g.restore(); glow(g, x, base - 63 * s, 62 * s, '#FFCF7E', .5);
}
function hydrangea(g, x, y, r, hue, rnd) {
  for (let i = 0; i < 5; i++) { const a = rnd() * TAU, lx = x + Math.cos(a) * r * 1.05, ly = y + Math.sin(a) * r * .7 + r * .35; g.save(); g.translate(lx, ly); g.rotate(a); g.fillStyle = lin(g, 0, -r * .4, 0, r * .4, [0, '#5F9E6E'], [1, '#1F4F55']); g.beginPath(); g.moveTo(-r * .7, 0); g.quadraticCurveTo(0, -r * .62, r * .85, 0); g.quadraticCurveTo(0, r * .62, -r * .7, 0); g.fill(); g.strokeStyle = 'rgba(190,226,180,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * .6, 0); g.lineTo(r * .7, 0); g.stroke(); g.restore(); }
  g.fillStyle = css(mix(hue, '#1E2C5E', .55)); g.beginPath(); g.ellipse(x, y, r * .95, r * .82, 0, 0, TAU); g.fill();
  const n = Math.round(26 + r * .8);
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + .5) / n), a = i * 2.39996, px = x + Math.cos(a) * q * r * .9, py = y + Math.sin(a) * q * r * .78, k = clamp(.5 + (px - x) / r * .28 - (py - y) / r * .55 + (rnd() - .5) * .3, 0, 1), s = r * .2;
    g.fillStyle = css(mix(mix(hue, '#33408C', .45), mix(hue, '#FFFFFF', .72), k));
    g.save(); g.translate(px, py); g.rotate(rnd() * 1.6); for (let j = 0; j < 4; j++) { g.rotate(TAU / 4); g.beginPath(); g.ellipse(s * .56, 0, s * .58, s * .5, 0, 0, TAU); g.fill(); } g.fillStyle = css(mix(hue, '#FFF9D8', .85)); g.beginPath(); g.arc(0, 0, s * .2, 0, TAU); g.fill(); g.restore();
  }
}
/** A cel-shaded cloud bank: overlapping domes, each lit from the upper right. */
function cloud(g, x, y, w, h, lit, body, shade, seed, alpha = 1) {
  const r = rng(seed), n = Math.max(5, Math.round(w / h * 3.2)), ds = [];
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, e = Math.sin(Math.PI * u) ** .7; ds.push([x + (u - .5) * w * .88, y - h * e * (.18 + .5 * r()), h * (.2 + .34 * e * (.6 + r() * .7))]); }
  g.save(); g.globalAlpha *= alpha; const p = new Path2D(); for (const [a, b, c] of ds) { p.moveTo(a + c, b); p.arc(a, b, c, 0, TAU); }
  p.roundRect(x - w / 2, y - h * .16, w, h * .32, h * .16);
  g.fillStyle = lin(g, 0, y - h, 0, y + h * .18, [0, css(lit)], [.55, css(body)], [1, css(shade)]); g.fill(p, 'nonzero'); g.clip(p, 'nonzero');
  for (const [a, b, c] of ds) { g.fillStyle = rad(g, a - c * .5, b + c * .66, c * 1.05, [0, css(shade, .5)], [1, css(shade, 0)]); g.fillRect(a - c * 2, b - c, c * 3, c * 3); }
  for (const [a, b, c] of ds) { g.fillStyle = rad(g, a + c * .3, b - c * .42, c * .95, [0, css(lit, .95)], [.55, css(lit, .5)], [1, css(lit, 0)]); g.beginPath(); g.arc(a, b, c, 0, TAU); g.fill(); }
  g.restore();
}
/** Suyari-gasumi: the flat rounded mist bands of picture scrolls. */
function kasumi(g, x, y, w, t, fill, line) {
  g.save(); g.fillStyle = fill; g.beginPath();
  g.roundRect(x - w * .5, y, w, t, t / 2); g.roundRect(x - w * .32, y - t * .82, w * .56, t, t / 2); g.roundRect(x - w * .16, y + t * .82, w * .58, t, t / 2); g.fill();
  if (line) { g.strokeStyle = line; g.lineWidth = Math.max(1, t * .07); g.beginPath(); g.moveTo(x - w * .5 + t * .5, y + t * .16); g.lineTo(x + w * .5 - t * .5, y + t * .16); g.moveTo(x - w * .32 + t * .5, y - t * .66); g.lineTo(x + w * .24 - t * .5, y - t * .66); g.stroke(); }
  g.restore();
}
function pine(g, x, y, s, flip, trunkCol, leaf, lit, seed) {
  const r = rng(seed); g.save(); g.translate(x, y); g.scale(flip * s, s); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = trunkCol;
  for (const [w, pts] of [[13, [[-20, 34], [16, 14], [48, 8], [86, -14]]], [7, [[46, 8], [66, 22], [98, 24], [124, 14]]], [6, [[22, 14], [34, -14], [58, -34], [70, -40]]]]) { g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); g.stroke(); }
  for (const [px, py, w] of [[86, -20, 40], [62, -4, 30], [126, 8, 36], [96, 18, 28], [70, -48, 36], [40, -34, 26], [30, 4, 24]]) {
    for (let j = 0; j < 46; j++) { const u = r() * 2 - 1, xx = px + u * w, yy = py - (1 - u * u) * w * .34 * r(), k = r(); g.strokeStyle = k > .6 ? lit : leaf; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + u * 7 + (r() - .5) * 7, yy - 7 - r() * 6); g.stroke(); }
    g.fillStyle = leaf; g.beginPath(); g.ellipse(px, py - 1, w * .92, w * .13, 0, 0, TAU); g.fill();
  }
  g.restore();
}
function leafEdge(g, x, y, s, a, dark, lit) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = lin(g, 0, -12, 0, 12, [0, lit], [.5, dark], [1, css(mix(dark, '#000000', .3))]);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(14, -17, 40, -17, 58, 0); g.bezierCurveTo(40, 14, 14, 13, 0, 0); g.fill();
  g.strokeStyle = 'rgba(214,240,206,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, 0); g.lineTo(54, 0); for (let i = 1; i < 5; i++) { g.moveTo(i * 10, 0); g.lineTo(i * 10 + 8, -7); g.moveTo(i * 10, 0); g.lineTo(i * 10 + 8, 6); } g.stroke(); g.restore();
}
function roof(g, x, y, w, h, c0, c1, gold) { // hip roof with upturned eaves
  g.fillStyle = lin(g, 0, y - h, 0, y, [0, c1], [1, c0]); g.beginPath(); g.moveTo(x - w * .5, y - h * .12); g.quadraticCurveTo(x - w * .3, y - h * .1, x - w * .13, y - h); g.lineTo(x + w * .13, y - h); g.quadraticCurveTo(x + w * .3, y - h * .1, x + w * .5, y - h * .12); g.quadraticCurveTo(x + w * .4, y + h * .1, x + w * .32, y + h * .1); g.lineTo(x - w * .32, y + h * .1); g.quadraticCurveTo(x - w * .4, y + h * .1, x - w * .5, y - h * .12); g.fill();
  if (gold) { g.strokeStyle = gold; g.lineWidth = Math.max(1, h * .07); g.beginPath(); g.moveTo(x - w * .5, y - h * .12); g.quadraticCurveTo(x - w * .4, y + h * .08, x - w * .32, y + h * .1); g.lineTo(x + w * .32, y + h * .1); g.quadraticCurveTo(x + w * .4, y + h * .08, x + w * .5, y - h * .12); g.stroke(); }
}
function pagoda(g, x, base, s, wall, r0, r1, gold, lit) {
  let y = base; for (let i = 0; i < 5; i++) { const w = (70 - i * 8) * s, h = 21 * s; g.fillStyle = wall; g.fillRect(x - w * .3, y - h, w * .6, h); g.fillStyle = lit; for (let j = -1; j <= 1; j++) g.fillRect(x + j * w * .18 - w * .05, y - h * .74, w * .1, h * .5); roof(g, x, y - h * .82, w * 1.16, h * .72, r0, r1, gold); y -= h * 1.38; }
  g.strokeStyle = gold || r1; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x, y + 6 * s); g.lineTo(x, y - 32 * s); for (let i = 0; i < 6; i++) { g.moveTo(x - (5 - i * .5) * s, y - i * 4 * s); g.lineTo(x + (5 - i * .5) * s, y - i * 4 * s); } g.stroke();
}
function peak(g, x, base, w, h, top, bottom, seed) {
  const r = rng(seed), L = [], R = [], n = 44; let a0 = 1, a1 = 1;
  for (let i = 0; i <= n; i++) { const u = i / n, ww = w * .5 * Math.pow(u, .6); a0 = lerp(a0, .8 + r() * .42, .3); a1 = lerp(a1, .8 + r() * .42, .3); L.push([x - ww * a0, base - h * (1 - u)]); R.push([x + ww * a1, base - h * (1 - u)]); }
  const p = new Path2D(); p.moveTo(x, base - h * 1.02); for (const q of R) p.lineTo(...q); for (const q of L.reverse()) p.lineTo(...q); p.closePath();
  g.fillStyle = lin(g, 0, base - h, 0, base, [0, top], [.45, css(mix(hexish(top), hexish(bottom), .5), .85)], [1, bottom]); g.fill(p); g.save(); g.clip(p); g.lineCap = 'round';
  for (let i = 0; i < 34; i++) { const u = r(), xx = x + (r() - .5) * w * .8 * Math.pow(u, .55), y = base - h * (1 - u); g.strokeStyle = css(mix(hexish(top), '#141E38', .4), .22 * (1 - u)); g.lineWidth = 1 + r() * 3.4; g.beginPath(); g.moveTo(xx, y); g.quadraticCurveTo(xx + (r() - .5) * 9, y + h * .07, xx + (r() - .3) * 9, y + h * (.1 + r() * .12)); g.stroke(); }
  g.fillStyle = lin(g, x, 0, x + w * .5, 0, [0, 'rgba(255,250,232,0)'], [1, 'rgba(255,250,232,.4)']); g.fillRect(x, base - h * 1.1, w, h * 1.1); g.restore();
}
const hexish = c => { if (c[0] === '#') return hex(c); const m = c.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
function island(g, x, y, w, seed, blossom) {
  const r = rng(seed), h = w * .72; const p = new Path2D(); p.moveTo(x - w * .5, y); let px = x - w * .5;
  for (let i = 1; i <= 9; i++) { const u = i / 9; p.lineTo(x - w * .5 + w * u - w * .02, y + h * Math.sin(Math.PI * Math.pow(u, .9)) * (.72 + r() * .36)); } p.lineTo(x + w * .5, y); p.closePath();
  g.fillStyle = lin(g, x - w * .5, y, x + w * .5, y + h * .3, [0, '#5D6FA8'], [.6, '#9FB0D2'], [1, '#EADFD4']); g.fill(p); g.save(); g.clip(p); for (let i = 0; i < 18; i++) { const xx = x + (r() - .5) * w; g.strokeStyle = r() < .5 ? 'rgba(54,68,128,.35)' : 'rgba(255,248,232,.5)'; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(xx, y); g.lineTo(lerp(xx, x, .5) + (r() - .5) * 14, y + h * (.4 + r() * .6)); g.stroke(); } g.restore();
  g.fillStyle = lin(g, 0, y - w * .09, 0, y + w * .08, [0, '#D6F08C'], [.5, '#7CC46A'], [1, '#2F8A67']); g.beginPath(); g.moveTo(x - w * .53, y + w * .02); g.quadraticCurveTo(x - w * .4, y - w * .11, x, y - w * .085); g.quadraticCurveTo(x + w * .4, y - w * .11, x + w * .53, y + w * .02);
  for (let i = 0; i < 9; i++) { const u = 1 - (i + .5) / 9; g.quadraticCurveTo(x - w * .53 + w * 1.06 * (u + .03), y + w * (.05 + r() * .09), x - w * .53 + w * 1.06 * (u - .045), y + w * .03); } g.fill();
  if (blossom) { const bx = x - w * .2 * blossom, by = y - w * .07; g.strokeStyle = '#6A4152'; g.lineCap = 'round'; g.lineWidth = w * .05; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + w * .05, by - w * .2, bx - w * .03, by - w * .34); g.stroke(); g.lineWidth = w * .025; g.beginPath(); g.moveTo(bx + w * .02, by - w * .2); g.quadraticCurveTo(bx + w * .12, by - w * .3, bx + w * .18, by - w * .33); g.stroke(); sakura(g, bx, by - w * .43, w * .3, r); torii(g, x + w * .23 * blossom, y - w * .06, w * .34, '#D6F1F6', .06, false); }
}
function sakura(g, x, y, r, rnd) {
  for (const [c, k, o] of [['#D8688F', 1, .1], ['#F59BB6', .92, 0], ['#FFD3DE', .74, -.12]]) { g.fillStyle = c; for (let i = 0; i < 15; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r * k; g.beginPath(); g.ellipse(x + Math.cos(a) * q * 1.12 - o * r * .4, y + Math.sin(a) * q * .7 + o * r, r * (.2 + rnd() * .16) * k, r * (.17 + rnd() * .12) * k, 0, 0, TAU); g.fill(); } }
  for (let i = 0; i < 24; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r; g.fillStyle = rnd() < .6 ? '#FFF3F6' : '#EF7FA3'; g.beginPath(); g.arc(x + Math.cos(a) * q * 1.15, y + Math.sin(a) * q * .75, r * .045, 0, TAU); g.fill(); }
}
function lanternPaper(g, x, y, s, haze = '#FFFFFF', fog = 0) {
  const m = c => css(mix(c, haze, fog)); glow(g, x, y, 34 * s, '#FFB45E', .55);
  g.fillStyle = rad(g, x + 2 * s, y - 1 * s, 12 * s, [0, '#FFFBE2'], [.45, '#FFD88C'], [1, '#F2773F']); g.beginPath(); g.ellipse(x, y, 9 * s, 11.5 * s, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(190,70,40,.42)'; g.lineWidth = .8 * s; g.beginPath(); for (let i = -3; i <= 3; i++) { const yy = y + i * 3 * s, hw = 9 * s * Math.sqrt(Math.max(0, 1 - (i * 3 / 11.5) ** 2)); g.moveTo(x - hw, yy); g.quadraticCurveTo(x, yy + 1.6 * s, x + hw, yy); } g.stroke();
  g.fillStyle = m('#2B2742'); g.fillRect(x - 5 * s, y - 13 * s, 10 * s, 3 * s); g.fillRect(x - 5 * s, y + 10 * s, 10 * s, 2.6 * s); g.strokeStyle = m('#D8412F'); g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(x, y + 12 * s); g.lineTo(x, y + 21 * s); g.stroke();
}

// ---------------------------------------------------------------- the six pictures
// paint(g, W, H, base): the first view of the zone is y in [base, H]; above it is
// what scrolls in while she climbs. Layers go far -> near.
const F = [.09, .26, .56];
const PAINT = [
  [ // 雨の鎮守
    (g, W, H, b, S, h) => {
      const z = ZONES[0].haze; ridge(g, W, H, b + h * .42, 34 * S, 3, css(mix('#5E83A0', z, .35), .8), css(z, .5)); mist(g, W, b + h * .52, h * .12, '#DCE9E2', .75);
      ridge(g, W, H, b + h * .56, 26 * S, 8, css(mix('#456C84', z, .3), .9), css(z, .8));
      const r = rng(11); for (let i = 0; i < 15; i++) cedar(g, (i + r()) / 15 * W, b + h * (.72 + r() * .04), (150 + r() * 120) * S, css(mix('#3C647A', z, .5 - r() * .18)), i + 5);
      mist(g, W, b + h * .72, h * .16, '#E3EEE4', .92);
    },
    (g, W, H, b, S, h) => {
      const z = ZONES[0].haze, r = rng(21), cx = W * .5, gy = H - h * .1;
      for (const [x, ht, fog] of [[.04, 430, .34], [.17, 350, .44], [.3, 260, .56], [.72, 270, .55], [.86, 380, .42], [.98, 460, .32]]) cedar(g, x * W, gy + 6, ht * S, css(mix('#1F4A5B', z, fog)), x * 100 | 0, css(mix('#6FA58F', z, fog), .5));
      mist(g, W, gy - 40 * S, 90 * S, '#DDEBE2', .8);
      // Stone steps up to the gate
      for (let i = 0; i < 9; i++) { const u = i / 8, w = lerp(330, 176, u) * S, y = lerp(H + 6, gy - 4 * S, u), t = lerp(17, 7, u) * S, f = lerp(0, .4, u); g.fillStyle = lin(g, cx - w / 2, 0, cx + w / 2, 0, [0, css(mix('#4F6470', z, f))], [.6, css(mix('#8FA3A5', z, f))], [1, css(mix('#6F8389', z, f))]); g.fillRect(cx - w / 2, y - t, w, t); g.fillStyle = css(mix('#D6E4DA', z, f)); g.fillRect(cx - w / 2, y - t, w, Math.max(1.2, t * .16)); g.fillStyle = css(mix('#33495A', z, f), .7); g.fillRect(cx - w / 2, y - 1.6 * S, w, 1.6 * S); for (let j = 0; j < 3; j++) { g.fillStyle = css('#83AE68', .45); g.beginPath(); g.ellipse(cx + (r() - .5) * w, y - t, 16 * S * r() + 5, 2 * S, 0, 0, TAU); g.fill(); } }
      g.fillStyle = lin(g, 0, gy - 26 * S, 0, H, [0, css(mix('#5E9477', z, .4))], [1, css(mix('#234F55', z, .1))]);
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 88 * S, gy - 4 * S); g.quadraticCurveTo(cx + s * 140 * S, gy - 34 * S, cx + s * 260 * S, gy - 26 * S); g.lineTo(cx + s * 260 * S, H + 8); g.lineTo(cx + s * 166 * S, H + 8); g.fill(); }
      const th = Math.min(h * .72, 470 * S); torii(g, cx, gy + 4, th, z, .16); shimenawa(g, cx - th * .36, cx + th * .36, gy - th * .655, 7.4 * S, z, .1);
      stoneLantern(g, cx - 104 * S, gy + 22 * S, 1.02 * S, z, .18); stoneLantern(g, cx + 104 * S, gy + 22 * S, 1.02 * S, z, .18);
      mist(g, W, H - 6, 60 * S, '#DCEBE3', .4);
    },
    (g, W, H, b, S, h) => {
      const r = rng(33); g.fillStyle = lin(g, 0, H - 74 * S, 0, H, [0, 'rgba(24,62,70,0)'], [1, 'rgba(20,52,64,.85)']); g.fillRect(0, H - 74 * S, W, 74 * S);
      const hues = ['#5C7BE0', '#8E6FD8', '#E07FB4', '#5AA7E4'];
      for (const [x, y, R, c] of [[.02, 46, 34, 0], [.13, 18, 30, 1], [.25, -8, 24, 2], [.99, 50, 36, 1], [.87, 20, 31, 3], [.75, -6, 24, 0], [-.02, 6, 28, 3], [1.02, 4, 28, 2]]) hydrangea(g, x * W, H - y * S, R * S, hues[c], r);
      for (const [x, y, s, a] of [[-6, .06, 1.25, .5], [-10, .1, 1.1, .05], [W + 6, .03, 1.3, 2.7], [W + 10, .09, 1.05, 3.1], [-8, .42, .9, .4], [W + 8, .5, .95, 2.75]]) leafEdge(g, x, b + h * y, s * S * 1.25, a, '#1B4450', '#3F7C70');
    }],
  [ // 千本鳥居
    (g, W, H, b, S, h) => {
      const z = ZONES[1].haze, r = rng(41); ridge(g, W, H, b + h * .34, 30 * S, 14, css(mix('#6A9A90', z, .4), .8), css(z, .7));
      for (let i = 0; i < 17; i++) cedar(g, (i + r()) / 17 * W, b + h * (.56 + r() * .05), (170 + r() * 150) * S, css(mix('#41756F', z, .56 - r() * .2)), i + 60);
      mist(g, W, b + h * .58, h * .2, '#F0F2DA', .95);
      for (const x of [.1, .3, .68, .92]) { g.save(); g.globalAlpha = .34; trunk(g, x * W, 24 * S, H, '#4E7C78', '#C9D9B4', x * 90 | 0); g.restore(); }
    },
    (g, W, H, b, S, h) => {
      const z = ZONES[1].haze, n = 9;
      for (const [x, w] of [[.03, 46], [.96, 50]]) trunk(g, x * W, w * S, H, '#31595A', '#8FB295', x * 90 | 0, '#7FAF6A');
      g.fillStyle = lin(g, 0, b + h * .5, 0, H, [0, css(z, 0)], [.35, css(mix('#6FA074', z, .3))], [1, '#2C5B55']); g.beginPath(); g.moveTo(0, b + h * .62); g.quadraticCurveTo(W * .4, b + h * .5, W * .6, b + h * .53); g.quadraticCurveTo(W * .8, b + h * .52, W, b + h * .64); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const pos = u => { const k = Math.pow(u, 1.9); const y = lerp(b + h * .6, H + h * .1, k), top = lerp(b + h * .555, b - h * .2, k); return [W * (.5 + .16 * Math.sin((1 - u) * 2.4) * (1 - k)), y, y - top]; };
      for (let i = 0; i < 26; i++) { const u = i / 25, [x, y, t] = pos(u); g.fillStyle = css(mix(i % 2 ? '#8D9C96' : '#A9B6A8', z, .62 * (1 - u))); g.beginPath(); g.ellipse(x, y, t * .33, t * .035 + 1, 0, 0, TAU); g.fill(); }
      for (let i = 0; i < n; i++) { const u = i / (n - 1), [x, y, t] = pos(u * .74), f = lerp(.84, .38, u); torii(g, x, y, t, z, f, false); if (i % 3 === 2) { g.save(); g.globalAlpha = .5; mist(g, W, y - t * .16, t * .22, '#F1F3DC', .5); g.restore(); } }
      glow(g, W * .6, b + h * .57, 120 * S, '#FFF6D0', .8);
    },
    (g, W, H, b, S, h) => {
      const r = rng(52); for (const [side, x] of [[1, -4], [-1, W + 4]]) for (let i = 0; i < 9; i++) { const y = b + h * (-.12 + .15 * i + .05 * r()); leafEdge(g, x - side * 14 * S, y, (.8 + r() * .6) * S * 1.15, side > 0 ? .1 + r() * .7 : 3.04 - r() * .7, i % 3 ? '#22504F' : '#2B5F55', '#5C957A'); }
      for (let i = 0; i < 40; i++) { const x = r() * W, l = (18 + r() * 34) * S, e = Math.abs(x / W - .5) * 2; if (e < .5) continue; g.strokeStyle = css(r() < .5 ? '#285A50' : '#5E9A66', .95); g.lineWidth = 2.6 * S; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, H + 4); g.quadraticCurveTo(x + (r() - .5) * 12, H - l * .6, x + (r() - .5) * 34 * S, H - l * e); g.stroke(); }
    }],
  [ // 霧の峰
    (g, W, H, b, S, h) => {
      for (const [x, y, w, ht, c, a] of [[.14, .62, 150, 360, '#8A9BB2', .0], [.84, .6, 170, 430, '#7F92AD', .0], [.5, .66, 120, 250, '#9FADBC', .0], [.33, .7, 100, 300, '#A6B2BE', 0], [.67, .7, 90, 240, '#AAB5BF', 0]]) peak(g, x * W, b + h * y, w * S, ht * S, c, 'rgba(236,230,214,0)', x * 100 | 0);
      mist(g, W, b + h * .6, h * .16, '#FAF3E2', .95); g.fillStyle = rad(g, W * .7, b + h * .17, 30 * S, [0, 'rgba(255,250,228,1)'], [.9, 'rgba(255,248,224,.95)'], [1, 'rgba(255,248,224,0)']); g.fillRect(0, b, W, h * .4); glow(g, W * .7, b + h * .17, 110 * S, '#FFF6D8', .6);
    },
    (g, W, H, b, S, h) => {
      peak(g, -W * .02, H + 20, 330 * S, h * .74, '#3E5270', 'rgba(222,220,210,.2)', 7); peak(g, W * 1.04, H + 20, 300 * S, h * .86, '#4B5F7C', 'rgba(226,222,210,.2)', 9);
      const fx = W * .9; g.save(); g.globalAlpha = .9; g.fillStyle = lin(g, 0, b + h * .42, 0, b + h * .82, [0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']); g.beginPath(); g.moveTo(fx - 3 * S, b + h * .42); g.lineTo(fx + 4 * S, b + h * .42); g.quadraticCurveTo(fx + 8 * S, b + h * .6, fx + 13 * S, b + h * .84); g.lineTo(fx - 9 * S, b + h * .84); g.quadraticCurveTo(fx - 3 * S, b + h * .6, fx - 3 * S, b + h * .42); g.fill(); g.restore();
      torii(g, W * .13, b + h * .475, 46 * S, ZONES[2].haze, .1, false); for (let i = 0; i < 9; i++) { g.fillStyle = css(mix('#9AA4AC', '#F4EDDC', .3)); g.fillRect(W * .13 - 9 * S + Math.sin(i) * 3 * S, b + h * .475 + i * 5 * S, 18 * S, 2.6 * S); }
      for (const [x, y, s, f] of [[.0, .34, .62, 1], [1, .245, .62, -1], [.02, .6, .8, 1]]) pine(g, x * W, b + h * y, s * S, f, '#3A3A52', '#35586A', '#7FA39A', x * 10 + y * 100 | 0);
      mist(g, W, b + h * .84, h * .2, '#FBF5E6', .95); mist(g, W, b + h * .52, h * .05, '#FFFFFF', .4);
    },
    (g, W, H, b, S, h) => {
      pine(g, -26 * S, b + h * .13, 1.05 * S, 1, '#2C2D45', '#274A57', '#6E9C86', 71); pine(g, W + 24 * S, H - h * .1, 1.3 * S, -1, '#2C2D45', '#22434F', '#6E9C86', 73);
      for (const [x, y, w, t, a] of [[.12, .93, 260, 20, .85], [.86, .8, 200, 14, .55], [.1, .5, 150, 11, .5]]) kasumi(g, x * W, b + h * y, w * S, t * S, `rgba(255,251,240,${a})`);
    }],
  [ // 雲海の朝
    (g, W, H, b, S, h) => {
      const x = W * .5, y = b + h * .5; g.save(); g.translate(x, y); for (let i = 0; i < 22; i++) { g.rotate(TAU / 22); g.fillStyle = lin(g, 0, 0, 0, -h * .8, [0, 'rgba(255,246,206,.36)'], [1, 'rgba(255,236,190,0)']); g.beginPath(); g.moveTo(0, 0); g.lineTo(-h * .055, -h * .8); g.lineTo(h * .055, -h * .8); g.fill(); } g.restore();
      glow(g, x, y, 250 * S, '#FFF3C4', .95); g.fillStyle = lin(g, 0, y - 82 * S, 0, y + 82 * S, [0, '#FFFBE4'], [.6, '#FFD98C'], [1, '#FF9F76']); g.beginPath(); g.arc(x, y, 82 * S, 0, TAU); g.fill();
      g.save(); g.beginPath(); const px = W * .82, py = b + h * .6; g.moveTo(px - 190 * S, py + 60 * S); g.quadraticCurveTo(px - 60 * S, py - 10 * S, px - 22 * S, py - 76 * S); g.lineTo(px + 22 * S, py - 76 * S); g.quadraticCurveTo(px + 60 * S, py - 10 * S, px + 190 * S, py + 60 * S); g.fillStyle = lin(g, 0, py - 76 * S, 0, py + 50 * S, [0, '#7E78B8'], [1, '#F2A9A6']); g.fill(); g.clip(); g.fillStyle = '#FFF6F0'; g.beginPath(); g.moveTo(px - 40 * S, py - 90 * S); g.lineTo(px + 40 * S, py - 90 * S); g.lineTo(px + 38 * S, py - 44 * S); for (const [dx, dy] of [[26, -58], [16, -38], [6, -54], [-4, -34], [-14, -52], [-24, -36], [-36, -50]]) g.lineTo(px + dx * S, py + dy * S); g.fill(); g.restore();
      for (const [cx, cy, w, t, a] of [[.2, .2, 210, 13, .6], [.8, .28, 180, 11, .55], [.3, .38, 130, 9, .5]]) kasumi(g, cx * W, b + h * cy, w * S, t * S, `rgba(255,236,214,${a})`, 'rgba(255,255,255,.7)');
      cloud(g, W * .2, b + h * .68, W * .9, 60 * S, '#FFF3DC', '#FFC4AC', '#D893B4', 5); cloud(g, W * .85, b + h * .7, W * .8, 66 * S, '#FFF1D8', '#FFBFA8', '#CF8CB2', 6);
    },
    (g, W, H, b, S, h) => {
      pagoda(g, W * .16, b + h * .77, 1.35 * S, '#8A4668', '#56386E', '#8A5C94', '#FFD98C', '#FFE9AE'); torii(g, W * .84, b + h * .83, 118 * S, '#FFD0B4', .22);
      for (const [x, y, w, hh, s] of [[.5, .82, 1.3, 74, 12], [.08, .86, .8, 90, 13], [.95, .88, .9, 96, 14], [.45, .93, 1.4, 96, 15], [.2, 1.0, 1.2, 110, 16], [.85, 1.02, 1.2, 116, 17]]) cloud(g, x * W, b + h * y, w * W, hh * S, '#FFF8EA', y > .9 ? '#FFD2BE' : '#FFC9B2', y > .9 ? '#C58ABB' : '#D693B2', s);
    },
    (g, W, H, b, S, h) => { cloud(g, -W * .02, H - 4 * S, W * .74, 92 * S, '#FFFFFF', '#FFE2D2', '#D9A2C6', 31); cloud(g, W * 1.02, H + 4 * S, W * .72, 104 * S, '#FFFFFF', '#FFE2D2', '#D29CC6', 32); for (const [x, y, w] of [[-.02, .3, 120], [1.02, .52, 130]]) kasumi(g, x * W, b + h * y, w * S * 1.3, 15 * S, 'rgba(255,244,230,.75)', 'rgba(255,255,255,.9)'); }],
  [ // 天晴の空
    (g, W, H, b, S, h) => {
      glow(g, W * .82, b + h * .12, 260 * S, '#FFFFFF', .95); glow(g, W * .82, b + h * .12, 70 * S, '#FFFBE0', 1);
      const cx = W * .3, cy = b + h * .86, R = h * .62; g.save(); g.lineWidth = 7 * S; ['#FF8F8F', '#FFC07A', '#FFF09A', '#A8EBA8', '#90D4FF', '#B7B0FF'].forEach((c, i) => { g.strokeStyle = css(c, .5); g.beginPath(); g.arc(cx, cy, R - i * 7 * S, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); }); g.restore();
      cloud(g, W * .06, b + h * .74, W * .7, 230 * S, '#FFFFFF', '#E6F6FD', '#93C4EA', 45); cloud(g, W * .96, b + h * .78, W * .74, 190 * S, '#FFFFFF', '#E2F4FD', '#8ABDE6', 46); cloud(g, W * .5, b + h * .84, W * 1.3, 90 * S, '#FFFFFF', '#E9F8FD', '#A8D2F0', 47);
      cloud(g, W * .24, b + h * .2, W * .34, 26 * S, '#FFFFFF', '#EFFAFF', '#B9DEF6', 48, .8);
    },
    (g, W, H, b, S, h) => {
      island(g, W * .13, b + h * .56, 148 * S, 4, 1); island(g, W * .93, b + h * .76, 132 * S, 5, -1); island(g, W * .9, b + h * .2, 62 * S, 6, 0);
      for (const [x, y, w, hh, s] of [[.1, .73, .62, 40, 55], [.95, .92, .8, 56, 56], [.5, 1.0, 1.4, 90, 57]]) cloud(g, x * W, b + h * y, w * W, hh * S, '#FFFFFF', '#EAF8FE', '#A3D0F0', s);
    },
    (g, W, H, b, S, h) => { cloud(g, 0, H, W * .7, 80 * S, '#FFFFFF', '#F2FBFF', '#B6DCF5', 61); cloud(g, W, H + 6 * S, W * .74, 96 * S, '#FFFFFF', '#F2FBFF', '#B0D8F4', 62); sakura(g, -6 * S, b + h * .06, 62 * S, rng(3)); sakura(g, W + 4 * S, b + h * .42, 40 * S, rng(5)); }],
  [ // 天つ宮
    (g, W, H, b, S, h) => {
      const r = rng(77); g.save(); g.translate(W * .5, b + h * .36); g.rotate(-.62); for (let i = 0; i < 26; i++) { const x = (i / 25 - .5) * h * 1.35, a = .16 * (1 - Math.abs(i / 25 - .5)); g.fillStyle = rad(g, x, (r() - .5) * 26 * S, (50 + r() * 60) * S, [0, css(i % 3 ? '#C7B2FF' : '#FFC3DC', a)], [1, css('#C7B2FF', 0)]); g.fillRect(x - 130 * S, -130 * S, 260 * S, 260 * S); } g.restore();
      for (let i = 0; i < 190; i++) { const y = r() ** 1.2 * h * .72, s = .5 + 1.5 * r() ** 4; g.fillStyle = css(r() < .3 ? '#FFE9B8' : '#F2EEFF', .45 + r() * .55); g.beginPath(); g.arc(r() * W, y, s * S, 0, TAU); g.fill(); }
      const mx = W * .74, my = b + h * .2; glow(g, mx, my, 150 * S, '#FFEFC8', .7); g.fillStyle = lin(g, mx - 34 * S, my, mx + 34 * S, my, [0, '#FFE2A8'], [1, '#FFFDF0']); g.beginPath(); g.arc(mx, my, 34 * S, 0, TAU); g.fill(); g.fillStyle = 'rgba(232,196,140,.4)'; for (const [x, y, q] of [[-10, -8, 8], [8, 10, 6], [-4, 14, 4]]) { g.beginPath(); g.arc(mx + x * S, my + y * S, q * S, 0, TAU); g.fill(); }
      cloud(g, W * .1, b + h * .72, W * .9, 80 * S, '#FFD0DA', '#B48AD0', '#5F4AA0', 71); cloud(g, W * .9, b + h * .74, W * .9, 86 * S, '#FFCBD8', '#AC84CE', '#584598', 72);
    },
    (g, W, H, b, S, h) => {
      const y = b + h * .82, x = W * .5; g.save(); // the palace, lit from inside
      glow(g, x, y - 40 * S, 230 * S, '#FFC98A', .7);
      for (const s of [-1, 1]) { pagoda(g, x + s * 142 * S, y - 4 * S, 1.02 * S, '#A23A52', '#2C2A66', '#5C54A8', '#FFD36B', '#FFF0B4'); g.fillStyle = '#A23A52'; g.fillRect(x + s * 86 * S - 26 * S, y - 26 * S, 52 * S, 24 * S); g.fillStyle = '#FFE9A8'; for (let i = -2; i <= 2; i++) g.fillRect(x + s * 86 * S + i * 10 * S - 3 * S, y - 22 * S, 6 * S, 14 * S); roof(g, x + s * 86 * S, y - 24 * S, 78 * S, 18 * S, '#2C2A66', '#5C54A8', '#FFD36B'); }
      g.fillStyle = '#B9405A'; g.fillRect(x - 56 * S, y - 42 * S, 112 * S, 42 * S); g.fillStyle = '#FFF0B4'; for (let i = -3; i <= 3; i++) g.fillRect(x + i * 15 * S - 5 * S, y - 35 * S, 10 * S, 28 * S); g.fillStyle = 'rgba(162,58,82,.7)'; for (let i = -3; i <= 3; i++) g.fillRect(x + i * 15 * S - .7 * S, y - 35 * S, 1.4 * S, 28 * S);
      roof(g, x, y - 40 * S, 168 * S, 34 * S, '#2C2A66', '#5C54A8', '#FFD36B'); g.fillStyle = '#A23A52'; g.fillRect(x - 32 * S, y - 88 * S, 64 * S, 20 * S); g.fillStyle = '#FFF0B4'; for (let i = -2; i <= 2; i++) g.fillRect(x + i * 11 * S - 3.6 * S, y - 85 * S, 7.2 * S, 13 * S); roof(g, x, y - 85 * S, 108 * S, 30 * S, '#2C2A66', '#6A60B8', '#FFD36B'); g.restore();
      for (const [cx, cy, w, hh, s] of [[.1, .88, .8, 70, 81], [.92, .89, .8, 74, 82], [.5, .92, 1.3, 66, 83]]) cloud(g, cx * W, b + h * cy, w * W, hh * S, '#FFE4DE', '#D9A2D6', '#7A5CB4', s);
      for (const [lx, ly, s] of [[.08, .5, .9], [.93, .42, .8], [.88, .62, 1], [.13, .24, .6]]) lanternPaper(g, lx * W, b + h * ly, s * S * 1.15);
    },
    (g, W, H, b, S, h) => {
      cloud(g, 0, H + 2 * S, W * .8, 84 * S, '#FFF0EA', '#E6B4DC', '#8264B8', 91); cloud(g, W, H + 8 * S, W * .8, 96 * S, '#FFF0EA', '#E0AEDA', '#7C5EB4', 92);
      for (const [x, y, w] of [[-.04, .12, 190], [1.05, .3, 170], [-.03, .66, 150]]) { kasumi(g, x * W, b + h * y, w * S, 17 * S, lin(g, 0, b + h * y - 14 * S, 0, b + h * y + 30 * S, [0, 'rgba(255,226,150,.95)'], [1, 'rgba(240,164,110,.8)']), 'rgba(255,250,220,.9)'); }
    }]
];
const spanOf = i => i + 1 < ZONES.length ? ZONES[i + 1].at - ZONES[i].at : 420;
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function buildLayer(world, z, l) {
  const {w, h, scale} = world, extra = Math.min(h * .8, spanOf(z) * scale * F[l]) + 4, q = Math.min(world.dpr, l === 0 ? 1.25 : 1.6);
  const c = newCanvas(w * q, (h + extra) * q), g = c.getContext('2d'); g.scale(q, q);
  PAINT[z][l](g, w, h + extra, extra, w / 390, h);
  g.globalCompositeOperation = 'source-atop'; paper(g, w, h + extra, .5, true); // washi grain, baked in so frames stay cheap
  return {c, extra};
}
/** Used by the share card: a whole zone painted at any size, no caching. */
export function paintZone(ctx, z, w, h) {
  const s = skyAt(ZONES[z].at + 25); ctx.fillStyle = lin(ctx, 0, 0, 0, h, [0, css(s[0])], [.5, css(s[1])], [.86, css(s[2])], [1, css(s[2])]); ctx.fillRect(0, 0, w, h);
  for (const p of PAINT[z]) { ctx.save(); p(ctx, w, h, 0, w / 390, h); ctx.restore(); }
}
export function paper(ctx, w, h, alpha, atop = false) {
  if (!paper.tile) {
    const c = newCanvas(220, 220), g = c.getContext('2d'), r = rng(9), d = g.createImageData(220, 220);
    for (let i = 0; i < 220 * 220; i++) { const v = 128 + (r() - .5) * 90; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 60; } g.putImageData(d, 0, 0);
    for (let i = 0; i < 46; i++) { const x = r() * 220, y = r() * 220, a = r() * 6; g.strokeStyle = r() < .5 ? 'rgba(255,255,255,.5)' : 'rgba(90,76,60,.3)'; g.lineWidth = .6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14, x + Math.cos(a + .8) * 26, y + Math.sin(a + .8) * 26); g.stroke(); }
    paper.tile = c;
  }
  ctx.save(); ctx.globalAlpha = alpha; if (atop) ctx.globalAlpha = alpha * .22; else ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = ctx.createPattern(paper.tile, 'repeat'); ctx.fillRect(0, 0, w, h); ctx.restore();
}

function shafts(world) {
  if (world.shaft?.w === world.w && world.shaft?.h === world.h) return world.shaft.c;
  const {w, h} = world, c = newCanvas(w * .5, h * .5), g = c.getContext('2d'); g.scale(.5, .5); g.translate(w * .78, -h * .08);
  for (let i = 0; i < 5; i++) { g.save(); g.rotate(.34 + i * .19); g.fillStyle = lin(g, 0, 0, 0, h * 1.25, [0, 'rgba(255,246,214,.95)'], [1, 'rgba(255,246,214,0)']); g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.lineTo(w * (.1 + .05 * (i % 2)), h * 1.3); g.lineTo(-w * .07, h * 1.3); g.fill(); g.restore(); }
  world.shaft = {w, h, c}; return c;
}
export function createWorld() { return {w: 0, h: 0, scale: 3, dpr: 2, layers: new Map(), info: {}, bright: 0, lastBuild: -1e9}; }
export function resizeWorld(world, w, h, scale = 3, dpr = 2) {
  if (world.w === w && world.h === h && world.dpr === dpr) return;
  Object.assign(world, {w, h, scale, dpr}); world.layers.clear();
}
function ambientEvent(seed, at, channel, slotMs, durationMin, durationSpan) {
  const slot = Math.floor(at / slotMs); let best = NONE;
  for (let s = slot - 1; s <= slot; s++) {
    if (s < 0) continue;
    const h1 = hash(seed ^ ((channel + 1) * 0x9E3779B9 ^ s)), h2 = hash(seed ^ ((channel + 7) * 0x85EBCA6B ^ s));
    const u = (at - s * slotMs - slotMs * (.08 + .58 * h1)) / (durationMin + durationSpan * h2);
    if (u > 0 && u < 1) { const strength = Math.sin(Math.PI * u) ** 2; if (strength > best.strength) best = {strength, progress: u, slot: s}; }
  }
  return best;
}
export function petal(ctx, x, y, s, a, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s * (.45 + .55 * Math.abs(Math.cos(a * 1.7)))); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.bezierCurveTo(3.6, -3, 3.4, 2.4, .7, 4); ctx.lineTo(0, 3); ctx.lineTo(-.7, 4); ctx.bezierCurveTo(-3.4, 2.4, -3.6, -3, 0, -4); ctx.fill(); ctx.restore();
}
function crane(ctx, x, y, s, flap) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); const f = Math.sin(flap) * 9;
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(-16, 2); ctx.quadraticCurveTo(-4, -4, 8, -1); ctx.quadraticCurveTo(18, -3, 27, -7); ctx.quadraticCurveTo(18, 0, 9, 3); ctx.quadraticCurveTo(-4, 6, -16, 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-8, -12 - f, -22, -17 - f * 1.5); ctx.quadraticCurveTo(-6, -15 - f, 6, 0); ctx.fill(); ctx.fillStyle = '#3E3A5C'; ctx.beginPath(); ctx.moveTo(-22, -17 - f * 1.5); ctx.quadraticCurveTo(-14, -14 - f * 1.2, -12, -9 - f * .7); ctx.quadraticCurveTo(-18, -13 - f, -22, -17 - f * 1.5); ctx.fill();
  ctx.fillStyle = '#D93E33'; ctx.beginPath(); ctx.arc(25, -7, 1.7, 0, TAU); ctx.fill(); ctx.strokeStyle = '#3E3A5C'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-15, 2); ctx.lineTo(-27, 5); ctx.stroke(); ctx.restore();
}

export function drawWorld(ctx, world, {at, camera, seed, reduced, bright = 0}) {
  const {w, h, scale} = world, c = Math.max(0, camera), sky = skyAt(c), zi = zoneIndex(c), t = reduced ? 0 : at;
  world.bright += (clamp(bright, 0, 1) - world.bright) * .05; const br = world.bright;
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [0, css(mix(sky[0], sky[3], br * .16))], [.5, css(mix(sky[1], sky[3], br * .22))], [.88, css(mix(sky[2], sky[3], br * .3))], [1, css(sky[2])]); ctx.fillRect(0, 0, w, h);
  // A new zone arrives as one mist sweep in time, so no height rests between two pictures.
  if (world.cur === undefined || c < 1 && world.cur) Object.assign(world, {cur: zi, prev: zi, fadeAt: -1e9});
  else if (zi !== world.cur) Object.assign(world, {prev: world.cur, cur: zi, fadeAt: at});
  const mixU = reduced ? 1 : clamp((at - world.fadeAt) / 1100, 0, 1), cross = smooth(mixU);
  const need = [world.cur, ...(cross < 1 ? [world.prev] : []), ...(zi + 1 < ZONES.length ? [zi + 1] : [])]; let built = false;
  for (const i of need) for (let l = 0; l < 3; l++) { const key = i * 3 + l; if (world.layers.has(key)) continue; const now = i === world.cur || i === world.prev && cross < 1; if (now || !built && at - world.lastBuild > 350) { world.layers.set(key, buildLayer(world, i, l)); if (!now) { built = true; world.lastBuild = at; } } }
  for (const key of world.layers.keys()) if (!need.includes(Math.floor(key / 3))) world.layers.delete(key);
  const put = (i, l, a) => { const L = world.layers.get(i * 3 + l); if (!L || a <= 0) return; const shift = clamp((c - ZONES[i].at) * scale * F[l], 0, L.extra); ctx.globalAlpha = a; ctx.drawImage(L.c, 0, shift - L.extra, w, h + L.extra); ctx.globalAlpha = 1; };
  const show = l => { if (cross < 1 && world.prev !== world.cur) put(world.prev, l, 1 - smooth(mixU * 1.6 - .2)); put(world.cur, l, world.prev === world.cur ? 1 : smooth(mixU * 1.6 - .35)); };
  const rainBase = 1 - smooth((c - 60) / 380), lull = reduced ? NONE : ambientEvent(seed, at, 0, 26000, 4200, 2600), gust = reduced ? NONE : ambientEvent(seed, at, 1, 19000, 3000, 2400), bird = reduced ? NONE : ambientEvent(seed, at, 2, 23000, 5200, 2600), light = reduced ? NONE : ambientEvent(seed, at, 3, 21000, 5200, 3000);
  const rain = rainBase * (1 - br * .75);
  show(0);
  if (!reduced && zi === 5) for (let i = 0; i < 16; i++) { const x = hash(i + 700) * w, y = hash(i + 720) ** 1.3 * h * .6, a = Math.max(0, Math.sin(t * .0011 + i * 2.1)) ** 6; if (a < .03) continue; ctx.fillStyle = css('#FFFFFF', a); const s = 5.5 * a + 1; ctx.beginPath(); for (let j = 0; j < 8; j++) { const q = j % 2 ? s * .22 : s, an = j * Math.PI / 4; ctx.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); } ctx.fill(); }
  if (c > 380 && c < 1040 && bird.strength > 0) { const a = Math.min(1, bird.strength * 2); ctx.globalAlpha = a; for (let i = 0; i < 3; i++) crane(ctx, lerp(-60, w + 60, bird.progress) - i * 34, h * (.24 + .1 * hash(bird.slot + 3)) + (i % 2 ? 20 : 0) - bird.progress * 40, (.8 - i * .14) * w / 390, at * .009 + i); ctx.globalAlpha = 1; }
  show(1);
  // Light shafts: weather, plus the sky's answer to clean landings.
  const shaft = clamp(.18 + light.strength * .35 + br * .42, 0, .7) * (c < 1000 ? 1 : .35);
  if (shaft > .02) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = shaft; const sway = reduced ? 0 : Math.sin(t * .00023) * .025; ctx.translate(w * .78, -h * .08); ctx.rotate(sway); ctx.translate(-w * .78, h * .08); ctx.drawImage(shafts(world), 0, 0, w, h); ctx.restore(); }
  if (mixU < 1 && world.prev !== world.cur) { const y = lerp(h * 1.25, -h * .3, mixU); ctx.fillStyle = lin(ctx, 0, y - h * .5, 0, y + h * .5, [0, css(ZONES[zi].haze, 0)], [.5, css(ZONES[zi].haze, .85 * Math.sin(Math.PI * mixU))], [1, css(ZONES[zi].haze, 0)]); ctx.fillRect(0, 0, w, h); }
  show(2);
  // Rain, softer behind and a few bright threads.
  if (rain > .02) {
    const lean = -.16 - gust.strength * .22, k = 1 - lull.strength * .6; ctx.lineCap = 'round';
    for (const [n, sp, len, lw, al] of [[34, .62, 24, .9, .3], [15, .95, 40, 1.35, .42]]) { ctx.strokeStyle = css('#F4FBFF', al * 1.15 * rain * k); ctx.lineWidth = lw; ctx.beginPath(); for (let i = 0; i < n; i++) { const q = hash(i * 7 + n), v = sp * (.8 + .4 * hash(i + n * 3)), y = ((q * 1.3 + t * .001 * v) % 1.3 - .15) * h, x = ((hash(i * 13 + n) * 1.3 + (y / h) * lean) % 1.3) * w; ctx.moveTo(x, y); ctx.lineTo(x + lean * len, y + len); } ctx.stroke(); }
  }
  // Drifting life: fireflies in the grove, new leaves on the stairs, blossom in the clear.
  if (!reduced) for (let i = 0; i < 12; i++) {
    const a = hash(i + 50), b = hash(i + 90), sp = 14000 + 9000 * a, u = ((t / sp + b) % 1), x = ((a * 1.2 - .1) * w + Math.sin(t * .0007 + i * 2) * 26 + u * 40 * (1 + gust.strength)), y = u * h * 1.1 - 20, f = Math.sin(Math.PI * u);
    if (zi === 0) { const g = Math.max(0, Math.sin(t * .0016 + i * 2.4)) ** 2; if (i < 7) glow(ctx, a * w, h * (.45 + .45 * b) + Math.sin(t * .0008 + i) * 14, 9, '#FFF2A8', .85 * g); }
    else if (zi === 1 && i < 6) petal(ctx, x, y, 1.3, t * .0016 + i, css('#C9E88C', .9 * f));
    else if (zi === 3 && i < 5) petal(ctx, x, y, 1.1, t * .0014 + i, css('#FFF3E4', .8 * f));
    else if (zi === 4) petal(ctx, x, y, 1.25, t * .0018 + i, css(i % 3 ? '#FFC2D4' : '#FFFFFF', .95 * f));
    else if (zi === 5 && i < 8) glow(ctx, x, h - y, 7, '#FFDFA0', .8 * f);
  }
  const forest = 1 - smooth((c - 120) / 260);
  world.info = {rain: rain, rainLull: lull.strength, gust: gust.strength, bird: bird.strength, light: light.strength, forest, zone: ZONES[zi].id, zoneIndex: zi, bright: br, sky};
  return world.info;
}
