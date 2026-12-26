// FLOCK RUNNER 二代「風のつながり」：遊びの中身。描画・音・入力を持たないので、Nodeでもそのまま動く。
// 初代(v1/logic.mjs)とは規則も得点も別もの。乱数は一回ごとの種から作るので、同じ種なら同じ空になる。
const SILENT = { stage() {}, boss() {}, sfx() {} };
let music = SILENT;
export function bindMusic(player) { music = player || SILENT; }

export const CONFIG = Object.freeze({
  W: 1280, H: 720, STEP: 1 / 60, MAX_DT: 0.1, COUNTDOWN: 2.4, RETRY_COUNTDOWN: 0.9, RESULT_DELAY: 0.45, DOUBLE_TAP_MS: 280,
  HERO_X: 310, TOP: 84, BOTTOM: 648, LIFT: -1500, FALL: 1200, MAX_UP: -390, MAX_DOWN: 390,
  HIT_X: 13, HIT_Y: 14, INVULN: 0.95, FLOCK_MAX: 12,
  GATE_X: 1380, GATE_W: 92, STAGE_SECONDS: 23,
  GRAZE_GATE: 20, GRAZE_SHOT: 30, NOVA_COST: 100, NOVA_MAX: 2, MULT_CAP: 8,
  BOSS_SECONDS: 34, PERCH_GUARD: 0.4,
  PHASE_X: 280, PHASE_HALF: 10, PHASE_WALL: 40, PHASE_LIVES: 3, PHASE_INVULN: 1.1, PHASE_FOG: 0.62, PHASE_LEVEL_BEATS: 28, PHASE_JUST: 0.17
});
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** 小さな乱数。種が同じなら並びも同じ。 */
export function random(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const between = (rng, a, b) => a + rng() * (b - a);

export const TYPES = Object.freeze({
  hero: Object.freeze({ name: 'ルミ' }), leaf: Object.freeze({ name: 'リーフ' }), ears: Object.freeze({ name: 'ミミ' }),
  spark: Object.freeze({ name: 'キラ' }), round: Object.freeze({ name: 'マル' })
});
export const SKIES = Object.freeze([
  Object.freeze({ name: '朝もやの森', glow: '#8ff0b4', lord: '大がらすの主' }),
  Object.freeze({ name: '夕やけの里', glow: '#ffd279', lord: '大ちょうちんの主' }),
  Object.freeze({ name: '水かがみの空', glow: '#78d8ff', lord: '雨傘の主' }),
  Object.freeze({ name: '花火の夜', glow: '#ff9ecb', lord: '花火玉の主' }),
  Object.freeze({ name: '星ふる峰', glow: '#d9a8ff', lord: '雷雲の主' })
]);
export const skyOf = (stage) => (stage - 1) % 5;
export const lapOf = (stage) => Math.floor((stage - 1) / 5);
export function stageName(stage) { const lap = lapOf(stage); return (lap ? `${lap + 1}巡目 ` : '') + SKIES[skyOf(stage)].name; }

/** 面ごとの強さ。速さ・すきま・間隔がそろって厳しくなる。 */
export function stageConfig(stage, easy = false) {
  const k = stage - 1, s = Math.min(k, 14);
  return {
    speed: Math.min(920, 445 + s * 36) * (easy ? 0.84 : 1),
    gap: Math.max(112, 196 - s * 9) + (easy ? 34 : 0),
    beat: Math.max(0.66, 1.06 - s * 0.046) * (easy ? 1.1 : 1),
    shot: (345 + s * 32) * (easy ? 0.78 : 1),
    warn: Math.max(0.7, 0.88 - s * 0.03) * (easy ? 1.2 : 1),
    foes: 1 + Math.min(3, Math.floor((k + 1) / 2)),
    loss: 1 + Math.min(3, Math.floor((k + 1) / (easy ? 7 : 3))),
    extra: Math.max(0, Math.min(11, k * 1.3 - (easy ? 2.6 : 0) - 0.4))
  };
}

/* ------------------------------------------------------------------ 群れ ---- */
export const getHero = (d) => d.runners[0];
export const companions = (d) => d.runners.slice(1);
export const flockSize = (d) => d.runners.length - 1;
export const countType = (d, type) => d.runners.reduce((n, r) => n + (r.type === type ? 1 : 0), 0);
export const relic = (d, id) => d.relics[id] || 0;
let nextId = 1;
function bird(d, type, x, y) { return { id: nextId++, type, x, y, tx: x, ty: y, v: 0, phase: d.rng() * TAU, fire: 0.3 + d.rng() * 0.6, flash: 0 }; }
export function join(d, type, x = getHero(d).x - 60, y = getHero(d).y) {
  if (flockSize(d) >= CONFIG.FLOCK_MAX) { gain(d, 400); return false; }
  const b = bird(d, type, x, y); b.flash = 0.9; d.runners.push(b); return true;
}
export function formation(d) {
  const hero = getHero(d); let guard = 0, wing = 0;
  for (const r of d.runners) {
    if (r === hero) continue;
    if (r.type === 'round') { r.tx = hero.x + 46 + Math.floor(guard / 3) * 20; r.ty = hero.y + [0, -30, 30][guard % 3]; guard += 1; continue; }
    const row = Math.floor(wing / 2) + 1, side = wing % 2 ? 1 : -1; r.tx = hero.x - 24 - row * 33; r.ty = hero.y + side * (10 + row * 15); wing += 1;
  }
}

/* ------------------------------------------------------- つながりと得点 ---- */
export function multiplier(d) { return Math.min(CONFIG.MULT_CAP, 1 + Math.floor(d.chain / 5) * 0.2); }
export function scoreRate(d) { return (1 + 0.3 * relic(d, 'tail')) * (1 + 0.4 * relic(d, 'vow')) * (relic(d, 'edge') && flockSize(d) <= 2 ? 1.5 : 1); }
export function gain(d, base, multiplied = true) { const n = Math.round(base * (multiplied ? multiplier(d) : 1) * scoreRate(d)); d.points += n; return n; }
export function link(d, n = 1) {
  const before = Math.floor(d.chain / 25); d.chain += n; d.stats.maxChain = Math.max(d.stats.maxChain, d.chain); d.chainPulse = 1;
  const after = Math.floor(d.chain / 25); if (after > before) { say(d, `つながり ${after * 25}`, 640, 176, 1.2, 'big'); music.sfx('chain', after); }
}
function breakChain(d) { d.lostChain = d.chain; d.lostChainT = 1.1; d.chain = relic(d, 'thread') ? Math.floor(d.chain / 2) : 0; }
export function charge(d, n) {
  if (d.nova >= novaMax(d)) { d.gauge = 0; return; }
  d.gauge += n; if (d.gauge >= CONFIG.NOVA_COST) { d.nova += 1; d.gauge = d.nova >= novaMax(d) ? 0 : d.gauge - CONFIG.NOVA_COST; music.sfx('ready'); say(d, 'ほしかぜ', getHero(d).x + 74, getHero(d).y - 46, 0.9, 'gold'); }
}
export const novaMax = (d) => CONFIG.NOVA_MAX + relic(d, 'jar');
export const grazeRange = (d) => 6 * Math.min(3, countType(d, 'ears')) + 10 * relic(d, 'keen');
export const hitScale = (d) => 1 - 0.16 * relic(d, 'slim');
function say(d, text, x, y, t = 0.9, tone = 'plain') { d.popups.push({ text, x, y, t, life: t, tone }); }
function graze(d, x, y, wall = false) {
  d.stats.graze += 1; link(d); const n = gain(d, wall ? 80 : 50); charge(d, wall ? 11 : 9); music.sfx('graze', d.chain);
  d.effects.push({ type: 'graze', x, y, t: 0.4, life: 0.4 }); if (wall) say(d, `すれすれ ${n}`, getHero(d).x + 84, clamp(y, 130, 610), 0.75, 'gold');
  if (d.boss) d.feathers.push({ x: getHero(d).x + 10, y: getHero(d).y, t: 0 });
}

/* ------------------------------------------------------ 空の組み立て ---- */
/** T秒あれば、どんな姿勢からでも上下に動ける距離（少なめに見積もる）。 */
export function reach(seconds) { return CONFIG.MAX_DOWN * Math.max(0, seconds - 0.31); }
const span = (gap) => [CONFIG.TOP + gap / 2 + 12, CONFIG.BOTTOM - gap / 2 - 12];

/** 一面ぶんの予定表。時刻はすべて「先頭の鳥のところに着く時刻」で作り、門は手前から流す。 */
export function buildStage(stage, easy, rng, speedScale = 1) {
  const cfg = stageConfig(stage, easy), speed = cfg.speed * speedScale, lead = (CONFIG.GATE_X - CONFIG.HERO_X) / speed, sky = skyOf(stage), lap = lapOf(stage), k = stage - 1;
  const events = []; let at = stage === 1 ? 2.7 : 2.9, center = 360, last = null;
  const put = (time, kind, data) => events.push({ at: time, kind, ...data });
  const cross = (CONFIG.GATE_W + CONFIG.HIT_X * 2) / speed;
  function gate(dt, to, { gap = cfg.gap, amp = 0, period = 3, star = 0, prize = null } = {}) {
    // すきまは、前の門を出てから必ず届く高さにだけ開く
    const range = span(gap + amp * 2), move = Math.min(1e9, reach(dt - cross) * 0.86 + gap * 0.22 - amp * 1.1); center = clamp(clamp(to, center - move, center + move), range[0], range[1]); at += dt;
    const g = { x: 0, holes: [{ c: center, h: gap }], amp, period, phase: rng() * TAU }; if (prize) g.holes.push(prize);
    put(at - lead, 'gate', { gate: g }); if (star) put(at - lead, 'star', { y: center + star * (gap / 2 - 30), dx: CONFIG.GATE_W / 2, ride: g }); last = g; return g;
  }
  const b = cfg.beat, far = () => (center < 360 ? between(rng, 430, 590) : between(rng, 140, 290));
  const GATES = {
    stairs() { if (stage === 1 && !events.length) { for (const y of [360, 330, 400, 460]) gate(b * 1.12, y, { gap: cfg.gap + 26 }); return; } const dir = center < 360 ? 1 : -1, n = 4 + (k > 2 ? 1 : 0); for (let i = 0; i < n; i += 1) gate(b * (i ? 0.86 : 1.1), center + dir * between(rng, 66, 96), { star: rng() < 0.4 ? dir : 0 }); },
    zigzag() { const n = 3 + Math.min(2, Math.floor(k / 2)); for (let i = 0; i < n; i += 1) gate(b * (i ? 1.02 : 1.15), far(), { star: rng() < 0.45 ? (rng() < 0.5 ? 1 : -1) : 0 }); },
    tunnel() { gate(b * 1.2, between(rng, 220, 500)); for (let i = 0; i < 4 + Math.min(3, lap * 2 + (k > 1 ? 1 : 0)); i += 1) gate(0.4 + 34 / speed, center + between(rng, -38, 38), { gap: cfg.gap * 0.96, star: i === 2 ? (rng() < 0.5 ? 1 : -1) : 0 }); },
    fork() { // 広い道か、細くて得な道か
      const small = Math.max(92, cfg.gap * 0.6), wide = cfg.gap * 1.02, up = rng() < 0.5, room = 74, whole = small + room + wide;
      const top = clamp(center - whole / 2, CONFIG.TOP + 14, CONFIG.BOTTOM - 14 - whole), wideC = up ? top + small + room + wide / 2 : top + wide / 2, smallC = up ? top + small / 2 : top + wide + room + small / 2;
      const g = gate(b * 1.55, wideC, { gap: wide }), gift = rng() < (easy ? 0.5 : 0.42) ? 'bird' : 'gold'; g.holes[0].c = wideC; center = wideC; g.holes.push({ c: smallC, h: small, prize: gift }); put(at - lead, 'gift', { gift, y: smallC, dx: CONFIG.GATE_W / 2 }); at += b * 0.35;
    },
    sway() { for (let i = 0; i < 3 + (k > 4 ? 1 : 0); i += 1) gate(b * 1.12, center + between(rng, -90, 90), { gap: cfg.gap * 1.02, amp: between(rng, 30, 44 + Math.min(20, k * 3)), period: between(rng, 2.7, 3.4), star: rng() < 0.3 ? 1 : 0 }); },
    plunge() { const edge = center < 360; gate(b, edge ? 170 : 560); gate(b * 1.24, edge ? 575 : 150, { star: edge ? 1 : -1 }); gate(b * 1.24, edge ? 170 : 560, { star: edge ? -1 : 1 }); },
    needle() { gate(b * 1.35, between(rng, 220, 500), { gap: Math.max(112, cfg.gap * 0.72) }); gate(b * 1.1, center + between(rng, -120, 120)); }
  };
  function arc(from, seconds, rowY = null) { // 飛べる線にそって並ぶ星。ぜんぶつなぐと得
    const n = 6, group = { left: n, all: true }, y0 = rowY ?? between(rng, 230, 490), a = between(rng, 60, 115) * (rng() < 0.5 ? 1 : -1), w = seconds / (n - 1);
    for (let i = 0; i < n; i += 1) put(from + i * w - lead, 'star', { y: clamp(y0 + a * Math.sin(i / (n - 1) * Math.PI * 1.5), 130, 600), dx: 0, group });
  }
  const mixed = lap > 0 ? [pick(rng, ['crows', 'bursts', 'wind']), pick(rng, ['meteors', 'crows', 'bursts'])] : [];
  const OPEN = {
    imps() { const n = Math.min(3, cfg.foes); for (let i = 0; i < n; i += 1) put(at + i * 0.75 - 0.4, 'imp', { y: 150 + (i + rng()) * (420 / n), volley: k >= 5 ? 3 : k >= 2 ? 2 : 1 }); arc(at + 0.6, 2.6); return 4.1; },
    crows() { const n = 2 + Math.min(3, Math.floor(k / 1.5)); for (let i = 0; i < n; i += 1) put(at + i * Math.max(0.42, 0.78 - k * 0.05), 'crow', { off: i % 2 ? between(rng, -110, 110) : 0 }); return 2.5 + n * 0.5; },
    wind() { const dirs = rng() < 0.5 ? [-1, 1] : [1, -1]; dirs.forEach((dir, i) => put(at + i * 1.75 - lead, 'wind', { w: speed * 1.25, force: dir * (400 + Math.min(160, k * 25)) })); arc(at + 0.25, 1.1, 370 - dirs[0] * 70); arc(at + 2, 1.1, 370 - dirs[1] * 70); put(at + 0.9, 'imp', { y: between(rng, 170, 550), volley: k >= 5 ? 2 : 1 }); return 3.9; },
    bursts() { const n = 3 + Math.min(2, Math.floor(k / 3)); for (let i = 0; i < n; i += 1) put(at + i * (cfg.warn + 0.5) - 0.3, 'volley', { style: 'burst', n: k >= 4 ? 3 : 2 }); return n * (cfg.warn + 0.5) + 0.5; },
    meteors() { const n = 5 + Math.min(4, Math.floor(k / 2)); for (let i = 0; i < n; i += 1) put(at + i * 0.44, 'meteor', { off: i % 3 === 1 ? 0 : between(rng, -170, 170) }); return n * 0.44 + 1.3; }
  };
  const own = [['stairs', 'fork', 'zigzag'], ['sway', 'fork', 'stairs', 'sway'], ['plunge', 'fork', 'tunnel', 'zigzag'], ['tunnel', 'fork', 'sway', 'zigzag'], ['needle', 'fork', 'plunge', 'tunnel']][sky].concat(lap ? ['needle', 'sway', 'plunge', 'tunnel'] : []);
  const air = [['imps', 'crows'], ['crows', 'imps'], ['wind', 'crows'], ['bursts', 'imps'], ['meteors', 'crows']][sky].concat(mixed);
  const start = at; let turn = 0, before = null, gust = null;
  while (at - start < CONFIG.STAGE_SECONDS + Math.min(5, k)) {
    let g = turn === 0 ? own[0] : turn === 1 ? 'fork' : pick(rng, own.filter((n) => n !== before)); before = g; GATES[g]();
    at += 0.75; let o = pick(rng, air.filter((n) => n !== gust || air.length < 2)); if (turn === 0) o = air[0]; gust = o; const from = at, long = OPEN[o]();
    for (let i = 0, n = Math.round(cfg.extra * 0.85 + rng() * 0.8); i < n; i += 1) put(from + 0.5 + (long - 1.4) * (i + rng() * 0.7) / n, rng() < 0.55 || k < 3 ? 'crow' : 'meteor', { off: between(rng, -130, 130) }); // 先の空ほど、よこやりが入る
    at += long + 0.3; turn += 1;
  }
  events.push({ at: at - 0.2, kind: 'end' });
  return { events: events.sort((p, q) => p.at - q.at), speed, lead };
}
/** 門の、その時刻の穴。ゆれる門は時計だけで決まる。 */
export function holeRects(g, clock) { const o = g.amp ? g.amp * Math.sin(clock / g.period * TAU + g.phase) : 0; return g.holes.map((h) => ({ top: h.c + o - h.h / 2, bottom: h.c + o + h.h / 2, prize: h.prize || null })); }

/** 落ちる場所の帯。いまの高さの近くに、必ず逃げ場をひとつ残す。 */
export function volley(rng, heroY, n, style, half, v = 0, free = 128) {
  const base = clamp(heroY + v * 0.16, CONFIG.TOP, CONFIG.BOTTOM), safe = clamp(base + between(rng, 82, 128) * (base < 230 ? 1 : base > 500 ? -1 : rng() < 0.5 ? 1 : -1), CONFIG.TOP + free / 2, CONFIG.BOTTOM - free / 2);
  const out = [], ok = (y) => Math.abs(y - safe) >= half + free / 2 && !out.some((o) => Math.abs(o.y - y) < half * 1.25);
  if (ok(base)) out.push({ y: base, half, style }); else if (ok(heroY)) out.push({ y: heroY, half, style }); for (let i = 0; i < 40 && out.length < n; i += 1) { const y = between(rng, 120, 612); if (ok(y)) out.push({ y, half, style }); }
  return { safe, bands: out };
}

/** 上か下をふさぐ水柱。ふさぐ高さは、いまの高さから間に合うところまで。 */
export function pillar(heroY, v, top) { const base = clamp(heroY + v * 0.16, CONFIG.TOP, CONFIG.BOTTOM), edge = clamp(base + (top ? 44 : -44), 220, 490), from = top ? CONFIG.TOP - 40 : edge, to = top ? edge : CONFIG.BOTTOM + 60; return { y: (from + to) / 2, half: (to - from) / 2, style: 'water', top }; }

/* ------------------------------------------------------------------ 主 ---- */
const LORDS = [
  { hp: 38, script: ['dash', 'fan', 'dash', 'crows'] },
  { hp: 52, script: ['fan', 'weave', 'lanes', 'fan', 'weave'] },
  { hp: 64, script: ['pillars', 'fan', 'pillars', 'weave'] },
  { hp: 76, script: ['bursts', 'weave', 'bursts', 'crows', 'fan'] },
  { hp: 90, script: ['bolts', 'fan', 'bolts', 'crows', 'weave', 'dash'] }
];
export function startBoss(d) {
  const sky = skyOf(d.stage), lap = lapOf(d.stage), spec = LORDS[sky], hp = Math.round((spec.hp + lap * 45) * (d.easy ? 0.8 : 1));
  Object.assign(d, { gates: [], items: [], winds: [], stars: [] });
  d.boss = { kind: sky, x: 1420, y: 360, hp, maxHp: hp, t: 0, step: 0, act: null, actT: 0, wait: 1.5, flash: 0, warn: 0, dash: null };
  d.bossHits = d.stats.hits; say(d, SKIES[sky].lord, 640, 190, 1.8, 'big'); music.boss(true, d.stage);
}
function band(d, b, warn, live = 0.42) { d.bands.push({ ...b, warn, live, t: 0, hit: false, id: nextId++ }); }
function shoot(d, x, y, angle, speed, r = 10, style = 'boss', from = 'shot') { d.shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, style, phase: d.rng() * TAU, grazed: false, from }); }
const ACTS = {
  fan(d, b, cfg, lap) { const hero = getHero(d), a = Math.atan2(hero.y - b.y, hero.x - b.x), n = 3 + lap; for (let i = -n; i <= n; i += 1) shoot(d, b.x - 40, b.y, a + i * 0.17 + (b.step % 2 ? 0.085 : 0), cfg.shot + 60); return { again: 0.62, times: 2 + Math.min(2, Math.floor(d.stage / 3)), rest: 0.95 }; },
  weave(d, b, cfg) { const i = b.count, y = b.y; for (const s of [-1, 1]) shoot(d, b.x - 40, y, Math.PI + s * Math.sin(i * 0.72) * 0.55, cfg.shot + 90, 9); return { again: 0.17, times: 13, rest: 1.05 }; },
  lanes(d, b, cfg) { const v = volley(d.rng, getHero(d).y, 3, 'flame', 46, getHero(d).v); v.bands.forEach((q) => band(d, q, cfg.warn)); return { again: cfg.warn + 0.34, times: 3, rest: 0.85 }; },
  pillars(d, b, cfg) { // 下から、上からの水柱。片側は必ずあく
    const top = b.count % 2 === 0 === (b.step % 2 === 0), b2 = pillar(getHero(d).y, getHero(d).v, top);
    band(d, b2, cfg.warn * 1.25, 0.5); return { again: cfg.warn * 1.25 + 0.34, times: 4, rest: 0.8 }; },
  bursts(d, b, cfg, lap) { const v = volley(d.rng, getHero(d).y, 3 + Math.min(1, lap), 'burst', 62, getHero(d).v); v.bands.forEach((q) => band(d, q, cfg.warn)); return { again: cfg.warn + 0.3, times: 4, rest: 0.9 }; },
  bolts(d, b, cfg, lap) { const v = volley(d.rng, getHero(d).y, 4, 'bolt', 44, getHero(d).v); v.bands.forEach((q) => band(d, q, cfg.warn * 0.96, 0.34)); return { again: cfg.warn * 0.96 + 0.26, times: 4 + lap, rest: 0.8 }; },
  crows(d, b, cfg) { spawnCrow(d, b.count % 2 ? between(d.rng, -120, 120) : 0); return { again: 0.55, times: 3, rest: 1.5 }; },
  dash(d, b, cfg) { b.dash = { t: 0, y: getHero(d).y, warn: cfg.warn + 0.12, state: 'aim' }; return { again: 0, times: 1, rest: cfg.warn + 2.35 }; }
};
function updateBoss(d, dt, cfg) {
  const b = d.boss, hero = getHero(d), spec = LORDS[b.kind], lap = lapOf(d.stage); b.t += dt; b.flash = Math.max(0, b.flash - dt); b.warn = 0;
  if (b.dash) {
    const q = b.dash; q.t += dt;
    if (q.state === 'aim') { if (q.t < q.warn * 0.45) q.y = lerp(q.y, clamp(hero.y, 130, 600), 1 - Math.exp(-dt * 9)); b.y = lerp(b.y, q.y, 1 - Math.exp(-dt * 10)); b.x = lerp(b.x, 1130, 1 - Math.exp(-dt * 6)); b.warn = clamp(q.t / q.warn, 0, 1); if (q.t >= q.warn) { q.state = 'go'; music.sfx('dash'); } }
    else if (q.state === 'go') { b.x -= 1250 * dt; if (b.x < -180) { b.x = 1460; q.state = 'back'; } }
    else { b.x = lerp(b.x, 1080, 1 - Math.exp(-dt * 4)); if (b.x < 1110) b.dash = null; }
  } else { b.x = lerp(b.x, 1070, 1 - Math.exp(-dt * 2.6)); b.y = lerp(b.y, 340 + Math.sin(b.t * 0.95) * 112, 1 - Math.exp(-dt * 3)); }
  b.wait -= dt; if (!b.dash) b.warn = Math.max(b.warn, clamp(1 - b.wait / 0.5, 0, 1));
  if (b.wait <= 0) {
    if (!b.act) { b.act = spec.script[b.step % spec.script.length]; b.count = 0; }
    const r = ACTS[b.act](d, b, cfg, lap); b.count += 1;
    if (b.act !== 'weave' || b.count % 4 === 1) music.sfx(b.act === 'fan' || b.act === 'weave' ? 'shot' : 'warn');
    if (b.count >= r.times) { b.act = null; b.step += 1; b.wait = r.rest * (d.easy ? 1.3 : 1) * (b.hp < b.maxHp * 0.35 ? 0.72 : 1); } else b.wait = r.again;
  }
  // 四つめの空からは、主のあいだも からすが来る
  if (cfg.extra > 1) { b.guest = (b.guest ?? 5) - dt; if (b.guest <= 0 && !b.dash) { spawnCrow(d, between(d.rng, -140, 140)); b.guest = Math.max(1.5, 5.2 - cfg.extra * 0.5); } }
  if (Math.hypot(b.x - hero.x, b.y - hero.y) < 58 + CONFIG.HIT_Y) hurt(d, 'lord');
  if (b.hp <= 0) beatBoss(d); else if (b.t > CONFIG.BOSS_SECONDS) { say(d, '主は 雲のむこうへ', 640, 190, 1.6, 'big'); leaveBoss(d); }
}
function beatBoss(d) {
  const b = d.boss, quick = Math.max(0, Math.round(CONFIG.BOSS_SECONDS - b.t)), n = gain(d, 1200 + quick * 60);
  for (let i = 0; i < 40; i += 1) { const t = 0.8 + d.rng() * 0.9; d.effects.push({ type: i % 3 ? 'puff' : 'bigSpark', x: b.x + between(d.rng, -70, 70), y: b.y + between(d.rng, -70, 70), vx: between(d.rng, -320, 320), vy: between(d.rng, -300, 300), t, life: t }); }
  d.effects.push({ type: 'flash', x: b.x, y: b.y, t: 0.9, life: 0.9 }); d.stats.lords += 1; if (flockSize(d) === 0) d.stats.soloLord += 1; if (d.stats.hits === d.bossHits) { d.stats.cleanLord += 1; link(d, 5); }
  link(d, 5); say(d, `空がひらけた ${n.toLocaleString('en-US')}`, 640, 190, 1.7, 'big'); music.sfx('win'); leaveBoss(d);
}
function leaveBoss(d) {
  d.boss = null; d.bands = []; d.shots = []; d.foes = []; d.feathers = []; music.boss(false, d.stage);
  if (d.stats.hits === d.stageHits) { d.stats.cleanStage += 1; const n = gain(d, 1000); say(d, `無傷で渡った ${n.toLocaleString('en-US')}`, 640, 244, 1.7, 'gold'); }
  d.perchIn = 1.35;
}

