/**
 * The things she climbs: platforms, vine, dew, and the small celebrations around a
 * landing. The bright lip of a platform is always exactly the width the physics
 * uses; ornaments hang below it and never past its ends.
 */
import {zoneIndex, shide, petal} from './world.mjs?v=20261226-shino-d';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const h1 = n => { let x = Math.imul((n | 0) + 0x9E37, 0x45D9F3B); x = Math.imul(x ^ (x >>> 15), 0x2C1B3C6D); return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };
const INK = '#2B2444';
export const serif = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif';

const KINDS = ['leaf', 'stage', 'stone', 'cloud', 'islet', 'lotus'];
/** Zone by zone the footholds change craft, with a leaf returning now and then. */
export function kindOf(index, y) { const z = zoneIndex(y - 1); return z && h1(index * 7 + 3) < .26 ? 'leaf' : KINDS[z]; }

function vgrad(g, y0, y1, ...cs) { const l = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); return l; }
function drop(g, x, y, r) {
  g.fillStyle = 'rgba(70,140,170,.55)'; g.beginPath(); g.ellipse(x, y + r * .15, r, r * 1.05, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(232,252,255,.95)'; g.beginPath(); g.ellipse(x, y, r * .78, r * .8, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(120,196,214,.8)'; g.beginPath(); g.ellipse(x + r * .1, y + r * .2, r * .52, r * .5, 0, 0, TAU); g.fill();
  g.fillStyle = '#FFF'; g.beginPath(); g.arc(x - r * .28, y - r * .3, r * .26, 0, TAU); g.fill();
}
const BODY = {
  leaf(g, H, d, id, lw) {
    const v = h1(id * 5) < .5 ? 1 : -1, p = new Path2D(); // a cupped leaf with a serrated keel
    p.moveTo(-H, 0); p.lineTo(H, 0); const pts = [[.93, .34], [.76, .5], [.66, .78], [.42, .84], [.24, 1.06], [0, 1]];
    let px = H, py = 0; for (const [a, b] of pts) { p.quadraticCurveTo((px + a * H) / 2 + H * .05, (py + b * d) / 2 + d * .1, a * H, b * d); px = a * H; py = b * d; }
    for (const [a, b] of pts.slice(0, -1).reverse()) { p.quadraticCurveTo((px - a * H) / 2 - H * .05, (py + b * d) / 2 + d * .1, -a * H, b * d); px = -a * H; py = b * d; } p.quadraticCurveTo(-H, d * .2, -H, 0); p.closePath();
    g.strokeStyle = INK; g.lineWidth = 1.8 + lw * 2; g.beginPath(); g.moveTo(v * H * .1, d * .9); g.bezierCurveTo(v * H * .16, d * 1.4, v * H * .52, d * 1.3, v * H * .5, d * 1.72); g.bezierCurveTo(v * H * .48, d * 2, v * H * .2, d * 1.94, v * H * .28, d * 1.7); g.stroke(); g.strokeStyle = '#5FA85E'; g.lineWidth = 1.8; g.stroke();
    g.fillStyle = vgrad(g, 0, d, '#A6E07C', '#58B56B', '#2A8A6A'); g.fill(p); g.save(); g.clip(p);
    g.fillStyle = 'rgba(16,84,92,.5)'; g.beginPath(); g.moveTo(-H, d * .2); g.quadraticCurveTo(-H * .2, d * .9, H, d * .42); g.lineTo(H, d * 1.3); g.lineTo(-H, d * 1.3); g.fill();
    g.strokeStyle = 'rgba(230,255,196,.8)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, d); for (const s of [-1, 1]) for (const u of [.12, .4, .68]) { g.moveTo(0, d * u); g.quadraticCurveTo(s * H * .4, d * u * .7, s * H * (.95 - u * .4), d * (u * .55 + .06)); } g.stroke(); g.restore();
    g.strokeStyle = INK; g.lineWidth = lw; g.stroke(p);
    if (H > 15) { drop(g, -v * H * .5, d * .36, 2.3); drop(g, -v * H * .24, d * .62, 1.6); }
    if (h1(id * 11) < .45 && H > 12) for (let i = 0; i < 3; i++) { const fx = v * H * (.5 + i * .16), fy = d * (.42 - i * .06), c = ['#7E93F2', '#B58CEB', '#F09CC8'][i]; g.fillStyle = c; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(fx + Math.cos(j * 1.57 + i) * 2, fy + Math.sin(j * 1.57 + i) * 2, 1.9, 0, TAU); g.fill(); } g.fillStyle = '#FFFCE2'; g.beginPath(); g.arc(fx, fy, 1, 0, TAU); g.fill(); }
  },
  stage(g, H, d, id, lw) { // a small lacquered dance stage with a sacred rope
    const k = Math.min(1, H / 22); g.fillStyle = INK; g.fillRect(-H * .8, d * .3, H * 1.6, d * .5);
    g.fillStyle = '#8E2030'; for (const x of [-.72, -.24, .24, .72]) g.fillRect(x * H - 2.6 * k, d * .3, 5.2 * k, d * .56);
    g.fillStyle = '#FFCB6B'; g.globalAlpha *= .75; g.fillRect(-H * .62, d * .42, H * .3, d * .24); g.fillRect(-H * .15, d * .42, H * .3, d * .24); g.fillRect(H * .32, d * .42, H * .3, d * .24); g.globalAlpha /= .75;
    g.fillStyle = vgrad(g, 0, d * .42, '#FF8A5C', '#E8492F', '#A92A2C'); g.strokeStyle = INK; g.lineWidth = lw; g.beginPath(); g.rect(-H, 0, H * 2, d * .4); g.fill(); g.stroke();
    g.fillStyle = vgrad(g, 0, d * .4, '#FFE9A2', '#D99A35'); for (const s of [-1, 1]) { g.beginPath(); g.rect(s * H - (s > 0 ? 5.5 * k : 0), 0, 5.5 * k, d * .4); g.fill(); g.stroke(); }
    g.fillStyle = vgrad(g, d * .8, d * 1.02, '#E8492F', '#8E2030'); g.beginPath(); g.moveTo(-H * .9, d * .8); g.lineTo(H * .9, d * .8); g.lineTo(H * .74, d * 1.04); g.lineTo(-H * .74, d * 1.04); g.closePath(); g.fill(); g.stroke();
    const n = Math.max(6, Math.round(H * .5)); for (let i = 0; i < n; i++) { const u = (i + .5) / n, x = lerp(-H * .8, H * .8, u), y = d * .46 + Math.sin(u * Math.PI) * d * .36; g.save(); g.translate(x, y); g.rotate(-.8); g.fillStyle = '#A97E3E'; g.beginPath(); g.ellipse(.4, .7, 3.2 * k, 1.9 * k, 0, 0, TAU); g.fill(); g.fillStyle = '#FFE7A8'; g.beginPath(); g.ellipse(0, 0, 2.9 * k, 1.5 * k, 0, 0, TAU); g.fill(); g.restore(); }
    for (const s of [-1, 1]) shide(g, s * H * .36, d * .86, 10 * k, '#FFFFFF', '#CDD3EA');
  },
  stone(g, H, d, id, lw) { // a mossy step
    const p = new Path2D(); p.moveTo(-H, 0); p.lineTo(H, 0); p.lineTo(H * .94, d * .34); p.lineTo(H * .72, d * .62); p.lineTo(H * .4, d * .98); p.lineTo(-H * .1, d * 1.06); p.lineTo(-H * .54, d * .84); p.lineTo(-H * .88, d * .44); p.closePath();
    g.fillStyle = vgrad(g, 0, d, '#B9C4CC', '#8492A6', '#56627E'); g.fill(p); g.save(); g.clip(p);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(H, 0); g.lineTo(H * .3, 0); g.lineTo(H * .5, d * .6); g.lineTo(H * .75, d * .6); g.fill(); g.fillStyle = 'rgba(42,48,88,.34)'; g.beginPath(); g.moveTo(-H, 0); g.lineTo(-H * .5, 0); g.lineTo(-H * .3, d * .6); g.lineTo(H * .1, d * 1.1); g.lineTo(-H, d * 1.1); g.fill();
    g.fillStyle = vgrad(g, 0, d * .5, '#C6E383', '#6FAF5E', '#3D8660'); g.beginPath(); g.moveTo(-H, -1); g.lineTo(H, -1); g.lineTo(H, d * .2); for (let i = 0; i < 7; i++) { const u = 1 - (i + 1) / 7; g.quadraticCurveTo(lerp(-H, H, u + .07), d * (.26 + .5 * h1(id * 3 + i)), lerp(-H, H, u), d * .2); } g.fill(); g.restore();
    g.strokeStyle = INK; g.lineWidth = lw; g.stroke(p);
    if (H > 13) { const s = h1(id) < .5 ? 1 : -1; g.lineWidth = 1.2; g.strokeStyle = '#3D8660'; for (const [a, l] of [[.4, 9], [.5, 12], [.62, 8]]) { g.beginPath(); g.moveTo(s * H * .7, d * .3); g.quadraticCurveTo(s * H * .8, d * .3 + l * .6, s * H * (a + .3), d * .3 + l); g.stroke(); } }
  },
  cloud(g, H, d, id, lw) { // a gilded cloud
    const p = new Path2D(), ds = [[-.68, .34, .3], [-.3, .56, .4], [.16, .62, .44], [.6, .38, .34], [-.04, .3, .42]], r = Math.min(H, d * 1.5);
    p.moveTo(-H, 0); p.lineTo(H, 0); p.lineTo(H * .92, d * .4); p.lineTo(-H * .92, d * .4); p.closePath(); const q = new Path2D(p); for (const [x, y, s] of ds) { q.moveTo(x * H + s * r, y * d); q.arc(x * H, y * d, s * r, 0, TAU); }
    g.save(); g.beginPath(); g.rect(-H, 0, H * 2, d * 3); g.clip(); g.strokeStyle = '#8A5A96'; g.lineWidth = lw * 2; g.stroke(q); g.fillStyle = vgrad(g, 0, d * 1.2, '#FFFDF4', '#FFE0C8', '#E7A0BC'); g.fill(q);
    g.strokeStyle = 'rgba(200,110,150,.65)'; g.lineWidth = 1.2; for (const [x, y, s] of ds.slice(0, 4)) { g.beginPath(); for (let a = 0; a < 5.2; a += .35) { const rr = s * r * .72 * (1 - a / 6.6); g.lineTo(x * H + Math.cos(a + .6) * rr, y * d + Math.sin(a + .6) * rr); } g.stroke(); } g.restore();
    g.fillStyle = vgrad(g, 0, d * .2, '#FFE79A', '#E9A23C'); g.fillRect(-H, 0, H * 2, d * .2); g.strokeStyle = '#8A5A96'; g.lineWidth = lw; g.strokeRect(-H, 0, H * 2, d * .2);
  },
  islet(g, H, d, id, lw) { // a crumb of floating meadow
    const p = new Path2D(); p.moveTo(-H, 0); p.lineTo(H, 0); p.lineTo(H * .86, d * .36); p.lineTo(H * .5, d * .66); p.lineTo(H * .2, d * 1.2); p.lineTo(-H * .04, d * 1.42); p.lineTo(-H * .24, d * 1.06); p.lineTo(-H * .62, d * .7); p.lineTo(-H * .88, d * .34); p.closePath();
    g.fillStyle = vgrad(g, 0, d * 1.4, '#C9B7C4', '#8E93BE', '#5D6FA8'); g.fill(p); g.save(); g.clip(p); g.fillStyle = 'rgba(255,246,230,.55)'; g.beginPath(); g.moveTo(H, 0); g.lineTo(H * .24, 0); g.lineTo(0, d * 1.5); g.lineTo(H * .5, d * .8); g.fill(); g.fillStyle = 'rgba(52,60,124,.3)'; g.beginPath(); g.moveTo(-H, 0); g.lineTo(-H * .4, 0); g.lineTo(-H * .1, d * 1.4); g.lineTo(-H, d); g.fill();
    g.fillStyle = vgrad(g, 0, d * .5, '#E2F58E', '#84CB62', '#349068'); g.beginPath(); g.moveTo(-H, -1); g.lineTo(H, -1); g.lineTo(H, d * .24); for (let i = 0; i < 8; i++) { const u = 1 - (i + 1) / 8; g.quadraticCurveTo(lerp(-H, H, u + .06), d * (.34 + .4 * h1(id * 3 + i)), lerp(-H, H, u), d * .22); } g.fill(); g.restore(); g.strokeStyle = INK; g.lineWidth = lw; g.stroke(p);
    if (H > 11) for (let i = 0; i < 3; i++) { const x = lerp(-.7, .7, h1(id * 9 + i)) * H, y = d * (.2 + .12 * i); g.fillStyle = i % 2 ? '#FFFFFF' : '#FFA9C4'; for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(x + Math.cos(j * 1.257) * 1.9, y + Math.sin(j * 1.257) * 1.9, 1.5, 0, TAU); g.fill(); } g.fillStyle = '#FFD75E'; g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill(); }
  },
  lotus(g, H, d, id, lw) { // the lotus seat of the palace above the stars
    const glow = g.createRadialGradient(0, d * .5, 0, 0, d * .5, H * 1.5); glow.addColorStop(0, 'rgba(255,214,150,.5)'); glow.addColorStop(1, 'rgba(255,190,170,0)'); g.fillStyle = glow; g.fillRect(-H * 1.5, -d, H * 3, d * 3.4);
    g.strokeStyle = INK; g.lineWidth = lw; const pet = (x, w, y, l, c0, c1) => { g.fillStyle = vgrad(g, y, y + l, c0, c1); g.beginPath(); g.moveTo(x - w, y); g.bezierCurveTo(x - w * 1.02, y + l * .6, x - w * .4, y + l * .86, x, y + l); g.bezierCurveTo(x + w * .4, y + l * .86, x + w * 1.02, y + l * .6, x + w, y); g.closePath(); g.fill(); g.stroke(); };
    for (const x of [-.74, -.25, .25, .74]) pet(x * H, H * .25, d * .1, d * .98 - Math.abs(x) * d * .3, '#FFB6C9', '#8D5FC2'); for (const x of [-.5, 0, .5]) pet(x * H, H * .26, d * .1, d * .8 - Math.abs(x) * d * .22, '#FFF1E4', '#F68FB0'); 
    g.fillStyle = vgrad(g, 0, d * .24, '#FFF0AE', '#E9A23C'); g.fillRect(-H, 0, H * 2, d * .2); g.strokeRect(-H, 0, H * 2, d * .2);
  }
};
/** l: {x, y, half, depth}. The lip runs exactly from x-half to x+half at y. */
export function drawPlatform(ctx, l, {kind = 'leaf', id = 0, alpha = 1, flex = 0, past = 0}) {
  if (alpha <= 0) return;
  const big = Math.max(1, l.half / 30), H = l.half / big, d = l.depth * (1 + flex) / big, thin = big ** -.55, lw = clamp(H * .05, 1.1, 2.6) * thin;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(l.x, l.y); ctx.scale(big, big); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  BODY[kind](ctx, H, d, id, lw); ctx.lineCap = 'butt';
  if (!past) { // the catch lip: dark keyline below, light on top
    ctx.fillStyle = INK; ctx.fillRect(-H, 0, H * 2, 3.4 * thin); ctx.fillStyle = '#FFFDE8'; ctx.fillRect(-H, 0, H * 2, 2.3 * thin);
  }
  ctx.restore();
}

