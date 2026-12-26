// 二代の空が「むずかしいが、必ずよけられる」ことを、先を読む探索で確かめる。
import assert from 'node:assert/strict';
import test from 'node:test';
import { CONFIG as C, buildStage, holeRects, phaseMode, phaseX, random, resetFlock, pillar, stageConfig, volley } from '../works/flock-runner/play/logic.mjs';

const SEEDS = Number(process.env.FLOCK_SEEDS || 2), MARGIN = 5; // 当たり判定より上下に5広くとっても、通り道があること
/** 予定表だけから、上げるか下げるかの選びかたで門をぜんぶ抜けられるか調べる。 */
function passable(plan) {
  const gates = plan.events.filter((e) => e.kind === 'gate').map((e) => ({ ...e.gate, born: e.at })), winds = plan.events.filter((e) => e.kind === 'wind');
  const end = plan.events.at(-1).at + 1, FRAMES = 3, dt = C.STEP * FRAMES, pad = C.HIT_X + 1;
  const NV = 21, NY = 120, had = new Uint8Array(NV * NY), Y = new Float64Array(NV * NY), V = new Float64Array(NV * NY); let list = [NY / 2 * NV], ys = [360], vs = [0];
  for (let t = 0; t < end; t += dt) {
    const mid = t + dt, wind = winds.reduce((n, w) => { const x = C.GATE_X - plan.speed * (mid - w.at); return mid > w.at && x < C.HERO_X && x + w.w > C.HERO_X ? w.force : n; }, 0), out = [];
    const now = gates.filter((g) => { const x = C.GATE_X - plan.speed * (mid - g.born); return mid > g.born && x < C.HERO_X + pad + plan.speed * dt && x + C.GATE_W > C.HERO_X - pad - plan.speed * dt; }).map((g) => holeRects(g, mid));
    for (let i = 0; i < list.length; i += 1) for (const a of [C.LIFT, C.FALL]) {
      const v0 = vs[i]; let v = Math.max(C.MAX_UP, Math.min(C.MAX_DOWN, v0 + (a + wind) * dt)), y = ys[i] + (v0 + v) / 2 * dt; if (y < C.TOP || y > C.BOTTOM) { y = Math.max(C.TOP, Math.min(C.BOTTOM, y)); v = 0; }
      if (!now.every((hs) => hs.some((h) => y - C.HIT_Y - MARGIN > h.top && y + C.HIT_Y + MARGIN < h.bottom))) continue;
      const k = Math.floor((y - C.TOP) / (C.BOTTOM - C.TOP + 1) * NY) * NV + Math.round((v + 390) / 39); if (!had[k]) { had[k] = 1; Y[k] = y; V[k] = v; out.push(k); }
    }
    if (!out.length) return { ok: false, t }; list = out; ys = out.map((k) => { had[k] = 0; return Y[k]; }); vs = out.map((k) => V[k]);
  }
  return { ok: true };
}

test('every stage can be flown through without touching a gate', () => {
  for (const easy of [false, true]) for (let stage = 1; stage <= 16; stage += 1) for (let seed = 1; seed <= SEEDS; seed += 1) for (const extra of [1, 1.24]) {
    const r = passable(buildStage(stage, easy, random(seed * 101 + stage), extra)); assert.ok(r.ok, `stage ${stage} seed ${seed} easy ${easy} speed ${extra} blocked at ${r.t}`);
  }
});

/** 逆向きに全速で動いているときからでも、予告のあいだに帯の外へ出られるか。 */
function escape(y, v, warn, free) {
  for (const dir of [-1, 1]) { let p = y, u = v; for (let t = 0; t <= warn; t += C.STEP) { u = Math.max(-390, Math.min(390, u + (dir < 0 ? C.LIFT : C.FALL) * C.STEP)); p += u * C.STEP; if (p < C.TOP || p > C.BOTTOM) { p = Math.max(C.TOP, Math.min(C.BOTTOM, p)); u = 0; } if (free(p)) return true; } } return free(y);
}
test('falling hazards always leave a lane that can be reached before they land', () => {
  const rng = random(4), warn = stageConfig(30).warn;
  for (let i = 0; i < 6000; i += 1) {
    const y = C.TOP + rng() * (C.BOTTOM - C.TOP), v = (rng() * 2 - 1) * 390;
    for (const [style, half, k] of [['bolt', 44, 0.96], ['flame', 46, 1], ['burst', 62, 1]]) { const { bands } = volley(rng, y, 4, style, half, v); assert.ok(bands.length >= 2); assert.ok(escape(y, v, warn * k, (p) => bands.every((b) => Math.abs(p - b.y) - b.half >= C.HIT_Y - 3)), `${style} at ${y} moving ${v}`); }
    for (const top of [true, false]) { const b = pillar(y, v, top); assert.ok(escape(y, v, warn * 1.25, (p) => Math.abs(p - b.y) - b.half >= C.HIT_Y - 3), `water at ${y} moving ${v} ${top}`); }
  }
});

test('no obstacle appears closer than the player can see it coming', () => {
  for (let stage = 1; stage <= 20; stage += 1) { const plan = buildStage(stage, false, random(stage)); assert.ok(plan.lead > 1.1, `${stage}: ${plan.lead}`); assert.ok(plan.events.filter((e) => e.kind === 'gate').every((e) => e.at > 0)); }
});

test('the day and night pattern can always be cleared', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const st = {}; phaseMode.reset(st, { seed }); const d = st.modeData; let last = -1;
    for (let i = 0; i < 60 * 150 && !d.over; i += 1) {
      const w = d.walls.filter((q) => !q.done && !q.used).sort((a, b) => a.beat - b.beat)[0], x = w ? phaseX(d, w) - C.PHASE_X : 1e9;
      if (w && w.kind !== 'mirror' && i - last > 4 && ((w.kind === 'fog' && x < 160 && x > 40) || (w.kind === 'wall' && w.light !== d.light && x < C.PHASE_WALL / 2 + C.PHASE_HALF + 34 + d.speed * C.STEP * 2))) { phaseMode.press(st); last = i; }
      phaseMode.update(st, C.STEP);
    }
    assert.equal(d.over, false, `seed ${seed} died at ${d.elapsed}`);
  }
});

test('the same seed gives the same sky', () => {
  const a = {}, b = {}; resetFlock(a, { seed: 9 }); resetFlock(b, { seed: 9 }); assert.deepEqual(a.plan, b.plan);
});