/* -------------------------------------------------------------- とまり木 ---- */
export const CARDS = Object.freeze({
  spark: { kind: 'bird', bird: 'spark', count: 2, max: 9, name: 'キラが2羽', text: '敵へ 自動で ひのこを飛ばす' },
  round: { kind: 'bird', bird: 'round', count: 1, max: 9, name: 'マルが1羽', text: 'ぶつかっても つながりが切れない' },
  ears: { kind: 'bird', bird: 'ears', count: 2, max: 2, name: 'ミミが2羽', text: '「すれすれ」になる はばが広がる' },
  leaf: { kind: 'bird', bird: 'leaf', count: 1, max: 3, name: 'リーフが1羽', text: 'ときどき なかまを呼んでくる' },
  slim: { kind: 'gift', max: 2, name: '身をほそく', text: 'ルミの ぶつかる大きさが 小さくなる' },
  keen: { kind: 'gift', max: 2, name: '見切りの目', text: '「すれすれ」が 取りやすくなる' },
  thread: { kind: 'gift', max: 1, name: 'つなぎの糸', text: 'ぶつかっても つながりが 半分のこる' },
  stars: { kind: 'gift', max: 2, name: '星あつめ', text: '星の点と ほしかぜのたまりが 2倍' },
  jar: { kind: 'gift', max: 2, name: '風の壺', text: 'ほしかぜを ひとつ多く持てる。いま1つもらう' },
  call: { kind: 'gift', max: 1, name: '帰り道', text: 'はぐれた鳥が ゆっくり もどってくる' },
  tail: { kind: 'dare', max: 3, name: '追い風', text: '速さ 8%増し。得点は ずっと1.3倍' },
  vow: { kind: 'dare', max: 2, name: '身軽のちかい', text: 'なかま2羽と別れる。得点は ずっと1.4倍' },
  edge: { kind: 'dare', max: 1, name: 'がけっぷち', text: 'なかまが2羽以下のあいだ 得点1.5倍' }
});
export const CARD_RECTS = Object.freeze([0, 1, 2].map((i) => Object.freeze({ x: 110 + i * 360, y: 214, w: 340, h: 370 })));
export function cardAtPoint(p) { return CARD_RECTS.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h); }
/** 一枚は鳥、一枚は身につける力、一枚は賭け。 */
export function dealCards(d) {
  const open = (kind) => Object.keys(CARDS).filter((id) => CARDS[id].kind === kind && relic(d, id) < CARDS[id].max && !(id === 'vow' && flockSize(d) < 3) && !(CARDS[id].bird && flockSize(d) >= CONFIG.FLOCK_MAX));
  const out = []; for (const kind of ['bird', 'gift', 'dare']) { const list = open(kind).filter((id) => !out.includes(id)), spare = open('gift').concat(open('bird')).filter((id) => !out.includes(id)); const from = list.length ? list : spare; if (from.length) out.push(pick(d.rng, from)); }
  return out;
}
export function chooseCard(d, index) {
  if (!d.perch || d.perch.t < CONFIG.PERCH_GUARD) return false; const id = d.perch.cards[index]; if (!id) return false; const c = CARDS[id];
  d.relics[id] = relic(d, id) + 1; if (c.bird) for (let i = 0; i < c.count; i += 1) join(d, c.bird, getHero(d).x - 80 - i * 30, getHero(d).y - 40);
  if (id === 'jar') d.nova = Math.min(novaMax(d), d.nova + 1);
  if (id === 'vow') { for (let i = 0; i < 2 && flockSize(d) > 0; i += 1) { const r = d.runners.pop(); d.effects.push({ type: 'part', bird: r.type, x: r.x, y: r.y, t: 1.2, life: 1.2 }); } }
  if (c.kind === 'dare') d.stats.dares += 1;
  d.perch = null; d.ease = 0; music.sfx('pick'); nextStage(d); return true;
}
function nextStage(d) {
  d.stage += 1; d.clock = 0; d.cursor = 0; d.stageHits = d.stats.hits; d.plan = buildStage(d.stage, d.easy, d.rng, 1 + 0.08 * relic(d, 'tail'));
  if (d.stage % 5 === 1) say(d, `${lapOf(d.stage) + 1}巡目の空へ`, 640, 244, 2, 'gold');
  d.title = 2.4; music.stage(d.stage);
}

