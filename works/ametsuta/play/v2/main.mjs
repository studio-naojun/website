import {Game, clamp, CONTACT_MS, PLATFORM_WIDTH_SCALE} from '../core.mjs?v=20261226-shino-d';
import {createWorld, resizeWorld, drawWorld, zoneIndex, ZONES} from '../world.mjs?v=20261226-shino-d';
import {createKoharu, stepKoharu, drawKoharu, setMood, kick, createTerumaru, stepTerumaru, drawTerumaru} from './chara.mjs?v=20261225-koharu-a';
import {kindOf, drawPlatform, drawDew, drawVine, drawTipLeaf, createFx, burst, confetti, pop, drawFx, drawBestRope, drawLogo, serif} from './stage.mjs?v=20261225-koharu-a';
import {createBook, STAMPS, drawStamp} from './goshuin.mjs?v=20261225-koharu-a';
import {createSound} from './sound.mjs?v=20261225-koharu-a';
import {shareGameResult, drawShareCard, cardFile} from './share-result.mjs?v=20261225-koharu-a';

const $ = s => document.querySelector(s);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const mainEl = $('main'), hud = $('header'), heightEl = $('#height'), pbEl = $('#pb'), saveEl = $('#save'), titleEl = $('#title'), coachEl = $('#coach');
const zoneEl = $('#zone'), zoneNameEl = $('#zone-name'), zoneNoteEl = $('#zone-note'), soundButton = $('#sound-button');
const gameoverEl = $('#gameover'), causeEl = $('#gameover-cause'), runResultEl = $('#run-result'), statusEl = $('#record-status'), gapEl = $('#record-gap');
const endingTitleEl = $('#ending-title'), endingCopyEl = $('#ending-copy'), stampNewsEl = $('#stamp-news'), retryButton = $('#retry-button');
const shareButton = $('#share-button'), shareLabel = $('#share-label'), shareStatusEl = $('#share-status'), shareFallback = $('#share-fallback');
const bookButton = $('#book-button'), bookCountEl = $('#book-count'), bookEl = $('#book'), bookGrid = $('#book-grid'), bookClose = $('#book-close');
const cardButton = $('#card-button'), cardThumb = $('#card-thumb'), cardEl = $('#card'), cardImage = $('#card-image'), cardSave = $('#card-save'), cardShare = $('#card-share'), cardClose = $('#card-close');
// Present only on the private family page; every use below is optional.
const resultSelfBestEl = $('#result-self-best'), resultFamilyLabelEl = $('#result-family-label'), resultFamilyBestEl = $('#result-family-best'), familyChallengeEl = $('#family-challenge');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0;
let pb = Number(globalThis.__BUNKER_AMETSUTA_INITIAL_PB);
pb = Number.isFinite(pb) ? Math.max(0, pb) : 0;
const bunkerPlayer = globalThis.__BUNKER_AMETSUTA_PLAYER || {};
const familySeed = globalThis.__BUNKER_AMETSUTA_FAMILY_BEST || {loaded: false, best: null};
let familyBestLoaded = familySeed.loaded === true;
let familyBestStartRaw = familyBestLoaded && Number.isFinite(Number(familySeed.best?.bestRaw)) ? Math.max(0, Number(familySeed.best.bestRaw)) : 0;
let familyBestStartProfile = typeof familySeed.best?.profile === 'string' ? familySeed.best.profile : '';
let familyBestStartPrincipal = typeof familySeed.best?.principal === 'string' ? familySeed.best.principal : '';
const refreshFamilyBest = typeof globalThis.__BUNKER_AMETSUTA_REFRESH_FAMILY_BEST === 'function' ? globalThis.__BUNKER_AMETSUTA_REFRESH_FAMILY_BEST : null;
const playerProfile = typeof bunkerPlayer.profile === 'string' ? bunkerPlayer.profile : '';
const playerPrincipal = typeof bunkerPlayer.principal === 'string' && bunkerPlayer.principal ? bunkerPlayer.principal : '自分';
try {
  const saved = Number(localStorage.getItem('ametsuta-v3-pb'));
  if (Number.isFinite(saved)) pb = Math.max(pb, saved, 0);
} catch { saveEl.hidden = false; }

const game = new Game(seed, pb), reduced = matchMedia('(prefers-reduced-motion: reduce)');
const book = createBook(playerProfile), sound = createSound(), world = createWorld(), fx = createFx();
book.award({height: pb, chain: 0}); // heights reached before the book existed still count
let w = 0, h = 0, scale = 1, dpr = 1, pointer = null, keyboard = false;
let lastFrame = performance.now(), stalls = [], lastSaved = pb;
const koharu = createKoharu(), teru = createTerumaru(), hero = createKoharu(), heroMate = createTerumaru();
const RESULT_REVEAL_MS = 780, INTRO_MS = 620;
const ui = {state: 'title', introAt: 0, panelTop: 0, shownAt: 0, record: false, idleFrom: 0, bestRopeY: 0};
const run = {index: game.runIndex, pbStart: game.pb, familyLoaded: familyBestLoaded, familyRaw: familyBestStartRaw, chain: 0, maxChain: 0, zone: 0, passedBest: false, fresh: [], missCue: null};
const preview = {valid: false, run: -1, index: -1, release: null, width: 0};
const contact = {active: false, at: null, reward: false, x: 0, y: 0, index: -1, delta: 0, quality: 'normal', leafX: 0, leafY: 0, width: 0, r: 0};
const support = {x: game.pivot.x, y: game.pivot.y, width: game.width, id: 0, kind: 'leaf'};
const trail = {vines: [], leaves: []};
const active = {}, following = {}, supportView = {}, scratch = {}, tip = {x: 0, y: 0}, bounce = {x: 0, v: 0};
const fidelity = {dpr: 2, slow: 0, seen: 0}; // older phones trade pixels for smoothness
const sx = x => w / 2 + x * scale, sy = y => h * .64 - (y - game.camera) * scale;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

