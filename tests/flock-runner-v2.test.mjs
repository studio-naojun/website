// 二代(play/)の規則・記録・版の切りかえ・部分フォント。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import { CARDS, CARD_RECTS, CONFIG as C, cardAtPoint, chooseCard, dealCards, flockMode, flockSize, hurt, join, link, modes, multiplier, resetFlock, scoreRate, useNova } from '../works/flock-runner/play/logic.mjs';
import { KEYS, MARKS, SCARVES, loadBoard, loadMeta, nextMark, saveScore, settle } from '../works/flock-runner/play/meta.mjs';
import { shareCopy, shareResult } from '../works/flock-runner/play/share.mjs';
import { SONGS, SKY_SONGS, compile } from '../works/flock-runner/play/songs.mjs';

const at = (p) => new URL(`../works/flock-runner/play/${p}`, import.meta.url), text = (p) => readFileSync(at(p), 'utf8');
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const fresh = (options) => { const st = {}; flockMode.reset(st, options); return st; };

test('a run is decided by its seed and the presses alone', () => {
  const go = () => { const st = fresh({ seed: 7 }); for (let i = 0; i < 1500; i += 1) { st.modeData.held = st.modeData.runners[0].y > 360; flockMode.update(st, C.STEP); } return [flockMode.score(st), st.modeData.stats.hits, flockSize(st.modeData)]; };
  assert.deepEqual(go(), go());
});

test('close calls build the chain, a hit breaks it, and Maru keeps it', () => {
  const d = fresh({ seed: 1 }).modeData; link(d, 30); assert.equal(multiplier(d), 2.2);
  assert.ok(hurt(d, 'shot')); assert.equal(d.chain, 30); assert.equal(d.runners.some((r) => r.type === 'round'), false);
  d.invuln = 0; const n = flockSize(d); hurt(d, 'shot'); assert.equal(d.chain, 0); assert.equal(flockSize(d), n - 1); assert.equal(d.strays.length, 1);
  assert.equal(hurt(d, 'shot'), false, 'a moment of mercy follows each hit');
  d.runners.length = 1; d.invuln = 0; hurt(d, 'meteor'); assert.equal(d.over, true); assert.equal(d.cause, 'meteor');
});

test('a lost bird can be caught again', () => {
  const st = fresh({ seed: 3 }), d = st.modeData; Object.assign(d, { plan: { events: [{ at: 999, kind: 'end' }], speed: 440 } }); d.runners = d.runners.filter((r) => r.type !== 'round'); hurt(d, 'shot'); const n = flockSize(d);
  for (let i = 0; i < 400 && d.strays.length; i += 1) { const s = d.strays[0], h = d.runners[0]; d.held = h.y + h.v * 0.15 > s.y; flockMode.update(st, C.STEP); }
  assert.equal(d.stats.rescued, 1); assert.equal(flockSize(d), n + 1);
});

test('the perch waits, ignores the finger that was already down, and one tap takes one card', () => {
  const st = fresh({ seed: 5 }), d = st.modeData; d.perch = { cards: dealCards(d), t: 0 }; assert.equal(d.perch.cards.length, 3); assert.equal(new Set(d.perch.cards).size, 3);
  assert.equal(chooseCard(d, 0), false, 'too early'); for (let i = 0; i < 600; i += 1) flockMode.update(st, C.STEP); assert.ok(d.perch, 'no time limit');
  CARD_RECTS.forEach((r, i) => assert.equal(cardAtPoint({ x: r.x + r.w / 2, y: r.y + r.h / 2 }), i)); assert.equal(cardAtPoint({ x: 60, y: 650 }), -1);
  assert.equal(chooseCard(d, 1), true); assert.equal(d.perch, null); assert.equal(d.stage, 2);
});

test('every card does something, and no card can be dealt past its limit', () => {
  for (const id of Object.keys(CARDS)) { const d = fresh({ seed: 2 }).modeData; const before = [flockSize(d), d.nova]; d.perch = { cards: [id], t: 9 }; assert.ok(chooseCard(d, 0)); assert.equal(d.relics[id], 1); if (CARDS[id].bird) assert.equal(flockSize(d), before[0] + CARDS[id].count); }
  const d = fresh({ seed: 2 }).modeData; d.relics = Object.fromEntries(Object.keys(CARDS).map((id) => [id, CARDS[id].max])); d.relics.leaf = 0; for (let i = 0; i < 20; i += 1) assert.deepEqual(dealCards(d), ['leaf']);
  const e = fresh({ seed: 2 }).modeData; e.relics = { edge: 1, tail: 1 }; while (flockSize(e) > 2) e.runners.pop(); assert.equal(scoreRate(e).toFixed(2), '1.95');
});

