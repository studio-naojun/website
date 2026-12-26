// FLOCK RUNNER ことりの渡り：遊びの中身。描画・音・入力を持たないので、Nodeでもそのまま動く。
// 数値と処理順は初代 v0.22.0 と同じ。変えるときは tests/flock-runner.test.mjs も見直す。
const SILENT = { setStage() {}, setBoss() {}, setFever() {}, sfx() {} };
let music = SILENT;
export function bindMusic(player) { music = player || SILENT; }

export const CONFIG = Object.freeze({
  W: 1280, H: 720, STEP: 1 / 60, MAX_DT: 0.1,
  COUNTDOWN: 3, RESULT_DELAY: 0.3,
  FLOCK_SIZE: 20, START_COMPANIONS: 5, EASY_START_COMPANIONS: 7,
  HERO_X: 310, TOP: 88, BOTTOM: 640,
  LIFT: -1120, FALL: 760, MAX_UP: -340, MAX_DOWN: 300,
  STAGE_SECONDS: 15,
  GATE_X: 1360, GATE_W: 92, GATE_INTERVAL_MIN: 0.82, GATE_INTERVAL_START: 1.42,
  GAP_START: 238, GAP_MIN: 160,
  SPEED_START: 370, SPEED_STEP: 38, SPEED_CAP: 690,
  INVULN: 0.72,
  MAX_GATES: 7, MAX_ENEMIES: 8, MAX_PROJECTILES: 44,
  MAX_ALLY_SHOTS: 48, MAX_ITEMS: 9, MAX_EFFECTS: 120, MAX_POPUPS: 26,
  BOSS_EVERY: 5, BOSS_HP_BASE: 36, BOSS_HP_STEP: 27,
  BOSS_TARGET_SECONDS: 12.5, BOSS_TARGET_STEP: 1.8,
  POST_BOSS_SPEED_BOOST: 0.14, POST_BOSS_GATE_RATE: 0.82, POST_BOSS_ENEMY_RATE: 0.72,
  POST_BOSS_SHOT_BOOST: 0.18, POST_BOSS_HP_BONUS: 2, POST_BOSS_GAP_PENALTY: 12,
  DOUBLE_TAP_MS: 300,
  NOVA_MAX: 3, SHIELD_MAX: 6,
  COMBO_FEVER: 15, STAR_GATE_CHANCE: 0.35, STAR_ENEMY_CHANCE: 0.2, MAX_DANGER_STARS: 14,
  DRAFT_SECONDS: 8, GIMMICK_CHANCE: 0.6, GIMMICK_GRACE: 3,
  PHASE_HERO_X: 280, PHASE_WALL_WIDTH: 40, PHASE_LIVES: 3, PHASE_INVULN: 1.2,
  PHASE_SPEED_START: 360, PHASE_SPEED_MAX: 680, PHASE_RAMP_SECONDS: 90,
  PHASE_INTERVAL_START: 1.8, PHASE_INTERVAL_MIN: 0.9, PHASE_STAGE_SECONDS: 30,
  PHASE_GRAY_CHANCE: 0.2, PHASE_GRAY_RANGE: 1280 / 3,
  LEAF_RECRUIT_SECONDS: 10, SEED_DOUBLE_CHANCE: 0.08,
  SEED_DELAY_MIN: 4.5, SEED_DELAY_MAX: 13
});

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const chance = (p) => Math.random() < p;
export const TAU = Math.PI * 2;
export const TYPES = Object.freeze({
  hero: Object.freeze({ name: 'ルミ', role: '群れの先導' }),
  leaf: Object.freeze({ name: 'リーフ', role: 'なかまを呼ぶ鳥' }),
  ears: Object.freeze({ name: 'ミミ', role: '見張りの鳥' }),
  spark: Object.freeze({ name: 'キラ', role: 'ひのこの鳥' }),
  round: Object.freeze({ name: 'マル', role: 'まもりの鳥' })
});

export const THEMES = Object.freeze([
  Object.freeze({ glow: '#8ff0b4', name: '朝もやの森', root: 261.63, tempo: 148 }),
  Object.freeze({ glow: '#ffd279', name: '夕やけの里', root: 293.66, tempo: 156 }),
  Object.freeze({ glow: '#78d8ff', name: '水かがみの空', root: 329.63, tempo: 164 }),
  Object.freeze({ glow: '#ff9ecb', name: '花火の夜', root: 349.23, tempo: 172 }),
  Object.freeze({ glow: '#d9a8ff', name: '星ふる峰', root: 392.0, tempo: 180 })
]);
export function stageNumber(elapsed) { return Math.floor(elapsed / CONFIG.STAGE_SECONDS) + 1; }
export function stageTheme(stage) { return THEMES[(stage - 1) % THEMES.length]; }
export function postBossTier(stage) { return Math.floor((stage - 1) / CONFIG.BOSS_EVERY); }
export function stageConfig(stage, easy = false) {
  const k = stage - 1;
  const tier = postBossTier(stage);
  const speedScale = easy ? 0.82 : 1;
  const gapBonus = easy ? 52 : 0;
  const enemyScale = easy ? 1.38 : 1;
  const speedBase = (CONFIG.SPEED_START + k * CONFIG.SPEED_STEP) * speedScale * (1 + tier * CONFIG.POST_BOSS_SPEED_BOOST);
  const gapBase = CONFIG.GAP_START - k * 10 - tier * CONFIG.POST_BOSS_GAP_PENALTY;
  const gateRate = Math.pow(CONFIG.POST_BOSS_GATE_RATE, tier);
  const enemyRate = Math.pow(CONFIG.POST_BOSS_ENEMY_RATE, tier);
  return {
    speed: Math.min(CONFIG.SPEED_CAP + tier * 45, speedBase),
    gap: Math.max(CONFIG.GAP_MIN - tier * 8, gapBase) + gapBonus,
    interval: Math.max(0.62, Math.max(CONFIG.GATE_INTERVAL_MIN, CONFIG.GATE_INTERVAL_START - k * 0.07) * gateRate) * (easy ? 1.18 : 1),
    enemyInterval: Math.max(0.85, Math.max(1.35, 3.35 - k * 0.2) * enemyRate) * enemyScale,
    enemyHp: Math.max(1, 2 + Math.floor(k / 2) + tier * CONFIG.POST_BOSS_HP_BONUS - (easy ? 1 : 0)),
    shotSpeed: (260 + k * 24) * (easy ? 0.72 : 1) * (1 + tier * CONFIG.POST_BOSS_SHOT_BOOST),
    itemChance: easy ? 0.38 : 0.24,
    bossHpScale: easy ? 0.82 : 1,
    bossFireScale: easy ? 1.32 : 1,
    bossSpawnScale: easy ? 1.35 : 1
  };
}