/** Every climb ends with her safe: caught by てるまる, a cloud, or a festival crowd. */
function endingFor(meters) {
  if (meters < 5) return {title: 'まだ、雨のにおい。', copy: 'てるまるが葉っぱの傘をひらいて、ふわり着地。袖をしぼって、もう一度空を見上げます。'};
  if (meters < 15) return {title: '鳥居の上で、ひとやすみ。', copy: '濡れたリボンを結びなおして、こはるはにっこり。「さっきより、雨がやさしいね」'};
  if (meters < 30) return {title: '雲に、すきまができた。', copy: '鈴の音に合わせて、里の子どもたちが手を振っています。雨つぶが少し、きらきらしました。'};
  if (meters < 50) return {title: '東の空が、あかるい。', copy: '長かった雨がひとやすみ。軒先のてるてる坊主が、いっせいに揺れて喜びました。'};
  if (meters < 75) return {title: '雨あがりの、いいにおい。', copy: '雲のじゅうたんに受けとめられて、こはるは朝日をひとりじめ。里にも光が届いています。'};
  if (meters < 100) return {title: '空いっぱい、天晴れ。', copy: '虹をすべって「ただいま！」。今夜の里は、雨あがりのお祭りです。'};
  return {title: '天つ宮に、灯がともる。', copy: '雨も晴れも、どちらも空の贈りもの。こはるの鈴は、どんな雨のあとにも聞こえてきます。'};
}

function resize() {
  const rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return;
  w = rect.width; h = rect.height; dpr = Math.min(devicePixelRatio || 1, fidelity.dpr);
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (canvas.width !== bw) canvas.width = bw; if (canvas.height !== bh) canvas.height = bh;
  scale = Math.max(.1, Math.min(w / 120, (h - 190) / 155));
  resizeWorld(world, w, h, scale, Math.min(devicePixelRatio || 1, 2)); measurePanel();
}
// offsetTop ignores the entrance animation, so she lands on the panel's final edge.
function measurePanel() { if (!gameoverEl.hidden) ui.panelTop = gameoverEl.offsetTop; }
new ResizeObserver(resize).observe(canvas); new ResizeObserver(measurePanel).observe(gameoverEl); resize();

function project(out, target, width, r = 0) {
  out.x = sx(target.x); out.y = sy(target.y); out.half = width * scale / 2;
  out.depth = clamp(.34 * width * scale, 9, 21); out.r = r * scale; out.t = r ? clamp(1.9 * out.r, 10, 17) : 0;
}
function classifyLanding(offset, width, centred) {
  if (centred) return 'perfect';
  const e = clamp(Math.abs(offset) / Math.max(width / 2, 1e-9), 0, 1);
  return e >= .78 ? 'edge' : e <= .42 ? 'clean' : 'normal';
}
function diagonalGrowTurn() {
  if (game.index < 3) return {active: false, angle: 0};
  const block = Math.floor(game.index / 10), mixed = (game.seed ^ Math.imul(block + 1, 0x9E3779B9)) >>> 0, on = game.index === block * 10 + 4 + (mixed % 6);
  return {active: on, angle: on ? (Math.sign(game.target.x - game.pivot.x) || 1) * .14 : 0};
}

