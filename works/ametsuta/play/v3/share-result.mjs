// A deliberate, user-triggered share. No automatic posting or personal identifiers.
import {ZONES, zoneIndex, paintZone, paper} from '../world.mjs?v=20261226-shino-d';
import {poseKoharu, drawKoharu, createTerumaru, drawTerumaru} from './chara.mjs?v=20261226-shino-d';
import {drawLogo, serif} from '../stage.mjs?v=20261226-shino-d';
import {STAMPS, drawStamp} from './goshuin.mjs?v=20261226-shino-d';

export const SHARE_URL = 'https://naojun.jp/works/ametsuta/?utm_source=share&utm_medium=earned&utm_campaign=ametsuta-record-share-202612';
export const CARD_W = 1080, CARD_H = 1350;
const meters = (units) => (Math.max(0, Number(units) || 0) / 10).toFixed(1);

/** The original endings: what the village tells, by how high she got. If she falls, she does not come home. */
export const ENDINGS = [
  [5, '雨は、まだ降っている。', '巫女は谷へ落ち、そのまま戻らなかった。里の者は夜まで山を探した。'],
  [15, '赤い布だけが見つかった。', '翌朝、谷の木の枝に引っかかっていた。巫女の行方は、とうとうわからなかった。'],
  [30, 'その夜、雨が少し弱まった。', 'ほんのひととき、雲が切れた。巫女のおかげだと言う者もいた。'],
  [50, '東の空が、晴れた。', '巫女が帰らぬまま、幾日も続いた長雨はその朝にやんだ。'],
  [75, '長い雨の季節が、終わった。', '山で巫女を見た者はいない。ただ、雲の切れ間に赤い布を見たという話が残った。'],
  [100, '巫女は、天女になったという。', '里ではいつからか、そう語られている。雨上がりの祭りでは、今もその名を呼ぶ。'],
  [Infinity, 'どんな雨も、必ず上がるようになった。', '巫女が帰ってきたという話はない。今でも雨上がりの空に、ときおり赤い布が見えるという。']
];
export function endingFor(meters) { const [, title, copy] = ENDINGS.find(([top]) => meters < top); return {title, copy}; }

export function shareCopy(height, best, record = false) {
  const zone = ZONES[zoneIndex(Math.max(0, Number(height) || 0))].name;
  return record
    ? `アメツタで自己ベスト ${meters(height)} m。「${zone}」まで登った。雨のやまない山を登る、指一本の無料ゲーム。登録なし。`
    : `アメツタで${meters(height)} m登った（自己ベスト ${meters(best)} m）。雨のやまない山を登る、指一本の無料ゲーム。`;
}

/** The picture friends receive: height, zone and characters only. No names, no other records. */
export function drawShareCard(canvas, {height, record}) {
  canvas.width = CARD_W; canvas.height = CARD_H;
  const g = canvas.getContext('2d'), W = CARD_W, H = CARD_H, z = zoneIndex(height), zone = ZONES[z];
  paintZone(g, z, W, H); paper(g, W, H, .5);
  const light = g.createRadialGradient(W * .66, H * .5, 0, W * .66, H * .5, W * .62); light.addColorStop(0, 'rgba(255,246,222,.6)'); light.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = light; g.fillRect(0, 0, W, H);
  // Petals behind
  for (let i = 0; i < 14; i++) { const q = n => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; g.save(); g.translate(q(1) * W, q(2) * H * .92); g.rotate(q(3) * 6); g.scale(5 + q(4) * 5, 4 + q(5) * 4); g.fillStyle = ['#FFC2D4', '#FFFFFF', '#FF9FB9', '#D8F29C'][i % 4]; g.beginPath(); g.moveTo(0, -4); g.bezierCurveTo(3.6, -3, 3.4, 2.4, .7, 4); g.lineTo(0, 3); g.lineTo(-.7, 4); g.bezierCurveTo(-3.4, 2.4, -3.6, -3, 0, -4); g.fill(); g.restore(); }
  drawLogo(g, 300, 128, 430);
  // Zone name, set vertically like a shrine banner
  g.save(); g.translate(W - 112, 60); const chars = [...zone.name], bh = 74 + chars.length * 66; g.fillStyle = 'rgba(28,22,58,.28)'; g.fillRect(-46, 8, 104, bh); g.fillStyle = '#D93E2F'; g.fillRect(-52, 0, 104, bh); g.strokeStyle = '#FFE3A8'; g.lineWidth = 3; g.strokeRect(-43, 9, 86, bh - 18); g.fillStyle = '#FFF8EA'; g.font = `800 58px ${serif}`; g.textAlign = 'center'; g.textBaseline = 'middle'; chars.forEach((c, i) => g.fillText(c, 0, 70 + i * 66)); g.restore();
  const mate = createTerumaru(); mate.t = .9; mate.mood = 'quiet';
  drawKoharu(g, poseKoharu(record ? 'warm' : 'heart'), {x: 716, y: 1742, H: 1300, bust: true});
  drawTerumaru(g, mate, {x: 200, y: 800, H: 180, look: .7});
  // Height
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; const num = meters(height), f = num.length > 4 ? 158 : 190;
  g.save(); g.translate(56, 332); g.rotate(-.035); g.fillStyle = record ? '#D93E2F' : '#2B2650'; const tag = record ? '自己ベスト更新' : '今回の記録'; g.font = `800 46px ${serif}`; const tw = g.measureText(tag).width; g.beginPath(); g.roundRect(-8, -50, tw + 48, 70, 10); g.fill(); g.fillStyle = '#FFF8EA'; g.fillText(tag, 16, 1); g.restore();
  g.font = `800 ${f}px ${serif}`; const nw = g.measureText(num).width; g.strokeStyle = '#2B2650'; g.lineWidth = 34; g.strokeText(num, 48, 514); g.save(); g.font = `800 80px ${serif}`; g.lineWidth = 26; g.strokeText('m', 60 + nw, 514); g.restore();
  const gold = g.createLinearGradient(0, 370, 0, 530); gold.addColorStop(0, '#FFFFFF'); gold.addColorStop(.6, '#FFF6D8'); gold.addColorStop(1, '#FFD069'); g.fillStyle = gold; g.fillText(num, 48, 514); g.font = `800 80px ${serif}`; g.fillText('m', 60 + nw, 514);
  // Washi footer
  g.fillStyle = 'rgba(28,22,58,.22)'; g.fillRect(0, 1196, W, 8); g.fillStyle = '#FFF9EC'; g.fillRect(0, 1204, W, 146); g.fillStyle = '#D93E2F'; g.fillRect(0, 1204, W, 7);
  g.fillStyle = '#2B2650'; g.font = `800 42px ${serif}`; g.fillText(endingFor(Math.max(0, Number(height) || 0) / 10).title, 48, 1272); g.fillStyle = '#B93227'; g.font = '700 36px system-ui,-apple-system,sans-serif'; g.fillText('naojun.jp/works/ametsuta', 48, 1324); g.fillStyle = '#6B6385'; g.font = '700 28px system-ui,-apple-system,sans-serif'; g.fillText('無料・登録なし', 560, 1322);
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
