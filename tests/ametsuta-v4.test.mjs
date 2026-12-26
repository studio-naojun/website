import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {CONTACT_MS, course, PLATFORM_WIDTH_SCALE} from '../works/ametsuta/play/core.mjs';
import {Game4, course4, birdAt, swayAt, perfectHold, BIRD, SWAY_FROM, BIRD_FROM, WIDTH_CEIL} from '../works/ametsuta/play/core4.mjs';
import {HOODS, createCloset} from '../works/ametsuta/play/hoods.mjs';
const PLAY = new URL('../works/ametsuta/play/', import.meta.url), read = f => readFileSync(new URL(f, PLAY), 'utf8');

/** Plays like the page does: 16 ms frames, input stamped between them. `aim` shifts the release, in ms. */
function climb(seed, metres, {aim = () => 0, waitMs = () => 90} = {}) {
  const g = new Game4(seed), seen = {sway: 0, bird: 0}; let t = 1000, n = 0;
  g.advance(t); g.painted(t);
  while (g.height < metres * 10) {
    t += waitMs(g, n); g.advance(t); g.painted(t);
    const leaf = g.leaves[g.index]; seen.sway += +Boolean(leaf.sway); seen.bird += +leaf.bird;
    const ms = perfectHold(g, t) + aim(g, n); g.down(t); const end = t + ms;
    for (let f = t + 16; f < end; f += 16) { g.advance(f); g.painted(f); }
    g.up(end); assert.ok(g.pending.success, `seed ${seed} leaf ${g.index} fell ${g.pending.reason}`);
    t = end + CONTACT_MS + 1; g.advance(t); g.painted(t); assert.equal(g.phase, 'WAIT'); n++;
  }
  return {g, seen, n};
}

test('a perfect player reaches 150 m on every seed, always on the centre', () => {
  let sway = 0, bird = 0;
  for (let seed = 1; seed <= 400; seed++) { const {g, seen, n} = climb(seed * 7919, 150); assert.equal(g.perfects, n); assert.equal(g.chain, n); sway += seen.sway; bird += seen.bird; }
  assert.ok(sway > 400 * 8, 'swaying leaves do appear'); assert.ok(bird > 400 * 3, 'birds do appear');
});

test('waiting any length of time never makes a leaf unreachable, and 25 ms of error still lands', () => {
  for (let seed = 1; seed <= 150; seed++) for (const err of [-25, 25]) climb(seed, 150, {aim: (g, n) => n % 2 ? err : 0, waitMs: (g, n) => 40 + (seed * 137 + n * 631) % 5200});
});

test('the first 20 m are the plain game; nothing sways twice in a row or leaves the screen', () => {
  for (let seed = 0; seed < 300; seed++) {
    const {leaves} = course4(seed, 64), plain = course(seed, 64).leaves;
    leaves.forEach((l, i) => {
      assert.equal(l.x, plain[i].x); assert.equal(l.y, plain[i].y); assert.ok(l.speed <= plain[i].speed + 1e-9 && l.speed > 45);
      if (l.y < SWAY_FROM) assert.equal(l.sway, null); if (l.y < BIRD_FROM) assert.equal(l.bird, false);
      if (l.sway) { assert.ok(!leaves[i - 1].sway && !l.bird); assert.ok(Math.abs(l.x) + l.sway.amp + l.base * PLATFORM_WIDTH_SCALE * WIDTH_CEIL / 2 <= 57 + 1e-9); }
    });
  }
});

test('runs are deterministic from the seed', () => {
  assert.deepEqual(course4(42, 80), course4(42, 80)); assert.notDeepEqual(course4(42, 80), course4(43, 80));
  const a = climb(99, 60).g, b = climb(99, 60).g; assert.equal(a.height, b.height); assert.equal(a.width, b.width);
});

test('a swaying leaf stops where it was seen at release', () => {
  const g = new Game4(3); let t = 0; g.advance(t); g.painted(t); g.index = g.leaves.findIndex(l => l.sway); const l = g.leaves[g.index], p = g.leaves[g.index - 1];
  g.pivot = {x: p.x, y: p.y}; g.targetAt = t; g.advance(900); g.down(900); g.advance(1500); const want = swayAt(l, 1500); assert.notEqual(want, l.x0);
  g.up(1500); assert.equal(l.x, want); g.advance(1700); assert.equal(g.target.x, want);
});

