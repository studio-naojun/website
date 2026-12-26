// FLOCK RUNNER ことりの渡り：画面の切りかえ・入力・記録・共有。遊びの中身は logic.mjs。
import { CONFIG, bindMusic, flockMode, modes, resetMode, followerTargets, activateGimmick, prepareDraft, applyDraftChoice, draftChoiceAtPoint, useNova, stageTheme, getHero, clamp } from './logic.mjs';
import { drawBird, drawPhaseBird, warmBirds, star, INK, CREAM, PAPER, GOLD, VERMILION } from './art.mjs';
import { prepare, idle } from './scenery.mjs';
import { warmFoes } from './foes.mjs';
import { text, plate, drawFlock, resetWorld, drawSky, drawFlockPlay, drawPhasePlay, sun, moon } from './scene.mjs';
import { music } from './sound.mjs';
import { shareResult } from './share.mjs';

const W = CONFIG.W, H = CONFIG.H;
const SCREEN = Object.freeze({ TITLE: 'title', DIFFICULTY: 'difficulty', COUNT: 'count', PLAY: 'play', RESULT: 'result' });
const rect = (x, y, w, h) => Object.freeze({ x, y, w, h });
const UI = Object.freeze({
  mute: rect(1206, 8, 62, 54),
  flock: rect(150, 392, 470, 270), phase: rect(660, 392, 470, 270),
  normal: rect(200, 300, 420, 250), easy: rect(660, 300, 420, 250),
  back: rect(36, 30, 160, 62), leave: rect(22, 668, 184, 44),
  retry: rect(440, 584, 400, 88), share: rect(890, 594, 250, 68), home: rect(140, 594, 250, 68)
});
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

bindMusic(music);

// 家族版（BUNKER:N / Yaneura）だけが入れる窓口。公開版には無く、記録は端末内だけになる。
const family = globalThis.__FLOCK_FAMILY || null;
const boardKey = (mode, easy) => (mode === 'phase' ? 'phase' : easy ? 'easy' : 'normal');
const BOARD_NAMES = { normal: '群れで渡る NORMAL', easy: '群れで渡る EASY', phase: '昼と夜' };

/* ---- 保存（使えなくても遊べる） ---- */
const KEYS = { flock: 'flock-runner.web.flock.v1', phase: 'flock-runner.web.phase.v1', muted: 'flock-runner.web.muted' };
function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
function write(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }
function loadBoard(mode) {
  try {
    const list = JSON.parse(read(KEYS[mode]) || '[]');
    return Array.isArray(list) ? list.filter((e) => e && Number.isFinite(e.score)).sort((a, b) => b.score - a.score).slice(0, 3) : [];
  } catch { return []; }
}

const state = { screen: SCREEN.TITLE, screenT: 0, modeKey: 'flock', modeData: {}, score: 0, count: CONFIG.COUNTDOWN, board: [], rank: -1, saved: true, notice: '', noticeT: 0 };
let muted = read(KEYS.muted) === '1';
music.setMuted(muted);

