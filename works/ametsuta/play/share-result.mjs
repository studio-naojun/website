// A deliberate, user-triggered share. No automatic posting or personal identifiers.
import {ZONES, zoneIndex, paintZone, paper} from './world.mjs?v=20261225-koharu-a';
import {poseKoharu, drawKoharu, createTerumaru, drawTerumaru} from './chara.mjs?v=20261225-koharu-a';
import {drawLogo, drawPlatform, serif} from './stage.mjs?v=20261225-koharu-a';
import {STAMPS, drawStamp} from './goshuin.mjs?v=20261225-koharu-a';

export const SHARE_URL = 'https://naojun.jp/works/ametsuta/?utm_source=share&utm_medium=earned&utm_campaign=ametsuta-record-share-202612';
export const CARD_W = 1080, CARD_H = 1350;
const meters = (units) => (Math.max(0, Number(units) || 0) / 10).toFixed(1);

export function shareCopy(height, best, record = false) {
  const zone = ZONES[zoneIndex(Math.max(0, Number(height) || 0))].name;
  return record
    ? `アメツタで自己ベスト ${meters(height)} m！ こはると「${zone}」まで登ったよ。どこまで登れるか、いっしょに遊ぼう。無料・登録なし。`
    : `アメツタで${meters(height)} m登ったよ（自己ベスト ${meters(best)} m）。押して伸ばして、離して渡る無料ゲーム。`;
}

/** The picture friends receive: height, zone and characters only. No names, no other records. */
export function drawShareCard(canvas, {height, record}) {
  canvas.width = CARD_W; canvas.height = CARD_H;
  const g = canvas.getContext('2d'), W = CARD_W, H = CARD_H, z = zoneIndex(height), zone = ZONES[z];
  paintZone(g, z, W, H); paper(g, W, H, .5);
  const light = g.createRadialGradient(W * .62, H * .56, 0, W * .62, H * .56, W * .62); light.addColorStop(0, 'rgba(255,248,220,.75)'); light.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = light; g.fillRect(0, 0, W, H);
  // Petals behind
  for (let i = 0; i < 34; i++) { const q = n => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; g.save(); g.translate(q(1) * W, q(2) * H * .92); g.rotate(q(3) * 6); g.scale(5 + q(4) * 5, 4 + q(5) * 4); g.fillStyle = ['#FFC2D4', '#FFFFFF', '#FF9FB9', '#D8F29C'][i % 4]; g.beginPath(); g.moveTo(0, -4); g.bezierCurveTo(3.6, -3, 3.4, 2.4, .7, 4); g.lineTo(0, 3); g.lineTo(-.7, 4); g.bezierCurveTo(-3.4, 2.4, -3.6, -3, 0, -4); g.fill(); g.restore(); }
  drawLogo(g, 300, 128, 430);
  // Zone name, set vertically like a shrine banner
  g.save(); g.translate(W - 112, 60); const chars = [...zone.name], bh = 74 + chars.length * 66; g.fillStyle = 'rgba(28,22,58,.28)'; g.fillRect(-46, 8, 104, bh); g.fillStyle = '#D93E2F'; g.fillRect(-52, 0, 104, bh); g.strokeStyle = '#FFE3A8'; g.lineWidth = 3; g.strokeRect(-43, 9, 86, bh - 18); g.fillStyle = '#FFF8EA'; g.font = `800 58px ${serif}`; g.textAlign = 'center'; g.textBaseline = 'middle'; chars.forEach((c, i) => g.fillText(c, 0, 70 + i * 66)); g.restore();
  drawPlatform(g, {x: 690, y: 1112, half: 320, depth: 150}, {kind: 'leaf', id: 3});
  const mate = createTerumaru(); mate.t = .9; mate.mood = 'happy'; mate.sway.x = -.12;
  drawKoharu(g, poseKoharu(record ? 'record' : 'title', -.25, 1.1, .16), {x: 690, y: 1112, H: 720});
  drawTerumaru(g, mate, {x: 214, y: 760, H: 270, look: .7});
  // Height
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; const num = meters(height), f = num.length > 4 ? 158 : 190;
  g.save(); g.translate(56, 332); g.rotate(-.035); g.fillStyle = record ? '#D93E2F' : '#2B2650'; const tag = record ? '自己ベスト更新！' : 'ここまで登ったよ'; g.font = `800 46px ${serif}`; const tw = g.measureText(tag).width; g.beginPath(); g.roundRect(-8, -50, tw + 48, 70, 10); g.fill(); g.fillStyle = '#FFF8EA'; g.fillText(tag, 16, 1); g.restore();
  g.font = `800 ${f}px ${serif}`; const nw = g.measureText(num).width; g.strokeStyle = '#2B2650'; g.lineWidth = 34; g.strokeText(num, 48, 514); g.save(); g.font = `800 80px ${serif}`; g.lineWidth = 26; g.strokeText('m', 60 + nw, 514); g.restore();
  const gold = g.createLinearGradient(0, 370, 0, 530); gold.addColorStop(0, '#FFFFFF'); gold.addColorStop(.6, '#FFF6D8'); gold.addColorStop(1, '#FFD069'); g.fillStyle = gold; g.fillText(num, 48, 514); g.font = `800 80px ${serif}`; g.fillText('m', 60 + nw, 514);
  // Washi footer
  g.fillStyle = 'rgba(28,22,58,.22)'; g.fillRect(0, 1196, W, 8); g.fillStyle = '#FFF9EC'; g.fillRect(0, 1204, W, 146); g.fillStyle = '#D93E2F'; g.fillRect(0, 1204, W, 7);
  g.fillStyle = '#2B2650'; g.font = `800 42px ${serif}`; g.fillText('どこまで登れる？ 無料・登録なし', 48, 1272); g.fillStyle = '#B93227'; g.font = '700 36px system-ui,-apple-system,sans-serif'; g.fillText('naojun.jp/works/ametsuta', 48, 1324);
  const best = STAMPS.filter(s => s.test({height, chain: 0})).at(-1) || STAMPS[0]; drawStamp(g, best, W - 128, 1226, 98, true, .12);
  return canvas;
}
/** PNG file for the share sheet. canvas.toBlob keeps us inside a strict CSP. */
export function cardFile(canvas) {
  return new Promise(resolve => { try { canvas.toBlob(b => resolve(b && typeof File === 'function' ? new File([b], 'ametsuta-record.png', {type: 'image/png'}) : null), 'image/png'); } catch { resolve(null); } });
}

export async function shareGameResult({height, best, record = false, file = null, platform}) {
  const text = shareCopy(height, best, record);
  if (typeof platform?.share === 'function') {
    // The picture travels with the link inside the text: many apps drop `url` beside files.
    const rich = file && {title: 'アメツタ', text: text + '\n' + SHARE_URL, files: [file]};
    let useFile = false; try { useFile = Boolean(rich && platform.canShare?.(rich)); } catch {}
    try {
      await platform.share(useFile ? rich : {title: 'アメツタ', text, url: SHARE_URL});
      return 'shared';
    } catch (error) {
      // Cancel is a deliberate choice, not a reason to write to clipboard.
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  if (typeof platform?.clipboard?.writeText === 'function') {
    try {
      await platform.clipboard.writeText(text + '\n' + SHARE_URL);
      return 'copied';
    } catch (_) {}
  }
  return 'unavailable';
}