export function makeRunner(index, easy = false) {
  const type = index === 0 ? 'hero' : ['leaf', 'ears', 'spark', 'round'][(index - 1) % 4];
  const startCount = easy ? CONFIG.EASY_START_COMPANIONS : CONFIG.START_COMPANIONS;
  return {
    index, type,
    alive: index === 0 || index <= startCount,
    x: CONFIG.HERO_X - (index % 5) * 29 - Math.floor(index / 5) * 12,
    y: 360 + (index % 4 - 1.5) * 31,
    tx: 0, ty: 0, v: 0, phase: rand(0, TAU), fire: rand(0.1, 0.7), flash: 0
  };
}

export function getHero(data) { return data.runners[0]; }
export function companions(data) { return Array.isArray(data?.runners) ? data.runners.filter((runner) => runner.alive && runner.index > 0) : []; }
export function hasType(data, type) { return Array.isArray(data?.runners) && data.runners.some((runner) => runner.alive && runner.type === type); }
export function aliveCount(data) { return Array.isArray(data?.runners) ? data.runners.filter((runner) => runner.alive).length : 0; }
export function countType(data, type) { return Array.isArray(data?.runners) ? data.runners.filter((runner) => runner.alive && runner.type === type).length : 0; }
export function missingCompanions(data) { return Math.max(0, CONFIG.FLOCK_SIZE - 1 - companions(data).length); }
export function companionNeedRatio(data) { return missingCompanions(data) / (CONFIG.FLOCK_SIZE - 1); }
export function seedDropChance(data) { return 0.16 + companionNeedRatio(data) * 0.44; }
export function nextSeedDelay(data) {
  const ratio = companionNeedRatio(data);
  return lerp(CONFIG.SEED_DELAY_MAX, CONFIG.SEED_DELAY_MIN, ratio) * rand(0.82, 1.18) * (data.easy ? 0.88 : 1);
}
export function sparkTier(data) {
  const count = countType(data, 'spark');
  return count >= 5 ? 3 : count >= 3 ? 2 : count >= 1 ? 1 : 0;
}
export function attackProfile(data) {
  const tier = sparkTier(data);
  if (tier === 3) return { tier, interval: 0.58, speed: 760, damage: 4, radius: 13, beam: true };
  if (tier === 2) return { tier, interval: 0.4, speed: 520, damage: 2, radius: 8, beam: false };
  return { tier, interval: 0.62, speed: 455, damage: 1, radius: 5, beam: false };
}

export function bossCombatProfile(data) {
  const cfg = stageConfig(data.stage, data.easy);
  const cycle = Math.floor((data.stage - 1) / CONFIG.BOSS_EVERY);
  const attack = attackProfile(data);
  const emitters = 1 + countType(data, 'spark');
  const dps = Math.max(1, emitters * attack.damage / attack.interval);
  const endurance = CONFIG.BOSS_TARGET_SECONDS + cycle * CONFIG.BOSS_TARGET_STEP;
  const floorHp = CONFIG.BOSS_HP_BASE + cycle * CONFIG.BOSS_HP_STEP;
  const hp = Math.round((floorHp + dps * endurance) * cfg.bossHpScale);
  return { hp, dps, endurance, cycle, emitters, tier: attack.tier };
}