/* ---- 画面の大きさ。縦持ちのときは90度まわして横長に描く ---- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const view = { dpr: 1, s: 1, ox: 0, oy: 0, w: 1, h: 1, turned: false };
function resize() {
  const box = canvas.getBoundingClientRect();
  view.w = Math.max(1, box.width); view.h = Math.max(1, box.height);
  view.dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(view.w * view.dpr); canvas.height = Math.round(view.h * view.dpr);
  view.turned = view.h > view.w;
  const long = view.turned ? view.h : view.w, short = view.turned ? view.w : view.h;
  view.s = Math.min(long / W, short / H);
  view.ox = (long - W * view.s) / 2; view.oy = (short - H * view.s) / 2;
}
function beginDraw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#141832'; ctx.fillRect(0, 0, view.w, view.h);
  if (view.turned) { ctx.translate(view.w, 0); ctx.rotate(Math.PI / 2); }
  ctx.translate(view.ox, view.oy); ctx.scale(view.s, view.s);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
}
function logicalPoint(event) {
  const box = canvas.getBoundingClientRect();
  const sx = event.clientX - box.left, sy = event.clientY - box.top;
  const u = view.turned ? sy : sx, v = view.turned ? view.w - sx : sy;
  return { x: (u - view.ox) / view.s, y: (v - view.oy) / view.s };
}

/* ---- 進行 ---- */
function go(screen) { state.screen = screen; state.screenT = 0; focus = 0; document.querySelector('main').dataset.state = screen; } // 版の名札は遊んでいる間だけ隠れる
function start(mode, easy = false) {
  lastTap = -Infinity;
  state.modeKey = mode; modes[mode].reset(state, easy); state.board = loadBoard(mode);
  music.setMode(mode); state.count = CONFIG.COUNTDOWN; go(SCREEN.COUNT); music.start(1);
  if (mode === 'phase') { music.setBoss(false, 1); prepare('day', true); prepare('night', true); } else resetWorld(1);
}
function finish() {
  const mode = state.modeKey, score = modes[mode].score(state), entry = { score, easy: !!state.modeData.easy };
  const board = [...loadBoard(mode), entry].sort((a, b) => b.score - a.score).slice(0, 3);
  state.score = score; state.board = board; state.rank = board.indexOf(entry); state.saved = write(KEYS[mode], JSON.stringify(board));
  if (family) {
    state.key = boardKey(mode, entry.easy);
    const before = family.boards()[state.key];
    state.myBest = before.find((e) => e.profile === family.player?.profile)?.score || 0;
    state.topBefore = before[0]?.score || 0;
    family.record(state.key, score);
  }
  state.notice = ''; music.stop(); go(SCREEN.RESULT);
}
function toTitle() { music.stop(); resetWorld(1); go(SCREEN.TITLE); }
function toggleMute() { muted = !muted; music.setMuted(muted); write(KEYS.muted, muted ? '1' : '0'); }
async function share() {
  const outcome = await shareResult({ mode: state.modeKey, easy: state.modeData.easy, score: state.score, stage: state.modeData.stage }, navigator);
  const words = { copied: '結果とリンクをコピーしました', unavailable: 'この端末では共有できませんでした', shared: '', cancelled: '' };
  state.notice = words[outcome]; state.noticeT = state.notice ? 2.4 : 0;
}

/* ---- 入力 ---- */
let primary = null;
let lastTap = -Infinity;
let shareArmed = false;
let focus = 0;
let keyboard = false;