/* -------------------------------------------------------------- できごと ---- */
export function hurt(d, cause) {
  if (d.invuln > 0 || d.over) return false; const hero = getHero(d);
  d.stats.hits += 1; d.shake = 0.3; const guard = d.runners.find((r) => r.type === 'round');
  if (guard) { d.runners.splice(d.runners.indexOf(guard), 1); d.invuln = CONFIG.INVULN; d.effects.push({ type: 'guard', x: hero.x + 46, y: hero.y, t: 0.65, life: 0.65 }); d.effects.push({ type: 'part', bird: 'round', x: guard.x, y: guard.y, t: 1, life: 1 }); say(d, 'マルが まもった', hero.x + 90, hero.y - 54, 1, 'plain'); music.sfx('guard'); return true; }
  breakChain(d);
  if (flockSize(d) === 0) { d.over = true; d.overT = 0; d.cause = cause; d.effects.push({ type: 'fall', x: hero.x, y: hero.y, t: 1.4, life: 1.4 }); music.sfx('fall'); return true; }
  const n = Math.min(stageConfig(d.stage, d.easy).loss, flockSize(d));
  for (let i = 0; i < n; i += 1) { const r = d.runners.splice(1 + Math.floor(d.rng() * flockSize(d)), 1)[0]; d.strays.push({ type: r.type, x: r.x, y: r.y, x0: r.x, y0: r.y, to: 780 + i * 130 + d.rng() * 120, ty: clamp(hero.y + between(d.rng, -160, 160), 150, 580), t: 0, phase: r.phase }); }
  d.invuln = CONFIG.INVULN; say(d, 'はぐれた つかまえて', hero.x + 110, hero.y - 54, 1.1, 'alert'); music.sfx('hurt'); return true;
}
function spawnCrow(d, off = 0) { const y = clamp(getHero(d).y + off, 130, 600); d.foes.push({ id: nextId++, kind: 'crow', x: 1360, y, ty: y, off, hp: 3, maxHp: 3, t: 0, r: 22, phase: d.rng() * TAU, flash: 0, state: 'come', vx: 0, grazed: false, warn: 0 }); }
function kill(d, e) { if (e.dead) return; e.dead = true; d.stats.kills += 1; link(d); const n = gain(d, 90); charge(d, 7); d.effects.push({ type: 'burst', x: e.x, y: e.y, t: 0.8, life: 0.8 }); say(d, String(n), e.x, e.y - 30, 0.6, 'gold'); music.sfx('kill'); }
export function useNova(d) {
  if (d.nova <= 0 || d.over || d.perch) return false; const hero = getHero(d); d.nova -= 1; d.stats.nova += 1; d.invuln = Math.max(d.invuln, 0.7);
  if (d.shots.length) { const n = gain(d, d.shots.length * 25); say(d, `弾を星に ${n}`, hero.x + 100, hero.y - 50, 1, 'gold'); } d.shots = []; d.bands = d.bands.filter((b) => b.t >= b.warn);
  for (const e of d.foes) { e.hp -= 6; e.flash = 0.2; if (e.hp <= 0) kill(d, e); } if (d.boss) { d.boss.hp -= 12; d.boss.flash = 0.35; }
  d.effects.push({ type: 'nova', x: hero.x, y: hero.y, t: 0.85, life: 0.85 }); music.sfx('nova'); return true;
}
function run(d, e, cfg) {
  if (e.kind === 'gate') { e.gate.x = CONFIG.GATE_X; e.gate.near = 1e9; e.gate.sky = skyOf(d.stage); d.gates.push(e.gate); }
  else if (e.kind === 'star') d.stars.push({ x: CONFIG.GATE_X + e.dx, y: e.y, ride: e.ride?.amp ? e.ride : null, off: e.ride ? e.y - e.ride.holes[0].c : 0, group: e.group || null, phase: d.rng() * TAU });
  else if (e.kind === 'gift') d.items.push({ type: e.gift, bird: pick(d.rng, ['spark', 'round', 'ears', 'leaf']), x: CONFIG.GATE_X + e.dx, y: e.y, phase: 0 });
  else if (e.kind === 'imp') d.foes.push({ id: nextId++, kind: 'imp', x: 1340, y: e.y, ty: e.y, hold: 960 + d.rng() * 170, hp: 3 + Math.floor(d.stage / 3), maxHp: 3 + Math.floor(d.stage / 3), t: 0, fire: 0.95 + d.rng() * 0.4, volley: e.volley, r: 23, phase: d.rng() * TAU, flash: 0, warn: 0, grazed: false });
  else if (e.kind === 'crow') spawnCrow(d, e.off);
  else if (e.kind === 'wind') d.winds.push({ x: CONFIG.GATE_X, w: e.w, force: e.force });
  else if (e.kind === 'volley') { volley(d.rng, getHero(d).y, e.n, e.style, 62, getHero(d).v).bands.forEach((b) => band(d, b, cfg.warn)); music.sfx('warn'); }
  else if (e.kind === 'meteor') { d.meteors.push({ y: clamp(getHero(d).y + e.off, 120, 612), t: 0, warn: cfg.warn * 0.9, r: 17, grazed: false, phase: d.rng() * TAU }); }
  else if (e.kind === 'end') d.ending = true;
}
/** 流れ星の位置。右上から、予告の点を通って左下へ。 */
export function meteorAt(m) { const u = (m.t - m.warn) / 0.55; return { x: CONFIG.HERO_X + (1 - u) * 820, y: m.y - (1 - u) * 410, u }; }