export function comboMultiplier(data) {
  const base = data.fever ? 3 : Math.min(3, 1 + Math.floor((data.combo || 0) / 5) * 0.5);
  return data.gimmick === 'speed' ? base + 0.5 : base;
}
export function addCombo(data, amount = 1) {
  const before = data.combo || 0;
  data.combo = before + amount;
  if (!data.fever && data.combo >= CONFIG.COMBO_FEVER) {
    data.fever = true;
    data.popups.push({ text: 'FEVER!', x: 640, y: 180, t: 1.5, color: stageTheme(data.stage).glow });
    music.setFever(true);
    music.sfx('fever');
  }
}
export function resetCombo(data) {
  if ((data.combo || 0) > 0) data.comboFade = 0.8;
  data.combo = 0;
  if (data.fever) music.setFever(false);
  data.fever = false;
}
export function addScore(data, base, multiplied = true) {
  const amount = Math.round(base * (multiplied ? comboMultiplier(data) : 1));
  data.score += amount;
  return amount;
}
export function effectiveItemChance(data, cfg) { return Math.min(0.6, cfg.itemChance * (data.fever ? 1.5 : 1)); }
export function spawnDangerStar(data, x, y) {
  if (!Array.isArray(data.dangerStars) || data.dangerStars.length >= CONFIG.MAX_DANGER_STARS) return;
  data.dangerStars.push({ x, y, phase: rand(0, TAU), dead: false });
}
export function draftPairs() {
  return [
    [{ label: 'キラ +2', type: 'spark', count: 2 }, { label: 'マル +1', type: 'round', count: 1 }],
    [{ label: 'リーフ +1', type: 'leaf', count: 1 }, { label: 'タネ なかま +2', type: 'seed', count: 2 }],
    [{ label: 'ミミ +2', type: 'ears', count: 2 }, { label: 'ほしかぜ +1', type: 'nova', count: 1 }],
    [{ label: 'マル +1  キラ +1', type: 'mixed', count: 1 }, { label: 'スコア +500', type: 'score', count: 500 }]
  ];
}
export const LIVE_DRAFT_RECTS = Object.freeze([
  Object.freeze({ x: 185, y: 566, w: 430, h: 118 }),
  Object.freeze({ x: 665, y: 566, w: 430, h: 118 })
]);
const pointInRect = (point, rect) => point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
export function draftChoiceAtPoint(point) { return LIVE_DRAFT_RECTS.findIndex((rect) => pointInRect(point, rect)); }
export function prepareDraft(data) {
  const pairs = draftPairs();
  let index = Math.floor(Math.random() * pairs.length);
  if (pairs.length > 1 && index === data.lastDraftPair) index = (index + 1) % pairs.length;
  data.lastDraftPair = index;
  data.draftPair = pairs[index];
  data.draftTimer = CONFIG.DRAFT_SECONDS;
}
export function reviveWithOverflow(data, type, count) {
  const revived = type === 'seed' ? revive(data, count) : reviveType(data, type, count);
  const overflow = count - revived;
  if (overflow > 0) data.score += overflow * 250;
  return revived;
}
export function applyDraftChoice(data, index) {
  if (!Array.isArray(data.draftPair)) return false;
  const choice = data.draftPair[index] || data.draftPair[0];
  if (choice.type === 'mixed') { reviveWithOverflow(data, 'round', 1); reviveWithOverflow(data, 'spark', 1); }
  else if (choice.type === 'nova') { if (data.nova < CONFIG.NOVA_MAX) data.nova += 1; else data.score += 250; }
  else if (choice.type === 'score') data.score += choice.count;
  else reviveWithOverflow(data, choice.type, choice.count);
  data.popups.push({ text: choice.label, x: 640, y: 180, t: 1.4, color: '#fff09a' });
  data.draftPair = null;
  data.draftTimer = 0;
  return true;
}
export function activateGimmick(data) {
  data.gimmick = null; data.gimmickBanner = 0; data.gimmickGrace = 0;
  if (data.stage < 2 || data.stage % CONFIG.BOSS_EVERY === 0) return;
  if (!chance(CONFIG.GIMMICK_CHANCE)) return;
  const pool = ['wind','shadow','reverse','speed'].filter((value) => value !== data.lastGimmick);
  data.gimmick = pool[Math.floor(Math.random() * pool.length)];
  data.lastGimmick = data.gimmick;
  data.gimmickBanner = data.gimmick === 'reverse' ? 3 : 1.7;
  data.gimmickGrace = data.gimmick === 'reverse' ? CONFIG.GIMMICK_GRACE : 0;
  if (data.gimmick === 'reverse') data.invuln = Math.max(data.invuln, CONFIG.GIMMICK_GRACE);
}
export function gimmickName(value) { return ({ wind: '風の渡り道', shadow: '月がくれ', reverse: 'さかさ風', speed: '追い風' })[value] || ''; }

export function followerTargets(data) {
  const hero = getHero(data);
  let normalIndex = 0;
  let roundIndex = 0;
  let earsIndex = 0;
  for (const runner of data.runners) {
    if (!runner.alive || runner.index === 0 || runner.diveTarget) continue;
    if (runner.type === 'round') {
      runner.tx = hero.x + 55 + Math.floor(roundIndex / 3) * 18;
      runner.ty = hero.y + (roundIndex % 3 - 1) * 34;
      roundIndex += 1;
      continue;
    }
    if (runner.type === 'ears') {
      runner.tx = hero.x + 10 + Math.floor(earsIndex / 2) * 12;
      runner.ty = hero.y + (earsIndex % 2 ? 43 : -43);
      earsIndex += 1;
      continue;
    }
    const row = Math.floor(normalIndex / 5);
    const col = normalIndex % 5;
    runner.tx = hero.x - 58 - col * 36 - row * 13;
    runner.ty = hero.y + (row - 1.5) * 33 + (col % 2 ? 13 : -13);
    normalIndex += 1;
  }
}

export function heroHitbox(data) {
  const hero = getHero(data);
  return { x: hero.x - 14, y: hero.y - 18, w: 28, h: 36 };
}

export function intersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function gateRects(gate) {
  return [
    { x: gate.x, y: 0, w: gate.w, h: gate.top },
    { x: gate.x, y: gate.bottom, w: gate.w, h: CONFIG.H - gate.bottom }
  ];
}

export function spawnGate(data) {
  const cfg = stageConfig(data.stage, data.easy);
  const half = cfg.gap / 2;
  const center = clamp(data.safeCenter + rand(-105, 105), CONFIG.TOP + half, CONFIG.BOTTOM - half);
  data.safeCenter = clamp(lerp(data.safeCenter, center, 0.68), CONFIG.TOP + half, CONFIG.BOTTOM - half);
  const gate = { x: CONFIG.GATE_X, w: CONFIG.GATE_W, top: data.safeCenter - half, bottom: data.safeCenter + half, passed: false };
  data.gates.push(gate);
  if (chance(CONFIG.STAR_GATE_CHANCE)) {
    const nearTop = chance(0.5);
    spawnDangerStar(data, gate.x + gate.w * 0.5, nearTop ? gate.top + 10 : gate.bottom - 10);
  }
}

export function spawnEnemy(data, kind = null) {
  const cfg = stageConfig(data.stage, data.easy);
  const enemyKind = kind || (chance(0.56) ? 'caster' : 'charger');
  const charger = enemyKind === 'charger';
  const hp = charger ? cfg.enemyHp + 1 : cfg.enemyHp;
  const enemy = {
    kind: enemyKind,
    x: 1360,
    y: rand(145, 575),
    vx: charger ? -cfg.speed * 0.36 : -cfg.speed * 0.2,
    hp, maxHp: hp,
    fire: rand(0.85, 1.55),
    r: charger ? 27 : 23,
    phase: rand(0, TAU),
    dead: false,
    charge: 0,
    flash: 0
  };
  data.enemies.push(enemy);
  if (chance(CONFIG.STAR_ENEMY_CHANCE)) spawnDangerStar(data, enemy.x + 40, enemy.y);
}

