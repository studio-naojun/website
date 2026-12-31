/** ずきん: colours and patterns for the hood, earned by climbing. Free, and kept only on this device. */
const KEY = 'ametsuta-v4-save';
/** goal(s): s = lifetime {best (m), chain, perfects, birds, total (m), runs}. `need` drives the "next goal" line. */
export const HOODS = [
  {id: 'shiro', name: 'しろ', how: 'はじめから', of: null, need: 0, base: '#FFFDF7', shade: '#E3E2EC', knot: '#FFFDF7'},
  {id: 'sora', name: 'そら', how: '10 m のぼる', of: 'best', need: 10, base: '#BFE0EE', shade: '#93BFD6', knot: '#FFFDF7', art: 'cloud', ink: '#F4FBFD'},
  {id: 'mizutama', name: 'みずたま', how: 'ぴたり 3連続', of: 'chain', need: 3, base: '#FFFDF7', shade: '#DADDEA', knot: '#7FB4D3', art: 'dots', ink: '#7FB4D3'},
  {id: 'wakaba', name: 'わかば', how: '25 m のぼる', of: 'best', need: 25, base: '#CFE3A4', shade: '#A3C27A', knot: '#7FA65C', art: 'leaf', ink: '#7FA65C'},
  {id: 'ajisai', name: 'あじさい', how: 'ぴたり 30回', of: 'perfects', need: 30, base: '#CFC6EA', shade: '#A79CD0', knot: '#8E9FDB', art: 'flower', ink: '#F5F1FF'},
  {id: 'kotori', name: 'ことり', how: '小鳥と 5回', of: 'birds', need: 5, base: '#F7DC8B', shade: '#DDB75E', knot: '#D98A3D', art: 'wing', ink: '#D9A03F'},
  {id: 'yuyake', name: 'ゆうやけ', how: '45 m のぼる', of: 'best', need: 45, base: '#F6BC93', shade: '#DB9070', knot: '#E27C5D', art: 'bands', ink: '#EE9573'},
  {id: 'sakura', name: 'さくら', how: '合計 500 m', of: 'total', need: 500, base: '#F8D3DB', shade: '#E0A8B6', knot: '#E08DA2', art: 'petal', ink: '#E899AC'},
  {id: 'shima', name: 'しましま', how: '50回 のぼる', of: 'runs', need: 50, base: '#FFFDF7', shade: '#DCDCE6', knot: '#D9402F', art: 'stripes', ink: '#E2705F'},
  {id: 'hoshi', name: 'ほしぞら', how: '70 m のぼる', of: 'best', need: 70, base: '#51608F', shade: '#3C4871', knot: '#F4D27A', art: 'stars', ink: '#F4D27A'},
  {id: 'niji', name: 'にじ', how: 'ぴたり 7連続', of: 'chain', need: 7, base: '#FFFDF7', shade: '#DCDCE6', knot: '#8FC3DD', art: 'rainbow', ink: '#F0A08E'},
  {id: 'hare', name: 'はれ', how: '100 m のぼる', of: 'best', need: 100, base: '#F5C95C', shade: '#D9A23A', knot: '#D9402F', art: 'sun', ink: '#FFF3CC'}
];
const UNIT = {best: 'm', total: 'm', chain: '連続', perfects: '回', birds: '回', runs: '回'};
export function createCloset(storage) {
  let s = {hood: 'shiro', got: ['shiro'], best: 0, chain: 0, perfects: 0, birds: 0, total: 0, runs: 0}, store = storage; try { store ??= localStorage; } catch {}
  try {
    const v = JSON.parse(store.getItem(KEY) || '{}');
    for (const k of ['best', 'chain', 'perfects', 'birds', 'total', 'runs']) if (Number.isFinite(v[k])) s[k] = Math.max(0, v[k]);
    if (Array.isArray(v.got)) s.got = HOODS.filter(h => h.id === 'shiro' || v.got.includes(h.id)).map(h => h.id); if (s.got.includes(v.hood)) s.hood = v.hood;
  } catch {}
  const save = () => { try { store.setItem(KEY, JSON.stringify(s)); } catch {} };
  return {
    has: id => s.got.includes(id), get count() { return s.got.length; }, get worn() { return HOODS.find(h => h.id === s.hood); }, get stats() { return {...s}; },
    wear(id) { if (!s.got.includes(id)) return false; s.hood = id; save(); return true; },
    /** One finished climb: {height (world units), chain, perfects, birds}. Returns the hoods it earned. */
    finish(r) {
      const m = r.height / 10; s.best = Math.max(s.best, m); s.chain = Math.max(s.chain, r.chain); s.perfects += r.perfects; s.birds += r.birds; s.total += m; s.runs++;
      const fresh = HOODS.filter(h => h.of && !s.got.includes(h.id) && s[h.of] >= h.need - 1e-9); s.got.push(...fresh.map(h => h.id)); save(); return fresh;
    },
    /** How far along a hood is, as words: "あと 12 m". */
    left(h) { const n = Math.max(0, h.need - s[h.of]); return h.of === 'chain' ? `いま ${s.chain}${UNIT.chain}` : 'あと ' + (UNIT[h.of] === 'm' ? n.toFixed(1) + ' m' : Math.ceil(n) + UNIT[h.of]); },
    /** The nearest hood still to earn, counting progress as a share of its goal. */
    get next() { return HOODS.filter(h => h.of && !s.got.includes(h.id)).sort((a, b) => s[b.of] / b.need - s[a.of] / a.need || a.need - b.need)[0] || null; }
  };
}