export function resetFlock(d, { easy = false, seed = 1 } = {}) {
  const rng = random(seed);
  Object.assign(d, {
    easy, seed, rng, elapsed: 0, clock: 0, cursor: 0, stage: 1, distance: 0, points: 0, chain: 0, chainPulse: 0, lostChain: 0, lostChainT: 0, gauge: 0, nova: 0,
    runners: [], strays: [], gates: [], stars: [], items: [], foes: [], shots: [], bands: [], meteors: [], winds: [], allyShots: [], feathers: [], effects: [], popups: [], relics: {},
    stats: { graze: 0, maxChain: 0, kills: 0, stars: 0, arcs: 0, rescued: 0, hits: 0, lords: 0, soloLord: 0, cleanLord: 0, cleanStage: 0, nova: 0, dares: 0, forks: 0 },
    stageHits: 0, bossHits: 0, invuln: 0, shake: 0, leafT: 0, wind: 0, boss: null, ending: false, perch: null, perchIn: 0, ease: 1, title: 2.4, held: false, over: false, overT: 0, cause: null
  });
  const hero = { id: 0, type: 'hero', x: CONFIG.HERO_X, y: 360, tx: 0, ty: 0, v: 0, phase: rng() * TAU, fire: 0.5, flash: 0 }; d.runners.push(hero);
  for (const t of easy ? ['spark', 'round', 'leaf', 'ears', 'round'] : ['spark', 'round', 'ears']) d.runners.push(bird(d, t, CONFIG.HERO_X, 360));
  formation(d); for (const r of d.runners) if (r !== hero) { r.x = r.tx; r.y = r.ty; }
  d.plan = buildStage(1, easy, rng);
}
/** 門の近くの、いちばん近い穴の高さ。はぐれ鳥はここを通って戻る。 */
function passage(d, x, y) { const g = d.gates.find((q) => q.x - 40 < x && q.x + CONFIG.GATE_W + 260 > x) || null; if (!g) return y; const hs = holeRects(g, d.clock), h = hs.sort((a, b) => Math.abs((a.top + a.bottom) / 2 - y) - Math.abs((b.top + b.bottom) / 2 - y))[0]; return clamp(y, h.top + 30, h.bottom - 30); }

