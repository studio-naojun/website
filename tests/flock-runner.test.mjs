// 初代(play/v1)は、公開したときの規則と記録のまま残す。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CONFIG, LIVE_DRAFT_RECTS, draftChoiceAtPoint, modes } from '../works/flock-runner/play/v1/logic.mjs';
import { shareCopy, shareResult } from '../works/flock-runner/play/v1/share.mjs';

const seeded = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function play(mode, drive) {
  const real = Math.random; Math.random = seeded(7);
  try {
    const state = { modeData: {} }; modes[mode].reset(state, false);
    for (let i = 0; i < 1800; i += 1) { drive(state.modeData); modes[mode].update(state, CONFIG.STEP); }
    return { score: modes[mode].score(state), data: state.modeData };
  } finally { Math.random = real; }
}

test('the flock mode plays out the same way for the same inputs', () => {
  const { score, data } = play('flock', (d) => { d.held = d.runners[0].y > 360; d.invuln = 1; });
  assert.deepEqual([score, data.stage, data.runners.filter((r) => r.alive).length], [8633, 2, 12]);
});

test('the day and night mode ends after three hits', () => {
  const { score, data } = play('phase', () => {});
  assert.deepEqual([score, data.lives, data.over], [868, 0, true]);
});

test('sharing stays a player action with the public address', async () => {
  assert.match(shareCopy({ mode: 'flock', easy: true, score: 1200, stage: 3 }), /1,200 点.*EASY/);
  let shared = null;
  assert.equal(await shareResult({ mode: 'phase', score: 10 }, { share: async (v) => { shared = v; } }), 'shared');
  assert.equal(shared.url, 'https://naojun.jp/works/flock-runner/');
});

test('the public build has no debug hooks or family preset names', () => {
  const code = ['main', 'logic', 'scene'].map((n) => readFileSync(new URL(`../works/flock-runner/play/v1/${n}.mjs`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(code, /__flockTest|location\.search|パパ|ママ/);
});

test('tapping a support card picks it, and tapping elsewhere picks nothing', () => {
  LIVE_DRAFT_RECTS.forEach((r, i) => assert.equal(draftChoiceAtPoint({ x: r.x + r.w / 2, y: r.y + r.h / 2 }), i));
  assert.equal(draftChoiceAtPoint({ x: 150, y: 300 }), -1);
});
