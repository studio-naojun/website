// 結果の共有。押したときだけ動く。自動投稿も個人の識別もしない。
export const SHARE_URL = 'https://naojun.jp/works/flock-runner/';

const NAMES = { normal: '群れで渡る', easy: 'やさしく渡る', daily: 'きょうの空', phase: '昼と夜' };
export function shareCopy({ board, score, stage, chain }) {
  const points = Number(score || 0).toLocaleString('ja-JP'), head = `FLOCK RUNNER ことりの渡り「${NAMES[board] || NAMES.normal}」で ${points} 点。`;
  if (board === 'phase') return `${head}昼と夜を切りかえて幕をぬける、無料のブラウザゲーム。`;
  return `${head}${stage}つめの空、つながり${chain || 0}。すれすれでよけて群れを導く、無料のブラウザゲーム。`;
}

export async function shareResult(result, platform) {
  const text = shareCopy(result);
  if (typeof platform?.share === 'function') {
    try {
      await platform.share({ title: 'FLOCK RUNNER ことりの渡り', text, url: SHARE_URL });
      return 'shared';
    } catch (error) {
      // やめたのは本人の選択なので、コピーに切りかえない。
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  if (typeof platform?.clipboard?.writeText === 'function') {
    try { await platform.clipboard.writeText(text + '\n' + SHARE_URL); return 'copied'; } catch {}
  }
  return 'unavailable';
}