export function fireEnemy(data, enemy) {
  const hero = getHero(data);
  const dx = hero.x - enemy.x;
  const dy = hero.y - enemy.y;
  const length = Math.hypot(dx, dy) || 1;
  const cfg = stageConfig(data.stage, data.easy);
  data.projectiles.push({
    x: enemy.x - 20, y: enemy.y,
    vx: dx / length * cfg.shotSpeed, vy: dy / length * cfg.shotSpeed,
    r: enemy.kind === 'charger' ? 10 : 8,
    style: enemy.kind === 'charger' ? 'ember' : 'gem',
    enemy: true, dead: false, phase: rand(0, TAU), source: enemy
  });
}

export function spawnItem(data, type, x = 1320, y = rand(155, 565)) {
  data.items.push({ type, x, y, r: 20, phase: rand(0, TAU), dead: false });
}

export function chooseSacrifice(data) {
  const living = companions(data).filter((runner) => runner.type !== 'round' && !runner.diveTarget);
  return living[0] || null;
}

export function reviveType(data, type, count = 1) {
  let revived = 0;
  for (const runner of data.runners) {
    if (!runner.alive && runner.type === type && revived < count) {
      runner.alive = true;
      runner.diveTarget = null;
      runner.diveTimer = 0;
      runner.x = getHero(data).x - 30;
      runner.y = getHero(data).y + rand(-35, 35);
      runner.flash = 1;
      revived += 1;
    }
  }
  return revived;
}

export function absorbWithMaru(data, x = getHero(data).x + 55, y = getHero(data).y) {
  const maru = data.runners.find((runner) => runner.alive && runner.type === 'round');
  if (!maru) return false;
  maru.alive = false;
  data.invuln = 0.38;
  data.popups.push({ text: 'マルが まもった', x, y: y - 48, t: 1.05, color: '#d9c2ff' });
  data.effects.push({ type: 'shieldHit', x, y, t: 0.65 });
  data.effects.push({ type: 'round', x: maru.x, y: maru.y, t: 0.9 });
  return true;
}

export function projectileHitsMaruBarrier(data, projectile) {
  if (countType(data, 'round') <= 0) return false;
  const hero = getHero(data);
  return Math.hypot(projectile.x - (hero.x + 55), projectile.y - hero.y) < projectile.r + 43;
}

export function tryMimiIntercept(data, projectile) {
  const mimi = data.runners.find((runner) => runner.alive && runner.type === 'ears' && !runner.diveTarget && Math.hypot(projectile.x - runner.x, projectile.y - runner.y) < projectile.r + 48);
  if (!mimi) return false;
  const target = projectile.source && (projectile.source === data.boss || !projectile.source.dead)
    ? projectile.source
    : data.enemies.find((enemy) => !enemy.dead) || data.boss;
  if (!target) return false;
  projectile.dead = true;
  mimi.diveTarget = target;
  mimi.diveTimer = 2.2;
  mimi.flash = 1;
  data.popups.push({ text: 'ミミ とびだす！', x: mimi.x + 42, y: mimi.y - 42, t: 1.15, color: '#b9d8ff' });
  data.effects.push({ type: 'ears', x: mimi.x, y: mimi.y, t: 0.9 });
  return true;
}

export function updateMimiDives(data, dt) {
  for (const mimi of data.runners) {
    if (!mimi.alive || mimi.type !== 'ears' || !mimi.diveTarget) continue;
    let target = mimi.diveTarget;
    if (target !== data.boss && target.dead) target = data.enemies.find((enemy) => !enemy.dead) || data.boss;
    if (!target) {
      mimi.diveTarget = null;
      continue;
    }
    mimi.diveTarget = target;
    mimi.diveTimer -= dt;
    const dx = target.x - mimi.x;
    const dy = target.y - mimi.y;
    const length = Math.hypot(dx, dy) || 1;
    mimi.x += dx / length * 920 * dt;
    mimi.y += dy / length * 920 * dt;
    if (length < (target === data.boss ? 78 : target.r + 18) || mimi.diveTimer <= 0) {
      if (target === data.boss) {
        target.hp -= 10;
        target.flash = 0.32;
      } else {
        target.dead = true;
        addScore(data, 120);
        addCombo(data, 1);
      }
      data.effects.push({ type: 'enemyBurst', x: target.x, y: target.y, t: 0.95 });
      data.effects.push({ type: 'ears', x: mimi.x, y: mimi.y, t: 1.05 });
      data.popups.push({ text: 'ミミ おてがら！', x: mimi.x, y: mimi.y - 40, t: 1.1, color: '#d7e7ff' });
      mimi.alive = false;
      mimi.diveTarget = null;
      mimi.diveTimer = 0;
    }
  }
}

export function dropEnemyItem(data, enemy, cfg) {
  if (chance(seedDropChance(data))) {
    spawnItem(data, 'seed', enemy.x, enemy.y);
    return 'seed';
  }
  if (!chance(effectiveItemChance(data, cfg))) return null;
  const roll = Math.random();
  const type = roll < 0.4 ? 'nova' : roll < 0.7 ? 'round' : 'spark';
  spawnItem(data, type, enemy.x, enemy.y);
  return type;
}

export function damageHero(data, source = null) {
  if (data.invuln > 0 || data.over) return false;
  if (absorbWithMaru(data)) {
    if (source && source.kind) {
      source.dead = true;
      data.effects.push({ type: 'enemyBurst', x: source.x, y: source.y, t: 0.85 });
    }
    return true;
  }
  const sacrifice = chooseSacrifice(data);
  if (sacrifice) {
    sacrifice.alive = false;
    data.popups.push({ text: '-' + TYPES[sacrifice.type].name, x: getHero(data).x, y: getHero(data).y - 52, t: 1, color: '#ffd1e3' });
    data.effects.push({ type: sacrifice.type, x: sacrifice.x, y: sacrifice.y, t: 0.9 });
    data.damageTaken += 1;
    resetCombo(data);
    data.invuln = CONFIG.INVULN;
  } else {
    getHero(data).alive = false;
    resetCombo(data);
    data.over = true;
    data.overTimer = 0;
    data.effects.push({ type: 'heroBurst', x: getHero(data).x, y: getHero(data).y, t: 1.5 });
  }
  if (source && source.kind) {
    source.dead = true;
    data.effects.push({ type: 'enemyBurst', x: source.x, y: source.y, t: 0.85 });
  }
  return true;
}