export const flockMode = {
  reset(state, options = {}) { state.modeData = {}; resetFlock(state.modeData, options); },
  press(state) { state.modeData.held = true; }, release(state) { state.modeData.held = false; },
  score(state) { return Math.floor(state.modeData.distance / 12) + state.modeData.points; },
  over(state) { return state.modeData.over && state.modeData.overT > 0.75; },
  update(state, step) {
    const d = state.modeData; fade(d, step);
    if (d.over) { d.overT += step; return; }
    if (d.perch) { d.perch.t += step; return; }
    d.ease = Math.min(1, d.ease + step / 0.7); const dt = step * lerp(0.25, 1, d.ease); // とまり木のあとは、ゆっくり動きだす
    const cfg = stageConfig(d.stage, d.easy), hero = getHero(d), speed = d.plan.speed, hy = CONFIG.HIT_Y * hitScale(d), hx = CONFIG.HIT_X * hitScale(d), wide = grazeRange(d);
    d.elapsed += dt; d.clock += dt; d.distance += speed * dt; d.invuln = Math.max(0, d.invuln - dt); d.title = Math.max(0, d.title - dt);
    if (!d.boss && !d.perchIn) while (d.cursor < d.plan.events.length && d.plan.events[d.cursor].at <= d.clock) run(d, d.plan.events[d.cursor++], cfg);
    if (d.ending && !d.gates.length && !d.foes.length && !d.bands.length && !d.meteors.length) { d.ending = false; startBoss(d); }
    if (d.perchIn > 0) { d.perchIn -= dt; if (d.perchIn <= 0) { d.perchIn = 0; d.perch = { cards: dealCards(d), t: 0 }; d.strays = []; d.held = false; music.sfx('perch'); return; } }
    // 先頭の鳥
    d.wind = 0; for (const w of d.winds) { w.x -= speed * dt; if (w.x < hero.x && w.x + w.w > hero.x) d.wind = w.force; } d.winds = d.winds.filter((w) => w.x + w.w > -20);
    hero.v = clamp(hero.v + ((d.held ? CONFIG.LIFT : CONFIG.FALL) + d.wind) * dt, CONFIG.MAX_UP, CONFIG.MAX_DOWN); hero.y += hero.v * dt;
    if (hero.y < CONFIG.TOP || hero.y > CONFIG.BOTTOM) { hero.y = clamp(hero.y, CONFIG.TOP, CONFIG.BOTTOM); hero.v = 0; }
    formation(d); const follow = 1 - Math.exp(-dt * 8); for (const r of d.runners) { r.flash = Math.max(0, r.flash - dt); if (r !== hero) { r.x = lerp(r.x, r.tx, follow); r.y = lerp(r.y, r.ty, follow); } }
    const leaves = countType(d, 'leaf'); if (leaves) { d.leafT += dt * (1 + 0.4 * (leaves - 1)); if (d.leafT >= 32) { d.leafT = 0; const t = pick(d.rng, ['spark', 'round', 'ears']); if (join(d, t)) { say(d, `${TYPES[t].name}が きた`, hero.x - 30, hero.y - 60, 1, 'plain'); music.sfx('join'); } } }
    // 門
    for (const g of d.gates) {
      g.x -= speed * dt; const holes = holeRects(g, d.clock); g.now = holes;
      if (g.x < hero.x + hx && g.x + CONFIG.GATE_W > hero.x - hx) {
        const h = holes.find((q) => hero.y > q.top && hero.y < q.bottom), room = h ? Math.min(hero.y - hy - h.top, h.bottom - hero.y - hy) : -1;
        if (room < 0) { g.hit = true; hurt(d, 'gate'); } else { if (room < g.near) { g.near = room; g.side = hero.y - h.top < h.bottom - hero.y ? h.top : h.bottom; } g.prize = h.prize; }
      } else if (!g.passed && g.x + CONFIG.GATE_W <= hero.x - hx) {
        g.passed = true; if (!g.hit) { link(d); gain(d, 100 + flockSize(d) * 5); if (g.prize) { d.stats.forks += 1; link(d, 2); } if (g.near < CONFIG.GRAZE_GATE + wide * 0.6) graze(d, hero.x, g.side, true); else music.sfx('gate', d.chain); }
      }
    }
    d.gates = d.gates.filter((g) => g.x > -CONFIG.GATE_W - 10);
    // 星・贈りもの・はぐれ鳥
    for (const s of d.stars) {
      s.x -= speed * dt; s.phase += dt * 5; if (s.ride) s.y = (holeRects(s.ride, d.clock)[0].top + holeRects(s.ride, d.clock)[0].bottom) / 2 + s.off;
      if (Math.hypot(s.x - hero.x, s.y - hero.y) < 30) { s.dead = true; d.stats.stars += 1; link(d); gain(d, 60 * (1 + relic(d, 'stars'))); charge(d, 5 * (1 + relic(d, 'stars'))); music.sfx('star', d.chain); d.effects.push({ type: 'twinkle', x: s.x, y: s.y, t: 0.35, life: 0.35 }); if (s.group && --s.group.left === 0 && s.group.all) { d.stats.arcs += 1; link(d, 3); const n = gain(d, 400); say(d, `ひとつなぎ ${n}`, hero.x + 100, hero.y - 50, 1, 'gold'); music.sfx('arc'); } }
      else if (s.x < hero.x - 40 && s.group) s.group.all = false;
    }
    d.stars = d.stars.filter((s) => !s.dead && s.x > -30);
    for (const i of d.items) { i.x -= speed * dt; i.phase += dt * 4; if (Math.hypot(i.x - hero.x, i.y - hero.y) < 40) { i.dead = true; if (i.type === 'bird') { if (join(d, i.bird, i.x, i.y)) say(d, `${TYPES[i.bird].name}が くわわった`, hero.x + 110, hero.y - 50, 1, 'plain'); music.sfx('join'); } else { charge(d, 60); const n = gain(d, 300); say(d, `金の羽 ${n}`, hero.x + 100, hero.y - 50, 0.9, 'gold'); music.sfx('arc'); } } }
    d.items = d.items.filter((i) => !i.dead && i.x > -40);
    for (const s of d.strays) {
      s.t += dt; s.phase += dt * 6; if (s.t < 0.75) { const u = s.t / 0.75, e = 1 - (1 - u) ** 2; s.x = lerp(s.x0, s.to, e); s.y = lerp(s.y0, s.ty, e) - Math.sin(u * Math.PI) * 60; }
      else { s.x -= (relic(d, 'call') ? 260 : 400 + Math.min(160, d.stage * 14)) * dt; s.y = lerp(s.y, passage(d, s.x, s.ty + Math.sin(s.phase * 0.35) * 34), 1 - Math.exp(-dt * 7)); }
      if (s.t > 0.4 && Math.hypot(s.x - hero.x, s.y - hero.y) < 42) { s.dead = true; d.stats.rescued += 1; join(d, s.type, s.x, s.y); link(d, 3); gain(d, 150); say(d, 'おかえり', hero.x + 80, hero.y - 50, 0.9, 'plain'); music.sfx('join'); }
    }
    d.strays = d.strays.filter((s) => !s.dead && s.x > -40);
    // 敵
    for (const e of d.foes) {
      e.t += dt; e.phase += dt; e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 'imp') {
        const leave = e.t > 5.2 || d.ending && e.t > 4; e.x = leave ? e.x + 420 * dt : lerp(e.x, e.hold, 1 - Math.exp(-dt * 3.2)); e.y = lerp(e.y, e.ty + Math.sin(e.t * 1.6) * 34, 1 - Math.exp(-dt * 5));
        if (!leave) { e.fire -= dt; e.warn = clamp(1 - e.fire / 0.55, 0, 1); if (e.fire <= 0) { const a = Math.atan2(hero.y - e.y, hero.x - e.x), n = e.volley; for (let i = 0; i < n; i += 1) shoot(d, e.x - 18, e.y, a + (i - (n - 1) / 2) * 0.2, cfg.shot, 8, 'gem'); e.fire = 1.25 * (d.easy ? 1.3 : 1); e.warn = 0; music.sfx('shot'); } } else { e.warn = 0; if (e.x > 1400) e.dead = true; }
      } else if (e.state === 'come') { e.x = lerp(e.x, 1165, 1 - Math.exp(-dt * 8)); e.ty = clamp(hero.y + e.off, 120, 612); e.y = lerp(e.y, e.ty, 1 - Math.exp(-dt * 7)); if (e.t > 0.5) { e.state = 'lock'; e.t = 0; music.sfx('lock'); } }
      else if (e.state === 'lock') { const w = cfg.warn * 0.62; e.warn = clamp(e.t / w, 0, 1); e.x += 26 * dt; if (e.t > w) { e.state = 'go'; e.vx = -(900 + Math.min(260, d.stage * 28)) * (d.easy ? 0.85 : 1); music.sfx('dash'); } }
      else { e.x += e.vx * dt; if (e.x < -80) e.dead = true; }
      const q = Math.hypot(e.x - hero.x, e.y - hero.y); if (q < e.r + hy) { hurt(d, e.kind); if (e.kind === 'imp') e.dead = true; e.grazed = true; } else if (!e.grazed && q < e.r + hy + CONFIG.GRAZE_SHOT + wide && e.x < hero.x + 6) { e.grazed = true; if (d.invuln <= 0) graze(d, (e.x + hero.x) / 2, (e.y + hero.y) / 2); }
    }
    for (const p of d.shots) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.phase += dt * 8;
      if (d.gates.some((g) => p.x > g.x && p.x < g.x + CONFIG.GATE_W && !g.now?.some((h) => p.y > h.top && p.y < h.bottom))) { p.dead = true; d.effects.push({ type: 'tick', x: p.x, y: p.y, t: 0.25, life: 0.25 }); continue; } // 門は弾も止める
      const q = Math.hypot(p.x - hero.x, p.y - hero.y); if (q < p.r + hy - 1) { p.dead = true; hurt(d, 'shot'); } else if (!p.grazed && q < p.r + hy + CONFIG.GRAZE_SHOT + wide && p.x < hero.x + 8) { p.grazed = true; if (d.invuln <= 0) graze(d, (p.x + hero.x) / 2, (p.y + hero.y) / 2); }
    }
    d.shots = d.shots.filter((p) => !p.dead && p.x > -40 && p.x < 1400 && p.y > -40 && p.y < 760).slice(-90);
    for (const b of d.bands) {
      b.t += dt; const live = b.t >= b.warn && b.t < b.warn + b.live, q = Math.abs(hero.y - b.y) - b.half; if (live && !b.heard) { b.heard = true; music.sfx(b.style); d.shake = Math.max(d.shake, 0.12); }
      if (live && q < hy - 3 && !b.hit) { b.hit = true; hurt(d, b.style); } else if (live && !b.hit && !b.grazed && q < hy + 26 + wide) { b.grazed = true; if (d.invuln <= 0) graze(d, hero.x, b.y + Math.sign(hero.y - b.y) * b.half); }
    }
    d.bands = d.bands.filter((b) => b.t < b.warn + b.live + 0.25);
    for (const m of d.meteors) { m.t += dt; if (m.t < m.warn) continue; const p = meteorAt(m), q = Math.hypot(p.x - hero.x, p.y - hero.y); if (!m.heard) { m.heard = true; music.sfx('meteor'); } if (q < m.r + hy) { m.dead = true; hurt(d, 'meteor'); } else if (!m.grazed && p.u > 0.98 && q < m.r + hy + 40 + wide) { m.grazed = true; if (d.invuln <= 0) graze(d, (p.x + hero.x) / 2, (p.y + hero.y) / 2); } }
    d.meteors = d.meteors.filter((m) => !m.dead && (m.t < m.warn || meteorAt(m).u < 1.6));
    // 味方のひのこ
    const target = d.boss && d.boss.x < 1300 && d.boss.dash?.state !== 'go' ? d.boss : d.foes.filter((e) => !e.dead && e.x < 1300 && e.x > hero.x + 40).sort((a, b) => a.x - b.x)[0];
    for (const r of d.runners) { if (r !== hero && r.type !== 'spark') continue; r.fire -= dt; if (r.fire > 0 || !target) continue; r.fire = r === hero ? 0.8 : 0.72; const a = Math.atan2(target.y - r.y, target.x - r.x); d.allyShots.push({ x: r.x + 12, y: r.y, vx: Math.cos(a) * 780, vy: Math.sin(a) * 780, r: 7, damage: 1, tier: r === hero ? 1 : 2 }); }
    for (const s of d.allyShots) {
      s.x += s.vx * dt; s.y += s.vy * dt; if (d.boss && Math.hypot(s.x - d.boss.x, s.y - d.boss.y) < 70) { s.dead = true; d.boss.hp -= s.damage; d.boss.flash = 0.14; d.effects.push({ type: 'tick', x: s.x, y: s.y, t: 0.25, life: 0.25 }); continue; }
      const e = d.foes.find((q) => !q.dead && Math.hypot(s.x - q.x, s.y - q.y) < q.r + s.r); if (e) { s.dead = true; e.hp -= s.damage; e.flash = 0.14; if (e.hp <= 0) kill(d, e); else d.effects.push({ type: 'tick', x: s.x, y: s.y, t: 0.25, life: 0.25 }); }
    }
    d.allyShots = d.allyShots.filter((s) => !s.dead && s.x < 1400 && s.y > -40 && s.y < 760); d.foes = d.foes.filter((e) => !e.dead);
    for (const f of d.feathers) { f.t += dt / 0.38; if (d.boss) { f.x = lerp(f.x, d.boss.x, clamp(f.t * f.t, 0, 1)); f.y = lerp(f.y, d.boss.y, clamp(f.t * f.t, 0, 1)); if (f.t >= 1) { d.boss.hp -= 2; d.boss.flash = 0.14; } } } d.feathers = d.feathers.filter((f) => f.t < 1);
    if (d.boss) updateBoss(d, dt, cfg);
  }
};
function fade(d, dt) {
  d.shake = Math.max(0, d.shake - dt); d.chainPulse = Math.max(0, d.chainPulse - dt * 5); d.lostChainT = Math.max(0, d.lostChainT - dt);
  for (const e of d.effects) e.t -= dt; d.effects = d.effects.filter((e) => e.t > 0).slice(-120); for (const p of d.popups) p.t -= dt; d.popups = d.popups.filter((p) => p.t > 0).slice(-16);
}

