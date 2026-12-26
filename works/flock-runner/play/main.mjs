// FLOCK RUNNER 二代「風のつながり」：画面の切りかえ・入力・記録・共有。遊びの中身は logic.mjs、やりこみの目あては meta.mjs。
import { CONFIG as C, PHASE_NAMES, bindMusic, flockMode, modes, resetFlock, chooseCard, cardAtPoint, useNova, getHero, flockSize, stageName, clamp } from './logic.mjs?v=20261226b';
import { drawBird, warmBirds, setScarf, INK } from './art.mjs?v=20261226b';
import { prepare, idle } from './scenery.mjs?v=20261226b';
import { warmFoes } from './foes.mjs?v=20261226b';
import { drawFlock, resetWorld, drawSky, drawFlockPlay, drawPhasePlay, setCalm, NOVA_BUTTON } from './scene.mjs?v=20261226b';
import { write, figures, label, sheet, rule, stamp, meter, wrap, clearLabels, font, SHEET, SUB, RED, LIGHT, AMBER, NIGHT } from './type.mjs?v=20261226b';
import { KEYS, MARKS, SCARVES, read, write as keep, loadBoard, saveScore, loadMeta, saveMeta, settle, scarfOf, scarfCount, nextMark, today } from './meta.mjs?v=20261226b';
import { music } from './sound.mjs?v=20261226b';
import { shareResult } from './share.mjs?v=20261226b';

const W = C.W, H = C.H, S = Object.freeze({ TITLE: 'title', MARKS: 'marks', COUNT: 'count', PLAY: 'play', RESULT: 'result' });
const rect = (x, y, w, h) => Object.freeze({ x, y, w, h }), inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const PAGE = 716; // 右の紙面が始まるところ
const UI = Object.freeze({
  mute: rect(1196, 0, 84, 76), rows: [0, 1, 2, 3, 4].map((i) => rect(PAGE, 92 + i * 118, W - PAGE, 118)), leave: rect(0, 0, 210, 92),
  retry: rect(PAGE + 44, 512, 476, 98), home: rect(PAGE + 44, 622, 232, 84), share: rect(PAGE + 288, 622, 232, 84),
  back: rect(28, 14, 190, 84), marks: MARKS.map((_, i) => rect(56 + (i % 6) * 118, 128 + Math.floor(i / 6) * 130, 112, 126)), scarves: SCARVES.map((_, i) => rect(812 + (i % 4) * 108, 440 + Math.floor(i / 4) * 128, 100, 122))
});
bindMusic(music);

// 家族版（BUNKER:N / Yaneura）だけが入れる窓口。公開版には無く、記録は端末内だけになる。
// 二代は規則がちがうので、種目の名前も初代(normal / easy / phase)と分ける。
const family = globalThis.__FLOCK_FAMILY || null, FAMILY_KEYS = { normal: 'normal2', easy: 'easy2', phase: 'phase2' };
const familyBoard = (name) => { try { const list = family?.boards?.()[FAMILY_KEYS[name]]; return Array.isArray(list) ? list : null; } catch { return null; } };
const NAMES = { normal: '群れで渡る', easy: 'やさしく渡る', daily: 'きょうの空', phase: '昼と夜' };

const state = { screen: S.TITLE, t: 0, board: 'normal', modeKey: 'flock', modeData: {}, score: 0, count: 0, list: [], rank: -1, saved: true, notice: '', noticeT: 0, fresh: [], scarves: [], next: null, best: 0, pick: 0, hold: 0 };
const meta = loadMeta(); setScarf(scarfOf(meta).colors); const quiet = matchMedia('(prefers-reduced-motion: reduce)'); setCalm(quiet.matches); quiet.addEventListener?.('change', () => setCalm(quiet.matches));
let muted = read(KEYS.muted) === '1'; music.setMuted(muted); let farAtStart = 0;

