/**
 * 四代 rules, on top of the unchanged core. Still one control: hold, then release.
 *  - swaying leaves (from 20 m): a leaf drifts gently and holds its breath the moment
 *    the vine is released, so what she saw at release is exactly where it is.
 *  - a small bird (from 30 m): it keeps coming to rest on one leaf in each block.
 *    Landing while it rests there restores the leaf's full width. Ignoring it costs nothing.
 *  - a clear spell: every fifth centred landing in a row widens the leaves past normal.
 * Everything is a function of the run seed and of the time since the leaf became the target.
 */
import {Game, course, curve, random, interval, clamp, CONTACT_MS, PLATFORM_WIDTH_SCALE} from './core.mjs?v=20261226-shino-d';

export const SWAY_FROM = 200, BIRD_FROM = 300, CLEAR_EVERY = 5, CLEAR_BONUS = .1, WIDTH_CEIL = 1.15;
const EDGE = 57; // the screen shows x from -60 to 60 in world units
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const span = (rise, d, width) => Math.hypot(rise, d + width / 2) - Math.hypot(rise, d - width / 2);

/** Bird timetable, ms since the leaf became the target. */
export const BIRD = {period: 3600, arrive: 1000, rest: 1700, fly: 700};
export function birdAt(leaf, age) {
  if (!leaf.bird || age < 0) return {there: false, near: 0, u: 0};
  const u = age % BIRD.period, near = u < BIRD.arrive ? clamp(1 - (BIRD.arrive - u) / BIRD.fly, 0, 1) : u < BIRD.arrive + BIRD.rest ? 1 : clamp(1 - (u - BIRD.arrive - BIRD.rest) / BIRD.fly, 0, 1);
  return {there: u >= BIRD.arrive && u < BIRD.arrive + BIRD.rest, near, leaving: u >= BIRD.arrive + BIRD.rest, u};
}
export function swayAt(leaf, age) {
  return leaf.sway ? leaf.x0 + leaf.sway.amp * leaf.sway.dir * ease(age / 700) * Math.sin(age / leaf.sway.period * Math.PI * 2) : leaf.x;
}

export function course4(seed, count = 512) {
  const c = course(seed, count), rng = random((seed ^ 0x54E2C0A7) >>> 0), L = c.leaves; let rested = true;
  L.forEach(l => { l.x0 = l.x; l.sway = null; l.bird = false; });
  L.forEach((l, i) => {
    const a = rng(), b = rng(), grown = clamp((l.y - SWAY_FROM) / 900, 0, 1);
    // Never two in a row: there is always a steady leaf to breathe on.
    if (l.y >= SWAY_FROM && rested && a < .3 + .3 * grown) {
      const amp = Math.min(2.6 + 1.8 * grown, EDGE - Math.abs(l.x) - l.base * PLATFORM_WIDTH_SCALE * WIDTH_CEIL / 2);
      if (amp >= 1.6) l.sway = {amp, period: 3200 - 700 * grown, dir: b < .5 ? -1 : 1};
    }
    rested = !l.sway;
  });
  for (let from = 0; from < L.length; from += 8) {
    const r = rng(), free = L.slice(from, from + 8).filter(l => l.y >= BIRD_FROM && !l.sway); if (free.length) free[Math.floor(r * free.length)].bird = true;
  }
  // One speed per block, as in the core, slow enough for the closest a swaying leaf can come.
  for (let from = 0; from < L.length; from += 8) {
    const block = L.slice(from, from + 8); let speed = block[0].speed;
    block.forEach((l, k) => {
      const i = from + k, prev = i ? L[i - 1] : {x0: c.origin.x, y: 0, base: 0}, d = Math.abs(l.x0 - prev.x0) - prev.base / 2 - (l.sway?.amp || 0) - (prev.sway?.amp || 0);
      speed = Math.min(speed, span(l.y - prev.y, d, curve(l.y + 240).base * .5) / .060);
    });
    block.forEach(l => { l.speed = speed; });
  }
  return c;
}

export class Game4 extends Game {
  reset() {
    super.reset();
    this.leaves = course4(this.seed).leaves; this.now = 0; this.targetAt = null; this.chain = 0; this.maxChain = 0; this.perfects = 0; this.birds = 0; this.landed = null; this.wide = 0; this.birdWas = false; this.releaseAge = 0;
  }
  /** Time since the current leaf became the target. */
  get age() { return this.targetAt === null ? 0 : Math.max(0, this.now - this.targetAt); }
  get bird() { return birdAt(this.leaves[this.index], this.phase === 'TOPPLE' ? this.releaseAge : this.age); }
  get target() { const l = this.leaves[this.index]; return l.sway && !l.still ? {...l, x: swayAt(l, this.age)} : l; }
  tick(at) { this.targetAt ??= at; this.now = Math.max(this.now, at); }
  down(at) { this.tick(at); super.down(at); }
  up(at, cancel = false) {
    if (this.held && this.phase === 'GROW' && !cancel) {
      // Rewind to the finger, not the frame: the leaf stops where it was at release.
      this.now = at; const l = this.leaves[this.index]; if (l.sway) { l.x = swayAt(l, this.age); l.still = true; }
      this.releaseAge = this.age; this.birdWas = birdAt(l, this.age).there;
    }
    super.up(at, cancel);
  }
  advance(at) { this.tick(at); super.advance(at); }
  painted(at) {
    const before = this.index, base = this.leaves[before].base * PLATFORM_WIDTH_SCALE, bird = this.birdWas;
    if (before + 3 >= this.leaves.length) this.leaves.push(...course4(this.seed, this.leaves.length + 512).leaves.slice(this.leaves.length));
    super.painted(at);
    if (this.index === before) return;
    const hit = this.impactDroplet, nextBase = this.leaves[this.index].base * PLATFORM_WIDTH_SCALE; let ratio = this.width / nextBase;
    // The core caps width at normal; a clear spell may lift it a little, and only a miss of the centre lowers it again.
    if (hit && this.wide > 1) ratio = Math.max(ratio, this.wide);
    this.chain = hit ? this.chain + 1 : 0; this.maxChain = Math.max(this.maxChain, this.chain); this.perfects += +hit;
    const clear = hit && this.chain % CLEAR_EVERY === 0; if (clear) ratio = Math.min(WIDTH_CEIL, Math.max(1, ratio + CLEAR_BONUS));
    if (bird) { ratio = Math.max(1, ratio); this.birds++; }
    this.wide = ratio; this.width = nextBase * ratio; this.log.nextWidth = this.width; this.log.widthRatioAfter = ratio;
    this.landed = {bird, clear, base}; this.birdWas = false;
    this.now = at; this.targetAt = at;
    if (this.phase === 'GROW') this.holdAt = at;
  }
}

/** Milliseconds of hold that end nearest the centre of the leaf, for tests and the demo hand. */
export function perfectHold(game, pressAt) {
  const l = game.leaves[game.index], from = game.targetAt ?? pressAt, off = ms => { const x = swayAt(l, Math.max(0, pressAt + ms - from)), g = interval(game.pivot, {x, y: l.y}, 1); return ms * game.geom.speed / 1000 - g.center; };
  let a = 0, b = 4000; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (off(m) < 0) a = m; else b = m; } return (a + b) / 2;
}