export function revive(data, count) {
  let revived = 0;
  for (const runner of data.runners) {
    if (runner.index > 0 && !runner.alive && revived < count) {
      runner.alive = true;
      runner.x = getHero(data).x - 70 - runner.index * 2;
      runner.y = getHero(data).y + rand(-36, 36);
      runner.flash = 1;
      revived += 1;
    }
  }
  return revived;
}

export function stageClear(data) {
  const award = addScore(data, 250);
  data.popups.push({ text: 'わたりきった！ +' + award, x: 640, y: 175, t: 1.4, color: '#a7ffd0' });
  if (missingCompanions(data) > 0) spawnItem(data, 'seed', 1080, getHero(data).y);
}

export function startBoss(data) {
  data.gimmick = null; data.gimmickBanner = 0; data.gimmickGrace = 0;
  const combat = bossCombatProfile(data);
  const hp = combat.hp;
  data.boss = { x: 1110, y: 360, hp, maxHp: hp, fire: 0.9, spawn: 2.8, phase: 0, flash: 0, targetSeconds: combat.endurance, firepower: combat.dps };
  data.gates.length = 0;
  data.enemies.length = 0;
  data.items.length = 0;
  data.projectiles.length = 0;
  data.bossMode = true;
  data.popups.push({ text: '雷雲の主 あらわる', x: 640, y: 170, t: 2, color: '#ffd3ff' });
  music.setBoss(true, data.stage);
}

export function defeatBoss(data) {
  if (!data.boss) return;
  for (let i = 0; i < 56; i += 1) {
    data.effects.push({
      type: i % 3 === 0 ? 'bigSpark' : 'spark',
      x: data.boss.x + rand(-70, 70), y: data.boss.y + rand(-70, 70),
      vx: rand(-300, 300), vy: rand(-300, 300), t: rand(0.8, 1.8)
    });
  }
  data.effects.push({ type: 'bossFlash', x: data.boss.x, y: data.boss.y, t: 1.1 });
  data.bossExplode = 2;
  data.bossMode = false;
  data.boss = null;
  data.stage += 1;
  data.stageStart = data.elapsed;
  data.damageTaken = 0;
  data.gateTimer = 0.65;
  data.enemyTimer = 0.9;
  data.score += 1500;
  data.popups.push({ text: '雲がはれた！ +1500', x: 640, y: 170, t: 2.1, color: '#fff09a' });
  data.popups.push({ text: '風が つよくなる', x: 640, y: 225, t: 2.1, color: '#ff9f9f' });
  music.setBoss(false, data.stage);
  activateGimmick(data);
  prepareDraft(data);
}

export function allyFire(data, dt) {
  const profile = attackProfile(data);
  if (profile.tier <= 0) return;
  const target = data.bossMode && data.boss ? data.boss : data.enemies.find((enemy) => !enemy.dead);
  if (!target) return;
  const emitters = [getHero(data), ...data.runners.filter((runner) => runner.alive && runner.type === 'spark')];
  for (const emitter of emitters) {
    emitter.fire -= dt;
    if (emitter.fire > 0) continue;
    emitter.fire = profile.interval;
    const dx = target.x - emitter.x;
    const dy = target.y - emitter.y;
    const length = Math.hypot(dx, dy) || 1;
    data.allyShots.push({
      x: emitter.x + 12, y: emitter.y - 2,
      vx: dx / length * profile.speed, vy: dy / length * profile.speed,
      r: profile.radius, damage: profile.damage,
      beam: profile.beam, tier: profile.tier,
      dead: false, phase: rand(0, TAU)
    });
    emitter.flash = 0.35;
    data.effects.push({ type: 'muzzle', x: emitter.x + 11, y: emitter.y, t: 0.22 });
  }
}

export function useNova(data) {
  if (data.nova <= 0) return false;
  data.nova -= 1;
  for (const enemy of data.enemies) {
    if (enemy.dead) continue;
    enemy.hp -= 6;
    if (enemy.hp <= 0) { enemy.dead = true; addScore(data, 90); addCombo(data, 1); }
  }
  if (data.boss) data.boss.hp -= 8;
  data.projectiles.length = 0;
  data.effects.push({ type: 'nova', x: getHero(data).x, y: getHero(data).y, t: 0.85 });
  data.popups.push({ text: 'ほしかぜ！', x: 640, y: 180, t: 1.4, color: '#fff09a' });
  music.sfx('nova');
  return true;
}

export function collectItem(data, item) {
  let text = '';
  let color = '#fff';
  if (item.type === 'nova') {
    if (data.nova < CONFIG.NOVA_MAX) { data.nova += 1; text = 'ほしかぜ +1'; }
    else { data.score += 250; text = '+250'; }
    color = '#fff09a';
  } else if (item.type === 'seed') {
    const requested = chance(CONFIG.SEED_DOUBLE_CHANCE) ? 2 : 1;
    const revived = revive(data, requested);
    if (revived > 0) text = 'タネ +' + revived + ' なかま';
    else { data.score += 200; text = 'なかま いっぱい +200'; }
    color = '#a7ffd0';
  } else if (item.type === 'round') {
    const revived = reviveType(data, 'round', 1);
    if (revived > 0) text = 'マル +1';
    else { data.score += 250; text = 'マル いっぱい +250'; }
    color = '#d9c2ff';
  } else if (item.type === 'spark') {
    const revived = reviveType(data, 'spark', 1);
    if (revived > 0) text = 'キラ +1';
    else { data.score += 250; text = 'キラ いっぱい +250'; }
    color = '#ffd879';
  }
  data.popups.push({ text, x: getHero(data).x + 90, y: getHero(data).y - 55, t: 1.2, color });
  music.sfx('item');
}