// ---------------------------------------------------------------- result panel
function renderFamilyRace() {
  if (!familyChallengeEl) return;
  const selfRaw = Math.max(0, Number(game.pb) || 0), selfMeters = selfRaw / 10;
  resultSelfBestEl.textContent = selfMeters.toFixed(1) + ' m';
  familyChallengeEl.classList.remove('neutral', 'family-best');
  const say = (text, cls) => { familyChallengeEl.textContent = text; if (cls) familyChallengeEl.classList.add(cls); };
  if (!familyBestLoaded) { resultFamilyLabelEl.textContent = '家族BEST'; resultFamilyBestEl.textContent = '—'; say('家族の記録は、あとで確認できます', 'neutral'); return; }
  const familyBaselineRaw = run.familyLoaded ? run.familyRaw : familyBestStartRaw;
  const selfAhead = selfRaw > familyBaselineRaw + 1e-9, familyRaw = Math.max(familyBestStartRaw, selfRaw);
  if (familyRaw <= 0) { resultFamilyLabelEl.textContent = '家族BEST'; resultFamilyBestEl.textContent = '未記録'; say('最初の家族記録をつくろう', 'neutral'); return; }
  const leaderPrincipal = selfAhead ? playerPrincipal : (familyBestStartPrincipal || '家族'), leaderProfile = selfAhead ? playerProfile : familyBestStartProfile;
  resultFamilyLabelEl.textContent = '家族BEST · ' + leaderPrincipal; resultFamilyBestEl.textContent = (familyRaw / 10).toFixed(1) + ' m';
  if (selfAhead) say('家族記録更新！ 今のトップはあなた', 'family-best');
  else if (selfRaw > 0 && Math.abs(selfRaw - familyBestStartRaw) < 1e-9) say(leaderProfile === playerProfile ? '家族トップ。次はこの記録を伸ばそう' : leaderPrincipal + 'と並んで家族トップ！', 'family-best');
  else say('あと ' + Math.max(0, (familyBestStartRaw - selfRaw) / 10).toFixed(1) + ' mで家族トップ');
}
function applyFamilyBestState(state) {
  if (state?.loaded !== true) return false;
  familyBestLoaded = true; familyBestStartRaw = Number.isFinite(Number(state.best?.bestRaw)) ? Math.max(0, Number(state.best.bestRaw)) : 0;
  familyBestStartProfile = typeof state.best?.profile === 'string' ? state.best.profile : ''; familyBestStartPrincipal = typeof state.best?.principal === 'string' ? state.best.principal : '';
  return true;
}
async function refreshFamilyRace({index: runIndex}) {
  if (!refreshFamilyBest || !familyChallengeEl) return;
  try { const state = await refreshFamilyBest(); if (game.runIndex !== runIndex || gameoverEl.hidden || !applyFamilyBestState(state)) return; renderFamilyRace(); } catch {}
}
const card = {canvas: document.createElement('canvas'), run: -1, file: null, pending: null};
function prepareCard() {
  if (card.run === game.runIndex) return card.pending;
  card.run = game.runIndex; card.file = null; const mine = game.runIndex;
  drawShareCard(card.canvas, {height: game.height, record: ui.record});
  cardThumb.getContext('2d').drawImage(card.canvas, 0, 0, cardThumb.width, cardThumb.height);
  return card.pending = cardFile(card.canvas).then(file => { if (card.run === mine) card.file = file; return file; });
}
function showResult(at) {
  const meters = game.height / 10, pbMeters = game.pb / 10, record = game.height > run.pbStart + 1e-9, tied = !record && game.pb > 0 && Math.abs(game.height - game.pb) < 1e-9, ending = endingFor(meters);
  ui.record = record; ui.tied = tied; ui.shownAt = at;
  causeEl.textContent = game.pending?.reason === '短い' ? '少し短かった' : '少し長かった';
  runResultEl.textContent = meters.toFixed(1);
  statusEl.hidden = !record && !tied; statusEl.textContent = record ? '自己ベスト更新！' : '自己ベストとならんだ！';
  gapEl.hidden = record || tied || pbMeters <= 0; gapEl.textContent = 'あと ' + Math.max(0, pbMeters - meters).toFixed(1) + ' m で自己ベスト';
  endingTitleEl.textContent = ending.title; endingCopyEl.textContent = ending.copy;
  stampNewsEl.hidden = !run.fresh.length; stampNewsEl.textContent = run.fresh.length ? '朱印をいただきました：' + run.fresh.slice(0, 2).map(s => s.name).join('・') + (run.fresh.length > 2 ? ' ほか' + (run.fresh.length - 2) + 'つ' : '') : '';
  bookCountEl.textContent = book.count + '/' + STAMPS.length; bookButton.classList.toggle('fresh', run.fresh.length > 0);
  gameoverEl.classList.toggle('record', record); cardButton.hidden = !record;
  shareLabel.textContent = record ? '友達に知らせる' : '友達に見せる'; shareStatusEl.hidden = shareFallback.hidden = true;
  renderFamilyRace(); gameoverEl.hidden = false; gameoverEl.scrollTop = 0; measurePanel(); void refreshFamilyRace(run);
  setMood(hero, record ? 'record' : 'pout'); heroMate.mood = record ? 'happy' : 'idle';
  if (record) { sound.cue('record'); if (!reduced.matches) for (let i = 0; i < 3; i++) confetti(fx, {x: (i - 1) * 30, y: game.camera + 45 + i * 6, at: at + i * 170, scale}); }
  if (run.fresh.length) setTimeout(() => sound.cue('stamp'), 420);
  const mine = game.runIndex; setTimeout(() => { if (game.runIndex === mine && !gameoverEl.hidden) prepareCard(); }, record ? 120 : 700);
  if (keyboard) retryButton.focus({preventScroll: true});
}
function announceZone(i, start = false) {
  zoneNameEl.textContent = ZONES[i].name; zoneNoteEl.textContent = start ? 'ここから、空へ' : (ZONES[i].at / 10) + ' m';
  zoneEl.classList.remove('show'); void zoneEl.offsetWidth; zoneEl.classList.add('show');
}

