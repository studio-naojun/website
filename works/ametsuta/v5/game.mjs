/** V5 game: pinned V4 core; visual/persistence adapter only. No v4 writes. */
import {clamp, CONTACT_MS, PLATFORM_WIDTH_SCALE} from './engine/core.mjs?v=20261226-shino-d';
import {Game4, birdAt} from './engine/core4.mjs?v=20261226-teruko-a';
import {createWorld, resizeWorld, drawWorld, zoneIndex, ZONES} from './engine/world.mjs?v=20261226-shino-d';
import {kindOf, drawPlatform, drawDew, drawVine, drawTipLeaf, createFx, burst, drawFx} from './engine/stage.mjs?v=20261226-shino-d';
import {createSound} from './sound-v5.mjs';
import {createTeruko, stepTeruko, poseTeruko, setMood, kick, drawBird} from './engine/teruko.mjs?v=20261226-teruko-a';
import {loadArts,drawCharacter,gameplayArtHeight} from './character.mjs';
import {ITEMS,CATALOG,conditionText,effectiveEquipped} from './catalog.mjs';
import {applyLanding,finishRun,renewRun} from './state.mjs';
import {createRepository} from './repository.mjs';
import {claimRun} from './run-session.mjs';
import {encodeBackup} from './transfer.mjs';
const repo=await createRepository();let save=await repo.read(),arts;
try{arts=await loadArts({equipped:save.equipped,all:false})}catch(e){document.querySelector('#title h1').textContent='画像を読み込めませんでした';throw Error('art_unavailable')}
let selection=Object.freeze({...save.equipped}),pendingSaves=Promise.resolve();
function drawTeruko(ctx,k,{x,y,H,lean=0,shadow=0}){drawCharacter(ctx,arts,selection,{x,y,H,t:k.t,reduced:k.reduced||false,mood:k.mood,lean,shadow,mode:k.mood==='title'?'title':k.mood==='quiet'?'result':'play'})}
import {endingFor} from './engine/share-result.mjs?v=20261226-teruko-a';

const $ = s => document.querySelector(s);
const canvas = $('main > canvas'), ctx = canvas.getContext('2d'), mainEl = $('main');
const heightEl = $('#height'), pbEl = $('#pb'), titleEl = $('#title'), titleBestEl = $('#title-best'), coachEl = $('#coach'), zoneEl = $('#zone');
const soundButton = $('#sound-button');
const gameoverEl = $('#gameover'), runResultEl = $('#run-result'), statusEl = $('#record-status'), gapEl = $('#record-gap'), meterEl = $('#meter-fill'), goalEl = $('#next-goal');
const endingTitleEl = $('#ending-title'), endingCopyEl = $('#ending-copy'), retryButton = $('#retry-button');