/* ---- 画面の大きさ。縦持ちのときは90度まわして横長に描く ---- */
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d', { alpha: false }), mainEl = document.querySelector('main'), view = { dpr: 1, s: 1, ox: 0, oy: 0, w: 1, h: 1, turned: false };
function resize() {
  const box = canvas.getBoundingClientRect(); view.w = Math.max(1, box.width); view.h = Math.max(1, box.height); view.dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(view.w * view.dpr); canvas.height = Math.round(view.h * view.dpr);
  view.turned = view.h > view.w; const long = view.turned ? view.h : view.w, short = view.turned ? view.w : view.h; view.s = Math.min(long / W, short / H); view.ox = (long - W * view.s) / 2; view.oy = (short - H * view.s) / 2;
}
function beginDraw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, view.w, view.h); if (view.turned) { ctx.translate(view.w, 0); ctx.rotate(Math.PI / 2); }
  ctx.translate(view.ox, view.oy); ctx.scale(view.s, view.s); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
}
function logicalPoint(e) { const box = canvas.getBoundingClientRect(), sx = e.clientX - box.left, sy = e.clientY - box.top, u = view.turned ? sy : sx, v = view.turned ? view.w - sx : sy; return { x: (u - view.ox) / view.s, y: (v - view.oy) / view.s }; }

/* ---- 進行 ---- */
function go(screen) { state.screen = screen; state.t = 0; focus = 0; mainEl.dataset.state = screen; }
function start(board, again = false) {
  const mode = board === 'phase' ? 'phase' : 'flock', seed = board === 'daily' ? today() : crypto.getRandomValues(new Uint32Array(1))[0] | 0; taps.last = -9e9; state.board = board; state.modeKey = mode; modes[mode].reset(state, { easy: board === 'easy', seed });
  state.count = again ? C.RETRY_COUNTDOWN : C.COUNTDOWN; state.best = topScore(board); farAtStart = meta.far[board] || 0; go(S.COUNT); music.start(mode, 1); if (mode === 'phase') { prepare('day', true); prepare('night', true); } else resetWorld(1);
}
function topScore(board) { return loadBoard(board, today())[0]?.score || 0; }
function finish() {
  const d = state.modeData, score = modes[state.modeKey].score(state), entry = { score, stage: d.stage, ...(state.board === 'daily' ? { day: d.seed } : {}) }, result = saveScore(state.board, entry);
  Object.assign(state, { score, list: result.board, rank: result.rank, saved: result.saved, notice: '' }); const got = settle(meta, { mode: state.modeKey, board: state.board, stage: d.stage, score, distance: d.distance, stats: d.stats }); saveMeta(meta); state.fresh = got.fresh; state.scarves = got.scarves; state.next = nextMark(meta, state.modeKey);
  const key = FAMILY_KEYS[state.board]; if (family && key) { const before = familyBoard(state.board) || []; state.familyTop = before[0]?.score || 0; try { family.record(key, score); } catch { /* 記録の窓口が無くても、端末の記録は残る */ } }
  go(S.RESULT); music.mood(0); music.start('title'); if (got.fresh.length) music.sfx('mark'); else if (state.rank === 0) music.sfx('record');
}
function toTitle() { resetWorld(1); go(S.TITLE); music.start('title'); }
function toggleMute() { muted = !muted; music.setMuted(muted); keep(KEYS.muted, muted ? '1' : '0'); }
async function share() { const words = { copied: '結果とリンクをコピーしました', unavailable: 'この端末では共有できませんでした', shared: '', cancelled: '' }; state.notice = words[await shareResult({ board: state.board, score: state.score, stage: state.modeData.stage, chain: state.modeData.stats.maxChain }, navigator)]; state.noticeT = state.notice ? 2.4 : 0; }