function press(now) {
  if (state.modeKey === 'phase') { modes.phase.press(state); return; }
  const double = now - lastTap <= CONFIG.DOUBLE_TAP_MS;
  lastTap = double ? -Infinity : now;
  if (double) useNova(state.modeData);
  flockMode.press(state);
}
function release() {
  primary = null;
  if (state.screen === SCREEN.PLAY && state.modeKey === 'flock') flockMode.release(state);
}
function onDown(event) {
  event.preventDefault();
  if (Number.isFinite(event.button) && event.button !== 0) return;
  keyboard = false;
  const p = logicalPoint(event);
  if (inRect(p, UI.mute)) { toggleMute(); return; }
  if (state.screen === SCREEN.TITLE) {
    if (family?.backUrl && inRect(p, UI.leave)) { location.assign(family.backUrl); return; }
    if (inRect(p, UI.flock)) go(SCREEN.DIFFICULTY);
    else if (inRect(p, UI.phase)) start('phase');
  } else if (state.screen === SCREEN.DIFFICULTY) {
    if (inRect(p, UI.back)) go(SCREEN.TITLE);
    else if (inRect(p, UI.normal)) start('flock', false);
    else if (inRect(p, UI.easy)) start('flock', true);
  } else if (state.screen === SCREEN.RESULT) {
    if (state.screenT <= CONFIG.RESULT_DELAY) return;
    if (inRect(p, UI.share)) shareArmed = true;
    else if (inRect(p, UI.home)) toTitle();
    else start(state.modeKey, state.modeData.easy);
  } else if (state.screen === SCREEN.PLAY) {
    if (state.modeKey === 'flock' && Array.isArray(state.modeData.draftPair)) {
      const choice = draftChoiceAtPoint(p);
      if (choice >= 0) { applyDraftChoice(state.modeData, choice); return; }
    }
    if (primary !== null) return;
    primary = event.pointerId ?? 0;
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    press(performance.now());
  }
}
function onUp(event) {
  event?.preventDefault?.();
  // 音の解禁と共有は「指を離した」ときでないと許されない端末がある
  music.unlock();
  if (shareArmed) { shareArmed = false; if (state.screen === SCREEN.RESULT && event && inRect(logicalPoint(event), UI.share)) share(); }
  if (primary !== null && event?.pointerId !== undefined && event.pointerId !== primary) return;
  release();
}
const CHOICES = { title: ['flock', 'phase'], difficulty: ['normal', 'easy'], result: ['retry', 'share', 'home'] };
function onKeyDown(event) {
  const key = event.code;
  if (key === 'KeyM') { toggleMute(); return; }
  if (!['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(key)) return;
  event.preventDefault();
  if (event.repeat) return;
  keyboard = true;
  const side = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
  if (state.screen === SCREEN.PLAY) {
    const draft = state.modeKey === 'flock' && Array.isArray(state.modeData.draftPair);
    if (draft && side) focus = side < 0 ? 0 : 1;
    else if (draft && key === 'Enter') applyDraftChoice(state.modeData, focus);
    else if (key === 'Space') press(performance.now());
    return;
  }
  const list = CHOICES[state.screen];
  if (key === 'Escape') { if (state.screen !== SCREEN.COUNT) toTitle(); return; }
  if (!list) return;
  if (side) { focus = (focus + side + list.length) % list.length; return; }
  const pick = list[focus];
  if (state.screen === SCREEN.TITLE) { if (pick === 'flock') go(SCREEN.DIFFICULTY); else start('phase'); }
  else if (state.screen === SCREEN.DIFFICULTY) start('flock', pick === 'easy');
  else if (state.screenT > CONFIG.RESULT_DELAY) { if (pick === 'share') share(); else if (pick === 'home') toTitle(); else start(state.modeKey, state.modeData.easy); }
}
function onKeyUp(event) {
  if (event.code !== 'Space') return;
  event.preventDefault(); music.unlock(); release();
}
canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointerup', onUp, { passive: false });
canvas.addEventListener('pointercancel', onUp, { passive: false });
addEventListener('keydown', onKeyDown);
addEventListener('keyup', onKeyUp);
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); music.hide(); } else music.unlock(); });
addEventListener('resize', resize);
addEventListener('contextmenu', (event) => event.preventDefault());

/* ---- 画面 ---- */
function card(r, focused, fill = PAPER, ring = 'rgba(43,48,80,.2)') {
  plate(ctx, r.x, r.y, r.w, r.h, 30, fill, 'rgba(20,22,56,.4)');
  ctx.lineWidth = focused ? 7 : 2.5; ctx.strokeStyle = focused ? VERMILION : ring;
  ctx.beginPath(); ctx.roundRect(r.x + 9, r.y + 9, r.w - 18, r.h - 18, 22); ctx.stroke();
}
function button(r, label, size, { fill = PAPER, color = INK, focused = false } = {}) {
  plate(ctx, r.x, r.y, r.w, r.h, r.h / 2, fill, 'rgba(20,22,56,.4)');
  if (focused) { ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.roundRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10, r.h / 2 + 5); ctx.stroke(); }
  text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + size * .36, size, { color, align: 'center', max: r.w - 24 });
}
const focused = (i) => keyboard && focus === i;
function drawMute() {
  const x = 1236, y = 34;
  ctx.fillStyle = 'rgba(255,250,240,.9)'; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x - 12, y - 5); ctx.lineTo(x - 7, y - 5); ctx.lineTo(x, y - 11); ctx.lineTo(x, y + 11); ctx.lineTo(x - 7, y + 5); ctx.lineTo(x - 12, y + 5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath();
  if (muted) { ctx.moveTo(x + 4, y - 5); ctx.lineTo(x + 13, y + 5); ctx.moveTo(x + 13, y - 5); ctx.lineTo(x + 4, y + 5); }
  else { ctx.arc(x + 1, y, 7, -.9, .9); ctx.moveTo(x + 1 + 13 * Math.cos(-.9), y + 13 * Math.sin(-.9)); ctx.arc(x + 1, y, 13, -.9, .9); }
  ctx.stroke();
}

