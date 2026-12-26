// 五体の主。雷雲の主は初代の絵を受けつぎ、ほかの四体は二代で描きおろした切り絵。
import { bake, putCentered, CREAM, GOLD, seeded } from './art.mjs?v=20261226b';
import { drawThunder, crowSprite } from './foes.mjs?v=20261226b';
const TAU = Math.PI * 2, memo = new Map(), cl = (v, a, b) => Math.max(a, Math.min(b, v));
function once(key, make) { let v = memo.get(key); if (!v) { v = make(); memo.set(key, v); } return v; }
const lin = (g, x0, y0, x1, y1, stops) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => l.addColorStop(t, c)); return l; };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
/** 紙のふちどりを付けて焼く。白く光る版も同じ形から作る。 */
function paper(key, w, h, draw, flash = false) {
  return once(`${key}:${flash}`, () => { const k = 2.4, body = bake(w, h, k, (g) => { g.translate(w / 2, h / 2); draw(g); }), tint = (c) => bake(w, h, k, (g) => { g.drawImage(body.c, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = c; g.fillRect(0, 0, w, h); }), rim = tint(CREAM), white = flash ? tint('#fff') : null; return bake(w, h, k, (g) => { g.shadowColor = 'rgba(12,10,40,.55)'; g.shadowBlur = 18 * k; for (let i = 0; i < 20; i += 1) { g.drawImage(rim.c, Math.cos(i / 20 * TAU) * 4, Math.sin(i / 20 * TAU) * 4, w, h); g.shadowColor = 'transparent'; } g.drawImage((white || body).c, 0, 0, w, h); }); });
}
function eye(g, x, y, r, angry, look) { g.save(); g.translate(x, y); disc(g, 0, 0, r, '#1d1637'); disc(g, 0, 0, r * .84, angry ? '#ffd2c2' : '#fffbe8'); disc(g, look[0] * r * .34, look[1] * r * .34, r * .48, angry ? '#c01f2f' : '#1d1637'); disc(g, look[0] * r * .34 - r * .15, look[1] * r * .34 - r * .2, r * .15, '#fff'); g.restore(); }

function lantern(g) { // 破れ目が口になった大ちょうちん
  g.fillStyle = '#2b1a2c'; g.beginPath(); g.roundRect(-34, -98, 68, 20, 5); g.roundRect(-30, 72, 60, 20, 5); g.fill(); g.strokeStyle = '#2b1a2c'; g.lineWidth = 6; g.beginPath(); g.arc(0, -98, 15, Math.PI, 0); g.stroke();
  const shape = () => { g.beginPath(); g.moveTo(-36, -80); g.bezierCurveTo(-92, -58, -92, 52, -34, 74); g.lineTo(34, 74); g.bezierCurveTo(92, 52, 92, -58, 36, -80); g.closePath(); }; shape(); g.save(); g.clip(); const l = g.createRadialGradient(0, 0, 10, 0, 0, 96); l.addColorStop(0, '#ffe9a8'); l.addColorStop(.55, '#ff9f4a'); l.addColorStop(1, '#c93a2a'); g.fillStyle = l; g.fillRect(-100, -100, 200, 200);
  g.strokeStyle = 'rgba(110,30,30,.42)'; g.lineWidth = 2.6; for (let y = -66; y < 74; y += 15) { g.beginPath(); g.moveTo(-96, y); g.quadraticCurveTo(0, y + 12, 96, y); g.stroke(); }
  g.fillStyle = '#3a1522'; g.beginPath(); g.moveTo(-62, 24); g.lineTo(-44, 32); g.lineTo(-30, 25); g.lineTo(-12, 35); g.lineTo(6, 27); g.lineTo(26, 35); g.lineTo(42, 26); g.lineTo(62, 24); g.quadraticCurveTo(44, 62, 0, 62); g.quadraticCurveTo(-44, 62, -62, 24); g.fill(); g.fillStyle = '#e2502f'; g.beginPath(); g.moveTo(-20, 50); g.quadraticCurveTo(-4, 40, 16, 50); g.quadraticCurveTo(12, 84, -4, 84); g.quadraticCurveTo(-20, 80, -20, 50); g.fill(); g.restore();
}
function umbrella(g) { // 一つ目の雨傘
  g.strokeStyle = '#6a4a34'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 20); g.lineTo(0, 84); g.stroke(); g.fillStyle = '#3a2a26'; g.beginPath(); g.roundRect(-18, 82, 36, 11, 4); g.fill();
  const n = 6; g.beginPath(); g.moveTo(-92, 28); g.bezierCurveTo(-84, -44, -34, -86, 0, -92); g.bezierCurveTo(34, -86, 84, -44, 92, 28); for (let i = n; i > 0; i -= 1) { const x1 = -92 + (i - 1) * 184 / n, x0 = -92 + i * 184 / n; g.quadraticCurveTo((x0 + x1) / 2, 6, x1, 28); } g.closePath(); g.save(); g.clip(); g.fillStyle = lin(g, 0, -92, 0, 30, [[0, '#3f8fb6'], [1, '#1f4f86']]); g.fillRect(-100, -100, 200, 140); g.strokeStyle = '#f4ead2'; g.lineWidth = 11; g.beginPath(); g.ellipse(0, 34, 72, 74, 0, Math.PI, TAU); g.stroke(); g.strokeStyle = 'rgba(12,30,70,.45)'; g.lineWidth = 2.4; for (let i = 1; i < n; i += 1) { const x = -92 + i * 184 / n; g.beginPath(); g.moveTo(0, -92); g.quadraticCurveTo(x * .86, -48, x, 28); g.stroke(); } g.restore();
  g.fillStyle = '#e8c25a'; g.beginPath(); g.moveTo(-7, -88); g.lineTo(0, -108); g.lineTo(7, -88); g.closePath(); g.fill();
}
function shell(g) { // 導火線のついた花火玉
  g.strokeStyle = '#8a6a3c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(6, -72); g.quadraticCurveTo(20, -98, 42, -92); g.stroke(); disc(g, 0, 4, 78, '#2a2352'); g.save(); g.beginPath(); g.arc(0, 4, 78, 0, TAU); g.clip(); g.fillStyle = lin(g, -60, -70, 50, 80, [[0, '#6a4fa8'], [1, '#2a1f55']]); g.fillRect(-80, -80, 160, 170); g.strokeStyle = '#d9b46a'; g.lineWidth = 13; g.beginPath(); g.ellipse(0, 4, 78, 26, .5, 0, TAU); g.stroke(); g.strokeStyle = '#efe0bb'; g.lineWidth = 11; g.beginPath(); g.ellipse(0, 4, 28, 80, .5, 0, TAU); g.stroke(); g.restore();
  g.save(); g.translate(0, 4); g.fillStyle = '#efe0bb'; g.beginPath(); g.ellipse(0, 6, 50, 38, 0, 0, TAU); g.fill(); g.fillStyle = '#1d1637'; g.beginPath(); g.moveTo(-24, 20); g.quadraticCurveTo(0, 34, 24, 20); g.quadraticCurveTo(12, 40, 0, 40); g.quadraticCurveTo(-12, 40, -24, 20); g.fill(); g.restore();
}
function glow(g, color, r) { const l = g.createRadialGradient(0, 0, 30, 0, 0, r); l.addColorStop(0, color); l.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = l; g.fillRect(-r, -r, r * 2, r * 2); }
export function drawLord(g, b, hero, time) {
  if (b.kind === 4) { drawThunder(g, b, hero, time); return; }
  const look = [cl((hero.x - b.x) / 500, -1, 1), cl((hero.y - b.y) / 200, -1, 1)], hot = b.warn > .3, flash = b.flash > .06, weak = b.hp / b.maxHp < .35; g.save(); g.translate(b.x, b.y);
  const beat = 1 + Math.sin(b.t * (weak ? 9 : 4)) * .025 + b.warn * .07;
  if (b.kind === 0) {
    const go = b.dash?.state === 'go'; glow(g, hot ? 'rgba(255,60,90,.45)' : 'rgba(120,90,190,.32)', 150); if (go) { g.strokeStyle = CREAM; g.lineCap = 'round'; for (let i = 0; i < 6; i += 1) { g.lineWidth = 5 - i * .5; g.globalAlpha = .75; const y = -46 + i * 19; g.beginPath(); g.moveTo(90, y); g.lineTo(170 + (i * 47) % 90, y); g.stroke(); } g.globalAlpha = 1; }
    g.rotate(go ? -.08 : Math.sin(b.t * 1.7) * .06); const f = Math.sin(time * (go ? 22 : 7)), up = f > .35 ? 0 : f > -.35 ? 1 : 2; g.scale(beat, beat); putCentered(g, crowSprite(up, 0), 6, 0, 2.15); if (flash) { g.globalAlpha = .38; putCentered(g, crowSprite(up, 1), 6, 0, 2.15); g.globalAlpha = 1; }
    g.save(); g.translate(-26, -38); g.rotate(-.2); g.fillStyle = CREAM; g.beginPath(); g.moveTo(-23, 11); g.lineTo(-28, -26); g.lineTo(-10, -9); g.lineTo(0, -34); g.lineTo(10, -9); g.lineTo(28, -26); g.lineTo(23, 11); g.closePath(); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.moveTo(-18, 7); g.lineTo(-22, -17); g.lineTo(-9, -3); g.lineTo(0, -25); g.lineTo(9, -3); g.lineTo(22, -17); g.lineTo(18, 7); g.closePath(); g.fill(); g.restore();
  } else {
    const art = [null, lantern, umbrella, shell][b.kind], size = [0, 220, 236, 226][b.kind]; glow(g, hot ? 'rgba(255,60,90,.45)' : ['', 'rgba(255,190,90,.5)', 'rgba(130,210,255,.4)', 'rgba(255,150,210,.4)'][b.kind], 165);
    g.rotate(Math.sin(b.t * 1.3) * (b.kind === 1 ? .1 : .06)); g.scale(beat, 2 - beat); putCentered(g, paper('lord' + b.kind, size, size, art), 0, 0);
    { if (b.kind === 2) eye(g, 0, -22, 25, hot || weak, look); else { const y = b.kind === 1 ? -18 : -8, x = b.kind === 1 ? 30 : 20, r = b.kind === 1 ? 17 : 13; eye(g, -x, y, r, hot || weak, look); eye(g, x, y, r, hot || weak, look); g.strokeStyle = '#1d1637'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-x - r, y - r - 9); g.lineTo(-x + r, y - r - 1); g.moveTo(x + r, y - r - 9); g.lineTo(x - r, y - r - 1); g.stroke(); } }
    if (flash) { g.globalAlpha = .38; putCentered(g, paper('lord' + b.kind, size, size, art, true), 0, 0); g.globalAlpha = 1; }
    if (b.kind === 3) { const r = seeded(Math.floor(time * 16)); g.strokeStyle = '#ffd98a'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 7; i += 1) { const a = r() * TAU, l = 10 + r() * 18; g.beginPath(); g.moveTo(42 + Math.cos(a) * 5, -92 + Math.sin(a) * 5); g.lineTo(42 + Math.cos(a) * l, -92 + Math.sin(a) * l); g.stroke(); } disc(g, 42, -92, 7, '#fff6d0'); }
    if (b.kind === 2) { g.strokeStyle = 'rgba(214,240,255,.9)'; g.lineWidth = 3.4; g.lineCap = 'round'; for (let i = 0; i < 6; i += 1) { const t = (time * 1.5 + i * .37) % 1; g.globalAlpha = 1 - t; g.beginPath(); g.moveTo(-76 + i * 30, 40 + t * 62); g.lineTo(-76 + i * 30, 52 + t * 62); g.stroke(); } g.globalAlpha = 1; }
  }
  g.restore();
}
export function warmLord(kind) { if (kind > 0 && kind < 4) for (const f of [false, true]) { const art = [null, lantern, umbrella, shell][kind], size = [0, 220, 236, 226][kind]; paper('lord' + kind, size, size, art, f); } }