/* ---- 入力。親指ひとつで足りる：長押しで上へ、すばやく2回（または右下の印）で ほしかぜ ---- */
let primary = null, shareArmed = false, focus = 0, keyboard = false; const taps = { last: -9e9 };
const playing = () => state.screen === S.PLAY && state.modeKey === 'flock';
function press(now) { if (state.modeKey === 'phase') { modes.phase.press(state); return; } if (now - taps.last <= C.DOUBLE_TAP_MS && now - taps.up < 160) { useNova(state.modeData); taps.last = -9e9; } else taps.last = now; flockMode.press(state); }
function release() { primary = null; taps.up = performance.now(); if (playing()) flockMode.release(state); }
function choose(index) { if (!chooseCard(state.modeData, index)) return false; focus = 0; return true; }
function pickRow(i) { if (i === 4) { state.pick = 0; go(S.MARKS); music.sfx('tap'); } else { music.sfx('tap'); start(['normal', 'daily', 'phase', 'easy'][i]); } }
function onDown(event) {
  event.preventDefault(); if (Number.isFinite(event.button) && event.button !== 0) return; keyboard = false; const p = logicalPoint(event), id = event.pointerId ?? 0; if (inRect(p, UI.mute)) { toggleMute(); return; }
  if (state.screen === S.TITLE) { if (family?.backUrl && inRect(p, UI.leave)) { location.assign(family.backUrl); return; } const i = UI.rows.findIndex((r) => inRect(p, r)); if (i >= 0) { if (i < 4) primary = id; pickRow(i); } }
  else if (state.screen === S.MARKS) { if (inRect(p, UI.back)) { music.sfx('tap'); toTitle(); return; } const m = UI.marks.findIndex((r) => inRect(p, r)), s = UI.scarves.findIndex((r) => inRect(p, r)); if (m >= 0) { state.pick = m; music.sfx('tap'); } if (s >= 0) wear(s); }
  else if (state.screen === S.RESULT) { if (state.t <= C.RESULT_DELAY) return; if (inRect(p, UI.share)) shareArmed = true; else if (inRect(p, UI.home)) { music.sfx('tap'); toTitle(); } else if (inRect(p, UI.retry) || p.x < PAGE) { primary = id; start(state.board, true); } }
  else if (state.screen === S.COUNT) { primary = id; try { canvas.setPointerCapture(event.pointerId); } catch { /* 古い端末 */ } }
  else if (state.screen === S.PLAY) {
    if (playing() && state.modeData.perch) { const c = cardAtPoint(p); if (c < 0 || !choose(c)) return; primary = id; flockMode.press(state); return; } // 札を押した指をそのまま離さなければ、つづけて上がる
    if (playing() && (primary !== null || Math.hypot(p.x - NOVA_BUTTON.x, p.y - NOVA_BUTTON.y) < NOVA_BUTTON.r + 14) && state.modeData.nova > 0) { useNova(state.modeData); return; }
    if (primary !== null) return; primary = id; try { canvas.setPointerCapture(event.pointerId); } catch { /* 古い端末 */ } press(performance.now());
  }
}
function onUp(event) {
  event?.preventDefault?.(); music.unlock(); // 音の解禁と共有は「指を離した」ときでないと許されない端末がある
  if (shareArmed) { shareArmed = false; if (state.screen === S.RESULT && event && inRect(logicalPoint(event), UI.share)) share(); } if (primary !== null && event?.pointerId !== undefined && event.pointerId !== primary) return; release();
}
function wear(i) { if (i >= scarfCount(meta)) return; meta.scarf = SCARVES[i].id; setScarf(SCARVES[i].colors); saveMeta(meta); music.sfx('pick'); }
const COUNTS = { title: 5, result: 3, marks: 1 };
function onKeyDown(event) {
  const key = event.code; if (key === 'KeyM') { toggleMute(); return; } if (!['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'KeyX'].includes(key)) return; event.preventDefault(); if (event.repeat) return; keyboard = true; const side = ['ArrowLeft', 'ArrowUp'].includes(key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(key) ? 1 : 0;
  if (state.screen === S.PLAY || state.screen === S.COUNT) { if (key === 'Escape') { toTitle(); return; } if (playing() && state.modeData.perch) { const n = state.modeData.perch.cards.length; if (side) focus = (focus + side + n) % n; else if (key === 'Enter') choose(focus); return; } if (key === 'Space') { primary = 'key'; if (state.screen === S.PLAY) press(performance.now()); } else if (key === 'KeyX' && playing()) useNova(state.modeData); return; }
  if (key === 'Escape') { toTitle(); return; } const n = COUNTS[state.screen]; if (side) { if (state.screen === S.MARKS) state.pick = (state.pick + side + MARKS.length) % MARKS.length; else focus = (focus + side + n) % n; return; }
  if (state.screen === S.TITLE) { if (focus < 4 && key === 'Space') primary = 'key'; pickRow(focus); } else if (state.screen === S.MARKS) toTitle(); else if (state.t > C.RESULT_DELAY) { if (focus === 1) toTitle(); else if (focus === 2) share(); else start(state.board, true); }
}
function onKeyUp(event) { if (!['Space', 'Enter'].includes(event.code)) return; event.preventDefault(); music.unlock(); if (event.code === 'Space') release(); }
canvas.addEventListener('pointerdown', onDown, { passive: false }); canvas.addEventListener('pointerup', onUp, { passive: false }); canvas.addEventListener('pointercancel', onUp, { passive: false }); addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); music.hide(); } else music.unlock(); }); addEventListener('resize', resize); addEventListener('contextmenu', (event) => event.preventDefault());