const demo = {};
resetMode(demo, false);
for (const r of demo.runners) r.alive = r.index < 10;
followerTargets(demo);
for (const r of demo.runners) if (r.index > 0 && r.alive) { r.x = r.tx; r.y = r.ty; }

function drawTitle(dt, time) {
  drawSky(ctx, 1, time * 90, time, dt);
  ctx.save(); ctx.translate(-46, -188); drawFlock(ctx, demo, dt, time, true); ctx.restore();
  text(ctx, 'FLOCK RUNNER', 720, 176, 96, { align: 'center', color: CREAM, stroke: '#2b2450', width: 18, max: 860 });
  text(ctx, 'ことりの渡り', 720, 250, 46, { align: 'center', color: '#ffe9a0', stroke: '#2b2450', width: 12 });
  const top = family?.boards().normal[0];
  const line = top ? `家族の1位は ${top.principal}　${top.score.toLocaleString('en-US')}点（群れ NORMAL）` : family ? '家族ランキングに記録を残そう' : 'ちいさな群れで、どこまでも';
  text(ctx, line, 720, 304, 24, { align: 'center', color: '#fff', stroke: '#2b2450', width: 7, max: 760 });
  if (family?.backUrl) button(UI.leave, '← もどる', 22);
  card(UI.flock, focused(0));
  ctx.save(); ctx.translate(385, 470); ctx.translate(-70, 8); drawBird(ctx, 'leaf', .5 + .4 * Math.sin(time * 9), { scale: 1.1 }); ctx.translate(140, 0); drawBird(ctx, 'spark', .5 + .4 * Math.sin(time * 9 + 2), { scale: 1.1 }); ctx.translate(-70, -12); drawBird(ctx, 'hero', .5 + .4 * Math.sin(time * 8), { scale: 1.3 }); ctx.restore();
  text(ctx, '群れで渡る', 385, 566, 46, { align: 'center' });
  text(ctx, '長押しで上へ、離すと下へ', 385, 606, 23, { align: 'center', color: '#5d6284', weight: 700 });
  text(ctx, 'ダブルタップで ほしかぜ', 385, 638, 21, { align: 'center', color: '#5d6284', weight: 700 });
  card(UI.phase, focused(1), '#1d2148', 'rgba(255,255,255,.25)');
  ctx.save(); ctx.translate(840, 468); drawPhaseBird(ctx, true, .5 + .4 * Math.sin(time * 9)); ctx.translate(110, 0); drawPhaseBird(ctx, false, .5 + .4 * Math.sin(time * 9 + 2)); ctx.restore();
  sun(ctx, 720, 462, 17); moon(ctx, 1076, 462, 19);
  text(ctx, '昼と夜', 895, 566, 46, { align: 'center', color: '#fff' });
  text(ctx, 'タップで色を切りかえる', 895, 606, 23, { align: 'center', color: '#c9cdf0', weight: 700 });
  text(ctx, '同じ色の幕は ぬけられる', 895, 638, 21, { align: 'center', color: '#c9cdf0', weight: 700 });
  if (view.turned) { plate(ctx, 420, 672, 440, 38, 19, 'rgba(43,48,80,.92)', 'rgba(0,0,0,0)'); text(ctx, 'スマホを横に持って遊んでね', 640, 698, 21, { align: 'center', color: '#fff4d2' }); }
}
function drawDifficulty(dt, time) {
  drawSky(ctx, 1, time * 90, time, dt);
  text(ctx, '群れで渡る', 640, 150, 64, { align: 'center', color: CREAM, stroke: '#2b2450', width: 15 });
  text(ctx, 'むずかしさをえらぶ', 640, 214, 28, { align: 'center', color: '#fff', stroke: '#2b2450', width: 8 });
  const option = (r, i, label, a, b, birds, color) => {
    card(r, focused(i));
    for (let k = 0; k < birds; k += 1) { ctx.save(); ctx.translate(r.x + r.w / 2 + (k - (birds - 1) / 2) * 52, r.y + 68); drawBird(ctx, k === (birds - 1) / 2 ? 'hero' : ['leaf', 'ears', 'spark', 'round'][k % 4], .5 + .4 * Math.sin(time * 9 + k), { scale: .8 }); ctx.restore(); }
    text(ctx, label, r.x + r.w / 2, r.y + 154, 44, { align: 'center', color });
    text(ctx, a, r.x + r.w / 2, r.y + 193, 22, { align: 'center', color: '#5d6284', weight: 700 });
    text(ctx, b, r.x + r.w / 2, r.y + 223, 22, { align: 'center', color: '#5d6284', weight: 700 });
  };
  option(UI.normal, 0, 'NORMAL', 'なかま5羽で出発', '標準のむずかしさ', 5, INK);
  option(UI.easy, 1, 'EASY', 'なかま7羽で出発', '速さ・敵・ボスがやさしい', 7, '#2f7d75');
  button(UI.back, '← もどる', 24);
}
function drawCount(dt, time) {
  const phase = state.modeKey === 'phase';
  if (phase) drawPhasePlay(ctx, state, dt, time, true);
  else { drawSky(ctx, 1, 0, time, dt); drawFlock(ctx, state.modeData, dt, time, true); }
  plate(ctx, 500, 214, 280, 250, 140, 'rgba(255,250,240,.95)');
  text(ctx, String(Math.max(1, Math.ceil(state.count))), 640, 394, 160, { align: 'center', color: VERMILION });
  const lines = phase ? ['昼の鳥は昼の幕を、夜の鳥は夜の幕をぬける', 'タップで切りかえ。霧は近くでタップ'] : ['長押しで上へ、離すと下へ', 'すばやく2回タップで ほしかぜ（手に入れると使える）'];
  lines.forEach((l, i) => text(ctx, l, 640, 540 + i * 46, 28, { align: 'center', color: '#fff', stroke: '#2b2450', width: 8 }));
}
function badge(label) { plate(ctx, 790, 62, 216, 48, 24, GOLD); text(ctx, label, 898, 95, 26, { align: 'center', max: 196 }); }
function medal(i, y) { ctx.fillStyle = [GOLD, '#b7bccf', '#d99a6c', '#c9ccdc'][i]; star(ctx, 432, y - 11, 17, 7.6, 5); ctx.fill(); text(ctx, String(i + 1), 476, y, 28, { align: 'center' }); }
function mark(y) { ctx.fillStyle = 'rgba(246,185,59,.3)'; ctx.beginPath(); ctx.roundRect(390, y - 36, 500, 46, 23); ctx.fill(); }
function drawDeviceBoard() {
  if (state.rank === 0) badge('自己ベスト！');
  ctx.fillStyle = 'rgba(43,48,80,.12)'; ctx.fillRect(330, 278, 620, 2);
  text(ctx, 'この端末の TOP 3', 640, 322, 22, { align: 'center', color: '#5d6284' });
  for (let i = 0; i < 3; i += 1) {
    const e = state.board[i], y = 374 + i * 52, mine = i === state.rank;
    if (mine) mark(y);
    medal(i, y);
    text(ctx, e ? e.score.toLocaleString('en-US') : '—', 850, y, 32, { align: 'right', color: e ? INK : '#b0b3c4' });
    if (e?.easy) text(ctx, 'EASY', 540, y - 2, 18, { color: '#2f7d75' });
  }
  if (family?.error) text(ctx, '家族ランキングを読み込めませんでした', 640, 536, 18, { align: 'center', color: VERMILION });
}
function drawFamilyBoard() {
  if (state.score > 0 && state.score > state.topBefore) badge('家族で1位！');
  else if (state.score > 0 && state.score > state.myBest) badge('自己ベスト！');
  ctx.fillStyle = 'rgba(43,48,80,.12)'; ctx.fillRect(330, 278, 620, 2);
  text(ctx, `家族ランキング（${BOARD_NAMES[state.key]}）`, 640, 318, 22, { align: 'center', color: '#5d6284' });
  const list = family.boards()[state.key].slice(0, 4);
  list.forEach((e, i) => {
    const y = 368 + i * 48;
    if (e.profile === family.player?.profile) mark(y);
    medal(i, y);
    text(ctx, e.principal, 528, y, 28, { max: 160 });
    text(ctx, e.score.toLocaleString('en-US'), 850, y, 32, { align: 'right' });
  });
  if (!list.length) text(ctx, 'まだ記録がありません', 640, 400, 24, { align: 'center', color: '#b0b3c4' });
  const note = family.status?.();
  if (note) text(ctx, note, 640, 544, 17, { align: 'center', color: VERMILION });
}
function drawResult(dt, time) {
  const phase = state.modeKey === 'phase', data = state.modeData;
  drawSky(ctx, phase ? 5 : data.stage, time * 50, time, dt);
  ctx.fillStyle = 'rgba(20,22,56,.42)'; ctx.fillRect(0, 0, W, H);
  plate(ctx, 250, 40, 780, 516, 34, 'rgba(255,250,240,.96)', 'rgba(10,12,40,.5)');
  text(ctx, phase ? '昼と夜' : `群れで渡る${data.easy ? '（EASY）' : ''}`, 640, 96, 26, { align: 'center', color: '#5d6284' });
  text(ctx, state.score.toLocaleString('en-US'), 640, 202, 104, { align: 'center', max: 620 });
  text(ctx, phase ? `いちばん長い れんぞく ${data.maxCombo}` : `ステージ${data.stage}「${stageTheme(data.stage).name}」まで渡った`, 640, 250, 25, { align: 'center', color: '#5d6284' });
  if (family && !family.error) drawFamilyBoard(); else drawDeviceBoard();
  if (!state.saved) text(ctx, 'この端末には記録を保存できません', 640, 534, 18, { align: 'center', color: VERMILION });
  button(UI.retry, 'もう一度', 36, { fill: VERMILION, color: '#fff', focused: focused(0) });
  button(UI.share, '結果を共有', 24, { focused: focused(1) });
  button(UI.home, 'タイトルへ', 24, { focused: focused(2) });
  if (state.noticeT > 0) { plate(ctx, 440, 500, 400, 46, 23, 'rgba(43,48,80,.95)'); text(ctx, state.notice, 640, 531, 21, { align: 'center', color: '#fff4d2' }); }
  else text(ctx, 'ほかの場所をタップしても もう一度', 640, 704, 18, { align: 'center', color: '#e4e6fb' });
}