test('the flock never grows past its size, and the wind clears the shots', () => {
  const d = fresh({ seed: 4 }).modeData; for (let i = 0; i < 30; i += 1) join(d, 'spark'); assert.equal(flockSize(d), C.FLOCK_MAX);
  assert.equal(useNova(d), false); d.nova = 1; d.shots.push({ x: 600, y: 300, vx: -1, vy: 0, r: 8 }); assert.ok(useNova(d)); assert.equal(d.shots.length, 0);
});

test('records use their own keys and never touch the first version', () => {
  const old = ['flock-runner.web.flock.v1', 'flock-runner.web.phase.v1']; store.set(old[0], '[{"score":999999}]');
  for (const [name, key] of Object.entries(KEYS)) if (name !== 'muted') assert.ok(!old.includes(key));
  const r = saveScore('normal', { score: 500, stage: 2 }); assert.equal(r.rank, 0); assert.equal(loadBoard('normal')[0].score, 500); assert.equal(store.get(old[0]), '[{"score":999999}]');
  saveScore('daily', { score: 700, day: 20261226 }); assert.equal(loadBoard('daily', 20261226).length, 1); assert.equal(loadBoard('daily', 20261227).length, 0);
  assert.doesNotMatch(['main', 'meta', 'logic', 'scene'].map((n) => text(`${n}.mjs`)).join(''), /\.web\.(flock|phase)\.v1/);
});

test('marks are given once, unlock scarves, and there is always a nearest next one', () => {
  store.clear(); const m = loadMeta(); assert.equal(nextMark(m, 'flock').goal > 0, true);
  const run = { mode: 'flock', board: 'normal', stage: 3, score: 9000, distance: 5000, stats: { graze: 25, maxChain: 51 } }, got = settle(m, run);
  assert.deepEqual(got.fresh.map((k) => k.id).sort(), ['chain50', 'graze', 'sky2', 'sky3']); assert.deepEqual(got.scarves.map((s) => s.id), ['ai', 'yamabuki']); assert.equal(settle(m, run).fresh.length, 0);
  assert.equal(nextMark(m, 'phase').id, 'phase4'); assert.equal(SCARVES.at(-1).need, MARKS.length);
});

test('every melody fills its bars', () => {
  for (const id of Object.keys(SONGS)) { const s = compile(id); for (const k of ['A', 'B']) assert.equal(s.parts[k].beats, s.parts[k].bars * s.beats, `${id} ${k}`); } assert.equal(new Set(SKY_SONGS).size, 5);
});

test('sharing stays a player action with the public address', async () => {
  assert.match(shareCopy({ board: 'normal', score: 1200, stage: 3, chain: 40 }), /1,200 点.*3つめの空/); let shared = null;
  assert.equal(await shareResult({ board: 'phase', score: 10 }, { share: async (v) => { shared = v; } }), 'shared'); assert.equal(shared.url, 'https://naojun.jp/works/flock-runner/');
});

test('the subset fonts cover every character on screen, stay small, and ship with their licence', () => {
  const have = new Set(text('fonts/glyphs.txt')), used = ['main.mjs', 'meta.mjs', 'logic.mjs', 'scene.mjs', 'versions.js'].map((f) => text(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')).join('');
  assert.deepEqual([...new Set(used)].filter((c) => c.codePointAt(0) > 0x2000 && !have.has(c)), [], 'run scripts/build_flock_fonts.py');
  const files = readdirSync(at('fonts/')); assert.equal(files.filter((f) => f.startsWith('OFL-')).length, 2); assert.ok(files.filter((f) => f.endsWith('.woff2')).reduce((n, f) => n + statSync(at(`fonts/${f}`)).size, 0) < 200_000);
});

test('nothing is fetched from outside, and the public files hold no debug hook or family name', () => {
  const code = readdirSync(at('')).filter((f) => /\.(mjs|js|css)$/.test(f)).map(text).join('\n'); assert.doesNotMatch(code.replaceAll('https://naojun.jp/works/flock-runner/', ''), /https?:\/\//); assert.doesNotMatch(code, /__flockTest|パパ|ママ/);
});

test('both versions load the hidden menu and remember the choice under one key', () => {
  assert.match(text('index.html'), /versions\.js[^>]*data-version="2"/); assert.match(text('v1/index.html'), /\.\.\/versions\.js[^>]*data-version="1"/); assert.match(text('v1/index.html'), /name="robots" content="noindex"/);
  assert.match(text('versions.js'), /flock-runner-version/); assert.deepEqual(Object.keys(modes), ['flock', 'phase']); void resetFlock;
});