// ---------------------------------------------------------------- one frame
let rendered = {};
function bubble(x, y, text, k, tail) {
  ctx.save(); ctx.font = `800 ${Math.round(17 * k)}px ${serif}`; const tw = ctx.measureText(text).width, bw = tw + 26 * k, bh = 36 * k; ctx.translate(clamp(x, bw / 2 + 10, w - bw / 2 - 10), y); ctx.rotate(tail * -.035);
  const p = new Path2D(); p.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); const q = new Path2D(); q.moveTo(tail * bw * .1, bh * .34); q.lineTo(tail * bw * .02, bh * .92); q.lineTo(tail * bw * .28, bh * .4); q.closePath();
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#2B2650'; ctx.lineWidth = 4.4; ctx.stroke(p); ctx.stroke(q); ctx.fillStyle = '#FFFDF6'; ctx.fill(p); ctx.fill(q); ctx.fillStyle = '#C9352A'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 1); ctx.restore();
}
function drawResultHero(at, dt) {
  const t = at - ui.shownAt, avail = ui.panelTop - 62, H = clamp(Math.min(avail / .66, w * .74), 90, 380), u = reduced.matches ? 1 : 1 - (1 - clamp(t / 460, 0, 1)) ** 3, rise = (1 - u) * H * .6, hop = ui.record && !reduced.matches ? Math.abs(Math.sin(t * .0052)) * H * .035 : 0;
  if (avail < 70) return;
  if (!ui.record && t > 2600) { setMood(hero, 'title'); heroMate.mood = 'happy'; }
  const x = w * .46, y = ui.panelTop + H * .36 + rise - hop;
  stepKoharu(hero, dt, {x, y, H, turn: ui.record ? 0 : -.2, reduced: reduced.matches, still: true});
  heroMate.x = heroMate.y = null; stepTerumaru(heroMate, dt, x + H * .5, y - H * .74, true);
  const g = ctx.createRadialGradient(x, y - H * .55, 0, x, y - H * .55, H * .95); g.addColorStop(0, ui.record ? 'rgba(255,240,190,.85)' : 'rgba(255,250,232,.5)'); g.addColorStop(1, 'rgba(255,244,214,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (ui.record && !reduced.matches) { ctx.save(); ctx.translate(x, y - H * .55); ctx.rotate(t * .00012); ctx.globalAlpha = .3; for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = '#FFF3C2'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-H * .16, -H * 1.3); ctx.lineTo(H * .16, -H * 1.3); ctx.fill(); } ctx.restore(); }
  drawTerumaru(ctx, heroMate, {H: H * .36, look: -.5}); drawKoharu(ctx, hero, {x, y, H});
  if (t > 300) bubble(x - H * .42, Math.max(84, y - H * .93), ui.record ? 'やったぁ！' : t > 2600 ? 'つぎは、もっと！' : ui.tied ? 'おしいっ！' : 'もう一回！', clamp(H / 230, .82, 1.15), 1);
}

function draw(at, dt) {
  if (run.index !== game.runIndex) {
    Object.assign(run, {index: game.runIndex, pbStart: game.pb, familyLoaded: familyBestLoaded, familyRaw: familyBestStartRaw, chain: 0, maxChain: 0, zone: 0, passedBest: false, fresh: [], missCue: null});
    preview.valid = false; contact.active = false; trail.vines.length = trail.leaves.length = 0; fx.list.length = fx.rings.length = fx.pops.length = 0;
    Object.assign(support, {x: game.pivot.x, y: game.pivot.y, width: game.width, id: 0, kind: 'leaf'}); koharu.px = null; teru.x = null; ui.idleFrom = at; bounce.x = bounce.v = 0;
  }
  if (game.phase === 'GROW') { contact.active = false; ui.idleFrom = at; }
  game.advance(at); sound.frame(game.phase === 'GROW', game.length, world.info);
  const intro = ui.state === 'title' ? 1 : ui.state === 'intro' ? 1 - smooth((at - ui.introAt) / INTRO_MS) : 0;
  if (ui.state === 'intro' && at - ui.introAt >= INTRO_MS) { ui.state = 'play'; ui.idleFrom = at; }
  const phase = game.phase, index = game.index, runIndex = game.runIndex, oldPB = game.pb, g = game.geom;
  const toppling = phase === 'TOPPLE', elapsed = toppling ? at - game.releaseAt : 0;
  const terminal = toppling && elapsed >= CONTACT_MS && game.pending.success;
  const miss = toppling && !game.pending.success && (game.length < g.h || elapsed >= CONTACT_MS);
  const fallAge = miss && game.missVisibleAt !== null ? Math.max(0, at - game.missVisibleAt) : 0;
  const resultReady = miss && game.missVisibleAt !== null && fallAge >= (reduced.matches ? 420 : RESULT_REVEAL_MS);
  const dewUseful = game.width < game.target.base * PLATFORM_WIDTH_SCALE * .995;
  const quality = terminal ? classifyLanding(game.pending.offset, game.width, game.pending.droplet) : null;
  const landing = terminal ? {fromX: game.pivot.x, fromY: game.pivot.y, leafX: game.target.x, leafY: game.target.y, width: game.width, x: game.pending.x, y: game.pending.y, r: g.r} : null;
  if (toppling) { const next = game.leaves[index + 1]; Object.assign(preview, {valid: true, run: runIndex, index, release: game.releaseAt, width: next.base * (game.width / game.target.base)}); project(following, next, preview.width); }
  project(active, game.target, game.width, g.r); project(supportView, support, support.width);
  // Vine pose
  tip.x = game.pivot.x; tip.y = game.pivot.y; let angle = 0; const slant = diagonalGrowTurn(), lean0 = slant.active ? slant.angle * smooth(clamp(game.length / 16, 0, 1)) : 0;
  if (phase === 'GROW') angle = lean0;
  if (toppling) {
    const dir = Math.sign(game.target.x - game.pivot.x), target = dir * (game.length >= g.h ? Math.acos(g.h / game.length) : .7);
    angle = lean0 + (target - lean0) * clamp(elapsed / CONTACT_MS, 0, 1) ** 2.2;
    if (elapsed > CONTACT_MS && !game.pending.success) angle += dir * clamp((elapsed - CONTACT_MS) / 500, 0, 1) * .9;
  }
  if (phase !== 'WAIT') { tip.x += Math.sin(angle) * game.length; tip.y += Math.cos(angle) * game.length; }
  for (let i = 0; i < 2; i++) { const s = Math.min(dt, 40) / 2000; bounce.v += (-bounce.x * 520 - bounce.v * 20) * s; bounce.x += bounce.v * s; }
  const dip = reduced.matches ? 0 : bounce.x * scale, k = scale / 3.25;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
  const scenery = drawWorld(ctx, world, {at, camera: game.camera, seed: game.seed, reduced: reduced.matches, bright: Math.min(1, run.chain / 5)});
  if (run.pbStart > 0 && intro < 1) { const y = sy(run.pbStart); if (y > -60 && y < h + 40) { ctx.save(); ctx.globalAlpha = 1 - intro; drawBestRope(ctx, w, y, (run.pbStart / 10).toFixed(1) + ' m', clamp(k, .8, 1.15), run.passedBest); ctx.restore(); } }
  // What she has already climbed stays below her, quieter.
  for (const p of trail.leaves) { const fade = 1 - smooth((game.pivot.y - p.y) / 260); project(scratch, p, p.width); if (fade > 0 && scratch.y < h + 40) drawPlatform(ctx, scratch, {kind: p.kind, id: p.id, alpha: .78 * fade, past: 1}); }
  for (const v of trail.vines) { const fade = 1 - smooth((game.pivot.y - v.fromY) / 270); if (fade > 0) drawVine(ctx, sx(v.fromX), sy(v.fromY), sx(v.x), sy(v.y), {seed: v.id, scale, alpha: .9 * fade, simple: true}); }

  // Title and game share one stage: the hero shrinks into her place on the first leaf.
  const dir = Math.sign(game.target.x - game.pivot.x) || 1, H0 = 30 * scale, heroH = Math.min(h * .42, w * .86, 400), heroX = w * .47, heroY = h * .72;
  const H = lerp(H0, heroH, intro), px = lerp(sx(tip.x), heroX, intro), py = lerp(sy(tip.y), heroY, intro) + (phase === 'WAIT' || phase === 'GROW' ? dip : 0);
  if (intro) { supportView.x = lerp(supportView.x, heroX, intro); supportView.y = lerp(supportView.y, heroY, intro); supportView.half = lerp(supportView.half, heroH * .43, intro); supportView.depth = lerp(supportView.depth, heroH * .17, intro); }
  supportView.y += dip;
  // てるまる keeps to the side away from the next foothold, behind the platforms.
  const falling = miss && game.missVisibleAt !== null, teruH = H * .4, tx = intro === 1 ? px + H * .5 : clamp(px - dir * H * .62, teruH * .6, w - teruH * .6), cramped = !intro && Math.abs(tx - px) < H * .52, ty = intro === 1 ? py - H * .78 : py - H * (cramped ? 1.3 : .82) + (falling ? Math.min(h, .0007 * fallAge * fallAge) : 0);
  teru.mood = falling || contact.active && contact.quality === 'edge' ? 'panic' : run.chain > 1 || intro || contact.active && contact.quality === 'perfect' ? 'happy' : koharu.mood === 'sleep' ? 'sleep' : 'idle';
  stepTerumaru(teru, dt, tx, ty, reduced.matches); if (!resultReady) drawTerumaru(ctx, teru, {H: teruH, look: intro ? -.6 : dir * .7});

  drawPlatform(ctx, supportView, {kind: support.kind, id: support.id});
  if (phase !== 'WAIT') drawVine(ctx, supportViewX(), sy(game.pivot.y) + (phase === 'GROW' ? dip : 0), sx(tip.x), sy(tip.y), {seed: index + 1, scale, live: true, t: reduced.matches ? 0 : at});
  if (toppling) drawPlatform(ctx, following, {kind: kindOf(index + 2, game.leaves[index + 1].y), id: index + 2, alpha: .92});
  if (intro < 1) { drawPlatform(ctx, active, {kind: kindOf(index + 1, game.target.y), id: index + 1, alpha: 1 - intro}); if (dewUseful) drawDew(ctx, active, reduced.matches ? 0 : at, 1 - intro); }
  if (contact.active && contact.reward && at - contact.at < 520) { const u = (at - contact.at) / 520; ctx.strokeStyle = `rgba(255,236,150,${1 - u})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(active.x - active.half, active.y); ctx.lineTo(active.x + active.half, active.y); ctx.stroke(); }
  drawFx(ctx, fx, at, sx, sy, k, 'back');

  // こはる
  const since = contact.active ? at - contact.at : 1e9;
  let mood = 'idle';
  if (ui.state === 'title') mood = 'title'; else if (ui.state === 'intro') mood = 'cheer';
  else if (falling) mood = 'fall'; else if (toppling) mood = 'swing'; else if (phase === 'GROW') mood = 'focus';
  else if (since < 900) mood = contact.quality === 'perfect' ? (run.chain > 1 ? 'cheer' : 'clean') : contact.quality === 'edge' ? 'edge' : contact.quality === 'clean' ? 'clean' : 'land';
  else if (at - ui.idleFrom > 9000) mood = 'sleep';
  setMood(koharu, mood);
  let cx = px, cy = py, bodyLean = phase === 'WAIT' ? 0 : angle * .34;
  if (falling) { cx += Math.sin(fallAge / 150) * Math.min(12, fallAge * .02) - dir * fallAge * .012; cy += reduced.matches ? 0 : .00105 * fallAge * fallAge - .17 * fallAge; bodyLean = reduced.matches ? 0 : Math.sin(fallAge / 120) * .22 + dir * fallAge * .0005; }
  else if (toppling && !reduced.matches) cy -= Math.sin(Math.PI * clamp(elapsed / CONTACT_MS, 0, 1)) * H * .1;
  stepKoharu(koharu, dt, {x: cx, y: cy, H, turn: intro ? -.12 : dir * .55, reduced: reduced.matches, still: intro > 0});
  if (phase === 'GROW' || toppling && !falling) drawTipLeaf(ctx, sx(tip.x), sy(tip.y) + (phase === 'GROW' ? dip : 0), k, angle);
  if (cy < h + H * 1.2 && !resultReady) drawKoharu(ctx, koharu, {x: cx, y: cy, H, lean: bodyLean});
  drawFx(ctx, fx, at, sx, sy, k, 'front');
  if (intro > 0) { ctx.save(); ctx.globalAlpha = smooth(intro * 1.6 - .5); drawLogo(ctx, w / 2 - w * .015, Math.max(118, h * .17) - (1 - intro) * 40, Math.min(w * .76, h * .5, 380), reduced.matches ? 0 : at); ctx.restore(); }

  // Result
  if (falling && run.missCue !== game.releaseAt) { run.missCue = game.releaseAt; run.chain = 0; sound.cue('miss'); }
  if (resultReady && gameoverEl.hidden) showResult(at);
  if (resultReady) { const u = clamp((at - ui.shownAt) / 300, 0, 1); ctx.fillStyle = `rgba(30,26,70,${.34 * u})`; ctx.fillRect(0, 0, w, h); drawResultHero(at, dt); drawFx(ctx, fx, at, sx, sy, k * 1.3, 'front'); }
  mainEl.dataset.state = resultReady ? 'result' : ui.state === 'title' ? 'title' : 'play';
  coachEl.hidden = !(ui.state === 'play' && run.pbStart <= 0 && index === 0 && !toppling);
  const hText = (game.height / 10).toFixed(1); if (heightEl.textContent !== hText) heightEl.textContent = hText;
  const pText = 'ベスト ' + (game.pb / 10).toFixed(1) + ' m'; if (pbEl.textContent !== pText) pbEl.textContent = pText;
  pbEl.classList.toggle('pb-emphasis', run.passedBest);

  rendered = {at, state: ui.state, phase, index, runIndex, tip: {...tip}, visibleMiss: miss, resultVisible: resultReady, camera: game.camera, viewport: {width: w, height: h, scale}, landingQuality: quality ?? (contact.active ? contact.quality : null), chain: run.chain, mood: koharu.mood,
    catchSurface: {left: active.x - active.half, right: active.x + active.half, y: active.y}, dewVisible: dewUseful, scenery: {zone: scenery.zone, rain: scenery.rain, bright: scenery.bright}, stamps: book.count, reducedMotion: reduced.matches};
  game.painted(at);
  if (game.runIndex === runIndex && game.index !== index) landed(at, index, landing, quality, oldPB);
  if (game.pb !== lastSaved) syncBest();
  if (game.pb !== lastSaved) {
    lastSaved = game.pb;
    try { localStorage.setItem('ametsuta-v3-pb', String(game.pb)); } catch { saveEl.hidden = false; }
    try { globalThis.__BUNKER_AMETSUTA_RECORD?.(game.pb); } catch {}
  }
}
const supportViewX = () => sx(game.pivot.x);
function landed(at, index, landing, quality, oldPB) {
  const matched = preview.valid && preview.run === game.runIndex && preview.index === index, delta = matched ? game.width - preview.width : 0, reward = game.impactDroplet && delta > .001;
  run.chain = quality === 'perfect' ? run.chain + 1 : 0; run.maxChain = Math.max(run.maxChain, run.chain);
  Object.assign(contact, {active: true, at, reward, x: game.pivot.x, y: game.pivot.y, index: game.index, delta, quality, leafX: landing.leafX, leafY: landing.leafY, width: landing.width, r: landing.r});
  trail.leaves.push({...support}); trail.vines.push({fromX: landing.fromX, fromY: landing.fromY, x: landing.x, y: landing.y, id: index + 1});
  if (trail.leaves.length > 9) { trail.leaves.shift(); trail.vines.shift(); }
  Object.assign(support, {x: landing.leafX, y: landing.leafY, width: landing.width, id: index + 1, kind: kindOf(index + 1, landing.leafY)}); ui.idleFrom = at;
  const zone = zoneIndex(game.height);
  if (!reduced.matches) { bounce.v = quality === 'edge' ? 34 : 26; kick(koharu, quality === 'edge' ? 4.6 : 3.6, quality === 'edge' ? 5 : 1.6); burst(fx, {x: landing.x, y: landing.y, quality, chain: run.chain, zone, at, scale}); }
  if (quality === 'perfect') { pop(fx, 'ぴたり', run.chain > 1 ? '×' + run.chain : '', landing.x, landing.y, at, run.chain > 1); sound.cue('perfect', run.chain); if (reward) sound.cue('dew'); }
  else { if (quality === 'edge') pop(fx, 'ひやっ', '', landing.x, landing.y, at, false); sound.cue(quality === 'edge' ? 'edge' : quality === 'clean' ? 'clean' : 'land'); }
  if (zone > run.zone) { run.zone = zone; announceZone(zone); }
  if (!run.passedBest && run.pbStart > 0 && game.height > run.pbStart + 1e-9) { run.passedBest = true; sound.cue('best'); pop(fx, '自己ベスト！', '', landing.x, landing.y, at, true); if (!reduced.matches) confetti(fx, {x: landing.x, y: landing.y + 18, at, scale}); }
  run.fresh.push(...book.award({height: game.height, chain: run.maxChain})); preview.valid = false;
  if (contact.active && game.phase === 'GROW') contact.active = false;
}

// ---------------------------------------------------------------- input
/** The best is shared by every version and tab: a page left open, or brought back by Back, must not save over a higher one. */
function syncBest() {
  try {
    const saved = Number(localStorage.getItem('ametsuta-v3-pb'));
    if (Number.isFinite(saved) && saved > game.pb) { game.pb = lastSaved = saved; run.pbStart = Math.max(run.pbStart, saved); run.passedBest = false; }
  } catch {}
}
window.addEventListener('pageshow', e => { if (e.persisted) syncBest(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncBest(); });
function stamp(e) { return e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp; }
function resultVisible() { return game.missVisibleAt !== null && !gameoverEl.hidden; }
const dialogOpen = () => !bookEl.hidden || !cardEl.hidden;
function blockResultBackgroundInput(e) {
  if (!resultVisible() || [gameoverEl, bookEl, cardEl, soundButton].some(el => el.contains(e.target))) return;
  e.preventDefault(); e.stopImmediatePropagation();
}
for (const type of ['pointerdown', 'pointerup', 'click']) document.addEventListener(type, blockResultBackgroundInput, true);
/** The first tap only opens the stage; from then on every press grows the vine. */
function startGame() {
  if (ui.state !== 'title') return false;
  ui.state = reduced.matches ? 'play' : 'intro'; ui.introAt = performance.now(); ui.idleFrom = ui.introAt; titleEl.classList.add('leaving'); sound.cue('start'); announceZone(0, true); return true;
}
function press(at) { if (ui.state === 'intro') { if (at - ui.introAt < 180) return false; ui.state = 'play'; } game.down(at); return true; }
function releaseInput(at, cancel = false) {
  const releasingGrowth = game.phase === 'GROW' && !cancel; game.up(at, cancel); if (releasingGrowth) sound.cue('release');
}
canvas.addEventListener('pointerdown', e => {
  if (pointer !== null || e.button !== 0) return;
  e.preventDefault(); keyboard = false; if (game.missVisibleAt !== null) return;
  sound.unlock(); if (startGame()) return;
  if (press(stamp(e))) { pointer = e.pointerId; canvas.setPointerCapture(pointer); }
});
function up(e, cancel = false) { if (e.pointerId !== pointer) return; e.preventDefault(); pointer = null; releaseInput(stamp(e), cancel); }
// On a touch screen only the lifted finger counts as a gesture, so sound that pointerdown could not start begins here.
for (const type of ['pointerup', 'touchend']) canvas.addEventListener(type, () => sound.unlock());
canvas.addEventListener('pointerup', e => up(e));
canvas.addEventListener('pointercancel', e => up(e, true));
canvas.addEventListener('lostpointercapture', e => { if (e.pointerId === pointer) { pointer = null; releaseInput(stamp(e), true); } });
retryButton.addEventListener('click', e => {
  e.preventDefault(); e.stopPropagation(); if (!resultVisible()) return;
  pointer = null;
  if (game.retry(stamp(e), 'result-button')) { gameoverEl.hidden = true; shareStatusEl.hidden = shareFallback.hidden = true; sound.unlock(); sound.cue('start'); canvas.focus({preventScroll: true}); }
});
async function share(button) {
  if (!resultVisible() || button.disabled) return;
  button.disabled = true; shareStatusEl.hidden = shareFallback.hidden = true;
  try {
    const file = card.run === game.runIndex && card.file ? card.file : await prepareCard();
    const outcome = await shareGameResult({height: game.height, best: game.pb, record: ui.record, file, platform: navigator});
    if (outcome === 'cancelled') return;
    if (!cardEl.hidden) closeDialog(cardEl, cardButton.hidden ? shareButton : cardButton);
    shareStatusEl.textContent = outcome === 'shared' ? '知らせました。ありがとう！' : outcome === 'copied' ? '文とURLをコピーしました。貼りつけて送れます。' : '共有が使えません。下のリンクからゲームを開けます。';
    shareStatusEl.hidden = false; shareFallback.hidden = outcome !== 'unavailable';
  } finally { button.disabled = false; }
}
shareButton.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); void share(shareButton); });
cardShare.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); void share(cardShare); });
let returnFocus = null;
function openDialog(el, from, focus) { returnFocus = from; el.hidden = false; gameoverEl.inert = true; focus.focus({preventScroll: true}); sound.cue('tap'); }
function closeDialog(el, to = returnFocus) { el.hidden = true; gameoverEl.inert = false; to?.focus({preventScroll: true}); }
bookButton.addEventListener('click', () => {
  if (!resultVisible()) return; bookGrid.replaceChildren();
  STAMPS.forEach((s, i) => {
    const li = document.createElement('li'), c = document.createElement('canvas'), b = document.createElement('b'), small = document.createElement('small'), got = book.has(s.id);
    c.width = c.height = 200; const g = c.getContext('2d'); g.scale(2, 2); drawStamp(g, s, 50, 50, 41, got, (i % 3 - 1) * .07); c.setAttribute('role', 'img'); c.setAttribute('aria-label', got ? s.name + '（受印ずみ）' : 'まだ');
    b.textContent = got ? s.name : '？？？'; small.textContent = s.how; li.className = got ? 'got' : ''; if (run.fresh.includes(s)) li.classList.add('fresh'); li.append(c, b, small); bookGrid.append(li);
  });
  openDialog(bookEl, bookButton, bookClose);
});
bookClose.addEventListener('click', () => closeDialog(bookEl));
cardButton.addEventListener('click', () => { if (!resultVisible()) return; prepareCard(); cardImage.src = card.canvas.toDataURL('image/png'); openDialog(cardEl, cardButton, cardShare); });
cardClose.addEventListener('click', () => closeDialog(cardEl));
cardSave.addEventListener('click', async () => {
  const file = card.file || await prepareCard(), a = document.createElement('a'); a.download = 'ametsuta-record.png';
  const url = file ? URL.createObjectURL(file) : card.canvas.toDataURL('image/png'); a.href = url; a.hidden = true; cardEl.append(a); // inside the dialog: clicks elsewhere are blocked while a result is up
  a.click(); a.remove(); if (file) setTimeout(() => URL.revokeObjectURL(url), 20000);
});
function paintSoundButton() { soundButton.setAttribute('aria-pressed', String(!sound.muted)); soundButton.setAttribute('aria-label', sound.muted ? '音を出す' : '音を消す'); }
soundButton.addEventListener('click', e => { e.preventDefault(); sound.setMuted(!sound.muted); sound.unlock(); paintSoundButton(); sound.cue('tap'); }); paintSoundButton();

const isControl = t => t instanceof Element && t.closest('button,a');
window.addEventListener('keydown', e => {
  keyboard = true;
  if (e.code === 'Escape' && dialogOpen()) { e.preventDefault(); closeDialog(bookEl.hidden ? cardEl : bookEl); return; }
  if (e.code === 'Tab' || (isControl(e.target) && (e.code === 'Space' || e.code === 'Enter'))) return;
  if (resultVisible()) { if (e.code === 'Space') e.preventDefault(); return; }
  if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; sound.unlock(); if (!startGame()) press(stamp(e)); }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Tab' || resultVisible() || isControl(e.target)) return;
  if (e.code === 'Space') { e.preventDefault(); releaseInput(stamp(e)); }
});
window.addEventListener('blur', () => { pointer = null; releaseInput(performance.now(), true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pointer = null; releaseInput(performance.now(), true); sound.suspend(); } else sound.resume(); });
window.addEventListener('pagehide', () => sound.suspend());
canvas.addEventListener('contextmenu', e => e.preventDefault());

function frame(at) {
  const gap = at - lastFrame; if (gap > 50) { stalls.push({at, gap}); if (stalls.length > 200) stalls.shift(); }
  if (gap > 4 && gap < 120 && fidelity.dpr > 1.2) { fidelity.seen++; if (gap > 27) fidelity.slow++; if (fidelity.seen >= 150) { if (fidelity.slow > 90) { fidelity.dpr = fidelity.dpr > 1.5 ? 1.5 : 1.2; resize(); } fidelity.seen = fidelity.slow = 0; } }
  lastFrame = at; if (w) draw(at, Math.max(0, gap)); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.defineProperty(window, 'ametsutaV3', {value: Object.freeze({read: () => ({...game.read(), rendered: structuredClone(rendered), stalls: structuredClone(stalls),
  audio: {supported: sound.supported, unlocked: sound.unlocked, muted: sound.muted, lastCue: sound.lastCue, cueCount: sound.cueCount, contextState: sound.state, musicPlaying: sound.playing, ambienceReady: sound.ambienceReady, growSoundReady: sound.growReady, growPitchHz: sound.growPitchHz, growFilterHz: sound.growFilterHz},
  build: 'V3 R4 koharu'})})});
