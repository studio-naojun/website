// 二代のための書きおろしの曲。音源も既存の旋律も使わない。1小節は beats 拍、1拍は4ステップ。
// 旋律は「音名:拍」。太鼓は16分の並び（X=強い x=ふつう o=弱い）。編成は area ごとに変わる。
const A = (s) => s.trim().split(/\s+/);
export const SONGS = {
  forest: { bpm: 116, beats: 4, swing: 0, root: 62, scale: [0, 2, 4, 7, 9], lead: 'flute', second: 'koto', pad: .75, arp: [0, 2, 1, 3, 2, 4, 3, 2], low: [[0, 0, 1.4], [1.5, 1, .9], [2.5, 2, .5], [3, 1, .9]],
    drums: { k: 'X.....x...x.....', r: '....x.......x..o', s: 'o.x.o.x.o.x.o.xx' },
    A: { chords: A('D Bm7 G A D F#m G A'), melody: 'A4:.5 D5:.5 E5:1 F#5:1.5 E5:.5 D5:1 B4:1 D5:1.5 r:.5 B4:.5 D5:.5 E5:1 G5:1 F#5:1 E5:3 r:1 A5:1 F#5:.5 E5:.5 D5:1 F#5:1 E5:1 C#5:.5 D5:.5 E5:1 A4:1 B4:.5 D5:.5 G5:1 F#5:1 E5:1 E5:1.5 D5:.5 C#5:1 A4:1' },
    B: { chords: A('G A F#m Bm G A D A'), melody: 'D5:1.5 E5:.5 D5:1 B4:1 C#5:1.5 D5:.5 E5:2 A5:1.5 G5:.5 F#5:1 C#5:1 D5:3 r:.5 F#5:.5 G5:1 F#5:.5 G5:.5 B5:1 G5:1 A5:1.5 G5:.5 E5:1 C#5:1 D5:1 F#5:.5 E5:.5 D5:2 r:4' } },
  dusk: { bpm: 126, beats: 4, swing: .14, root: 57, scale: [0, 2, 3, 7, 8], lead: 'koto', second: 'flute', pad: .5, arp: [0, 3, 2, 3, 1, 3, 2, 4], low: [[0, 0, .7], [.75, 0, .5], [1.5, 1, .8], [2.5, 0, .5], [3, 1, .8]],
    drums: { k: 'X..x....X.x.....', r: '....X..o....X.oo', s: 'x.oxx.oxx.oxx.ox' },
    A: { chords: A('Am F Dm E Am F E Am'), melody: 'E5:.75 F5:.25 E5:.5 C5:.5 B4:1 A4:1 C5:1 A4:.5 C5:.5 F5:1.5 E5:.5 D5:.5 F5:.5 A5:1 F5:.5 E5:.5 D5:1 E5:2 r:.5 B4:.5 C5:.5 D5:.5 E5:.75 F5:.25 E5:.5 C5:.5 A5:1.5 F5:.5 E5:1 C5:1 A4:1 C5:1 B4:.5 C5:.5 B4:.5 A4:.5 G#4:1 B4:1 A4:3 r:1' },
    B: { chords: A('Dm G C F Dm E Am E'), melody: 'A5:1 F5:.5 A5:.5 D5:2 G5:1 F5:.5 G5:.5 B4:2 E5:1 G5:1 C6:1.5 B5:.5 A5:3 r:1 F5:.5 E5:.5 D5:1 A5:1 F5:1 E5:1.5 F5:.5 E5:1 B4:1 C5:1 B4:.5 C5:.5 A4:2 r:4' } },
  water: { bpm: 144, beats: 3, swing: 0, root: 67, scale: [0, 2, 4, 7, 11], lead: 'flute', second: 'bell', pad: 1, arp: [0, 1, 2, 3, 4, 3], low: [[0, 0, 1.8], [2, 1, .9]],
    drums: { k: 'X.......x...', r: '....x...o...', s: 'x.o.x.o.x.oo' },
    A: { chords: A('G Em C D G Bm C D'), melody: 'D5:2 G5:1 F#5:1.5 E5:.5 B4:1 E5:2 G5:1 A5:3 B5:2 A5:1 F#5:1.5 G5:.5 D5:1 E5:1 G5:1 C5:1 D5:2 r:1' },
    B: { chords: A('Em C G D Em Am C D'), melody: 'B5:1.5 A5:.5 G5:1 E5:2 G5:1 D5:1 G5:1 B5:1 A5:2 F#5:1 G5:1.5 F#5:.5 E5:1 C5:1 E5:1 A5:1 G5:1 E5:1 C5:1 D5:2 r:1' } },
  festival: { bpm: 142, beats: 4, swing: .06, root: 57, scale: [0, 2, 4, 7, 9], lead: 'flute', second: 'koto', pad: .45, arp: [0, 2, 3, 2, 4, 2, 3, 2], low: [[0, 0, .5], [1, 0, .5], [1.5, 1, .5], [2, 0, .5], [3, 1, .5], [3.5, 2, .4]],
    drums: { k: 'X..xX...X..xX.x.', r: 'o.x.X.xoo.x.X.xx', s: 'x.x.x.x.x.x.x.x.', b: 'X.....X.....X...' },
    A: { chords: A('A A F#m D A E D E'), melody: 'E5:.5 E5:.5 F#5:.5 A5:1 F#5:.5 E5:1 C#5:.5 E5:1 C#5:.5 B4:1 A4:1 F#5:.5 F#5:.5 A5:.5 B5:1 A5:.5 F#5:1 A5:1.5 F#5:.5 E5:1 r:1 E5:.5 E5:.5 F#5:.5 A5:1 B5:.5 C#6:1 B5:1.5 A5:.5 F#5:1 E5:1 F#5:.5 A5:1 F#5:.5 E5:.5 D5:.5 F#5:1 E5:2 r:2' },
    B: { chords: A('D E C#m F#m D E A E'), melody: 'A5:1.5 F#5:.5 D5:1 F#5:1 B5:1.5 G#5:.5 E5:2 G#5:1 E5:.5 G#5:.5 C#6:1 B5:1 A5:3 r:1 F#5:.5 A5:.5 F#5:.5 D5:.5 F#5:1 A5:1 G#5:1 B5:1 E5:1 G#5:1 A5:3 r:1 r:4' } },
  peak: { bpm: 134, beats: 4, swing: 0, root: 64, scale: [0, 2, 3, 7, 10], lead: 'string', second: 'flute', pad: 1.1, arp: [0, 2, 4, 2, 3, 2, 4, 2], low: [[0, 0, 1.3], [1.5, 0, .4], [2, 1, .9], [3, 2, .4], [3.5, 1, .4]],
    drums: { k: 'X.....x.X.x.....', r: '....X.......X..x', s: 'x.xxx.xxx.xxx.xx', b: 'X.......X.......' },
    A: { chords: A('Em C G D Em C Am B'), melody: 'E5:1.5 G5:.5 B5:2 C6:1 B5:.5 G5:.5 E5:2 D5:1.5 G5:.5 B5:1 A5:1 F#5:3 r:1 G5:1.5 F#5:.5 E5:1 B4:1 C5:1 E5:1 G5:1 C6:1 A5:1.5 B5:.5 C6:1 A5:1 B5:2 F#5:1 D#5:1' },
    B: { chords: A('C D Bm Em C D Em B'), melody: 'G5:1 E5:.5 G5:.5 C6:2 A5:1 F#5:.5 A5:.5 D6:2 B5:1.5 A5:.5 F#5:1 D5:1 E5:3 B4:1 E5:.5 G5:.5 C6:1 B5:1 G5:1 A5:1.5 G5:.5 F#5:1 A5:1 G5:1 F#5:1 E5:2 r:4' } },
  lord: { bpm: 156, beats: 4, swing: 0, root: 62, scale: [0, 2, 3, 7, 8], lead: 'koto', second: 'string', pad: .9, arp: [0, 2, 3, 0, 2, 3, 0, 4], low: [[0, 0, .6], [.75, 0, .6], [1.5, 2, .4], [2, 0, .6], [2.75, 1, .6], [3.5, 2, .4]],
    drums: { k: 'X..X..X.X..X..x.', r: '....X..x....X.xx', s: 'xoxoxoxoxoxoxoxo', b: 'X.....x.X.....xx' },
    A: { chords: A('Dm Dm Bb C Dm Gm Bb A'), melody: 'D5:.75 F5:.75 A5:.5 G5:.5 F5:.5 E5:1 D5:.75 E5:.75 F5:.5 D5:1 A4:1 D5:.75 F5:.75 Bb5:.5 A5:.5 G5:.5 F5:1 G5:1.5 E5:.5 C5:1 r:1 A5:.75 D6:.75 C6:.5 A5:.5 G5:.5 F5:1 G5:.75 Bb5:.75 A5:.5 G5:1 D5:1 F5:1 D5:.5 F5:.5 Bb5:1 A5:1 A5:2 C#5:1 E5:1' },
    B: { chords: A('Gm Dm Eb A Gm Dm Eb A'), melody: 'Bb5:3 A5:1 F5:2 D5:2 G5:3 Bb5:1 A5:4 D6:2 C6:1 Bb5:1 A5:3 F5:1 Eb5:1 G5:1 Bb5:1 G5:1 A5:1 G5:.5 F5:.5 E5:1 C#5:1' } },
  perch: { bpm: 84, beats: 4, swing: 0, root: 62, scale: [0, 2, 4, 7, 9], lead: 'bell', second: 'koto', pad: 1.15, arp: [0, 2, 3, 4, 3, 2, 1, 2], low: [[0, 0, 3.4]], drums: {}, use: 'forest' },
  curtain: { bpm: 116, beats: 4, swing: 0, root: 64, scale: [0, 2, 4, 7, 9], lead: 'bell', second: 'flute', pad: .7, arp: [0, 2, 4, 2, 3, 2, 4, 3], low: [[0, 0, .4], [.5, 0, .3], [1.5, 0, .4], [2, 1, .4], [3, 0, .4], [3.5, 2, .3]],
    drums: { k: 'X...X...X...X...', r: '....X.......X...', s: '..x...x...x...xo' }, night: A('C#m A F#m B C#m A F#m B'),
    A: { chords: A('E C#m A B E C#m A B'), melody: 'B4:.5 E5:.5 F#5:.5 G#5:1 F#5:.5 E5:1 C#5:1.5 E5:.5 B4:1 r:1 C#5:.5 E5:.5 F#5:.5 A5:1 G#5:.5 F#5:1 F#5:2 r:2 B5:1 G#5:.5 F#5:.5 E5:1 G#5:1 F#5:.5 E5:1 C#5:.5 E5:2 A5:1 G#5:.5 F#5:.5 E5:1 C#5:1 F#5:2 r:2' },
    B: { chords: A('A B G#m C#m A B E B'), melody: 'C#5:1 E5:1 A5:1.5 G#5:.5 F#5:3 r:1 G#5:1 B5:.5 G#5:.5 F#5:1 D#5:1 E5:3 r:1 A5:.5 G#5:.5 E5:1 C#5:1 E5:1 F#5:1 B4:1 D#5:1 F#5:1 E5:3 r:1 r:4' } }
};
SONGS.perch.A = SONGS.forest.A; SONGS.perch.B = SONGS.forest.B;
export const SKY_SONGS = ['forest', 'dusk', 'water', 'festival', 'peak'];
/** 主の曲は、直前の空の調に寄せて移す。 */
export const LORD_SHIFT = [0, -5, 5, -5, 2];

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharp = (s) => (s === '#' ? 1 : s === 'b' ? -1 : 0);
export function midi(name) { const m = /^([A-G])([#b]?)(\d)$/.exec(name); return 12 * (Number(m[3]) + 1) + LETTER[m[1]] + sharp(m[2]); }
export function chord(name) { const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name), root = LETTER[m[1]] + sharp(m[2]); return { root, tones: [0, m[3] ? 3 : 4, 7, ...(m[4] ? [10] : [])] }; }
export function parse(text) { let at = 0; const out = []; for (const w of text.split(' ')) { const [n, l] = w.split(':'), len = Number(l); if (n !== 'r') out.push({ at, len, note: midi(n) }); at += len; } return { notes: out, beats: at }; }
const compiled = new Map();
/** 曲を、すぐ引ける形にする。form は A A B A の順。 */
export function compile(id) {
  if (compiled.has(id)) return compiled.get(id); const s = SONGS[id], parts = {};
  for (const k of ['A', 'B']) { const p = parse(s[k].melody), at = new Map(); for (const n of p.notes) at.set(Math.round(n.at * 4), n); parts[k] = { chords: s[k].chords.map(chord), night: (k === 'A' && s.night || s[k].chords).map(chord), at, bars: s[k].chords.length, beats: p.beats }; }
  const v = { ...s, id, parts, form: ['A', 'A', 'B', 'A', 'B'] }; compiled.set(id, v); return v;
}