/* ---- 題・しるし帳・結果。左は景色、右は紙 ---- */
function drawMute(onPaper) {
  const x = 1240, y = 37, c = onPaper ? INK : LIGHT; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 13, y - 5); ctx.lineTo(x - 7, y - 5); ctx.lineTo(x + 1, y - 12); ctx.lineTo(x + 1, y + 12); ctx.lineTo(x - 7, y + 5); ctx.lineTo(x - 13, y + 5); ctx.closePath(); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.beginPath();
  if (muted) { ctx.moveTo(x + 7, y - 5); ctx.lineTo(x + 17, y + 5); ctx.moveTo(x + 17, y - 5); ctx.lineTo(x + 7, y + 5); } else { ctx.arc(x + 2, y, 8, -.9, .9); ctx.moveTo(x + 2 + 15 * Math.cos(-.9), y + 15 * Math.sin(-.9)); ctx.arc(x + 2, y, 15, -.9, .9); } ctx.stroke();
}
function frameOf(r, on) { if (!on) return; ctx.strokeStyle = RED; ctx.lineWidth = 5; ctx.strokeRect(r.x + 6, r.y + 4, r.w - 12, r.h - 8); }
const focused = (i) => keyboard && focus === i, comma = (n) => Math.round(n).toLocaleString('en-US');
const demo = {}; resetFlock(demo, { seed: 12 }); for (const t of ['leaf', 'spark', 'ears', 'leaf']) demo.runners.push({ ...demo.runners[1], id: 900 + demo.runners.length, type: t, phase: demo.runners.length }); demo.chain = 0; { const hero = getHero(demo); let i = 0; for (const r of demo.runners) if (r !== hero) { const row = Math.floor(i / 2) + 1, side = i % 2 ? 1 : -1; r.x = hero.x - 26 - row * 40; r.y = hero.y + side * (12 + row * 21); i += 1; } }