/* ---- くり返し ---- */
function step() {
  state.screenT += CONFIG.STEP;
  if (state.screen === SCREEN.COUNT) {
    state.count -= CONFIG.STEP;
    if (state.count <= 0) {
      go(SCREEN.PLAY);
      if (state.modeKey === 'flock') { activateGimmick(state.modeData); if (state.modeData.draftOnStart) { state.modeData.draftOnStart = false; prepareDraft(state.modeData); } }
    }
  } else if (state.screen === SCREEN.PLAY) {
    modes[state.modeKey].update(state, CONFIG.STEP);
    if (modes[state.modeKey].over(state)) finish();
  }
}
let previous = performance.now();
let accumulator = 0;
function frame(now) {
  const dt = Math.min(CONFIG.MAX_DT, Math.max(0, (now - previous) / 1000));
  previous = now; accumulator += dt;
  while (accumulator >= CONFIG.STEP) { step(); accumulator -= CONFIG.STEP; }
  state.noticeT = Math.max(0, state.noticeT - dt);
  const time = now / 1000;
  ctx.save(); beginDraw();
  if (state.screen === SCREEN.TITLE) drawTitle(dt, time);
  else if (state.screen === SCREEN.DIFFICULTY) drawDifficulty(dt, time);
  else if (state.screen === SCREEN.COUNT) drawCount(dt, time);
  else if (state.screen === SCREEN.PLAY) { if (state.modeKey === 'phase') drawPhasePlay(ctx, state, dt, time); else drawFlockPlay(ctx, state, dt, time, keyboard ? focus : -1); }
  else drawResult(dt, time);
  drawMute();
  ctx.restore();
  if (state.screen !== SCREEN.PLAY) idle();
  requestAnimationFrame(frame);
}

resize();
resetWorld(1);
for (const type of ['hero', 'leaf', 'ears', 'spark', 'round']) warmBirds(type);
warmFoes();
requestAnimationFrame(frame);