/* -------------------------------------------------------------- 昼と夜 ---- */
// 幕は拍にのって来る。S=前と同じ色 X=反対の色 F=霧 M=鏡(ぬけると色が変わる) .=休み。1文字が半拍。
const PHRASES = [
  ['X...X...', 'X...S...', 'S...X...'],
  ['X.S.X...', 'X...X.S.', 'S.X...X.'],
  ['X.X.S.X.', 'F...X.X.', 'X.S.X.X.', 'X.F...X.'],
  ['X.X.X.S.', 'M...X.X.', 'F...XS..', 'X.X..X.X'],
  ['XX..X.X.', 'X.M...XS', 'F...X.X.', 'X.XX..X.', 'M...XX..'],
  ['XX.X.XX.', 'X.XX.X.X', 'M..X.XX.', 'F...XX.X', 'XSX.X.M.'],
  ['XXX.XX.X', 'X.XXX.X.', 'M..XX.XX', 'F..X.XXX', 'XX.M..XX'],
  ['XXXXX.X.', 'XX.XXXX.', 'M..XXXX.', 'F..XXX.X', 'XSXX.XXX']
];
export const PHASE_NAMES = Object.freeze(['夜明け', '朝', '昼さがり', '夕まぐれ', '宵', '真夜中', '丑三つ', '星の底']);
export const phaseBpm = (level) => Math.min(270, 116 + level * 11);
export const phaseSpeed = (level) => Math.min(1120, 540 + level * 58);
export function phaseX(d, wall) { return CONFIG.PHASE_X + (wall.beat - d.beat) * 60 / d.bpm * d.speed; }
function addPhrase(d) {
  const lv = d.planLevel, set = PHRASES[Math.min(PHRASES.length - 1, lv)], prev = PHRASES[Math.max(0, Math.min(PHRASES.length - 1, lv) - 1)], text = pick(d.rng, d.rng() < 0.25 ? prev : set);
  [...text].forEach((ch, i) => { if (ch === '.') return; const beat = d.planBeat + i / 2; if (ch === 'X') d.planLight = !d.planLight; if (ch === 'M') { d.walls.push({ beat, kind: 'mirror', id: nextId++ }); d.planLight = !d.planLight; return; } if (ch === 'F') { d.walls.push({ beat, kind: 'fog', id: nextId++ }); d.planLight = d.rng() < 0.5; return; } d.walls.push({ beat, kind: 'wall', light: d.planLight, id: nextId++ }); });
  d.planBeat += 4; if (d.planBeat % CONFIG.PHASE_LEVEL_BEATS === 0) { d.planLevel += 1; d.planBeat += 4; }
}
function phaseLink(d, n = 1) { const a = Math.floor(d.chain / 60); d.chain += n; d.stats.maxChain = Math.max(d.stats.maxChain, d.chain); d.chainPulse = 1; if (Math.floor(d.chain / 60) > a && d.lives < CONFIG.PHASE_LIVES) { d.lives += 1; d.popups.push({ text: '羽が ひとつ もどった', x: 640, y: 200, t: 1.4, life: 1.4, tone: 'big' }); music.sfx('join'); } }
export const phaseMultiplier = (d) => Math.min(CONFIG.MULT_CAP, 1 + Math.floor(d.chain / 5) * 0.2);
export function resetPhase(d, { seed = 1 } = {}) {
  Object.assign(d, { seed, rng: random(seed), elapsed: 0, beat: 0, bpm: phaseBpm(0), speed: phaseSpeed(0), level: 0, stage: 1, planLevel: 0, planBeat: 4, planLight: true, light: true, lives: CONFIG.PHASE_LIVES, invuln: 0, walls: [], effects: [], popups: [], points: 0, distance: 0, chain: 0, chainPulse: 0, lostChain: 0, lostChainT: 0, ring: 0, shake: 0, lastFlip: -9, over: false, overT: 0, title: 2.6, seen: {}, tip: null, tipT: 0, stats: { maxChain: 0, just: 0, passed: 0, fog: 0 } });
}
function phaseHurt(d) { if (d.invuln > 0) return; d.lives -= 1; d.invuln = CONFIG.PHASE_INVULN; d.lostChain = d.chain; d.lostChainT = 1; d.chain = 0; d.shake = 0.28; music.sfx(d.lives > 0 ? 'hurt' : 'fall'); if (d.lives <= 0) { d.over = true; d.overT = 0; } }
export const phaseMode = {
  reset(state, options = {}) { state.modeData = {}; resetPhase(state.modeData, options); },
  release() {}, score(state) { return Math.floor(state.modeData.points + state.modeData.distance / 12); }, over(state) { return state.modeData.over && state.modeData.overT > 0.75; },
  press(state) {
    const d = state.modeData; if (d.over) return; d.light = !d.light; d.ring = 1; d.lastFlip = d.elapsed; music.sfx(d.light ? 'day' : 'night');
    const fog = d.walls.find((w) => w.kind === 'fog' && !w.done && phaseX(d, w) > CONFIG.PHASE_X - 30); if (fog && (fog.beat - d.beat) * 60 / d.bpm < CONFIG.PHASE_FOG) { fog.done = true; fog.gone = 0.001; d.stats.fog += 1; phaseLink(d, 2); d.points += Math.round(150 * phaseMultiplier(d)); d.popups.push({ text: '霧が はれた', x: 420, y: 250, t: 0.8, life: 0.8, tone: 'gold' }); }
  },
  update(state, dt) {
    const d = state.modeData; fade(d, dt); if (d.over) { d.overT += dt; return; }
    d.elapsed += dt; d.invuln = Math.max(0, d.invuln - dt); d.ring = Math.max(0, d.ring - dt * 2.2); d.title = Math.max(0, d.title - dt); d.tipT = Math.max(0, d.tipT - dt);
    const level = Math.floor(d.beat / (CONFIG.PHASE_LEVEL_BEATS + 4)); if (level !== d.level) { d.level = level; d.stage = level + 1; d.title = 2.2; music.stage(level + 1); }
    d.bpm = lerp(d.bpm, phaseBpm(d.level), 1 - Math.exp(-dt * 3)); d.speed = lerp(d.speed, phaseSpeed(d.level), 1 - Math.exp(-dt * 3)); d.beat += dt * d.bpm / 60; d.distance += d.speed * dt;
    while (d.planBeat < d.beat + 10) addPhrase(d);
    for (const w of d.walls) {
      if (w.gone) { w.gone += dt; continue; } if (w.done) continue; const x = phaseX(d, w);
      if (x < 1200 && w.kind !== 'wall' && !d.seen[w.kind]) { d.seen[w.kind] = true; d.tip = w.kind; d.tipT = 2.4; }
      if (x < CONFIG.PHASE_X + CONFIG.PHASE_HALF + CONFIG.PHASE_WALL / 2 && x > CONFIG.PHASE_X - CONFIG.PHASE_HALF - CONFIG.PHASE_WALL / 2) {
        if (w.kind === 'mirror') { if (!w.used && x <= CONFIG.PHASE_X) { w.used = true; d.light = !d.light; d.ring = 0.8; music.sfx('mirror'); } }
        else if (w.kind === 'fog' || w.light !== d.light) { w.done = true; w.gone = 0.001; phaseHurt(d); }
        else if (!w.near) w.near = d.elapsed - d.lastFlip;
      } else if (x <= CONFIG.PHASE_X - CONFIG.PHASE_HALF - CONFIG.PHASE_WALL / 2) {
        w.done = true; d.stats.passed += 1; phaseLink(d); d.points += Math.round(100 * phaseMultiplier(d));
        if (w.kind === 'wall' && w.near < CONFIG.PHASE_JUST) { d.stats.just += 1; phaseLink(d); const n = Math.round(80 * phaseMultiplier(d)); d.points += n; d.popups.push({ text: `きわどい ${n}`, x: 400, y: 280, t: 0.7, life: 0.7, tone: 'gold' }); music.sfx('graze', d.chain); } else music.sfx('gate', d.chain);
      }
    }
    d.walls = d.walls.filter((w) => phaseX(d, w) > -80 && !(w.gone > 0.4));
  }
};
export const modes = Object.freeze({ flock: flockMode, phase: phaseMode });