function drawTitle(dt, time) {
  drawSky(ctx, 1, time * 110, time, dt); ctx.save(); ctx.translate(120, 118 + Math.sin(time * .8) * 14); ctx.translate(310, 360); ctx.scale(1.45, 1.45); ctx.translate(-310, -360); drawFlock(ctx, demo, dt, time, true); ctx.restore();
  const y = family?.backUrl ? 190 : 168; label(ctx, 'FLOCK RUNNER', 60, y - 86, 27, { face: 't', track: 7 }); label(ctx, 'ことりの渡り', 52, y + 22, 100); if (family?.backUrl) label(ctx, 'もどる', 30, 52, 27, { face: 't' });
  sheet(ctx, PAGE, 0, W - PAGE, H); const d = loadBoard('daily', today())[0]?.score; const top = familyBoard('normal')?.[0]; write(ctx, family ? (top ? `家族の1位　${top.principal} ${comma(top.score)}点` : '家族の1位は まだいない') : '五つの空と、五体の主', PAGE + 44, 56, 24, { color: SUB, max: 420 });
  const rows = [['群れで渡る', '長押しで上へ、離すと下へ', topScore('normal')], ['きょうの空', d ? 'きょうは 誰が飛んでも 同じ空' : '毎日かわる、一日かぎりの空', d || 0], ['昼と夜', '色を切りかえて 幕をぬける', topScore('phase')], ['やさしく渡る', 'ゆっくり飛んで 覚えたいとき', topScore('easy')], ['しるし帳', state.nextHint, null]];
  rows.forEach(([name, note, best], i) => { const r = UI.rows[i]; rule(ctx, r.x + 44, r.y, r.w - 88); write(ctx, name, r.x + 44, r.y + 57, 41, { face: 'd', color: i === 0 ? RED : INK }); write(ctx, note, r.x + 44, r.y + 94, 23, { color: SUB, max: 330 }); if (best) { write(ctx, '自己ベスト', r.x + r.w - 44, r.y + 36, 19, { color: SUB, align: 'right' }); figures(ctx, best, r.x + r.w - 44, r.y + 76, 33, { align: 'right' }); } else if (best === null) { figures(ctx, meta.marks.length, r.x + r.w - 88, r.y + 72, 44, { align: 'right', color: RED }); write(ctx, `/${MARKS.length}`, r.x + r.w - 84, r.y + 71, 24, { color: SUB }); } frameOf(r, focused(i)); });
  if (view.turned) label(ctx, 'スマホを横に持つと 遊びやすくなります', 60, 252, 25, { face: 't' });
}
function drawMarks(dt, time) {
  drawSky(ctx, 1, time * 40, time, dt); sheet(ctx, 0, 0, W, H); write(ctx, 'もどる', 44, 66, 27, { color: INK }); write(ctx, '渡りのしるし', 480, 70, 42, { face: 'd', align: 'center' });
  MARKS.forEach((m, i) => { const r = UI.marks[i], on = meta.marks.includes(m.id), cx = r.x + r.w / 2, cy = r.y + 58; stamp(ctx, GLYPH[m.id], cx, cy, 47, on, on ? ((i * 37) % 11 - 5) * .025 : 0); if (state.pick === i) { ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 55, 0, Math.PI * 2); ctx.stroke(); } });
  const m = MARKS[state.pick], on = meta.marks.includes(m.id), now = Math.min(m.goal, m.now(meta)); rule(ctx, 56, 536, 706); write(ctx, m.name, 56, 590, 38, { face: 'd', color: on ? RED : INK }); write(ctx, m.how, 56, 630, 25, { color: SUB, max: 700 }); if (on) write(ctx, '押されています', 56, 672, 23, { color: RED }); else if (m.goal > 1) { meter(ctx, 56, 654, 420, now / m.goal); write(ctx, `${comma(now)} / ${comma(m.goal)}`, 496, 666, 24, { color: SUB }); } else write(ctx, 'まだ', 56, 672, 23, { color: SUB });
  rule(ctx, 792, 110, 2); ctx.fillStyle = 'rgba(35,40,74,.18)'; ctx.fillRect(790, 118, 2, 560); write(ctx, 'ルミのえりまき', 1022, 70, 32, { face: 'd', align: 'center' }); ctx.save(); ctx.translate(1022, 250 + Math.sin(time * 2.4) * 8); const c = scarfOf(meta).colors, n = 15; ctx.lineCap = 'round'; for (let i = n - 2; i >= 0; i -= 1) { ctx.strokeStyle = c.length > 2 ? c[Math.floor(i / 3) % c.length] : c[i % 2 ? 0 : 0]; ctx.lineWidth = 19; ctx.beginPath(); ctx.moveTo(-40 - i * 10, Math.sin(time * 6 - i * .6) * i * .9); ctx.lineTo(-50 - i * 10, Math.sin(time * 6 - (i + 1) * .6) * (i + 1) * .9); ctx.stroke(); } drawBird(ctx, 'hero', .55 + .4 * Math.sin(time * 7), { scale: 2.7 }); ctx.restore();
  const count = scarfCount(meta), next = SCARVES[count]; write(ctx, next ? `あと ${next.need - meta.marks.length}つ 押すと「${next.name}」` : 'ぜんぶ そろった', 1022, 410, 24, { color: SUB, align: 'center' });
  SCARVES.forEach((s, i) => { const r = UI.scarves[i], open = i < count, cx = r.x + r.w / 2, cy = r.y + 42, worn = scarfOf(meta).id === s.id; if (open) { s.colors.slice(0, s.colors.length > 2 ? 5 : 1).forEach((col, k, a) => { ctx.fillStyle = col; ctx.fillRect(cx - 34 + k * 68 / a.length, cy - 26, 68 / a.length + .5, 52); }); } else { ctx.strokeStyle = 'rgba(35,40,74,.3)'; ctx.lineWidth = 2; ctx.setLineDash([5, 6]); ctx.strokeRect(cx - 34, cy - 26, 68, 52); ctx.setLineDash([]); } if (worn) { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(cx - 41, cy - 33, 82, 66); } write(ctx, open ? s.name : `${s.need}こ`, cx, cy + 62, 24, { align: 'center', color: open ? INK : SUB }); });
}
const GLYPH = { sky2: '里', graze: '掠', chain50: '結', arcs: '星', sky3: '水', rescue: '帰', clean: '無', phase4: '夕', dare: '賭', fork: '細', sky4: '花', just: '際', sky5: '峰', chain150: '絆', solo: '独', phase7: '丑', lap: '渡', score: '風' };
const CAUSE = { gate: '門に ぶつかった', shot: '弾に 当たった', imp: '雨雲の子に ぶつかった', crow: 'からすの突進に 当たった', lord: '主に ぶつかった', burst: '花火に まきこまれた', water: '水柱に のまれた', flame: '火の帯に ふれた', bolt: '稲妻に 打たれた', meteor: '流れ星に 当たった' };
const TIPS = { gate: '離すのを 少し早めると、上の端に 当たりにくい', shot: '弾は 引きつけてから よけると つながりになる', imp: 'キラがいれば、近づく前に しずめられる', crow: '赤い線が止まったら、そこには いないように', lord: '赤い帯が見えたら、帯の外へ', burst: '赤い輪の外に、かならず すきまがある', water: '赤い矢じるしは、水の来る向き', flame: '赤い帯のあいだに、かならず 道がある', bolt: '赤い帯のあいだに、かならず 道がある', meteor: '赤い輪の高さから 離れれば だいじょうぶ' };
function drawResult(dt, time) {
  const d = state.modeData, phase = state.modeKey === 'phase', e = Math.min(1, state.t / .7), roll = 1 - (1 - e) ** 3; drawSky(ctx, phase ? 5 : d.stage, time * 50, time, dt); ctx.fillStyle = 'rgba(16,18,46,.5)'; ctx.fillRect(0, 0, PAGE, H);
  const best = state.rank === 0, name = NAMES[state.board]; label(ctx, name, 60, 92, 28, { face: 't' }); const size = state.score >= 1e6 ? 100 : 122; label(ctx, comma(state.score * (quiet.matches ? 1 : roll)), 54, 226, size, { color: best ? AMBER : LIGHT });
  const lead = family && FAMILY_KEYS[state.board] && state.score > (state.familyTop || 0), status = lead ? '家族の 1位に なった' : best ? (state.best ? `自己ベスト　前より ${comma(state.score - state.best)}点 のびた` : 'はじめての記録') : `自己ベストまで あと ${comma(state.best - state.score)}点`; label(ctx, status, 60, 284, 29, { face: 't', color: best || lead ? AMBER : LIGHT });
  if (phase) { label(ctx, `「${PHASE_NAMES[Math.min(PHASE_NAMES.length - 1, d.level)]}」まで`, 58, 366, 40); label(ctx, `つながり ${d.stats.maxChain}　　きわどい ${d.stats.just}`, 60, 416, 27, { face: 't' }); }
  else { label(ctx, stageName(d.stage), 58, 366, 40); label(ctx, `つながり ${d.stats.maxChain}　　すれすれ ${d.stats.graze}　　主 ${d.stats.lords}体`, 60, 416, 27, { face: 't' }); }
  if (state.fresh.length) { state.fresh.slice(0, 5).forEach((m, i) => { const u = clamp((state.t - .35 - i * .16) / .18, 0, 1); if (u <= 0) return; ctx.save(); ctx.globalAlpha = u; const k = quiet.matches ? 1 : 1.7 - .7 * u; stamp(ctx, GLYPH[m.id], 112 + i * 112, 494, 48 * k, true, -.1 + i * .06); ctx.restore(); }); const s = state.scarves.at(-1); label(ctx, state.fresh.length === 1 ? `しるし「${state.fresh[0].name}」` : `しるしを ${state.fresh.length}つ もらった`, 60, 590, 28, { face: 't' }); if (s) label(ctx, `えりまき「${s.name}」を しるし帳で えらべます`, 60, 632, 25, { face: 't', color: AMBER }); }
  else if (!phase && d.cause) { label(ctx, CAUSE[d.cause], 60, 520, 34); wrap(ctx, TIPS[d.cause], 25, 600).forEach((l, i) => label(ctx, l, 60, 568 + i * 36, 25, { face: 't' })); }
  else if (phase) { label(ctx, '拍の点に 合わせて押すと、きわどくなる', 60, 520, 25, { face: 't' }); }
  sheet(ctx, PAGE, 0, W - PAGE, H); const x = PAGE + 44, w = 476; let y = 58;
  if (state.next) { write(ctx, '次のしるし', x, y, 22, { color: SUB }); stamp(ctx, GLYPH[state.next.id], x + 40, y + 66, 36, false, 0); write(ctx, state.next.name, x + 94, y + 56, 31, { face: 'd', max: 330 }); write(ctx, state.next.how, x + 94, y + 90, 22, { color: SUB, max: 384 }); if (state.next.goal > 1) { meter(ctx, x, y + 118, w - 130, state.next.rate); write(ctx, `${comma(state.next.value)} / ${comma(state.next.goal)}`, x + w, y + 128, 21, { color: SUB, align: 'right', max: 124 }); } } else write(ctx, 'しるしは ぜんぶ そろった', x, y + 56, 30, { face: 'd' });
  rule(ctx, x, 212, w); const shared = familyBoard(state.board); y = 246;
  if (shared && !family.error) { write(ctx, `家族の順位　${name}`, x, y, 22, { color: SUB }); shared.slice(0, 4).forEach((q, i) => { const mine = q.profile === family.player?.profile, ly = y + 50 + i * 48; write(ctx, String(i + 1), x + 4, ly, 27, { face: 'd', color: mine ? RED : SUB }); write(ctx, q.principal, x + 48, ly, 27, { color: mine ? RED : INK, max: 200 }); figures(ctx, q.score, x + w, ly, 31, { align: 'right', color: mine ? RED : INK }); }); if (!shared.length) write(ctx, 'まだ記録がありません', x, y + 56, 25, { color: SUB }); const note = family.status?.(); if (note) write(ctx, note, x, 490, 20, { color: RED, max: w }); }
  else { write(ctx, state.board === 'daily' ? 'きょうの空　この端末の上位3回' : 'この端末の上位3回', x, y, 22, { color: SUB }); for (let i = 0; i < 3; i += 1) { const q = state.list[i], mine = i === state.rank, ly = y + 56 + i * 58; write(ctx, String(i + 1), x + 4, ly, 29, { face: 'd', color: mine ? RED : SUB }); if (q) { figures(ctx, q.score, x + 48, ly, 38, { color: mine ? RED : INK }); if (q.stage) write(ctx, phase ? PHASE_NAMES[Math.min(PHASE_NAMES.length, q.stage) - 1] : stageName(q.stage), x + w, ly - 2, 21, { color: SUB, align: 'right', max: 200 }); } else write(ctx, 'まだ', x + 48, ly - 2, 24, { color: 'rgba(35,40,74,.4)' }); if (i < 2) rule(ctx, x, ly + 18, w, 'rgba(35,40,74,.1)', 1.5); } if (family?.error) write(ctx, '家族の順位を 読み込めませんでした', x, 490, 20, { color: RED }); if (!state.saved) write(ctx, 'この端末には 記録を残せません', x, 490, 20, { color: RED }); }
  const r = UI.retry; ctx.fillStyle = RED; ctx.fillRect(r.x, r.y, r.w, r.h); write(ctx, 'もう一度 渡る', r.x + r.w / 2, r.y + 65, 40, { face: 'd', color: SHEET, align: 'center' }); if (focused(0)) { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(r.x + 7, r.y + 7, r.w - 14, r.h - 14); }
  for (const [q, t, i] of [[UI.home, 'はじめの画面へ', 1], [UI.share, '結果を共有', 2]]) { write(ctx, t, q.x + q.w / 2, q.y + 52, 26, { align: 'center' }); rule(ctx, q.x + 24, q.y + 66, q.w - 48, 'rgba(35,40,74,.3)'); frameOf(q, focused(i)); }
  if (state.noticeT > 0) { ctx.fillStyle = INK; ctx.fillRect(PAGE, 440, W - PAGE, 58); write(ctx, state.notice, PAGE + (W - PAGE) / 2, 478, 25, { color: SHEET, align: 'center' }); }
}
function drawCount(dt, time) {
  const phase = state.modeKey === 'phase'; if (phase) drawPhasePlay(ctx, state, dt, time); else drawFlockPlay(ctx, state, dt, time, { far: 0 }); const taught = meta.runs > 2, k = clamp(state.count * 3, 0, 1);
  if (!phase && state.count > .3) label(ctx, taught ? '長押しで上へ' : '長押しで上へ、離すと下へ', 640, 480, 38, { align: 'center', alpha: k }); if (!phase && !taught) label(ctx, '端や弾を すれすれでよけると つながりが伸びる', 640, 536, 28, { face: 't', align: 'center', alpha: k });
}