export function resetMode(data, easy = false) {
  Object.assign(data, {
    easy,
    elapsed: 0, stage: 1, stageStart: 0,
    runners: Array.from({ length: CONFIG.FLOCK_SIZE }, (_, index) => makeRunner(index, easy)),
    gates: [], enemies: [], projectiles: [], allyShots: [], items: [], dangerStars: [], effects: [], popups: [],
    safeCenter: 360, gateTimer: 1.15, enemyTimer: 2.2,
    seedTimer: 4.5, leafRecruitTimer: 0,
    distance: 0, score: 0,
    nova: 0, invuln: 0, damageTaken: 0,
    combo: 0, comboFade: 0, fever: false, lastDraftPair: -1, draftPair: null, draftTimer: 0, draftOnStart: true,
    gimmick: null, lastGimmick: null, gimmickBanner: 0, gimmickGrace: 0,
    bossMode: false, boss: null, bossExplode: 0,
    over: false, overTimer: 0, held: false
  });
}

export const flockMode = {
  reset(state, easy = false) { state.modeData = {}; resetMode(state.modeData, easy); },
  press(state) { state.modeData.held = true; },
  release(state) { state.modeData.held = false; },
  update(state, dt) {
    const data = state.modeData;
    if (data.over) { data.overTimer += dt; return; }
    if (Array.isArray(data.draftPair)) {
      data.draftTimer -= dt;
      if (data.draftTimer <= 0) applyDraftChoice(data, 0);
    }
    data.elapsed += dt;
    data.invuln = Math.max(0, data.invuln - dt);
    data.bossExplode = Math.max(0, data.bossExplode - dt);
    data.leafRecruitTimer += dt;
    if (hasType(data, 'leaf') && data.leafRecruitTimer >= CONFIG.LEAF_RECRUIT_SECONDS) {
      data.leafRecruitTimer -= CONFIG.LEAF_RECRUIT_SECONDS;
      const recruited = revive(data, 1);
      if (recruited > 0) data.popups.push({ text: 'リーフ +1 なかま', x: getHero(data).x - 20, y: getHero(data).y - 62, t: 1.1, color: '#a7ffd0' });
    }
    data.seedTimer -= dt;
    if (data.seedTimer <= 0) {
      if (missingCompanions(data) > 0 && data.items.length < CONFIG.MAX_ITEMS) spawnItem(data, 'seed');
      data.seedTimer = nextSeedDelay(data);
    }

    const hero = getHero(data);
    const cfg = stageConfig(data.stage, data.easy);
    data.comboFade = Math.max(0, (data.comboFade || 0) - dt);
    data.gimmickBanner = Math.max(0, (data.gimmickBanner || 0) - dt);
    data.gimmickGrace = Math.max(0, (data.gimmickGrace || 0) - dt);
    const windScale = data.gimmick === 'wind' ? 1 + Math.sin(data.elapsed * Math.PI / 2) * 0.3 : 1;
    const reversed = data.gimmick === 'reverse';
    const force = reversed ? (data.held ? CONFIG.FALL : CONFIG.LIFT) : (data.held ? CONFIG.LIFT : CONFIG.FALL);
    hero.v += force * windScale * dt;
    hero.v = clamp(hero.v, CONFIG.MAX_UP, CONFIG.MAX_DOWN);
    hero.y = clamp(hero.y + hero.v * dt, CONFIG.TOP, CONFIG.BOTTOM);
    if (hero.y === CONFIG.TOP || hero.y === CONFIG.BOTTOM) hero.v *= 0.35;

    followerTargets(data);
    updateMimiDives(data, dt);
    for (const runner of data.runners) {
      runner.flash = Math.max(0, runner.flash - dt);
      if (!runner.alive || runner.index === 0 || runner.diveTarget) continue;
      runner.x = lerp(runner.x, runner.tx, 0.1);
      runner.y = lerp(runner.y, runner.ty, 0.12);
    }
    const scrollSpeed = cfg.speed * (data.gimmick === 'speed' ? 1.25 : 1);
    data.distance += scrollSpeed * dt;

    if (!data.bossMode && !data.bossExplode && data.gimmickGrace <= 0) {
      data.gateTimer -= dt;
      data.enemyTimer -= dt;
      if (data.gateTimer <= 0) { spawnGate(data); data.gateTimer = cfg.interval * rand(0.9, 1.12); }
      if (data.enemyTimer <= 0) { spawnEnemy(data); data.enemyTimer = cfg.enemyInterval * rand(0.9, 1.14); }
    }

    for (const gate of data.gates) {
      gate.x -= scrollSpeed * dt;
      if (!gate.passed && gate.x + gate.w < CONFIG.HERO_X) {
        gate.passed = true;
        const award = addScore(data, 110 + aliveCount(data) * 4);
        addCombo(data, 1);
        data.popups.push({ text: `+${award}`, x: CONFIG.HERO_X + 82, y: 120, t: 1, color: '#fff' });
      }
      if (data.gimmickGrace <= 0) for (const rect of gateRects(gate)) if (intersects(heroHitbox(data), rect)) damageHero(data);
    }
    data.gates = data.gates.filter((gate) => gate.x + gate.w > -20).slice(-CONFIG.MAX_GATES);

    for (const enemy of data.enemies) {
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.x += enemy.vx * dt;
      enemy.phase += dt;
      enemy.y += Math.sin(enemy.phase * 2.1) * 18 * dt;
      if (enemy.kind === 'charger' && enemy.x < 790 && enemy.charge <= 0) {
        enemy.charge = 1;
        enemy.vx = -cfg.speed * 0.82;
      }
      enemy.fire -= dt;
      if (enemy.kind === 'caster' && enemy.fire <= 0 && enemy.x < 1240) {
        fireEnemy(data, enemy);
        enemy.fire = rand(1.25, 1.9) * (data.easy ? 1.3 : 1);
        enemy.flash = 0.28;
      }
      if (Math.hypot(enemy.x - hero.x, enemy.y - hero.y) < enemy.r + 18) damageHero(data, enemy);
    }

    for (const projectile of data.projectiles) {
      projectile.phase += dt * 8;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      if (projectile.dead) continue;
      if (tryMimiIntercept(data, projectile)) continue;
      if (projectileHitsMaruBarrier(data, projectile)) {
        projectile.dead = true;
        absorbWithMaru(data, projectile.x, projectile.y);
        continue;
      }
      if (Math.hypot(projectile.x - hero.x, projectile.y - hero.y) < projectile.r + 16) {
        projectile.dead = true;
        damageHero(data);
      }
    }

    allyFire(data, dt);
    for (const shot of data.allyShots) {
      shot.phase += dt * 10;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (data.boss && Math.hypot(shot.x - data.boss.x, shot.y - data.boss.y) < shot.r + 64) {
        data.boss.hp -= shot.damage;
        data.boss.flash = 0.18;
        shot.dead = true;
        data.effects.push({ type: 'spark', x: shot.x, y: shot.y, t: 0.4 });
      } else {
        for (const enemy of data.enemies) {
          if (!enemy.dead && Math.hypot(shot.x - enemy.x, shot.y - enemy.y) < shot.r + enemy.r) {
            enemy.hp -= shot.damage;
            enemy.flash = 0.18;
            shot.dead = true;
            if (enemy.hp <= 0) {
              enemy.dead = true;
              const enemyAward = addScore(data, 90);
              addCombo(data, 1);
              data.popups.push({ text: '+' + enemyAward, x: enemy.x, y: enemy.y - 34, t: 0.7, color: '#fff09a' });
              data.effects.push({ type: 'enemyBurst', x: enemy.x, y: enemy.y, t: 0.85 });
              dropEnemyItem(data, enemy, cfg);
            }
            break;
          }
        }
      }
    }

    if (data.bossMode && data.boss) {
      const boss = data.boss;
      boss.flash = Math.max(0, boss.flash - dt);
      boss.phase += dt;
      boss.y = 360 + Math.sin(boss.phase * 1.35) * 145;
      boss.fire -= dt;
      boss.spawn -= dt;
      if (boss.fire <= 0) {
        for (let angle = -0.38; angle <= 0.38; angle += 0.38) {
          const dx = hero.x - boss.x;
          const dy = hero.y - boss.y;
          const length = Math.hypot(dx, dy) || 1;
          const cosine = Math.cos(angle);
          const sine = Math.sin(angle);
          data.projectiles.push({
            x: boss.x - 55, y: boss.y,
            vx: (dx / length * cosine - dy / length * sine) * (cfg.shotSpeed + 72),
            vy: (dx / length * sine + dy / length * cosine) * (cfg.shotSpeed + 72),
            r: data.easy ? 9 : 11, style: 'boss', enemy: true, dead: false, phase: rand(0, TAU), source: boss
          });
        }
        boss.fire = 0.82 * cfg.bossFireScale;
      }
      if (boss.spawn <= 0) {
        spawnEnemy(data, chance(0.5) ? 'caster' : 'charger');
        boss.spawn = 2.4 * cfg.bossSpawnScale;
      }
      if (Math.hypot(boss.x - hero.x, boss.y - hero.y) < 82) damageHero(data);
      if (boss.hp <= 0) defeatBoss(data);
    }

    for (const star of data.dangerStars) {
      star.phase += dt * 5;
      star.x -= scrollSpeed * dt;
      if (Math.hypot(star.x - hero.x, star.y - hero.y) < 27) {
        star.dead = true;
        addCombo(data, 2);
        const award = addScore(data, 150);
        data.popups.push({ text: '星くず +' + award, x: hero.x + 72, y: hero.y - 48, t: 1, color: '#fff09a' });
        music.sfx('star');
      }
    }
    data.dangerStars = data.dangerStars.filter((star) => !star.dead && star.x > -40).slice(-CONFIG.MAX_DANGER_STARS);

    for (const item of data.items) {
      item.phase += dt * 4;
      item.x -= scrollSpeed * 0.55 * dt;
      if (Math.hypot(item.x - hero.x, item.y - hero.y) < item.r + 20) {
        item.dead = true;
        collectItem(data, item);
      }
    }

    data.enemies = data.enemies.filter((enemy) => !enemy.dead && enemy.x > -90).slice(-CONFIG.MAX_ENEMIES);
    data.projectiles = data.projectiles.filter((projectile) => !projectile.dead && projectile.x > -90 && projectile.x < 1420 && projectile.y > -90 && projectile.y < 810).slice(-CONFIG.MAX_PROJECTILES);
    data.allyShots = data.allyShots.filter((shot) => !shot.dead && shot.x < 1420 && shot.y > -60 && shot.y < 780).slice(-CONFIG.MAX_ALLY_SHOTS);
    data.items = data.items.filter((item) => !item.dead && item.x > -50).slice(-CONFIG.MAX_ITEMS);
    for (const effect of data.effects) effect.t -= dt;
    data.effects = data.effects.filter((effect) => effect.t > 0).slice(-CONFIG.MAX_EFFECTS);
    for (const popup of data.popups) popup.t -= dt;
    data.popups = data.popups.filter((popup) => popup.t > 0).slice(-CONFIG.MAX_POPUPS);

    if (!data.bossMode && !data.bossExplode && data.elapsed - data.stageStart >= CONFIG.STAGE_SECONDS) {
      if (data.stage % CONFIG.BOSS_EVERY === 0) startBoss(data);
      else {
        stageClear(data);
        data.stage += 1;
        data.stageStart = data.elapsed;
        data.damageTaken = 0;
        data.gimmick = null;
        data.popups.push({ text: `${data.stage}. ${stageTheme(data.stage).name}`, x: 640, y: 168, t: 1.7, color: stageTheme(data.stage).glow });
        music.setStage(data.stage);
        activateGimmick(data);
        prepareDraft(data);
      }
    }
  },
  score(state) { return Math.floor(state.modeData.distance / 12) + state.modeData.score; },
  over(state) { return state.modeData.over && state.modeData.overTimer > 0.7; }
};