test('waiting for the bird restores the leaf; ignoring it costs nothing', () => {
  const at = waiting => {
    const g = new Game4(5); g.advance(0); g.painted(0); const i = g.leaves.findIndex(l => l.bird), p = g.leaves[i - 1], n = g.leaves[i + 1].base * PLATFORM_WIDTH_SCALE;
    g.index = i; g.pivot = {x: p.x, y: p.y}; g.width = g.leaves[i].base * PLATFORM_WIDTH_SCALE * .7; g.targetAt = 0;
    let press = 50; if (waiting) while (!birdAt(g.leaves[i], press + perfectHold(g, press)).there) press += 20;
    const ms = perfectHold(g, press); g.down(press); g.up(press + ms); g.advance(press + ms + 300); g.painted(press + ms + 300); return {ratio: g.width / n, birds: g.birds, chain: g.chain};
  };
  const hurried = at(false), patient = at(true);
  assert.equal(hurried.birds, 0); assert.ok(hurried.ratio > .7); assert.equal(patient.birds, 1); assert.equal(patient.ratio, 1); assert.equal(hurried.chain, patient.chain);
  assert.ok(birdAt({bird: true}, BIRD.arrive + 10).there && !birdAt({bird: true}, 10).there && !birdAt({bird: false}, BIRD.arrive + 10).there);
});

test('every fifth perfect in a row opens a clear spell, within a ceiling', () => {
  const {g} = climb(11, 20); assert.ok(g.chain >= 5); assert.ok(g.wide > 1 && g.wide <= WIDTH_CEIL);
  const far = climb(11, 150).g; assert.ok(far.wide <= WIDTH_CEIL + 1e-9);
});

test('hoods are earned by playing, kept on the device, and worn only when earned', () => {
  const box = new Map(), store = {getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v)}, c = createCloset(store);
  assert.equal(c.worn.id, HOODS[0].id); assert.equal(c.wear('sora'), false);
  assert.deepEqual(c.finish({height: 120, chain: 1, perfects: 2, birds: 0}).map(h => h.id), ['sora']); assert.equal(c.wear('sora'), true);
  assert.equal(createCloset(store).worn.id, 'sora'); assert.deepEqual([...box.keys()], ['ametsuta-v4-save']);
  assert.equal(new Set(HOODS.map(h => h.id)).size, HOODS.length); c.finish({height: 1200, chain: 9, perfects: 60, birds: 9}); assert.ok(c.count >= 9);
  const broken = createCloset({getItem() { throw Error('no'); }, setItem() { throw Error('no'); }}); assert.equal(broken.worn.id, HOODS[0].id); broken.finish({height: 120, chain: 0, perfects: 0, birds: 0});
});

test('四代 keeps its own best, apart from the older versions', () => {
  const src = ['main.mjs', 'hoods.mjs', 'core4.mjs', 'teruko.mjs', 'share-result.mjs'].map(read).join('\n');
  assert.match(src, /PB_KEY = 'ametsuta-v4-pb'/); assert.doesNotMatch(src, /(getItem|setItem|read)\('ametsuta-v3-pb'/); assert.doesNotMatch(src, /__BUNKER_AMETSUTA_RECORD/);
});

test('every older generation is still there, out of search, with the shared menu', () => {
  for (const [v, name] of [['1', '雨の森'], ['2', 'まんまるこはる'], ['3', '篠こはる']]) {
    const html = read(`v${v}/index.html`), main = read(`v${v}/main.mjs`);
    assert.match(html, /<meta name="robots" content="noindex">/); assert.ok(html.includes(name)); assert.ok(html.includes(`data-version="${v}"`)); assert.match(main, /ametsuta-v3-pb/); assert.doesNotMatch(main, /ametsuta-v4-pb/);
    for (const m of main.matchAll(/from '([^'?]+)/g)) assert.ok(existsSync(new URL(m[1], new URL(`v${v}/`, PLAY))), m[1]);
  }
  const html = read('index.html'), menu = read('versions.js'); assert.ok(html.indexOf('versions.js') < html.indexOf('</head>') && /data-version="4"/.test(html)); assert.match(menu, /ametsuta-version/); assert.match(menu, /TAPS = 5/);
  for (const n of ['雨の森', 'まんまるこはる', '篠こはる', 'てるこ']) assert.ok(menu.includes(n));
});

test('every version takes the higher saved best before it saves its own', async () => {
  const {readFile} = await import('node:fs/promises');
  for (const dir of ['', 'v1/', 'v2/', 'v3/']) {
    const source = await readFile(new URL(`../works/ametsuta/play/${dir}main.mjs`, import.meta.url), 'utf8');
    assert.match(source, /if \(game\.pb !== lastSaved\) syncBest\(\);\s+if \(game\.pb !== lastSaved\) \{/, dir);
    assert.match(source, /'pageshow', e => \{ if \(e\.persisted\) syncBest\(\); \}/, dir);
    assert.match(source, /\['pointerup', 'touchend'\]/, dir);
  }
});