export function drawDew(ctx, l, t, alpha = 1, squash = 1) {
  squash = clamp(squash, 0, 1); if (alpha <= 0 || squash <= 0) return;
  const wob = Math.sin(t * .004) * .035, T = l.t * squash * (1 + wob), r = l.r;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(l.x, l.y);
  const g = ctx.createRadialGradient(0, -T * .4, 0, 0, -T * .4, T * 1.9); g.addColorStop(0, 'rgba(214,252,255,.6)'); g.addColorStop(1, 'rgba(160,232,255,0)'); ctx.fillStyle = g; ctx.fillRect(-T * 2, -T * 2.4, T * 4, T * 4);
  const p = new Path2D(); p.moveTo(0, -T * 1.12); p.bezierCurveTo(r * .24, -T * .8, r, -T * .56, r, -T * .32); p.bezierCurveTo(r, 0, r * .6, 0, 0, 0); p.bezierCurveTo(-r * .6, 0, -r, 0, -r, -T * .32); p.bezierCurveTo(-r, -T * .56, -r * .24, -T * .8, 0, -T * 1.12); p.closePath();
  ctx.fillStyle = vgrad(ctx, -T * 1.1, 0, '#E9FDFF', '#7FD6F2', '#3A9BD9'); ctx.fill(p); ctx.strokeStyle = '#23568F'; ctx.lineWidth = 1.2; ctx.stroke(p);
  ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.ellipse(-r * .32, -T * .5, Math.max(.9, r * .17), T * .15, .4, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(196,250,240,.85)'; ctx.beginPath(); ctx.ellipse(r * .2, -T * .15, r * .5, T * .08, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- vine
let leafSprites = null;
function sprites() {
  if (leafSprites) return leafSprites;
  leafSprites = [['#B9EC86', '#5DB964', '#2B8562'], ['#D6F598', '#83CB65', '#3C9A62'], ['#8EDB8A', '#43A56A', '#1F6E62']].map(cs => {
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.translate(10, 48); g.scale(3.1, 3.1); g.lineJoin = 'round';
    const p = new Path2D(); p.moveTo(0, 0); p.bezierCurveTo(0, -5, 3, -9.5, 7, -10.5); p.quadraticCurveTo(10.5, -9, 11.5, -6.6); p.quadraticCurveTo(17, -7.4, 23.5, 0); p.quadraticCurveTo(17, 7.4, 11.5, 6.6); p.quadraticCurveTo(10.5, 9, 7, 10.5); p.bezierCurveTo(3, 9.5, 0, 5, 0, 0); p.closePath();
    g.fillStyle = vgrad(g, -10, 10, ...cs); g.fill(p); g.save(); g.clip(p); g.fillStyle = 'rgba(12,72,84,.32)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(24, 0); g.lineTo(24, 12); g.lineTo(0, 12); g.fill(); g.restore();
    g.strokeStyle = 'rgba(240,255,206,.85)'; g.lineWidth = .8; g.beginPath(); g.moveTo(1, 0); g.lineTo(20, 0); g.moveTo(3.5, 0); g.lineTo(8, -7); g.moveTo(3.5, 0); g.lineTo(8, 7); g.moveTo(10, 0); g.lineTo(14, -4); g.moveTo(10, 0); g.lineTo(14, 4); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(p); return c;
  });
  return leafSprites;
}
const SLIM = .65; // the whole vine, stem to flowers; the physics never sees it
/** Leaf spacing is hashed, so the vine never becomes a ruler for the player. */
export function drawVine(ctx, px, py, tx, ty, {seed = 0, scale = 3, alpha = 1, live = false, t = 0, simple = false}) {
  const len = Math.hypot(tx - px, ty - py); if (len < .5 || alpha <= 0) return;
  const ux = (tx - px) / len, uy = (ty - py) / len, nx = -uy, ny = ux, k = scale / 3.25 * SLIM, amp = 2.1 * k, set = sprites();
  const pt = (s, ph, a) => { const e = Math.min(1, s / 14, (len - s) / 10 + .02), o = Math.sin(s * .085 / k + ph) * a * Math.max(0, e); return [px + ux * s + nx * o, py + uy * s + ny * o]; };
  const path = (ph, a) => { const p = new Path2D(); p.moveTo(px, py); for (let s = 5; s < len; s += 5) p.lineTo(...pt(s, ph, a)); p.lineTo(tx, ty); return p; };
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const A = path(0, amp), B = path(Math.PI, amp * 1.25);
  ctx.strokeStyle = INK; ctx.lineWidth = 6.6 * k; ctx.stroke(A); ctx.lineWidth = 4.6 * k; ctx.stroke(B);
  const g = ctx.createLinearGradient(px, py, tx, ty); g.addColorStop(0, '#2E7A58'); g.addColorStop(.6, '#5DB25F'); g.addColorStop(1, '#B6E77E');
  ctx.strokeStyle = '#24634F'; ctx.lineWidth = 2.6 * k; ctx.stroke(B); ctx.strokeStyle = g; ctx.lineWidth = 4 * k; ctx.stroke(A);
  ctx.save(); ctx.translate(nx * -.9 * k, ny * -.9 * k); ctx.strokeStyle = 'rgba(236,255,190,.75)'; ctx.lineWidth = 1 * k; ctx.stroke(A); ctx.restore();
  let s = 7 * k;
  for (let i = 0; s < len - 5 * k; i++) {
    const r = h1(seed * 131 + i * 17), side = i % 2 ? 1 : -1, grown = live ? smooth((len - s) / (15 * k)) : 1, [x, y] = pt(s, 0, amp), size = (.2 + .1 * r) * k * grown * (simple ? .9 : 1);
    if (grown > .05) {
      ctx.save(); ctx.translate(x + nx * side * 1.6 * k, y + ny * side * 1.6 * k); ctx.rotate(Math.atan2(ny * side, nx * side) - side * (.5 + .5 * r) + Math.sin(t * .0022 + i) * .07); ctx.scale(size, size); ctx.drawImage(set[i % 3], -10, -48); ctx.restore();
      if (!simple && r > .72 && grown > .9) { const bx = x - nx * side * 5 * k, by = y - ny * side * 5 * k; ctx.fillStyle = r > .86 ? '#FF9CB9' : '#FFF6D8'; for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.arc(bx + Math.cos(j * 1.257) * 1.9 * k, by + Math.sin(j * 1.257) * 1.9 * k, 1.7 * k, 0, TAU); ctx.fill(); } ctx.fillStyle = '#F2A93B'; ctx.beginPath(); ctx.arc(bx, by, 1.1 * k, 0, TAU); ctx.fill(); }
    }
    s += (10 + 13 * h1(seed * 77 + i * 5)) * k;
  }
  ctx.restore();
}
/** The fresh leaf she stands on at the growing tip. */
export function drawTipLeaf(ctx, x, y, k, a) {
  const set = sprites(); ctx.save(); ctx.translate(x, y); ctx.rotate(a * .4);
  for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(.02); ctx.scale(.23 * k, .15 * k); ctx.drawImage(set[1], -10, -48); ctx.restore(); }
  ctx.restore();
}