export function phaseWallInterval(elapsed) { return lerp(CONFIG.PHASE_INTERVAL_START, CONFIG.PHASE_INTERVAL_MIN, clamp(elapsed / CONFIG.PHASE_RAMP_SECONDS, 0, 1)); }
export function phaseSpeed(elapsed) { return lerp(CONFIG.PHASE_SPEED_START, CONFIG.PHASE_SPEED_MAX, clamp(elapsed / CONFIG.PHASE_RAMP_SECONDS, 0, 1)); }
export function phaseMultiplier(data) { return Math.min(2, 1 + Math.floor(data.combo / 5) * 0.25); }
export function spawnPhaseWall(data, affinity, delay = 0, gray = false) {
  data.walls.push({ x: CONFIG.W + 80 + delay * phaseSpeed(data.elapsed), w: CONFIG.PHASE_WALL_WIDTH, affinity, gray, dead: false, passed: false, tutorialSlow: gray && !data.graySeen });
  if (gray && !data.graySeen) { data.graySeen = true; data.tutorial = 2; }
}
export function spawnPhasePattern(data) {
  const stage = Math.floor(data.elapsed / CONFIG.PHASE_STAGE_SECONDS) + 1;
  const allowGray = stage >= 2 && chance(CONFIG.PHASE_GRAY_CHANCE);
  if (allowGray) { spawnPhaseWall(data, 'gray', 0, true); return; }
  const first = chance(0.5) ? 'light' : 'dark';
  const roll = Math.random();
  if (roll < 0.5) spawnPhaseWall(data, first);
  else if (roll < 0.77) { spawnPhaseWall(data, first); spawnPhaseWall(data, first, 0.38); }
  else { spawnPhaseWall(data, first); spawnPhaseWall(data, first === 'light' ? 'dark' : 'light', 0.36); spawnPhaseWall(data, first, 0.72); }
}
export function phaseFlip(data) {
  data.light = !data.light;
  data.flipsSincePass += 1;
  data.ring = 1;
  music.sfx(data.light ? 'phaseLight' : 'phaseDark');
  for (const wall of data.walls) {
    if (!wall.gray || wall.dead || wall.x < CONFIG.PHASE_HERO_X) continue;
    if (wall.x - CONFIG.PHASE_HERO_X <= CONFIG.PHASE_GRAY_RANGE) {
      wall.dead = true;
      data.score += Math.round(200 * phaseMultiplier(data));
      data.combo += 1; data.maxCombo = Math.max(data.maxCombo, data.combo);
      data.popups.push({ text: '霧ばらい +200', x: wall.x, y: 210, t: 1, color: '#fff' });
      break;
    }
  }
}
export function phaseHit(data, wall) {
  if (data.invuln > 0) return;
  data.lives -= 1; data.invuln = CONFIG.PHASE_INVULN; data.combo = 0; data.noFlip = 0; data.shake = 0.25; wall.dead = true;
  music.sfx('phaseHit');
  if (data.lives <= 0) { data.over = true; data.overTimer = 0; }
}
export const phaseMode = {
  reset(state) { state.modeData = { elapsed: 0, stage: 1, light: true, lives: CONFIG.PHASE_LIVES, invuln: 0, walls: [], effects: [], popups: [], spawnTimer: 1.2, score: 0, distance: 0, combo: 0, maxCombo: 0, noFlip: 0, flipsSincePass: 0, ring: 0, shake: 0, graySeen: false, tutorial: 0, over: false, overTimer: 0 }; },
  press(state) { phaseFlip(state.modeData); },
  release() {},
  update(state, dt) {
    const data = state.modeData;
    if (data.over) { data.overTimer += dt; return; }
    data.elapsed += dt; data.stage = Math.floor(data.elapsed / CONFIG.PHASE_STAGE_SECONDS) + 1;
    data.invuln = Math.max(0, data.invuln - dt); data.ring = Math.max(0, data.ring - dt * 2.2); data.shake = Math.max(0, data.shake - dt); data.tutorial = Math.max(0, data.tutorial - dt);
    const speed = phaseSpeed(data.elapsed) * (data.tutorial > 0 ? 0.7 : 1);
    data.distance += speed * dt; data.spawnTimer -= dt;
    if (data.spawnTimer <= 0) { spawnPhasePattern(data); data.spawnTimer = phaseWallInterval(data.elapsed) * rand(0.85, 1.15); }
    const heroRect = { x: CONFIG.PHASE_HERO_X - 18, y: 332, w: 36, h: 56 };
    for (const wall of data.walls) {
      wall.x -= speed * dt;
      if (!wall.dead && wall.x < CONFIG.PHASE_HERO_X + 18 && wall.x + wall.w > CONFIG.PHASE_HERO_X - 18) {
        const current = data.light ? 'light' : 'dark';
        if (wall.gray || wall.affinity !== current) phaseHit(data, wall);
      }
      if (!wall.dead && !wall.passed && wall.x + wall.w < heroRect.x) {
        wall.passed = true;
        const base = data.flipsSincePass === 0 ? 150 : 100;
        data.score += Math.round(base * phaseMultiplier(data));
        data.combo += 1; data.maxCombo = Math.max(data.maxCombo, data.combo);
        if (data.flipsSincePass === 0) { data.noFlip += 1; if (data.noFlip >= 3) { data.score += 500; data.noFlip = 0; data.popups.push({ text: 'そのまま3まい +500', x: 520, y: 190, t: 1, color: '#fff' }); } }
        else data.noFlip = 0;
        data.flipsSincePass = 0;
        music.sfx('phasePass');
      }
    }
    data.walls = data.walls.filter((wall) => !wall.dead && wall.x > -80).slice(-18);
    for (const popup of data.popups) popup.t -= dt;
    data.popups = data.popups.filter((popup) => popup.t > 0);
  },
  score(state) { return Math.floor(state.modeData.score + state.modeData.distance / 10); },
  over(state) { return state.modeData.over && state.modeData.overTimer > 0.7; }
};
export const modes = Object.freeze({ flock: flockMode, phase: phaseMode });
