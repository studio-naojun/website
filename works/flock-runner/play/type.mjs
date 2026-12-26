// 文字と紙面。太い縁どりは使わない。景色の上では、やわらかい影を一枚しいて読ませる。
import { INK, DISPLAY, TEXT, VERMILION, GOLD } from './art.mjs?v=20261226b';
export const NIGHT = '#141832', SHEET = '#fbf6ea', LINE = 'rgba(35,40,74,.18)', SUB = '#565c80', RED = '#c23a1c', LIGHT = '#fff8ea', AMBER = '#ffd978';
export const font = (size, face = 't') => (face === 'd' ? `700 ${size}px ${DISPLAY}` : `700 ${size}px ${TEXT}`);
export function write(g, str, x, y, size, { face = 't', color = INK, align = 'left', max, track = 0 } = {}) {
  g.font = font(size, face); g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; if (track && 'letterSpacing' in g) g.letterSpacing = track + 'px';
  g.fillText(str, x, y, max); if (track && 'letterSpacing' in g) g.letterSpacing = '0px';
}
export function measure(g, str, size, face = 't') { g.font = font(size, face); return g.measureText(str).width; }
/** 数字は、けたごとに同じ幅で置く。点が増えても左右にゆれない。 */
export function figures(g, value, x, y, size, { color = INK, align = 'left', face = 'd' } = {}) {
  const s = typeof value === 'string' ? value : Math.floor(value).toLocaleString('en-US'); g.font = font(size, face); const w = size * .6, narrow = size * .28, total = [...s].reduce((n, c) => n + (c === ',' || c === '.' ? narrow : w), 0); let at = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  g.fillStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; for (const c of s) { const step = c === ',' || c === '.' ? narrow : w; g.fillText(c, at + step / 2, y); at += step; } return total;
}
/* 影つきの文字は一度だけ焼いて使い回す（影の計算は重い） */
const labels = new Map(); let probe = null;
export function clearLabels() { labels.clear(); }
export function label(g, str, x, y, size, { face = 'd', color = LIGHT, align = 'left', scale = 1, alpha = 1, shade = 'rgba(16,18,48,.85)', track = 0 } = {}) {
  const key = `${str}|${size}|${face}|${color}|${track}|${shade}`; let s = labels.get(key);
  if (!s) {
    probe ||= document.createElement('canvas').getContext('2d'); const w = measure(probe, str, size, face) + track * str.length, pad = Math.ceil(size * .45), c = document.createElement('canvas'), k = 2; c.width = Math.ceil((w + pad * 2) * k); c.height = Math.ceil((size * 1.5 + pad * 2) * k);
    const h = c.getContext('2d'); h.scale(k, k); for (const [blur, a] of [[size * .3, 1], [size * .08, .9]]) { h.shadowColor = shade; h.shadowBlur = blur * k; h.shadowOffsetY = size * .03 * k; h.globalAlpha = a; write(h, str, pad, pad + size, size, { face, color, track }); } h.globalAlpha = 1; h.shadowColor = 'transparent'; write(h, str, pad, pad + size, size, { face, color, track });
    s = { c, w, pad, W: w + pad * 2, H: size * 1.5 + pad * 2, base: pad + size }; labels.set(key, s); if (labels.size > 90) labels.delete(labels.keys().next().value);
  } else { labels.delete(key); labels.set(key, s); }
  const left = align === 'center' ? -s.w / 2 : align === 'right' ? -s.w : 0; const a = g.globalAlpha; g.globalAlpha = a * alpha; g.drawImage(s.c, x + (left - s.pad) * scale, y - s.base * scale, s.W * scale, s.H * scale); g.globalAlpha = a; return s.w * scale;
}
/** 幅におさまるように折りかえす。句読点と小さい字は行のはじめに置かない。 */
export function wrap(g, str, size, width, face = 't') {
  g.font = font(size, face); const words = str.match(/[^。、 ]+[。、 ]?/g) || [], lines = ['']; const fits = (t) => g.measureText(t.trimEnd()).width <= width;
  for (const w of words) { if (fits(lines.at(-1) + w)) { lines[lines.length - 1] += w; continue; } if (fits(w)) { lines.push(w); continue; } for (const ch of w) { if (fits(lines.at(-1) + ch) || /[。、ゃゅょっー]/.test(ch)) lines[lines.length - 1] += ch; else lines.push(ch); } }
  return lines.map((l) => l.trim()).filter(Boolean);
}
export function sheet(g, x, y, w, h, fill = SHEET) { g.fillStyle = 'rgba(14,16,44,.32)'; g.fillRect(x - 6, y, 6, h); g.fillStyle = fill; g.fillRect(x, y, w, h); }
export function rule(g, x, y, w, color = LINE, thick = 2) { g.fillStyle = color; g.fillRect(x, y, w, thick); }
/** 朱の丸判。押していないものは、うすい輪だけ。 */
export function stamp(g, char, x, y, r, on = true, turn = -.08) {
  g.save(); g.translate(x, y); g.rotate(turn); if (on) { g.fillStyle = RED; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = SHEET; g.lineWidth = r * .06; g.beginPath(); g.arc(0, 0, r * .86, 0, Math.PI * 2); g.stroke(); }
  else { g.strokeStyle = 'rgba(35,40,74,.26)'; g.lineWidth = 2.2; g.setLineDash([5, 6]); g.beginPath(); g.arc(0, 0, r - 1, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
  const n = [...char].length, size = n > 1 ? r * .78 : r * 1.12; write(g, char, 0, size * .37, size, { face: 'd', align: 'center', color: on ? SHEET : 'rgba(35,40,74,.34)' }); g.restore();
}
export function meter(g, x, y, w, rate, color = RED, h = 8) { g.fillStyle = 'rgba(35,40,74,.14)'; g.fillRect(x, y, w, h); g.fillStyle = color; g.fillRect(x, y, Math.max(h, w * Math.min(1, Math.max(0, rate))), h); }
export { VERMILION, GOLD };