const seed = Number(new URLSearchParams(location.search).get('seed') ?? crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0;
const pb=save.bestHeight;
const game = new Game4(seed,pb),sound=createSound(save.settings.muted),world=createWorld(),fx=createFx(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
let freshIds=new Set(),runSession=null,runNotice='';
const pulse=document.getElementById('reward-pulse'),runRewards=document.getElementById('run-rewards'),saveWarning=document.getElementById('save-warning'),memoryExport=document.getElementById('memory-export');
function paintSave(){const st=repo.status;saveWarning.textContent=[st.warning,runNotice].filter(Boolean).join(' ');saveWarning.hidden=!saveWarning.textContent;memoryExport.hidden=st.durable;}
function refreshBest(){game.pb=Math.max(game.pb,save.bestHeight);paintHood();paintSave();}
function submitProgress(fn,onSaved=()=>{}){
 pendingSaves=pendingSaves.then(async()=>{const before=new Set(save.unlocked);save=await repo.update(fn);const gained=save.unlocked.filter(x=>!before.has(x)&&ITEMS[x]&&!ITEMS[x].default);for(const x of gained)freshIds.add(x);refreshBest();onSaved(gained);}).catch(e=>{saveWarning.textContent='保存処理エラー：'+e.message;saveWarning.hidden=false;});
 return pendingSaves;
}
function prepareRun(){
 const session={id:crypto.randomUUID(),seq:null,release:()=>{}};runSession=session;runNotice='';
 pendingSaves=pendingSaves.then(async()=>{const claim=await claimRun(repo,session.id);session.seq=claim.seq;session.release=claim.release;save=claim.state;
 if(claim.fallback){runNotice='このブラウザでは中断したランを時間で整理します。長時間離れる場合は記録をバックアップしてください。';
 const timer=setInterval(()=>{if(runSession!==session||!session.seq)return;submitProgress(s=>renewRun(s,{id:session.id,seq:session.seq,now:Date.now()}));},4*60*1000);
 session.release=()=>{clearInterval(timer);claim.release();};}refreshBest();}).catch(e=>{saveWarning.textContent='ランを保存できません：'+e.message;saveWarning.hidden=false;});
}
function runEvent(index=game.index){return {session:runSession,runId:runSession?.id,index,height:game.height,maxChain:game.maxChain,perfects:game.perfects,birds:game.birds,seed:game.seed,equipped:{...selection}};}
function runProgress(fn,s,event){
 const seq=event.session?.seq;if(!seq||!s.receipts.some(r=>r.id===event.runId&&r.seq===seq))throw Error('ランの保存権限が失効しました。決まった記録は残っています。');
 return fn(s,{...event,runSeq:seq,now:Date.now()});
}
memoryExport.addEventListener('click',async()=>{await pendingSaves;const b=new Blob([await encodeBackup(save)],{type:'application/json'});const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='ametsuta-v5-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)});
const teruko = createTeruko(), ghost = createTeruko(); setMood(ghost, 'quiet', 1);
let w = 0, h = 0, scale = 1, dpr = 1, pointer = null, keyboard = false, lastFrame = performance.now(), lastSaved = pb, rendered = {};
const INTRO_MS = 460, REVEAL_MS = 520, RETRY_GUARD_MS = 260, SIZE = 50;
const ui = {state: 'title', introAt: 0, shownAt: 0, panelTop: 0, idleFrom: 0, record: false};
const run = {index: 0, pbStart: game.pb, zone: 0, passedBest: false, missCue: null};
const contact = {at: -1e9, quality: 'normal'}, support = {x: game.pivot.x, y: game.pivot.y, width: game.width, id: 0, kind: 'leaf'}, trail = {leaves: [], vines: []};
const active = {}, next = {}, under = {}, scratch = {}, tip = {x: 0, y: 0}, bounce = {x: 0, v: 0}, word = {text: '', sub: '', at: -1e9, x: 0, y: 0, gold: false};
const friend = {on: false, x: null, y: 0, from: 0, away: -1e9}, spell = {at: -1e9}, sight = {x: null, y: 0};
const fidelity = {dpr: 2, slow: 0, seen: 0};
const sx = x => w / 2 + x * scale, sy = y => h * .66 - (y - game.camera) * scale;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t, metres = u => (u / 10).toFixed(1);
const mincho = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif';

function resize() {
  const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
  w = r.width; h = r.height; dpr = Math.min(devicePixelRatio || 1, fidelity.dpr);
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr); if (canvas.width !== bw) canvas.width = bw; if (canvas.height !== bh) canvas.height = bh;
  scale = Math.max(.1, Math.min(w / 120, (h - 150) / 150)); resizeWorld(world, w, h, scale, Math.min(devicePixelRatio || 1, 2)); measure();
}
function measure() { if (!gameoverEl.hidden) ui.panelTop = gameoverEl.offsetTop; }
new ResizeObserver(resize).observe(canvas); new ResizeObserver(measure).observe(gameoverEl); resize();

function project(out, leaf, width, r = 0) { out.x = sx(leaf.x); out.y = sy(leaf.y); out.half = width * scale / 2; out.depth = clamp(.34 * width * scale, 9, 21); out.r = r * scale; out.t = r ? clamp(1.9 * out.r, 10, 17) : 0; }
function classify(p, width) { if (p.droplet) return 'perfect'; const e = Math.abs(p.offset) / Math.max(width / 2, 1e-9); return e >= .78 ? 'edge' : e <= .42 ? 'clean' : 'normal'; }
function say(text, sub, x, y, at, gold = false) { Object.assign(word, {text, sub, x, y, at, gold}); }

// ---------------------------------------------------------------- small pieces of the stage
/** Perfects light the sun behind her, a ray at a time; the fifth opens a clear spell. */
function drawSun(at, x, y, H) {
  const chain = game.chain; if (!chain) return; const since = at - contact.at, grow = reduced.matches ? 1 : smooth(since / 260), n = (chain - 1) % 5 + 1, big = Math.min(chain, 12);
  const cy = y - H * .62, R = H * (.62 + .022 * (big - 1 + grow)); ctx.save(); ctx.lineCap = 'round';
  const g = ctx.createRadialGradient(x, cy, H * .2, x, cy, R * 1.75); g.addColorStop(0, `rgba(255,226,140,${.5 + .03 * big})`); g.addColorStop(.52, `rgba(255,226,140,${.22 + .02 * big})`); g.addColorStop(1, 'rgba(255,232,170,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, R * 1.75, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * .56, lit = i < n, u = i === n - 1 ? grow : 1, r0 = R * 1.06, r1 = r0 + H * (lit ? .15 * u : .02);
    ctx.strokeStyle = lit ? '#FFF3B8' : 'rgba(255,253,240,.55)'; ctx.lineWidth = Math.max(2, H * .05); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.restore();
}
function drawRainbow(at) {
  const u = (at - spell.at) / 2200; if (u < 0 || u >= 1) return; const a = Math.min(1, u * 5, (1 - u) * 2.4) * .5, R = Math.min(w * .62, h * .5), y = h * .52; ctx.save(); ctx.lineWidth = R * .035;
  ['#F2978A', '#F8CB79', '#F4EC9E', '#A9D49A', '#8FC6E2'].forEach((c, i) => { ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(w / 2, y, R * (1 - i * .037), Math.PI, Math.PI * (1 + (reduced.matches ? 1 : smooth(u * 4)))); ctx.stroke(); }); ctx.restore();
}
function drawBest(y, fade) { // where the best climb ended: one quiet line
  ctx.save(); ctx.globalAlpha = fade * (run.passedBest ? .35 : .85); ctx.strokeStyle = '#FFFDF6'; ctx.lineWidth = 1.6; ctx.setLineDash([2, 7]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(w - 12, y); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = `600 12px ${mincho}`; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(36,31,74,.55)'; ctx.lineJoin = 'round'; const t = 'ベスト ' + metres(run.pbStart); ctx.strokeText(t, 14, y - 7); ctx.fillStyle = '#FFFDF6'; ctx.fillText(t, 14, y - 7); ctx.restore();
}
/** The centre of the next leaf, always marked; exactly as wide as a perfect landing. */
function drawCentre(l, alpha) { ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round'; ctx.strokeStyle = '#E8A23A'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(l.x - Math.max(1, l.r - 1.5), l.y + .9); ctx.lineTo(l.x + Math.max(1, l.r - 1.5), l.y + .9); ctx.stroke(); ctx.restore(); }
/** A swaying leaf hangs in moving air: two short strokes on the side it is drifting from. */
function drawAir(l, leaf, at) {
  if (reduced.matches || !leaf.sway || leaf.still) return; const v = sight.x === null ? 0 : clamp((l.x - sight.x) * 2.2, -1, 1); sight.x = lerp(sight.x ?? l.x, l.x, .3); if (Math.abs(v) < .06) return;
  const s = -Math.sign(v); ctx.save(); ctx.globalAlpha *= Math.min(.8, Math.abs(v)); ctx.strokeStyle = '#FFFDF6'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; for (const [y, len] of [[7, 9], [13, 6]]) { ctx.beginPath(); ctx.moveTo(l.x + s * (l.half + 6), l.y + y); ctx.quadraticCurveTo(l.x + s * (l.half + 6 + len / 2), l.y + y - 2, l.x + s * (l.half + 6 + len), l.y + y); ctx.stroke(); } ctx.restore();
}
function drawWord(at, k) {
  const u = (at - word.at) / 900; if (!word.text || u < 0 || u >= 1) return; const size = Math.round((word.gold ? 21 : 18) * k), e = reduced.matches ? 1 : smooth(u / .14);
  ctx.save(); ctx.globalAlpha = 1 - smooth((u - .6) / .4); ctx.font = `700 ${size}px ${mincho}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; const text = word.text + (word.sub ? ' ' + word.sub : ''), half = ctx.measureText(text).width / 2 + 10;
  const x = clamp(sx(word.x), half, w - half), y = Math.max(150, sy(word.y) - Math.max(SIZE * 1.55,gameplayArtHeight(w)*1.08) - 10 * e - (reduced.matches ? 0 : 8 * u)); ctx.strokeStyle = 'rgba(52,42,84,.72)'; ctx.lineWidth = 4; ctx.strokeText(text, x, y); ctx.fillStyle = word.gold ? '#FFE9A0' : '#FFFDF6'; ctx.fillText(text, x, y); ctx.restore();
}
function drawFriend(at, px, py, H, dir, falling) { // the bird on its leaf, in the air, or riding on her hood
  const leaf = game.leaves[game.index], s = clamp(H / 50, .9, 1.25) * 1.12;
  if (friend.on) { if (falling) { const t = at - friend.away; if (friend.away < 0) friend.away = at; const u = Math.max(0, t) / 900; if (u < 1) drawBird(ctx, px - dir * 60 * u, py - H * .98 - 130 * u, s, {dir: -dir, flap: 1, t: at}); return; } drawBird(ctx, px - dir * H * .1, py - H * 1.0, s, {dir, t: reduced.matches ? 0 : at}); return; }
  if (!leaf.bird || ui.state === 'title') return; const b = game.phase === 'TOPPLE' ? birdAt(leaf, game.releaseAge) : game.bird; if (b.near <= 0) return;
  const side = Math.sign(active.x - sx(game.pivot.x)) || 1, bx = active.x + side * active.half * .62, e = 1 - smooth(b.near), glide = reduced.matches ? 0 : e;
  ctx.save(); ctx.globalAlpha = clamp(b.near * 2.5, 0, 1); drawBird(ctx, bx + side * glide * w * .34, active.y - 1 - glide * 90, s, {dir: b.leaving ? side : -side, flap: b.there || reduced.matches ? 0 : 1, t: at, glow: b.there ? 1 : 0}); ctx.restore();
}

// ---------------------------------------------------------------- result
const card={run:-1};
function showResult(at){
 const m=game.height/10,best=game.pb/10,record=game.height>run.pbStart+1e-9,ending=endingFor(m);
 ui.record=record;ui.shownAt=at;runResultEl.textContent=m.toFixed(1);gameoverEl.classList.toggle('record',record);
 statusEl.hidden=false;statusEl.textContent=record?'自己ベスト':game.pending?.reason==='短い'?'少し短かった':'少し長かった';
 const gap=Math.max(0,best-m);gapEl.hidden=record||best<=0;gapEl.textContent='あと '+gap.toFixed(1)+' m';
 meterEl.style.width=(best>0?clamp(m/best,0,1)*100:0)+'%';
 endingTitleEl.textContent=record?'新しい空へ、ひと足。':m>0?'今日の空に、ありがとう。':'もう一度、空を目指そう。';endingCopyEl.textContent=m>0?'たどり着いた記録と贈り物は衣装帖・写真帖に残ります。':'長押しして、葉のまんなかに届く長さで離してみよう。';
 ghost.px=null;gameoverEl.hidden=false;gameoverEl.scrollTop=0;measure();
 const evt=runEvent();runRewards.textContent='記録を確かめています…';retryButton.disabled=true;
 for(const el of gameoverEl.querySelectorAll('a'))el.setAttribute('aria-disabled','true');
 submitProgress(s=>runProgress(finishRun,s,evt),()=>{
   const names=[...freshIds].filter(x=>ITEMS[x]).map(x=>ITEMS[x].name);
   runRewards.textContent=names.length?'空からの贈り物 '+names.length+'点：'+names.join('、'):'今日も、空へ。';
   const goal=CATALOG.find(i=>i.ready&&i.at!==null&&i.at>0&&!save.unlocked.includes(i.id));
   goalEl.hidden=!goal;goalEl.textContent=goal?'次の贈り物：'+goal.name+' · '+conditionText(goal):'';
   retryButton.disabled=false;for(const el of gameoverEl.querySelectorAll('a'))el.removeAttribute('aria-disabled');
   if(names.length)sound.cue('stamp');else if(record)sound.cue('record');
   if(keyboard)retryButton.focus({preventScroll:true});measure();
 }).finally(()=>{evt.session?.release();retryButton.disabled=false;for(const el of gameoverEl.querySelectorAll('a'))el.removeAttribute('aria-disabled');if(runRewards.textContent==='記録を確かめています…')runRewards.textContent='今回の保存を確認できませんでした。';});
}
/** After the fall she stands in the last light, eyes closed. Nothing else moves. */
function drawGhost(at, dt) {
  const avail = ui.panelTop - 60; if (avail < 70) return; const u = reduced.matches ? 1 : smooth((at - ui.shownAt) / 700), H = clamp(avail * .62, 64, 210), x = w / 2, y = ui.panelTop - Math.max(16, (avail - H) * .36);
  stepTeruko(ghost, dt * .6, {x, y, H, reduced: reduced.matches}); const g = ctx.createRadialGradient(x, y - H * .5, 0, x, y - H * .5, H * 1.05); g.addColorStop(0, `rgba(255,246,220,${.55 * u})`); g.addColorStop(1, 'rgba(255,246,220,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalAlpha = u; drawTeruko(ctx, ghost, {x, y, H, shadow: .8}); ctx.restore();
}

// ---------------------------------------------------------------- one frame
function begin() {
  freshIds=new Set();pulse.hidden=true;
  Object.assign(run, {index: game.runIndex, pbStart: game.pb, zone: 0, passedBest: false, missCue: null}); contact.at = spell.at = word.at = -1e9; trail.leaves.length = trail.vines.length = fx.list.length = fx.rings.length = 0;
  Object.assign(support, {x: game.pivot.x, y: game.pivot.y, width: game.width, id: 0, kind: 'leaf'}); Object.assign(friend, {on: false, away: -1e9}); teruko.px = sight.x = null; bounce.x = bounce.v = 0; ui.idleFrom = gameClock(performance.now());
}
function draw(at, dt) {
  if (run.index !== game.runIndex) begin();
  game.advance(at); sound.frame(game.phase === 'GROW', game.length, world.info);
  const intro = ui.state === 'title' ? 1 : ui.state === 'intro' ? 1 - smooth((at - ui.introAt) / INTRO_MS) : 0; if (ui.state === 'intro' && at - ui.introAt >= INTRO_MS) { ui.state = 'play'; ui.idleFrom = at; }
  const {phase, index, runIndex} = game, g = game.geom, target = game.target, toppling = phase === 'TOPPLE', elapsed = toppling ? at - game.releaseAt : 0;
  const terminal = toppling && elapsed >= CONTACT_MS && game.pending.success, miss = toppling && !game.pending.success && (game.length < g.h || elapsed >= CONTACT_MS), falling = miss && game.missVisibleAt !== null, fallAge = falling ? Math.max(0, at - game.missVisibleAt) : 0;
  const over = falling && fallAge >= (reduced.matches ? 260 : REVEAL_MS), quality = terminal ? classify(game.pending, game.width) : null, landing = terminal ? {fromX: game.pivot.x, fromY: game.pivot.y, leafX: target.x, leafY: target.y, width: game.width, x: game.pending.x, y: game.pending.y} : null;
  const dir = Math.sign(target.x - game.pivot.x) || 1, k = scale / 3.25;
  let angle = 0; tip.x = game.pivot.x; tip.y = game.pivot.y;
  if (toppling) { const end = dir * (game.length >= g.h ? Math.acos(g.h / game.length) : .7); angle = end * clamp(elapsed / CONTACT_MS, 0, 1) ** 2.2; if (elapsed > CONTACT_MS && !game.pending.success) angle += dir * clamp((elapsed - CONTACT_MS) / 500, 0, 1) * .9; }
  if (phase !== 'WAIT') { tip.x += Math.sin(angle) * game.length; tip.y += Math.cos(angle) * game.length; }
  for (let i = 0; i < 2; i++) { const s = Math.min(dt, 40) / 2000; bounce.v += (-bounce.x * 520 - bounce.v * 20) * s; bounce.x += bounce.v * s; } const dip = reduced.matches ? 0 : bounce.x * scale;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
  const scenery = drawWorld(ctx, world, {at, camera: game.camera, seed: game.seed, reduced: reduced.matches, bright: Math.min(1, game.chain / 5)});
  drawRainbow(at); if (run.pbStart > 0 && intro < 1) { const y = sy(run.pbStart); if (y > 160 && y < h) drawBest(y, 1 - intro); }
  for (const p of trail.leaves) { const fade = 1 - smooth((game.pivot.y - p.y) / 200); project(scratch, p, p.width); if (fade > 0 && scratch.y < h + 40) drawPlatform(ctx, scratch, {kind: p.kind, id: p.id, alpha: .7 * fade, past: 1}); }
  for (const v of trail.vines) { const fade = 1 - smooth((game.pivot.y - v.fromY) / 210); if (fade > 0) drawVine(ctx, sx(v.fromX), sy(v.fromY), sx(v.x), sy(v.y), {seed: v.id, scale, alpha: .8 * fade, simple: true}); }
  project(active, target, game.width, g.r); project(under, support, support.width);
  const heroH = clamp(h * .25, 120, 210), heroY = h * .66, H = lerp(gameplayArtHeight(w), heroH, intro), px = lerp(sx(tip.x), w / 2, intro), py = lerp(sy(tip.y), heroY, intro) + (phase === 'WAIT' || phase === 'GROW' ? dip : 0);
  if (intro) { under.x = lerp(under.x, w / 2, intro); under.y = lerp(under.y, heroY, intro); under.half = lerp(under.half, heroH * .42, intro); under.depth = lerp(under.depth, heroH * .15, intro); } under.y += dip;
  drawPlatform(ctx, under, {kind: support.kind, id: support.id});
  if (phase !== 'WAIT') drawVine(ctx, sx(game.pivot.x), sy(game.pivot.y) + (phase === 'GROW' ? dip : 0), sx(tip.x), sy(tip.y), {seed: index + 1, scale, live: true, t: reduced.matches ? 0 : at});
  if (toppling) { const n = game.leaves[index + 1]; project(next, {x: n.x0, y: n.y}, n.base * game.width / game.leaves[index].base); drawPlatform(ctx, next, {kind: kindOf(index + 2, n.y), id: index + 2, alpha: .92}); }
  const dewUseful = game.width < game.leaves[index].base * PLATFORM_WIDTH_SCALE * .995;
  if (intro < 1) { drawAir(active, game.leaves[index], at); drawPlatform(ctx, active, {kind: kindOf(index + 1, target.y), id: index + 1, alpha: 1 - intro}); drawCentre(active, 1 - intro); if (dewUseful) drawDew(ctx, active, reduced.matches ? 0 : at, .92 * (1 - intro)); }
  drawFx(ctx, fx, at, sx, sy, k, 'back');

  const since = at - contact.at; let mood = 'idle';
  if (ui.state === 'title') mood = 'title'; else if (falling) mood = 'fall'; else if (toppling) mood = 'swing'; else if (phase === 'GROW') mood = 'grow';
  else if (since < 620) mood = contact.quality === 'perfect' ? 'perfect' : contact.quality === 'edge' ? 'edge' : 'land'; else if (at - ui.idleFrom > 12000) mood = 'sleep';
  if (mood === 'grow' && teruko.mood !== 'grow' && !reduced.matches) kick(teruko, 2.4); setMood(teruko, mood, dir);
  let cx = px, cy = py, lean = phase === 'WAIT' ? 0 : angle * .42;
  if (falling) { cx += reduced.matches ? 0 : Math.sin(fallAge / 170) * Math.min(9, fallAge * .02); cy += reduced.matches ? 0 : .0011 * fallAge * fallAge; lean = reduced.matches ? 0 : Math.sin(fallAge / 170 + .6) * .2; } // she drifts down like cloth, she does not tumble
  stepTeruko(teruko, dt, {x: cx, y: cy, H, reduced: reduced.matches});
  if (phase === 'GROW' || toppling && !falling) drawTipLeaf(ctx, sx(tip.x), sy(tip.y) + (phase === 'GROW' ? dip : 0), k * .5, angle);
  if (!over && cy < h + H * 1.3) { if (!falling && intro < 1) drawSun(at, cx, cy, H); drawFriend(at, cx, cy, H, dir, falling); drawTeruko(ctx, teruko, {x: cx, y: cy, H, lean,  shadow: falling || phase !== 'WAIT' ? 0 : 1}); }
  drawFx(ctx, fx, at, sx, sy, k, 'front'); drawWord(at, clamp(k, .85, 1.2));

  if (falling && run.missCue !== game.releaseAt) { run.missCue = game.releaseAt; game.chain = 0; sound.cue('miss'); }
  if (over && gameoverEl.hidden) showResult(at);
  if (over) { const u = clamp((at - ui.shownAt) / 500, 0, 1); ctx.fillStyle = `rgba(30,30,62,${.4 * u})`; ctx.fillRect(0, 0, w, h); drawGhost(at, dt); }
  mainEl.dataset.state = over ? 'result' : ui.state === 'title' ? 'title' : 'play'; coachEl.hidden = !(ui.state === 'play' && run.pbStart <= 0 && index === 0 && !toppling);
  const ht = metres(game.height); if (heightEl.textContent !== ht) heightEl.textContent = ht; const pt = run.passedBest ? '自己ベスト' : run.pbStart > 0 ? 'ベスト ' + metres(run.pbStart) : ''; if (pbEl.textContent !== pt) pbEl.textContent = pt; pbEl.classList.toggle('new', run.passedBest);
  rendered = {at, state: ui.state, phase, index, visibleMiss: miss, resultVisible: over, landingQuality: contact.quality, chain: game.chain, mood: teruko.mood, zone: scenery.zone, birdRiding: friend.on, sway: Boolean(game.leaves[index].sway), bird: game.leaves[index].bird, viewport: {width: w, height: h, scale}, outfit:{...selection}, reducedMotion: reduced.matches, spriteArtHeight:H};
  game.painted(at); if (game.runIndex === runIndex && game.index !== index) landed(at, index, landing, quality);

}
function landed(at, index, landing, quality) {
  const event=runEvent(game.index);
  submitProgress(s=>runProgress(applyLanding,s,event),gained=>{
    if(!gained.length)return;const names=gained.map(x=>ITEMS[x].name);pulse.textContent='贈り物 ＋'+names.length;pulse.hidden=false;
    const n=game.runIndex;setTimeout(()=>{if(game.runIndex===n)pulse.hidden=true},1800);
  });
  const {bird, clear} = game.landed, chain = game.chain; Object.assign(contact, {at, quality}); trail.leaves.push({...support}); trail.vines.push({fromX: landing.fromX, fromY: landing.fromY, x: landing.x, y: landing.y, id: index + 1}); if (trail.leaves.length > 7) { trail.leaves.shift(); trail.vines.shift(); }
  Object.assign(support, {x: landing.leafX, y: landing.leafY, width: landing.width, id: index + 1, kind: kindOf(index + 1, landing.leafY)}); ui.idleFrom = at; sight.x = null; const zone = zoneIndex(game.height);
  if (!reduced.matches) { bounce.v = quality === 'edge' ? 32 : 24; kick(teruko, quality === 'perfect' ? 4.2 : 3); if (quality === 'perfect') burst(fx, {x: landing.x, y: landing.y, quality, chain: Math.min(chain, 3) - 2, zone, at, scale}); }
  if (quality === 'perfect') { say('ぴたり', chain > 1 ? '×' + chain : '', landing.x, landing.y, at, chain > 1); sound.cue('perfect', chain); } else { if (quality === 'edge') say('あやうい', '', landing.x, landing.y, at); sound.cue(quality === 'edge' ? 'edge' : quality === 'clean' ? 'clean' : 'land'); }
  if (clear) { spell.at = at; say('はれ間', '×' + chain, landing.x, landing.y, at, true); sound.cue('dew'); }
  if (bird) { friend.on = true; friend.away = -1e9; if (!clear) say('ことりと いっしょ', '', landing.x, landing.y, at, true); sound.cue('dew'); }
  if (zone > run.zone) { run.zone = zone; zoneEl.textContent = ZONES[zone].name; zoneEl.classList.remove('show'); void zoneEl.offsetWidth; zoneEl.classList.add('show'); }
  if (!run.passedBest && run.pbStart > 0 && game.height > run.pbStart + 1e-9) { run.passedBest = true; sound.cue('best'); }
}

// ---------------------------------------------------------------- title and save indicators
function paintHood(){const best=game.pb;titleBestEl.hidden=best<=0;titleBestEl.textContent='ベスト '+metres(best)+' m';}
paintHood();paintSave();
// ---------------------------------------------------------------- input
/** The best is shared by every open tab: a page left open, or brought back by Back, must not save over a higher one. */
async function syncBest(){await pendingSaves;save=await repo.read();refreshBest();}
window.addEventListener('pageshow',e=>{if(e.persisted)syncBest()});
const stamp = e => gameClock(e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp), resultVisible = () => game.missVisibleAt !== null && !gameoverEl.hidden;
function startGame() { if (ui.state !== 'title') return false; prepareRun();ui.state = reduced.matches ? 'play' : 'intro'; ui.introAt = ui.idleFrom = gameClock(performance.now()); sound.cue('start'); return true; }
function retry(at) {
  if (retryButton.disabled || !resultVisible() || gameClock(performance.now()) - ui.shownAt < RETRY_GUARD_MS) return false; // a finger already on its way down must not skip the result
  pointer = null; if (!game.retry(at, 'result-button')) return false; prepareRun();gameoverEl.hidden = true; sound.unlock(); sound.cue('start'); canvas.focus({preventScroll: true}); return true;
}
function press(at) { if (ui.state === 'intro') { if (at - ui.introAt < 150) return false; ui.state = 'play'; } game.down(at); return true; }
function release(at, cancel = false) { const growing = game.phase === 'GROW' && !cancel; game.up(at, cancel); if (growing) sound.cue('release'); }
canvas.addEventListener('pointerdown', e => {
  if (pausedAt!==null||pointer !== null || e.button !== 0) return; e.preventDefault(); keyboard = false; if (resultVisible()) { retry(stamp(e)); return; } if (game.missVisibleAt !== null) return;
  sound.unlock(); if (startGame()) return; if (press(stamp(e))) { pointer = e.pointerId; canvas.setPointerCapture(pointer); }
});
function up(e, cancel = false) { if (e.pointerId !== pointer) return; e.preventDefault(); pointer = null; release(stamp(e), cancel); }
// On a touch screen only the lifted finger counts as a gesture, so sound that pointerdown could not start begins here.
for (const type of ['pointerup', 'touchend']) canvas.addEventListener(type, () => sound.unlock());
canvas.addEventListener('pointerup', e => up(e)); canvas.addEventListener('pointercancel', e => up(e, true)); canvas.addEventListener('lostpointercapture', e => up(e, true)); canvas.addEventListener('contextmenu', e => e.preventDefault());
retryButton.addEventListener('click', e => { e.preventDefault(); retry(stamp(e)); });
function paintSound() { soundButton.setAttribute('aria-pressed', String(!sound.muted)); soundButton.setAttribute('aria-label', sound.muted ? '音を出す' : '音を消す'); }
soundButton.addEventListener('click',()=>{sound.setMuted(!sound.muted);sound.unlock();paintSound();sound.cue('tap');const muted=sound.muted;submitProgress(s=>({...s,settings:{...s.settings,muted}}));});paintSound();
const isControl = t => t instanceof Element && t.closest('button,a');
window.addEventListener('keydown', e => {
  keyboard = true; if(e.code==='Escape'){e.preventDefault();pausedAt===null?pause():resume();return;}
  if (e.code === 'Tab' || isControl(e.target) && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.code === 'Space') { e.preventDefault(); if (e.repeat || pausedAt!==null) return; if (resultVisible()) { retry(stamp(e)); return; } sound.unlock(); if (!startGame()) press(stamp(e)); }
});
window.addEventListener('keyup', e => { if (e.code !== 'Space' || resultVisible() || isControl(e.target)) return; e.preventDefault(); release(stamp(e)); });
let pausedAt=null,timeOffset=0;
function gameClock(at){return (pausedAt??at)-timeOffset;}
const pausePanel=document.getElementById('pause-panel'),pauseButton=document.getElementById('pause-button'),resumeButton=document.getElementById('resume-button');
function pause(){if(pausedAt!==null||ui.state==='title'||resultVisible())return;const n=performance.now();pointer=null;release(gameClock(n),true);pausedAt=n;pausePanel.hidden=false;resumeButton.focus({preventScroll:true});sound.suspend();}
function resume(){if(pausedAt===null)return;timeOffset+=performance.now()-pausedAt;pausedAt=null;pausePanel.hidden=true;sound.resume();canvas.focus({preventScroll:true});}
pauseButton.addEventListener('click',pause);resumeButton.addEventListener('click',resume);
window.addEventListener('blur',()=>{pointer=null;release(gameClock(performance.now()),true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();sound.suspend();}else syncBest()});
window.addEventListener('pagehide',()=>sound.suspend());
for(const a of document.querySelectorAll('a[href]'))a.addEventListener('click',async e=>{
 if(a.getAttribute('aria-disabled')==='true'){e.preventDefault();return;}
 e.preventDefault();await pendingSaves;
 if(!repo.status.durable&&save.bestHeight>0&&!window.confirm('この端末に記録を保存できません。バックアップを保存しましたか？移動すると未保存の記録が消える場合があります。'))return;
 runSession?.release();location.href=a.href;
});

function frame(at) {
  const gap = at - lastFrame; // older phones trade pixels for smoothness
  if (gap > 4 && gap < 120 && fidelity.dpr > 1.2) { fidelity.seen++; if (gap > 27) fidelity.slow++; if (fidelity.seen >= 150) { if (fidelity.slow > 90) { fidelity.dpr = fidelity.dpr > 1.5 ? 1.5 : 1.2; resize(); } fidelity.seen = fidelity.slow = 0; } }
  lastFrame = at; if (w&&pausedAt===null) draw(gameClock(at), Math.max(0, gap)); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.defineProperty(window, 'ametsutaV5', {value: Object.freeze({read: () => ({...game.read(), leaf: structuredClone(game.leaves[game.index]), targetAt: game.targetAt, chain: game.chain, birds: game.birds, rendered: structuredClone(rendered), equipped:structuredClone(selection),save:structuredClone(save),durable:repo.status.durable,paused:pausedAt!==null, lastCue: sound.lastCue, build: 'V5 product candidate on pinned Game4'})})});
