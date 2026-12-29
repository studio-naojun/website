import { summarize } from './summarizer.js?v=1.7.0';
import { submitFeedback, makeEventId } from './feedback.js';
import { MAX_INPUT_CHARS } from './normalizer.js';

const form = document.querySelector('#summary-form');
const source = document.querySelector('#source-text');
const charCount = document.querySelector('#char-count');
const inputError = document.querySelector('#input-error');
const submitButton = document.querySelector('#summarize-button');
const sampleButtons = [...document.querySelectorAll('.sample-option')];
const statusCard = document.querySelector('.status-card');
const statusLabel = document.querySelector('#status-label');
const statusDetail = document.querySelector('#status-detail');
const resultSection = document.querySelector('#result-section');
const emptyResult = document.querySelector('#empty-result');
const resultItems = document.querySelector('#result-items');
const notesSection = document.querySelector('#notes-section');
const notesItems = document.querySelector('#notes-items');
const detailControl = document.querySelector('#detail-control');
const detailToggle = document.querySelector('#detail-toggle');
const detailSection = document.querySelector('#detail-section');
const detailText = document.querySelector('#detail-text');
const resultMeta = document.querySelector('#result-meta');
const copyButton = document.querySelector('#copy-button');
const copyStatus = document.querySelector('#copy-status');
const errorSection = document.querySelector('#error-section');
const errorDetail = document.querySelector('#error-detail');
const retryButton = document.querySelector('#retry-button');
const feedbackStatus = document.querySelector('#feedback-status');
const badReasons = document.querySelector('#bad-reasons');
const styles = [...document.querySelectorAll('.style-option')];
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
let copyTimer;
const state = { style: 'gist', result: null, generationId: null, feedbackRating: null, running: false, detailOpen: false };
const SAMPLE_TEXTS = {
  notice: {
    label: '架空のお知らせ',
    text: '【架空のお知らせ】駅前の公共スペースは来月から平日午後8時まで利用できます。土日はこれまでどおり午後5時までです。作業席は新たに20席増えますが、混雑時には一人2時間を目安に交代してください。予約は不要で、空席は入口の案内表示で確認できます。正式な運用開始日は来月1日です。',
  },
  meeting: {
    label: '架空の会議メモ',
    text: '【架空の会議メモ】新しい案内ページは来週の水曜日に公開する方向で合意しました。担当の佐藤さんが月曜日までに文章を整え、田中さんが火曜日にリンクとスマートフォン表示を確認します。画像の用意が遅れているため、公開時には既存のイラストを暫定使用します。公開翌日に利用状況を点検し、問題があれば内容を更新します。予算や公開日を変更する場合は担当者間で再確認します。',
  },
  comparison: {
    label: '架空の比較メモ',
    text: '【架空の比較メモ】Aプランは月額800円で基本機能が使えますが、ファイルの保存は100件までです。Bプランは月額1,200円で保存件数の制限がなく、共有機能も利用できます。Cプランは無料ですが、共有機能はありません。週に数回だけ個人で使うならC、保存と共有が必要ならBが候補です。AとBの価格は架空の設定で、実在サービスの料金ではありません。',
  },
  travel: {
    label: '架空の旅行予約メール',
    text: '【架空の宿泊予約メール】2026年12月12日（土）から1泊、チェックイン16〜21時、翌13日（日）10時にチェックアウトします。料金は1室9,000円（税込）で朝食なし・現地払い、無料取消期限は12月9日（水）18時で、それ以降は100％の取消料がかかります。20時を過ぎて到着する見込みなら事前に電話連絡が必要ですが、連絡しても21時以降のチェックインは保証されません。',
  },
};

function setStatus(label, detail, mode = 'ready') {
  statusLabel.textContent = label;
  statusDetail.textContent = detail;
  statusCard.classList.toggle('is-busy', mode === 'busy');
  statusCard.classList.toggle('is-error', mode === 'error');
}