// ---------------------------------------------------------------- celebrations
export function createFx() { return {list: [], rings: [], pops: []}; }
const PETALS = ['#FFC2D4', '#FFFFFF', '#FF8FAE', '#C9EE8E'];
export function burst(fx, {x, y, quality, chain = 0, zone = 0, at, scale}) {
  const n = quality === 'perfect' ? 20 + Math.min(chain, 6) * 3 : quality === 'clean' ? 11 : 7;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (.08 + .84 * Math.random()), v = (quality === 'perfect' ? 60 : 38) * (.5 + Math.random()), wet = quality !== 'perfect' && (zone < 2 ? i % 2 === 0 : i % 4 === 0);
    fx.list.push({x, y, vx: Math.cos(a) * v / scale, vy: -Math.sin(a) * v / scale, at, life: 620 + Math.random() * 620, kind: wet ? 'drop' : quality === 'perfect' && i % 3 === 0 ? 'spark' : 'petal', c: PETALS[(Math.random() * 4) | 0], a: Math.random() * 6, w: (Math.random() - .5) * 9, s: .34 + Math.random() * .32});
  }
  fx.rings.push({x, y, at, big: quality === 'perfect' ? 1 : quality === 'clean' ? .55 : .35, gold: quality === 'perfect'});
  if (fx.list.length > 130) fx.list.splice(0, fx.list.length - 130);
}
export function confetti(fx, {x, y, at, scale, n = 34}) {
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 50 + Math.random() * 120; fx.list.push({x, y, vx: Math.cos(a) * v / scale, vy: (Math.sin(a) * v + 70) / scale, at, life: 1100 + Math.random() * 900, kind: i % 4 ? 'petal' : 'spark', c: ['#FF7A55', '#FFD36B', '#FFFFFF', '#FFB3C8', '#8FD0F5'][i % 5], a: Math.random() * 6, w: (Math.random() - .5) * 12, s: .9 + Math.random() * .8}); }
}
export function pop(fx, text, sub, x, y, at, gold) { fx.pops.length = 0; fx.pops.push({text, sub, x, y, at, gold}); }
export function drawFx(ctx, fx, at, sx, sy, k, layer) {
  if (layer === 'back') {
    for (let i = fx.rings.length - 1; i >= 0; i--) {
      const r = fx.rings[i], u = (at - r.at) / (r.gold ? 720 : 460); if (u >= 1) { fx.rings.splice(i, 1); continue; } if (u < 0) continue;
      const x = sx(r.x), y = sy(r.y), e = 1 - (1 - u) ** 3, R = 34 * k * r.big * e + 5;
      if (r.gold) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y, 0, x, y, 62 * k); g.addColorStop(0, `rgba(255,232,160,${.5 * (1 - u)})`); g.addColorStop(1, 'rgba(255,220,150,0)'); ctx.fillStyle = g; ctx.fillRect(x - 62 * k, y - 62 * k, 124 * k, 124 * k); const l = ctx.createLinearGradient(0, y - 110 * k, 0, y); l.addColorStop(0, 'rgba(255,240,190,0)'); l.addColorStop(1, `rgba(255,240,190,${.45 * (1 - u)})`); ctx.fillStyle = l; ctx.fillRect(x - 13 * k * (1 - u * .6), y - 110 * k, 26 * k * (1 - u * .6), 110 * k); ctx.restore(); }
      for (const [q, w] of [[1, 2], [.66, 1.2]]) { ctx.strokeStyle = r.gold ? `rgba(255,236,170,${.95 * (1 - u)})` : `rgba(240,252,255,${.8 * (1 - u)})`; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(x, y, R * q, R * q * .27, 0, 0, TAU); ctx.stroke(); }
    }
    return;
  }
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const p = fx.list[i], ms = at - p.at, u = ms / p.life; if (u >= 1) { fx.list.splice(i, 1); continue; } if (u < 0) continue;
    const t = ms / 1000, drag = p.kind === 'drop' ? t : (1 - Math.exp(-2.6 * t)) / 2.6, gr = p.kind === 'drop' ? 130 : 26, x = sx(p.x + p.vx * drag) + (p.kind === 'petal' ? Math.sin(t * 5 + p.a) * 5 : 0), y = sy(p.y + p.vy * drag) + .5 * gr * t * t * 2;
    ctx.globalAlpha = 1 - smooth((u - .5) * 2);
    if (p.kind === 'petal') petal(ctx, x, y, p.s * 1.15 * k, p.a + p.w * t, p.c);
    else if (p.kind === 'drop') { ctx.fillStyle = '#E6FAFF'; ctx.beginPath(); ctx.ellipse(x, y, 1.7 * p.s, 2.6 * p.s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#7CC5E4'; ctx.beginPath(); ctx.arc(x + .4, y + .6, 1 * p.s, 0, TAU); ctx.fill(); }
    else { const s = (3 + 3.4 * Math.abs(Math.sin(t * 9 + p.a))) * p.s * k; ctx.fillStyle = '#FFE58F'; ctx.beginPath(); for (let j = 0; j < 8; j++) { const q = j % 2 ? s * .3 : s, a = j * Math.PI / 4 + p.a; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  for (let i = fx.pops.length - 1; i >= 0; i--) {
    const p = fx.pops[i], u = (at - p.at) / 980; if (u >= 1) { fx.pops.splice(i, 1); continue; } if (u < 0) continue;
    const e = u < .16 ? smooth(u / .16) * 1.14 : 1.14 - .14 * smooth((u - .16) / .12), w = ctx.canvas.clientWidth || 390; ctx.save(); ctx.font = `800 ${Math.round(18 * k)}px ${serif}`; const half = ctx.measureText(p.text).width * .57 + 12, tail = p.sub ? 34 * k : 0; ctx.restore();
    ctx.save(); ctx.globalAlpha = 1 - smooth((u - .62) / .38); ctx.translate(clamp(sx(p.x) - tail * .4, half, w - half - tail), Math.max(150, sy(p.y) - 80 - 12 * smooth(u))); ctx.rotate(-.05); ctx.scale(e, e); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.font = `800 ${Math.round(18 * k)}px ${serif}`; const wide = ctx.measureText(p.text).width; ctx.strokeStyle = p.gold ? '#7A1E33' : INK; ctx.lineWidth = 5 * k; ctx.strokeText(p.text, 0, 0); ctx.fillStyle = p.gold ? vgrad(ctx, -16 * k, 2, '#FFFDE8', '#FFD25E') : '#FFFDF6'; ctx.fillText(p.text, 0, 0);
    if (p.sub) { ctx.font = `800 ${Math.round(15 * k)}px ${serif}`; ctx.textAlign = 'left'; ctx.lineWidth = 4.5 * k; ctx.strokeText(p.sub, wide / 2 + 5 * k, 0); ctx.fillStyle = '#FF9A72'; ctx.fillText(p.sub, wide / 2 + 5 * k, 0); }
    ctx.restore();
  }
}
/** A straw rope across the sky at her best height, with a votive plaque. */
export function drawBestRope(ctx, w, y, text, k, passed) {
  ctx.save(); ctx.globalAlpha = passed ? .5 : .95; ctx.lineCap = 'round';
  const sag = 9 * k; for (const [c, lw, dash] of [['#7A5528', 5 * k, []], ['#F5D998', 3.4 * k, []], ['#C39350', 3.4 * k, [2.4 * k, 6 * k]]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(-6, y - 2 * k); ctx.quadraticCurveTo(w / 2, y + sag * 2, w + 6, y - 2 * k); ctx.stroke(); }
  ctx.setLineDash([]); for (const u of [.3, .5, .7]) shide(ctx, w * u, y + sag * (1 - (u * 2 - 1) ** 2) + 2, 15 * k, '#FFFFFF', '#D6DAEE');
  const x = w - 43 * k, yy = y + 7 * k; ctx.strokeStyle = '#D8412F'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 8 * k, y); ctx.lineTo(x, yy + 7 * k); ctx.lineTo(x + 8 * k, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 33 * k, yy + 11 * k); ctx.lineTo(x + 31 * k, yy + 40 * k); ctx.lineTo(x - 31 * k, yy + 40 * k); ctx.lineTo(x - 33 * k, yy + 11 * k); ctx.closePath(); ctx.fillStyle = vgrad(ctx, yy, yy + 40 * k, '#FCE6B8', '#E5B877'); ctx.fill(); ctx.strokeStyle = '#7A4A2C'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#C23428'; ctx.font = `700 ${8.6 * k}px ${serif}`; ctx.textAlign = 'center'; ctx.fillText('自己ベスト', x, yy + 20 * k); ctx.fillStyle = '#3B2436'; ctx.font = `800 ${13 * k}px ${serif}`; ctx.fillText(text, x, yy + 34 * k);
  ctx.restore();
}

// ---------------------------------------------------------------- logotype
const STROKES = [ // [x, y, half-width] along each brush stroke, in a 100-unit box
  [[[10, 24, 5], [44, 20, 6.5], [86, 17, 8], [84, 27, 7], [63, 48, 2]], [[51, 37, 6.5], [50, 58, 7], [40, 77, 5.5], [20, 96, 1.4]]],
  [[[75, 10, 6], [66, 40, 7.4], [44, 70, 6], [11, 95, 1.4]], [[22, 39, 2.4], [48, 55, 5.8], [82, 86, 8]]],
  [null, null, [[86, 17, 7], [80, 46, 7.4], [62, 73, 5.6], [33, 96, 1.4]]],
  [[[42, 7, 5.5], [33, 30, 6.4], [9, 58, 1.4]], [[36, 25, 4.4], [82, 22, 7.6], [72, 54, 7], [52, 78, 5.6], [19, 98, 1.4]], [[34, 47, 2.4], [48, 54, 5.4], [64, 66, 6.8]]]
];
function brush(pts) {
  const q = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let j = 0; j < 9; j++) { const t = j / 9, f = n => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3); q.push([f(0), f(1), Math.max(1, f(2) * 1.16)]); } } q.push(pts.at(-1));
  const p = new Path2D(); for (const [x, y, r] of q) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }
  for (let i = 0; i < q.length - 1; i++) { const [x, y, r] = q[i], [X, Y, R] = q[i + 1], a = Math.atan2(Y - y, X - x), nx = -Math.sin(a), ny = Math.cos(a); p.moveTo(x + nx * r, y + ny * r); p.lineTo(x - nx * r, y - ny * r); p.lineTo(X - nx * R, Y - ny * R); p.lineTo(X + nx * R, Y + ny * R); p.closePath(); }
  return p;
}
let glyphs = null;
/** x, y: centre of the word; w: its full width. */
export function drawLogo(ctx, x, y, w, t = 0) {
  glyphs ||= STROKES.map(g => { const p = new Path2D(); for (const s of g) if (s) p.addPath(brush(s)); return p; });
  const s = w / 432, set = sprites(); ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineJoin = 'round';
  const at = [[-216, 2, -.05, 1.02], [-108, -12, .03, .98], [2, 4, -.02, 1], [108, -10, .04, 1.04]], put = (i, f) => { const [gx, gy, r, z] = at[i]; ctx.save(); ctx.translate(gx + 52, gy); ctx.rotate(r); ctx.scale(z, z); ctx.translate(-50, -52); f(glyphs[i], i); ctx.restore(); };
  const rain = [[17, 15, 9.5, -.35], [47, 9, 9.5, -.3]], dropPath = r => { const p = new Path2D(); p.moveTo(-r * .2, -r * 1.2); p.bezierCurveTo(r * .9, r * .4, r * 1.25, r * 1.5, r * .25, r * 2.5); p.bezierCurveTo(-r * 1.1, r * 2.7, -r * 1.4, r * 1.1, -r * .2, -r * 1.2); p.closePath(); return p; };
  // Sun behind the word
  const sun = ctx.createLinearGradient(0, -84, 0, 60); sun.addColorStop(0, '#FF6A45'); sun.addColorStop(1, '#E23B33'); ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(-160, -6, 70, 0, TAU); ctx.fill();
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 4; i++) put(i, p => {
    if (pass === 0) { ctx.strokeStyle = 'rgba(28,22,58,.35)'; ctx.lineWidth = 22; ctx.translate(3, 8); ctx.stroke(p); }
    else if (pass === 1) { ctx.strokeStyle = '#2B2650'; ctx.lineWidth = 13; ctx.stroke(p); }
    else { ctx.fillStyle = vgrad(ctx, 0, 100, '#FFFFFF', '#FFF7E2', '#FFE3B4'); ctx.fill(p); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.stroke(p); }
    if (i === 2) for (const [dx, dy, r, a] of rain) { ctx.save(); ctx.translate(dx, dy); ctx.rotate(a); const d = dropPath(r); if (pass < 2) ctx.stroke(d); else { ctx.fillStyle = vgrad(ctx, -10, 26, '#C9F3FF', '#4FB7EC', '#2F7FD6'); ctx.fill(d); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.ellipse(-r * .35, r * 1.3, r * .2, r * .5, .2, 0, TAU); ctx.fill(); } ctx.restore(); }
  });
  // Ivy that has climbed onto the last letter
  ctx.lineCap = 'round'; ctx.translate(20, 4); const v = new Path2D(); v.moveTo(214, 58); v.bezierCurveTo(190, 40, 226, 14, 204, -8); v.bezierCurveTo(190, -24, 214, -46, 196, -64); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(v); ctx.strokeStyle = '#6CC064'; ctx.lineWidth = 4; ctx.stroke(v);
  for (const [lx, ly, a, z, q] of [[207, 42, -.4, .5, 0], [208, 26, 2.7, .42, 1], [208, 0, -.5, .54, 2], [200, -22, 3.2, .44, 0], [203, -42, .1, .46, 1], [196, -64, -1.2, .56, 1]]) { ctx.save(); ctx.translate(lx, ly); ctx.rotate(a + Math.sin(t * .002 + q) * .06); ctx.scale(z, z); ctx.drawImage(set[q], -10, -48); ctx.restore(); }
  ctx.restore();
}
