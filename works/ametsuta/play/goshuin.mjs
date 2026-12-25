/** 朱印帳: eight vermilion seals kept on this device only. */
import {serif} from './stage.mjs?v=20261225-koharu-a';
const TAU = Math.PI * 2;
export const STAMPS = [
  {id: 'hatsu', seal: '初登', name: '初のぼり', how: 'はじめて着地', test: r => r.height > 0, shape: 'round', icon: 'sprout'},
  {id: 'torii', seal: '鳥居', name: '千本鳥居', how: '10 m に到達', test: r => r.height >= 100, shape: 'square', icon: 'torii'},
  {id: 'kiri', seal: '霧峰', name: '霧の峰', how: '25 m に到達', test: r => r.height >= 250, shape: 'gourd', icon: 'peak'},
  {id: 'unkai', seal: '雲海', name: '雲海の朝', how: '45 m に到達', test: r => r.height >= 450, shape: 'fan', icon: 'cloud'},
  {id: 'hare', seal: '天晴', name: '天晴の空', how: '70 m に到達', test: r => r.height >= 700, shape: 'sun', icon: 'sun'},
  {id: 'miya', seal: '天宮', name: '天つ宮', how: '100 m に到達', test: r => r.height >= 1000, shape: 'octagon', icon: 'star'},
  {id: 'pita3', seal: '三連', name: 'ぴたり三連', how: '中心へ3回つづけて着地', test: r => r.chain >= 3, shape: 'flower', icon: 'drops'},
  {id: 'pita7', seal: '七連', name: 'ぴたり七連', how: '中心へ7回つづけて着地', test: r => r.chain >= 7, shape: 'bell', icon: 'bell'}
];
export function createBook(profile = '') {
  const key = 'ametsuta-v3-goshuin' + (profile ? ':' + profile : ''); let got = new Set();
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); if (Array.isArray(v)) got = new Set(v.filter(id => STAMPS.some(s => s.id === id))); } catch {}
  return {
    has: id => got.has(id), get count() { return got.size; },
    /** Returns the stamps newly earned by {height (world units), chain}. */
    award(result) {
      const fresh = STAMPS.filter(s => !got.has(s.id) && s.test(result)); if (!fresh.length) return fresh;
      fresh.forEach(s => got.add(s.id)); try { localStorage.setItem(key, JSON.stringify([...got])); } catch {} return fresh;
    }
  };
}
function outline(shape, r) {
  const p = new Path2D(), poly = (n, a0, rr = r) => { for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } p.closePath(); };
  if (shape === 'square') p.roundRect(-r * .86, -r * .86, r * 1.72, r * 1.72, r * .16);
  else if (shape === 'octagon') poly(8, TAU / 16, r * 1.02);
  else if (shape === 'sun') { for (let i = 0; i < 48; i++) { const a = i * TAU / 48, q = r * (i % 4 < 2 ? 1 : .89); p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } p.closePath(); }
  else if (shape === 'flower') { for (let i = 0; i <= 90; i++) { const a = i * TAU / 90 - TAU / 4, q = r * (.86 + .13 * Math.abs(Math.cos(a * 2.5 + TAU / 8 * 5))); p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } p.closePath(); }
  else if (shape === 'gourd') { p.moveTo(0, -r); p.bezierCurveTo(r * .82, -r, r * .84, -r * .3, r * .56, -r * .14); p.bezierCurveTo(r * 1.14, r * .1, r * 1.04, r, 0, r); p.bezierCurveTo(-r * 1.04, r, -r * 1.14, r * .1, -r * .56, -r * .14); p.bezierCurveTo(-r * .84, -r * .3, -r * .82, -r, 0, -r); p.closePath(); }
  else if (shape === 'fan') { p.moveTo(-r * 1.02, -r * .34); p.quadraticCurveTo(0, -r * 1.24, r * 1.02, -r * .34); p.lineTo(r * .42, r * .8); p.quadraticCurveTo(0, r * .56, -r * .42, r * .8); p.closePath(); }
  else if (shape === 'bell') { p.moveTo(0, -r); p.bezierCurveTo(r * .86, -r, r * .7, -r * .1, r * .98, r * .62); p.quadraticCurveTo(0, r * 1.02, -r * .98, r * .62); p.bezierCurveTo(-r * .7, -r * .1, -r * .86, -r, 0, -r); p.closePath(); }
  else p.arc(0, 0, r, 0, TAU);
  return p;
}
function icon(g, k, s) {
  g.lineWidth = s * .13; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (k === 'sprout') { g.moveTo(0, s * .5); g.quadraticCurveTo(-s * .06, 0, 0, -s * .06); g.stroke(); for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, -s * .02); g.bezierCurveTo(d * s * .1, -s * .56, d * s * .56, -s * .6, d * s * .72, -s * .36); g.bezierCurveTo(d * s * .5, s * .06, d * s * .2, s * .06, 0, -s * .02); g.fill(); } }
  else if (k === 'torii') { g.moveTo(-s * .68, -s * .42); g.quadraticCurveTo(0, -s * .26, s * .68, -s * .42); g.moveTo(-s * .52, -s * .08); g.lineTo(s * .52, -s * .08); g.moveTo(-s * .36, -s * .3); g.lineTo(-s * .42, s * .52); g.moveTo(s * .36, -s * .3); g.lineTo(s * .42, s * .52); g.stroke(); }
  else if (k === 'peak') { g.moveTo(-s * .74, s * .4); g.lineTo(-s * .2, -s * .5); g.lineTo(s * .1, 0); g.lineTo(s * .3, -s * .24); g.lineTo(s * .74, s * .4); g.closePath(); g.fill(); }
  else if (k === 'cloud') { for (const [x, y, w] of [[-.16, -.3, .8], [.1, .02, 1.3], [-.1, .34, 1]]) { g.moveTo((x - w / 2) * s, y * s); g.lineTo((x + w / 2) * s, y * s); } g.lineWidth = s * .22; g.stroke(); }
  else if (k === 'sun') { g.arc(0, 0, s * .3, 0, TAU); g.fill(); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.moveTo(Math.cos(a) * s * .46, Math.sin(a) * s * .46); g.lineTo(Math.cos(a) * s * .66, Math.sin(a) * s * .66); } g.stroke(); }
  else if (k === 'star') { for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, q = i % 2 ? s * .28 : s * .66; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); }
  else if (k === 'drops') { for (const [x, y] of [[-.42, .1], [0, -.24], [.42, .1]]) { g.moveTo(x * s, (y - .34) * s); g.bezierCurveTo((x + .3) * s, (y + .1) * s, (x + .2) * s, (y + .36) * s, x * s, (y + .36) * s); g.bezierCurveTo((x - .2) * s, (y + .36) * s, (x - .3) * s, (y + .1) * s, x * s, (y - .34) * s); } g.fill(); }
  else if (k === 'bell') { g.arc(0, 0, s * .52, 0, TAU); g.moveTo(-s * .34, s * .12); g.lineTo(s * .34, s * .12); g.moveTo(0, s * .12); g.lineTo(0, s * .44); g.moveTo(0, -s * .52); g.lineTo(0, -s * .7); g.stroke(); }
}
/** Draws a seal of radius r. Unearned seals show as a faint pressed outline. */
export function drawStamp(ctx, stamp, x, y, r, got = true, rot = -.08) {
  const c = document.createElement('canvas'), q = Math.min(3, Math.max(1, ctx.getTransform().a)), size = Math.ceil(r * 2.5 * q); c.width = c.height = size;
  const g = c.getContext('2d'); g.translate(size / 2, size / 2); g.scale(q, q); const red = '#D03A2B', p = outline(stamp.shape, r);
  if (!got) { g.strokeStyle = 'rgba(96,74,70,.34)'; g.lineWidth = r * .035; g.setLineDash([r * .1, r * .09]); g.stroke(p); g.fillStyle = 'rgba(96,74,70,.34)'; g.font = `700 ${r * .62}px ${serif}`; g.textAlign = 'center'; g.fillText('？', 0, r * .22); }
  else {
    g.fillStyle = red; g.fill(p); g.save(); g.scale(.9, .9); g.strokeStyle = '#FFF6E8'; g.lineWidth = r * .045; g.stroke(p); g.restore();
    g.fillStyle = g.strokeStyle = '#FFF6E8'; g.save(); g.translate(0, stamp.shape === 'gourd' ? -r * .5 : -r * .4); icon(g, stamp.icon, r * (stamp.shape === 'gourd' ? .42 : .5)); g.restore();
    g.font = `800 ${r * .56}px ${serif}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(stamp.seal, 0, r * (stamp.shape === 'fan' ? .24 : .36));
    // Uneven ink, as from a real seal
    g.globalCompositeOperation = 'destination-out'; let s = stamp.id.length * 977 + stamp.id.charCodeAt(1) * 31; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 130; i++) { g.globalAlpha = .2 + rnd() * .5; g.beginPath(); g.arc((rnd() - .5) * r * 2.1, (rnd() - .5) * r * 2.1, rnd() * r * .026, 0, TAU); g.fill(); }
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(got ? rot : 0); if (got) ctx.globalAlpha *= .94; ctx.drawImage(c, -size / 2 / q, -size / 2 / q, size / q, size / q); ctx.restore();
}
