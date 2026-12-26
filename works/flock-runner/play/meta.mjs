// 記録、渡りのしるし（やりこみの目あて）、えりまき。端末の中だけに残す。使えない端末でも遊べる。
import { SKIES } from './logic.mjs?v=20261226b';
const PREFIX = 'flock-runner.web.v2.';
export const KEYS = Object.freeze({ normal: PREFIX + 'normal', easy: PREFIX + 'easy', daily: PREFIX + 'daily', phase: PREFIX + 'phase', meta: PREFIX + 'meta', muted: 'flock-runner.web.muted' });
export function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
export function write(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }

/** 種目：normal / easy / daily / phase。きょうの空は日付が変わると記録も新しくなる。 */
export function loadBoard(name, day = null) {
  try { const list = JSON.parse(read(KEYS[name]) || '[]'); return Array.isArray(list) ? list.filter((e) => e && Number.isFinite(e.score) && (name !== 'daily' || e.day === day)).sort((a, b) => b.score - a.score).slice(0, 3) : []; } catch { return []; }
}
export function saveScore(name, entry) { const board = [...loadBoard(name, entry.day), entry].sort((a, b) => b.score - a.score).slice(0, 3); return { board, rank: board.indexOf(entry), saved: write(KEYS[name], JSON.stringify(board)) }; }

const inFlock = (r) => r.mode === 'flock', best = (k) => (m) => m.best[k] || 0;
const from = (id, name, how, goal, now, ok) => ({ id, name, how, goal, now, ok });
/** now(累計) が goal に届くか、ok(その回) が真になると、しるしが押される。 */
export const MARKS = Object.freeze([
  from('sky2', '夕やけの里へ', `二つめの空「${SKIES[1].name}」に着く`, 2, best('stage')),
  from('graze', 'かすめ鳥', '一回で すれすれを 25回', 25, best('graze')),
  from('chain50', '五十のつながり', 'つながりを 50まで のばす', 50, best('chain')),
  from('arcs', '星のみちすじ', '一回で ひとつなぎを 5回', 5, best('arcs')),
  from('sky3', '水かがみへ', `三つめの空「${SKIES[2].name}」に着く`, 3, best('stage')),
  from('rescue', 'おかえり', '一回で はぐれ鳥を 5羽 むかえる', 5, best('rescued')),
  from('clean', '無傷の空', 'ひとつの空を 一度もぶつからずに渡る', 1, best('cleanStage')),
  from('phase4', '夕まぐれまで', '昼と夜で「夕まぐれ」に着く', 4, best('level')),
  from('dare', '賭けごころ', '一回で 賭けの札を 3枚えらぶ', 3, best('dares')),
  from('fork', '細道ずき', '一回で 細い道を 6回ぬける', 6, best('forks')),
  from('sky4', '花火の夜へ', `四つめの空「${SKIES[3].name}」に着く`, 4, best('stage')),
  from('just', 'きわどい羽', '昼と夜で きわどい切りかえを 一回で25回', 25, best('just')),
  from('sky5', '星ふる峰へ', `五つめの空「${SKIES[4].name}」に着く`, 5, best('stage')),
  from('chain150', '百五十のつながり', 'つながりを 150まで のばす', 150, best('chain')),
  from('solo', 'ひとり旅', 'ルミだけで 主を しずめる', 1, best('soloLord')),
  from('phase7', '丑三つまで', '昼と夜で「丑三つ」に着く', 7, best('level')),
  from('lap', '五つの空を渡る', '雷雲の主を しずめて 二巡目へ', 6, best('stage')),
  from('score', '十五万の風', '群れで渡る NORMALで 150,000点', 150000, best('normalScore'))
]);
export const SCARVES = Object.freeze([
  { id: 'shu', name: '朱', need: 0, colors: ['#e2502f', '#b8392a'] }, { id: 'ai', name: '藍', need: 2, colors: ['#3f73cd', '#23478f'] },
  { id: 'yamabuki', name: '山吹', need: 4, colors: ['#f2a900', '#b87400'] }, { id: 'wakakusa', name: '若草', need: 7, colors: ['#78b843', '#4a7f2c'] },
  { id: 'momo', name: '桃', need: 10, colors: ['#f07fa6', '#bd4d78'] }, { id: 'sumi', name: '墨', need: 13, colors: ['#3a4066', '#1f2342'] }, { id: 'niji', name: '虹', need: 18, colors: ['#e2502f', '#7b56bf', '#f2a900', '#3f73cd', '#78b843'] }
].map(Object.freeze));

export function loadMeta() {
  const blank = { best: {}, marks: [], scarf: 'shu', runs: 0, far: {}, taught: {} };
  try { const m = JSON.parse(read(KEYS.meta) || 'null'); if (!m || typeof m !== 'object') return blank; return { ...blank, ...m, best: { ...m.best }, far: { ...m.far }, taught: { ...m.taught }, marks: Array.isArray(m.marks) ? m.marks.filter((id) => MARKS.some((k) => k.id === id)) : [] }; } catch { return blank; }
}
export function saveMeta(m) { return write(KEYS.meta, JSON.stringify(m)); }
/** 一回ぶんの結果を足しこみ、新しく押されたしるしを返す。 */
export function settle(meta, run) {
  const top = (k, v) => { if (Number.isFinite(v)) meta.best[k] = Math.max(meta.best[k] || 0, v); }, s = run.stats || {}; meta.runs += 1;
  if (inFlock(run)) { top('stage', run.stage); top('chain', s.maxChain); for (const k of ['graze', 'arcs', 'rescued', 'cleanStage', 'dares', 'forks', 'soloLord']) top(k, s[k]); if (run.board === 'normal') top('normalScore', run.score); meta.far[run.board] = Math.max(meta.far[run.board] || 0, run.distance || 0); }
  else { top('level', run.stage); top('just', s.just); }
  const before = scarfCount(meta), fresh = MARKS.filter((k) => !meta.marks.includes(k.id) && k.now(meta) >= k.goal); meta.marks.push(...fresh.map((k) => k.id));
  return { fresh, scarves: SCARVES.slice(before, scarfCount(meta)) };
}
export const scarfCount = (m) => SCARVES.filter((s) => s.need <= m.marks.length).length;
export const scarfOf = (m) => SCARVES.find((s) => s.id === m.scarf && s.need <= m.marks.length) || SCARVES[0];
/** 次の目あて：まだのしるしのうち、いまの種目で いちばん近いもの。 */
export function nextMark(meta, mode) {
  const open = MARKS.filter((k) => !meta.marks.includes(k.id)), isPhase = (k) => ['phase4', 'phase7', 'just'].includes(k.id);
  const own = open.filter((k) => isPhase(k) === (mode === 'phase')), list = own.length ? own : open;
  return list.map((k) => ({ ...k, value: Math.min(k.goal, k.now(meta)), rate: k.now(meta) / k.goal })).sort((a, b) => b.rate - a.rate)[0] || null;
}
export const today = (now = new Date()) => now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
