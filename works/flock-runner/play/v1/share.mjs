// 結果の共有。押したときだけ動く。自動投稿も個人の識別もしない。
export const SHARE_URL = 'https://naojun.jp/works/flock-runner/';

export function shareCopy({ mode, easy, score, stage }) {
  const points = Number(score || 0).toLocaleString('ja-JP');
  if (mode === 'phase') return `FLOCK RUNNER ことりの渡り「昼と夜」で ${points} 点。昼と夜を切りかえて幕をぬける、無料のブラウザゲーム。`;
  return `FLOCK RUNNER ことりの渡りで ${points} 点、ステージ${stage}まで渡った${easy ? '（EASY）' : ''}。長押しで群れを導く、無料のブラウザゲーム。`;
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