function setInputError(message = '') { inputError.textContent = message; inputError.hidden = !message; source.setAttribute('aria-invalid', String(Boolean(message))); }

function updateCount() {
  const length = [...source.value].length;
  charCount.textContent = `${length.toLocaleString('ja-JP')} / ${MAX_INPUT_CHARS.toLocaleString('ja-JP')}`;
  charCount.classList.toggle('is-over', length > MAX_INPUT_CHARS);
  charCount.setAttribute('aria-label', `${length.toLocaleString('ja-JP')}文字、上限${MAX_INPUT_CHARS.toLocaleString('ja-JP')}文字`);
}

function setBusy(busy) {
  state.running = busy;
  submitButton.disabled = busy;
  submitButton.textContent = busy ? 'まとめています…' : '3行！';
  copyButton.disabled = busy || !state.result;
  for (const button of sampleButtons) button.disabled = busy;
  retryButton.disabled = busy;
  source.readOnly = busy;
  form.setAttribute('aria-busy', String(busy));
  for (const button of styles) button.disabled = busy;
  detailToggle.disabled = busy;
}

function selectStyle(style) {
  state.style = style;
  for (const button of styles) {
    const selected = button.dataset.style === style;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-checked', String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
}

function focusResult() {
  if (resultSection.hidden) return;
  resultSection.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  requestAnimationFrame(() => resultSection.focus({ preventScroll: true }));
}

function setDetailOpen(open) {
  const available = Boolean(state.result?.detail?.trim());
  state.detailOpen = available && Boolean(open);
  detailSection.hidden = !state.detailOpen;
  detailToggle.setAttribute('aria-expanded', String(state.detailOpen));
  detailToggle.textContent = state.detailOpen ? '要約文を閉じる' : '要約文を見る';
}

function clearCopyStatus() {
  clearTimeout(copyTimer);
  copyButton.textContent = 'コピー';
  copyStatus.textContent = '';
  copyStatus.classList.remove('is-error');
}

function clearFeedbackSelection() {
  state.feedbackRating = null;
  feedbackStatus.textContent = '';
  badReasons.hidden = true;
  document.querySelectorAll('.feedback-button, [data-reason]').forEach((button) => {
    button.classList.remove('is-selected');
    button.setAttribute('aria-pressed', 'false');
  });
}

// A result belongs only to the exact source that produced it. Never let a
// different source retain copyable or shareable stale text.
function resetResult({ showEmpty = true } = {}) {
  resultSection.hidden = true;
  resultSection.classList.remove('is-updating');
  emptyResult.hidden = !showEmpty;
  errorSection.hidden = true;
  resultItems.replaceChildren();
  notesItems.replaceChildren();
  notesSection.hidden = true;
  detailText.textContent = '';
  detailControl.hidden = true;
  resultMeta.textContent = '';
  state.result = null;
  state.generationId = null;
  setDetailOpen(false);
  clearCopyStatus();
  clearFeedbackSelection();
  copyButton.disabled = true;
}

function renderResult(result, { focus = true, preserveDetail = false } = {}) {
  const keepDetailOpen = preserveDetail && state.detailOpen;
  resultItems.replaceChildren();
  for (const item of result.items) { const li = document.createElement('li'); li.textContent = item; resultItems.append(li); }
  notesItems.replaceChildren();
  for (const note of result.notes) { const li = document.createElement('li'); li.textContent = note; notesItems.append(li); }
  notesSection.hidden = result.notes.length === 0;
  detailText.textContent = result.detail || '';
  detailControl.hidden = !result.detail?.trim();
  resultMeta.textContent = `端末内要約 / ${result.elapsedMs.toLocaleString('ja-JP')}ms`;
  resultSection.hidden = false;
  emptyResult.hidden = true;
  resultSection.classList.remove('is-updating');
  errorSection.hidden = true;
  state.result = result;
  setDetailOpen(keepDetailOpen);
  state.generationId = makeEventId();
  clearCopyStatus();
  clearFeedbackSelection();
  if (focus) focusResult();
}

function showError(error) {
  const inputFailure = ['blank', 'too-long'].includes(error?.code);
  const knownMessage = error?.code === 'quality-unavailable' ? error.message : null;
  const message = inputFailure ? error.message : knownMessage || '入力した文章は残っています。もう一度試してください。';
  resetResult({ showEmpty: inputFailure });
  if (inputFailure) {
    setInputError(message);
    setStatus('入力を確認してください', message, 'error');
    source.focus();
  } else {
    setStatus('再実行できます', message, 'error');
    errorDetail.textContent = message;
    errorSection.hidden = false;
    errorSection.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    requestAnimationFrame(() => errorSection.focus({ preventScroll: true }));
  }
}

async function runSummary({ preserveResult = false, focus = true } = {}) {
  if (state.running) return;
  const requestedStyle = state.style;
  const requestedText = source.value;
  const keepVisible = preserveResult && Boolean(state.result) && !resultSection.hidden;
  setBusy(true);
  setInputError('');
  errorSection.hidden = true;
  if (keepVisible) {
    resultSection.classList.add('is-updating');
    resultMeta.textContent = 'まとめ方を切り替えています…';
  } else {
    resetResult({ showEmpty: true });
  }
  setStatus('処理を開始しました', '入力を確認しています…', 'busy');
  // Allow a real busy-state paint before CPU-local summarization begins.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  try {
    const result = await summarize({
      text: requestedText,
      style: requestedStyle,
      onStatus: (mode, detail) => {
        const labels = { validating: '入力を確認しています', extracting: '重要部分を整理中' };
        setStatus(labels[mode] || '処理中', detail, 'busy');
      },
    });
    renderResult(result, { focus, preserveDetail: preserveResult });
    setStatus('できました', '3行の補足や「要約文を見る」から、必要な分だけ詳しく確認できます。');
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

function resultText() {
  if (!state.result) return '';
  const lines = state.result.items.map((item, index) => `${index + 1}. ${item}`);
  if (state.result.notes.length) lines.push('', '補足', ...state.result.notes.map((note) => `・${note}`));
  if (state.detailOpen && state.result.detail) lines.push('', '要約文', state.result.detail);
  return lines.join('\n');
}

async function copyResult() {
  if (!state.result || state.running) return;
  const generation = state.generationId;
  const text = resultText();
  clearCopyStatus();
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // The browser may deny the asynchronous clipboard request after an edit
    // or style change. Do not start a second copy for an obsolete result.
    if (generation !== state.generationId || state.running) return;
    const focused = document.activeElement;
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    helper.setAttribute('aria-hidden', 'true');
    document.body.append(helper);
    try { helper.select(); copied = document.execCommand('copy') === true; }
    catch { copied = false; }
    finally { helper.remove(); focused?.focus({ preventScroll: true }); }
  }
  if (generation !== state.generationId) return;
  copyStatus.classList.toggle('is-error', !copied);
  copyStatus.textContent = copied ? 'コピーしました。' : 'コピーできませんでした。結果の文章を選択してコピーしてください。';
  if (copied) {
    copyButton.textContent = 'コピーしました';
    copyTimer = setTimeout(() => { copyButton.textContent = 'コピー'; }, 1600);
  }
}

async function sendRating(rating, badReason = 'empty') {
  if (!state.result || state.feedbackRating || state.running) return;
  const generation = state.generationId;
  state.feedbackRating = rating;
  const chosen = document.querySelector(`[data-rating="${rating}"]`);
  chosen?.classList.add('is-selected');
  chosen?.setAttribute('aria-pressed', 'true');
  if (rating === 'bad') badReasons.hidden = false;
  const outcome = await submitFeedback({ event_id: state.generationId, rating, style: state.style, bad_reason: badReason, engine: state.result.engine, model_id: state.result.modelId, elapsedMs: state.result.elapsedMs });
  if (generation !== state.generationId) return;
  feedbackStatus.textContent = outcome.status === 'unavailable' ? '評価を受け付けました（集計先は未設定です）。' : outcome.status === 'failed' ? '評価は端末内で確認しましたが、集計先へ送信できませんでした。' : '評価を受け付けました。';
}

async function sendBadReason(reason) {
  if (state.feedbackRating !== 'bad' || !state.result || state.running) return;
  const generation = state.generationId;
  document.querySelectorAll('[data-reason]').forEach((button) => {
    const selected = button.dataset.reason === reason;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const outcome = await submitFeedback({ event_id: state.generationId, rating: 'bad', bad_reason: reason, style: state.style, engine: state.result.engine, model_id: state.result.modelId, elapsedMs: state.result.elapsedMs });
  if (generation !== state.generationId) return;
  feedbackStatus.textContent = outcome.status === 'unavailable' ? '理由を受け付けました（集計先は未設定です）。' : outcome.status === 'failed' ? '理由は確認しましたが、集計先へ送信できませんでした。' : '理由も受け付けました。';
}

sampleButtons.forEach((button) => button.addEventListener('click', () => {
  if (state.running) return;
  const sample = SAMPLE_TEXTS[button.dataset.sample];
  if (!sample) return;
  source.value = sample.text;
  updateCount();
  setInputError();
  resetResult();
  setStatus('例文を入力しました', sample.label + 'を入力しました。「3行！」を押すと試せます。');
  source.focus();
}));
source.addEventListener('input', () => {
  updateCount();
  setInputError();
  const hadResult = Boolean(state.result) || !resultSection.hidden || !errorSection.hidden;
  if (hadResult) resetResult();
  setStatus('準備完了', hadResult ? '文章が変わりました。もう一度「3行！」を押してください。' : '文章を貼り付けて「3行！」を押してください。');
});
form.addEventListener('submit', (event) => { event.preventDefault(); runSummary({ preserveResult: false, focus: true }); });
retryButton.addEventListener('click', () => runSummary({ preserveResult: false, focus: true }));
copyButton.addEventListener('click', copyResult);
detailToggle.addEventListener('click', () => setDetailOpen(!state.detailOpen));
document.querySelector('#good-button').addEventListener('click', () => sendRating('good'));
document.querySelector('#bad-button').addEventListener('click', () => sendRating('bad'));
document.querySelectorAll('[data-reason]').forEach((button) => button.addEventListener('click', () => sendBadReason(button.dataset.reason)));
async function changeStyle(button, { keyboard = false } = {}) {
  if (state.running) return;
  const nextStyle = button.dataset.style;
  if (nextStyle === state.style && state.result) {
    if (!keyboard) focusResult();
    return;
  }
  selectStyle(nextStyle);
  if (source.value.trim() && state.result) {
    await runSummary({ preserveResult: true, focus: !keyboard });
    if (keyboard && !resultSection.hidden) button.focus({ preventScroll: true });
  }
}
styles.forEach((button, index) => {
  button.addEventListener('click', (event) => changeStyle(button, { keyboard: event.detail === 0 }));
  button.addEventListener('keydown', (event) => {
    const keys = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? styles.length - 1 : event.key in keys ? (index + keys[event.key] + styles.length) % styles.length : null;
    if (next === null || state.running) return;
    event.preventDefault();
    changeStyle(styles[next], { keyboard: true });
  });
});
// Enable input actions only after the handlers are installed. Without JS,
// the source has no form name and the initially disabled submit cannot leak it.
selectStyle(state.style);
setBusy(false);
const requestedSample = new URLSearchParams(window.location.search).get('sample');
if (requestedSample && Object.prototype.hasOwnProperty.call(SAMPLE_TEXTS, requestedSample)) {
  sampleButtons.find((button) => button.dataset.sample === requestedSample)?.click();
}
updateCount();
