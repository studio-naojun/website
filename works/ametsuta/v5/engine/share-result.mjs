// A deliberate, user-triggered share. No automatic posting or personal identifiers.
import {ZONES, zoneIndex, paintZone, paper} from './world.mjs?v=20261226-shino-d';
import {poseTeruko, drawTeruko} from './teruko.mjs?v=20261226-teruko-a';
import {drawPlatform, serif} from './stage.mjs?v=20261226-shino-d';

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

/** The picture friends receive: height, zone and てるこ. No names, no other records. */
export function drawShareCard(canvas, {height, record, hood}) {
  canvas.width = CARD_W; canvas.height = CARD_H; const g = canvas.getContext('2d'), W = CARD_W, H = CARD_H, z = zoneIndex(height), ink = '#3B3354';
  paintZone(g, z, W, H); paper(g, W, H, .5); const light = g.createRadialGradient(W / 2, H * .62, 0, W / 2, H * .62, W * .6); light.addColorStop(0, 'rgba(255,246,222,.7)'); light.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = light; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(43,36,80,.6)'; g.fillStyle = '#FFFDF6';
  const put = (text, y, font, lw) => { g.font = font; g.lineWidth = lw; g.strokeText(text, W / 2, y); g.fillText(text, W / 2, y); };
  put('アメツタ', 138, `600 62px ${serif}`, 10); put(meters(height) + ' m', 372, `600 208px ${serif}`, 20); put(record ? '自己ベスト' : ZONES[z].name, 456, `600 48px ${serif}`, 10);
  drawPlatform(g, {x: W / 2, y: 1096, half: 210, depth: 74}, {kind: 'leaf', id: 0}); drawTeruko(g, poseTeruko('quiet'), {x: W / 2, y: 1096, H: 540, hood, shadow: 1});
  g.fillStyle = '#FFFBF0'; g.fillRect(0, 1206, W, 144); g.fillStyle = ink; g.font = `600 42px ${serif}`; g.fillText(endingFor(Math.max(0, Number(height) || 0) / 10).title, W / 2, 1268); g.fillStyle = '#B93227'; g.font = '600 32px system-ui,-apple-system,sans-serif'; g.fillText('naojun.jp/works/ametsuta', W / 2, 1320);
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