/* ---- くり返し ---- */
function mood() {
  const d = state.modeData; if (state.screen !== S.PLAY && state.screen !== S.COUNT) return; if (state.modeKey === 'phase') { music.mood(d.chain >= 40 ? 3 : d.level > 0 || d.chain >= 12 ? 2 : 1, false, !d.light); music.follow(d.beat, d.bpm); return; }
  if (d.perch) return; music.mood(d.boss ? (d.chain >= 25 ? 3 : 2) : d.chain >= 50 ? 3 : d.chain >= 15 || d.stage > 2 ? 2 : 1, flockSize(d) === 0 && !d.boss);
}
function step() {
  state.t += C.STEP; if (state.screen === S.COUNT) { state.count -= C.STEP; if (state.count <= 0) { go(S.PLAY); if (state.modeKey === 'flock' && primary !== null) flockMode.press(state); } }
  else if (state.screen === S.PLAY) { if (state.hold > 0) { state.hold -= C.STEP; return; } const d = state.modeData, hits = d.stats.hits, lords = d.stats.lords; modes[state.modeKey].update(state, C.STEP); if (!quiet.matches && (d.stats.hits > hits || d.stats.lords > lords)) state.hold = d.stats.lords > lords ? .14 : .07; if (modes[state.modeKey].over(state)) finish(); }
}
let previous = performance.now(), accumulator = 0;
function frame(now) {
  const dt = Math.min(C.MAX_DT, Math.max(0, (now - previous) / 1000)); previous = now; accumulator += dt; while (accumulator >= C.STEP) { step(); accumulator -= C.STEP; } state.noticeT = Math.max(0, state.noticeT - dt); mood(); const time = now / 1000;
  ctx.save(); beginDraw(); if (state.screen === S.TITLE) { state.nextHint ||= hint(); drawTitle(dt, time); } else { state.nextHint = null; if (state.screen === S.MARKS) drawMarks(dt, time); else if (state.screen === S.COUNT) drawCount(dt, time); else if (state.screen === S.PLAY) { if (state.modeKey === 'phase') drawPhasePlay(ctx, state, dt, time); else drawFlockPlay(ctx, state, dt, time, { focus: keyboard ? focus : -1, far: farAtStart }); } else drawResult(dt, time); }
  drawMute(state.screen === S.TITLE || state.screen === S.MARKS || state.screen === S.RESULT); ctx.restore(); if (state.screen !== S.PLAY || state.modeData.perch) idle(); requestAnimationFrame(frame);
}
function hint() { const n = nextMark(meta, 'flock'); return n ? `次は「${n.name}」` : 'ぜんぶ そろった'; }

resize(); resetWorld(1); for (const type of ['hero', 'leaf', 'ears', 'spark', 'round']) warmBirds(type); warmFoes(); music.start('title'); requestAnimationFrame(frame);
Promise.all([document.fonts?.load(font(40, 'd'), 'ことり 0A'), document.fonts?.load(font(40, 't'), 'ことり 0A')]).then(clearLabels, () => {});
