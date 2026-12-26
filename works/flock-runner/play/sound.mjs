// 二代の音。弦・鐘・太鼓は、その場で波形を計算して小さな音の部品にし、曲の譜(songs.mjs)どおりに鳴らす。
import { SKY_SONGS, LORD_SHIFT, compile } from './songs.mjs?v=20261226b';
const OPEN = 15500, hz = (n) => 440 * 2 ** ((n - 69) / 12), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------------------------------------------------- 音の部品 ---- */
function noiseOf(seed) { let s = seed; return () => { s = s * 16807 % 2147483647; return s / 1073741823.5 - 1; }; }
/** はじいた弦。短いざわめきを輪にして回し、少しずつ高い音を失わせる。 */
function string(rate, f, seconds, bright, damp, seed = 7) {
  const out = new Float32Array(Math.floor(rate * seconds)), period = rate / f - .5, n = Math.ceil(period), frac = n - period, line = new Float32Array(n + 1), r = noiseOf(seed); let y = 0;
  for (let i = 0; i < n; i += 1) { y += ((i < n * .16 ? 1 : -.19) * .55 + r() * .45 - y) * bright; line[i] = y; }
  let mean = 0; for (let i = 0; i < n; i += 1) mean += line[i] / n; for (let i = 0; i < n; i += 1) line[i] -= mean;
  let p = 0, last = 0, peak = 0; for (let i = 0; i < out.length; i += 1) { const q = (p + 1) % n, a = line[p], v = a * (1 - frac) + line[q] * frac; out[i] = a; line[p] = (v * .5 + last * .5) * damp; last = v; p = q; peak = Math.max(peak, Math.abs(a)); }
  const fade = rate * .06; for (let i = 0; i < out.length; i += 1) out[i] = out[i] / peak * Math.min(1, i / 40) * Math.min(1, (out.length - i) / fade); return out;
}
function partials(rate, f, seconds, list, attack = .002) { const out = new Float32Array(Math.floor(rate * seconds)); let peak = 0; for (let i = 0; i < out.length; i += 1) { const t = i / rate; let v = 0; for (const [m, g, d] of list) v += g * Math.exp(-t / d) * Math.sin(6.28318 * f * m * t); out[i] = v * Math.min(1, t / attack) * Math.min(1, (seconds - t) / .04); peak = Math.max(peak, Math.abs(out[i])); } for (let i = 0; i < out.length; i += 1) out[i] /= peak; return out; }
function skin(rate, from, to, seconds, click, seed) { const out = new Float32Array(Math.floor(rate * seconds)), r = noiseOf(seed); let ph = 0, lp = 0; for (let i = 0; i < out.length; i += 1) { const t = i / rate; ph += 6.28318 * (to + (from - to) * Math.exp(-t * 26)) / rate; lp += (r() - lp) * .22; out[i] = (Math.sin(ph) * Math.exp(-t * 4.6 / seconds) + Math.sin(ph * 1.59) * .24 * Math.exp(-t * 11 / seconds) + lp * click * Math.exp(-t * 70)) * Math.min(1, t / .0012) * Math.min(1, (seconds - t) / .02); } return out; }
function hiss(rate, seconds, decay, tone, seed, attack = .001) { const out = new Float32Array(Math.floor(rate * seconds)), r = noiseOf(seed); let a = 0, b = 0; for (let i = 0; i < out.length; i += 1) { const t = i / rate, w = r(); a += (w - a) * tone; b += (a - b) * tone * .5; out[i] = (w - a) * Math.min(1, t / attack) * Math.exp(-t / decay) * Math.min(1, (seconds - t) / .01) + b * 0; } return out; }

export function makeInstruments(ctx, destination) {
  const rate = ctx.sampleRate, node = (g = 1) => { const n = ctx.createGain(); n.gain.value = g; return n; };
  const buffer = (data) => { const b = ctx.createBuffer(1, data.length, rate); b.getChannelData(0).set(data); return b; };
  // まとめ役：曲 → こもり具合 → 全体。残響はひとつの部屋を分けあう。
  const master = node(1), glue = ctx.createDynamicsCompressor(), top = ctx.createDynamicsCompressor(), tune = node(.76), dim = ctx.createBiquadFilter(), fx = node(.9), wet = node(.34), room = ctx.createConvolver();
  glue.threshold.value = -15; glue.ratio.value = 2; glue.attack.value = .012; glue.release.value = .16; top.threshold.value = -5; top.ratio.value = 14; top.attack.value = .002; top.release.value = .09; dim.type = 'lowpass'; dim.frequency.value = OPEN; dim.Q.value = .4;
  const ir = ctx.createBuffer(2, Math.floor(rate * 1.7), rate); for (let c = 0; c < 2; c += 1) { const d = ir.getChannelData(c), r = noiseOf(31 + c * 17); let lp = 0; for (let i = 0; i < d.length; i += 1) { const t = i / rate; lp += (r() - lp) * clamp(.62 - t * .3, .12, .62); d[i] = lp * Math.exp(-t * 3.7) * Math.min(1, t / .012) * .5; } } room.normalize = true; room.buffer = ir;
  const air = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 2400; air.gain.value = 5; body.type = 'lowshelf'; body.frequency.value = 170; body.gain.value = -3.5; // 小さなスピーカーでも旋律が立つように
  tune.connect(body); body.connect(air); air.connect(dim); dim.connect(glue); glue.connect(top); fx.connect(top); room.connect(wet); wet.connect(dim); top.connect(master); master.connect(destination);
  const tail = (amount) => { const s = node(amount); s.connect(room); return s; }, send = { lots: tail(.6), some: tail(.28), bit: tail(.1) };
  const kit = {
    koto: [45, 57, 69, 81].map((n) => [n, buffer(string(rate, hz(n), n > 70 ? 1.3 : 2.1, .93, n > 75 ? .994 : n > 62 ? .9965 : .998, n))]), low: [33, 45].map((n) => [n, buffer(string(rate, hz(n), 1.7, .34, .9985, n))]),
    bell: [60, 72, 84].map((n) => [n, buffer(partials(rate, hz(n), 1.7, [[1, 1, .55], [2, .1, .3], [3.93, .34, .16], [6.8, .07, .07], [9.4, .1, .035]]))]),
    k: buffer(skin(rate, 150, 56, .42, .7, 3)), b: buffer(skin(rate, 104, 41, .85, 1.1, 5)), r: buffer(skin(rate, 330, 205, .16, 1.5, 9)), s: buffer(hiss(rate, .09, .022, .45, 11, .004)), w: buffer(partials(rate, 1040, .09, [[1, 1, .016], [2.4, .5, .01], [5.1, .25, .005]], .0006)),
    swell: buffer((() => { const d = hiss(rate, 1.5, 4, .5, 21, 1.35); return d; })()), crash: buffer(hiss(rate, 1.5, .42, .5, 23, .002)), air: buffer(hiss(rate, 1, 9, .3, 25, .01))
  };
  const flute = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, .32, .13, .035, .03, .012, .008]));
  function sample(buf, t, gain, speed = 1, { to = tune, wet: w = null, pan = 0, stop = 0 } = {}) {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.playbackRate.value = speed; g.gain.setValueAtTime(gain, t); if (stop) { g.gain.setValueAtTime(gain, t + stop); g.gain.setTargetAtTime(.0001, t + stop, .05); }
    src.connect(g); let out = g; if (pan && ctx.createStereoPanner) { out = ctx.createStereoPanner(); out.pan.value = pan; g.connect(out); } out.connect(to); if (w) out.connect(w); src.start(t); if (stop) src.stop(t + stop + .4); return g;
  }
  const near = (set, n) => set.reduce((a, b) => (Math.abs(b[0] - n) < Math.abs(a[0] - n) ? b : a));
  const picked = (set) => (n, t, gain, opt) => { const [base, buf] = near(set, n); return sample(buf, t, gain, 2 ** ((n - base) / 12), opt); };
  const ins = {
    koto: picked(kit.koto), low: picked(kit.low), bell: picked(kit.bell),
    flute(n, t, len, gain, opt = {}) { // 息の音から入り、伸ばすほど ゆれる
      const f = hz(n), o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain(), end = t + len; o.setPeriodicWave(flute); o.frequency.setValueAtTime(f * .985, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); v.frequency.value = 5.2; vg.gain.setValueAtTime(0, t + Math.min(.22, len * .5)); vg.gain.linearRampToValueAtTime(f * .0075, t + Math.max(.4, len * .8)); v.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + .045); g.gain.linearRampToValueAtTime(gain * .78, t + Math.max(.09, len * .6)); g.gain.setTargetAtTime(.0001, end - .03, .045); o.connect(g); g.connect(opt.to || tune); g.connect(send.lots); o.start(t); v.start(t); o.stop(end + .3); v.stop(end + .3);
      const b = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), bg = ctx.createGain(); b.buffer = kit.air; bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 2.2; bg.gain.setValueAtTime(gain * .5, t); bg.gain.setTargetAtTime(gain * .07, t + .03, .05); bg.gain.setTargetAtTime(.0001, end - .03, .04); b.connect(bf); bf.connect(bg); bg.connect(opt.to || tune); b.start(t); b.stop(Math.min(t + .98, end + .15));
    },
    string(n, t, len, gain, { soft = .09, bright = 2600 } = {}) {
      const f = hz(n), lp = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + len; lp.type = 'lowpass'; lp.frequency.setValueAtTime(bright * .5, t); lp.frequency.linearRampToValueAtTime(bright, t + Math.min(len * .7, soft * 3)); lp.Q.value = .5; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + soft); g.gain.setTargetAtTime(.0001, end - .05, .09);
      for (const c of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(lp); o.start(t); o.stop(end + .55); } lp.connect(g); g.connect(tune); g.connect(send.some);
    }
  };
  return { ctx, master, dim, tune, fx, send, kit, ins, sample };
}

/* -------------------------------------------------------------- 譜を鳴らす ---- */
/** 曲の n ステップ目を時刻 t に鳴らす。heat=0..3 で楽器がふえ、alone のときは太鼓が消える。 */
export function playStep(kit, song, n, t, spb, { heat = 1, shift = 0, alone = false, night = false } = {}) {
  const { ins, send, sample, kit: k } = kit, bar = song.beats * 4, partLen = song.parts.A.bars * bar, at = Math.floor(n / partLen), lead = song.form[at % song.form.length], part = song.parts[lead], local = n % partLen, b = Math.floor(local / bar), s = local % bar, beat = spb * 4;
  const c = (night ? part.night : part.chords)[b], quiet = !Object.keys(song.drums).length, second = song.form.slice(0, at % song.form.length).includes(lead) || at >= song.form.length, fill = b === part.bars - 1, when = t + (s % 4 === 2 ? song.swing * beat : 0), human = ((n * 7919) % 13 - 6) * .0007;
  const tone = (i, base) => { const a = c.tones, r = base + ((c.root - base) % 12 + 12) % 12; return r + a[i % a.length] + 12 * Math.floor(i / a.length) + shift; };
  // 低い弦
  if (s === 0 || !quiet) for (const [at2, deg, len] of song.low) if (Math.round(at2 * 4) === s) { const r = 36 + ((c.root - 4 + 12) % 12) + 4 + shift, note = r + [0, 7, 12][deg]; ins.low(note > 55 ? note - 12 : note, when, .2, { stop: len * beat, wet: send.bit }); }
  // 和音の面
  if (s === 0) for (let i = 0; i < 3; i += 1) ins.string(tone(i, 55), t, beat * song.beats * .98, .03 * song.pad * (heat > 1 ? 1.25 : 1), { soft: quiet ? .5 : .22, bright: 1000 + heat * 330 });
  // 分散和音
  if (s % 2 === 0) { const i = song.arp[(s / 2) % song.arp.length], accent = s % 4 === 0 ? 1 : .72; ins.koto(tone(i, 60), when + human, (quiet ? .15 : .21) * accent, { wet: quiet ? send.lots : send.some, pan: -.5 + i * .25 }); if (heat > 2 && !quiet && s % 4 === 2) ins.bell(tone(i + 1, 72), when, .03, { wet: send.lots, pan: .35 }); }
  // 旋律。くり返しでは楽器がかわり、熱くなると追いかける声が入る
  const m = part.at.get(local);
  if (m && !(at === 0 && song.intro)) {
    const note = m.note + shift, len = m.len * beat, voice = second && lead === 'A' ? song.second : song.lead, vel = s === 0 ? 1.08 : 1;
    const say = (v, x, g, tt = when) => { if (v === 'flute') ins.flute(x, tt, len * .94, .1 * g); else if (v === 'string') ins.string(x, tt, len * .97, .068 * g, { soft: .06, bright: 3400 }); else if (v === 'bell') ins.bell(x, tt, .15 * g, { wet: send.lots }); else ins.koto(x, tt, .4 * g, { wet: send.some, pan: .08 }); };
    say(voice, note, vel); if (heat >= 2 && !quiet && m.len >= .5) { const under = [3, 4, 5, 7, 8, 9].find((d) => c.tones.includes((((m.note - d - c.root) % 12) + 12) % 12)); if (under) say(voice === 'koto' ? 'flute' : 'koto', note - under, .42); }
    if (voice === 'koto' && m.len >= 1.5 && !quiet) for (let i = 1; i < m.len * 2; i += 1) ins.koto(note, when + i * beat / 2, .17, { wet: send.some }); // 長い音は、弦をはじき直して保つ
  }
  if (quiet || alone) { if (alone && s % 8 === 0) sample(k.b, t, s ? .2 : .34, .92, { wet: send.bit }); return; }
  // 太鼓と小物
  const hit = (row, i) => ({ X: 1, x: .62, o: .3 })[row?.[i % row.length]] || 0, d = song.drums, warm = at === 0 && b < 2 ? .6 : 1; let v;
  if ((v = hit(d.k, s))) sample(k.k, when, v * .36 * warm, 1, { wet: send.bit }); if (heat > 0 && (v = hit(d.r, s)) && !(at === 0 && b < 1)) sample(k.r, when + human, v * .27, 1, { wet: send.some, pan: .3 }); if ((v = hit(d.s, s)) && (heat > 0 || s % 4 === 2)) sample(k.s, when + human, v * (heat > 1 ? .2 : .14), 1 + (s % 8 === 6 ? .12 : 0), { pan: -.35 });
  if (d.b && heat > 1 && (v = hit(d.b, s))) sample(k.b, when, v * .3, 1, { wet: send.some }); if (heat > 1 && s % 8 === 4) sample(k.w, when, .1, 1, { wet: send.some, pan: .4 });
  if (fill && s >= bar / 2) { const i = s - bar / 2; if (i % 2 === 0 || i > bar / 4) sample(i % 3 === 2 ? k.b : k.r, when, .16 + i * .022, 1 - i * .03, { wet: send.some, pan: -.3 + i * .08 }); } if (local === 0 && at > 0) sample(k.crash, t, .1, 1, { wet: send.lots, pan: .2 });
}

/* -------------------------------------------------------------- 遊びから使う ---- */
export function createSound() {
  let ctx = null, kit = null, muted = false, wanted = false, timer = 0, song = null, step = 0, zero = 0, shift = 0, id = 'forest', stage = 1, mode = 'flock', heat = 1, alone = false, night = false, clock = null, lastTone = {};
  const LEVEL = .82, live = () => ctx && ctx.state === 'running' && kit, spb = () => 60 / (clock ? clock.bpm : song.bpm) / 4;
  function ensure() { if (ctx) return true; const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false; try { ctx = new AC({ latencyHint: 'interactive' }); kit = makeInstruments(ctx, ctx.destination); kit.master.gain.value = muted ? 0 : LEVEL; } catch { ctx = null; return false; } return true; }
  // iPhoneでは指を離した時に初めて音がゆるされる。ゆるされてから回しはじめる。
  function wake() { if (!ctx || document.hidden) return; if (ctx.state === 'running') { if (wanted && !timer) begin(); return; } const r = ctx.resume(); if (r?.then) r.then(() => { if (wanted && !timer) begin(); }, () => {}); }
  function begin() { zero = ctx.currentTime + .09 - step * spb(); if (clock) sync(true); pump(); }
  function pump() {
    clearTimeout(timer); timer = 0; if (!live() || !wanted) return; const ahead = ctx.currentTime + .2;
    if (zero + step * spb() < ctx.currentTime - .05) { const late = Math.ceil((ctx.currentTime + .02 - zero) / spb()); if (clock) step = late; else zero = ctx.currentTime + .03 - step * spb(); } // 止まっていたぶんは追いかけない
    while (zero + step * spb() < ahead) { if (step >= 0) playStep(kit, song, step, Math.max(ctx.currentTime, zero + step * spb()), spb(), { heat, shift, alone, night }); step += 1; } timer = setTimeout(pump, 50);
  }
  function play(next, by = 0) { const same = id === next && shift === by && song; id = next; song = compile(next); shift = by; if (!same) { step = 0; if (live() && wanted) begin(); } }
  function choose() { play(mode === 'phase' ? 'curtain' : SKY_SONGS[(stage - 1) % 5]); }
  function sync(hard = false) { if (!clock || !ctx) return; const z = ctx.currentTime - clock.beat * 60 / clock.bpm; if (hard || Math.abs(z - zero) > .12) { zero = z; const s = Math.ceil(clock.beat * 4); if (hard || Math.abs(s - step) > 5) step = Math.max(0, s); } else zero += (z - zero) * .08; }
  // 効果音は、いま鳴っている曲の音階から高さを取る
  const note = (i) => { const s = song || compile('forest'), l = s.scale.length; return s.root + shift + 12 + s.scale[((i % l) + l) % l] + 12 * Math.floor(i / l); };
  const limit = (key, gap) => { const t = ctx.currentTime; if (t - (lastTone[key] ?? -9) < gap) return false; lastTone[key] = t; return true; };
  function sweep(t, len, from, to, gain, type = 'bandpass', q = 1.1) { const b = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); b.buffer = kit.kit.air; b.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + len * .28); g.gain.exponentialRampToValueAtTime(.0001, t + len); b.connect(f); f.connect(g); g.connect(kit.fx); g.connect(kit.send.some); b.start(t); b.stop(t + len + .02); }
  function chirp(t, from, to, gain) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + .075); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .1); o.connect(g); g.connect(kit.fx); g.connect(kit.send.lots); o.start(t); o.stop(t + .12); }
  function duck(depth, hold) { const t = ctx.currentTime, f = kit.dim.frequency; f.cancelScheduledValues(t); f.setTargetAtTime(depth, t, .012); f.setTargetAtTime(OPEN, t + hold, .28); }
  const SFX = {
    gate(t, n) { kit.sample(kit.kit.w, t, .16, .8 + Math.min(12, (n || 0) % 13) * .03, { to: kit.fx }); },
    graze(t, n) { const i = Math.min(11, Math.floor((n || 0) / 4) % 12); sweep(t, .16, 2600, 7200, .1); kit.ins.bell(note(i), t + .01, .2, { to: kit.fx, wet: kit.send.lots }); kit.ins.bell(note(i + 2), t + .07, .12, { to: kit.fx, wet: kit.send.lots }); },
    star(t, n) { kit.ins.bell(note(((n || 0) % 6) + 3), t, .17, { to: kit.fx, wet: kit.send.some }); },
    arc(t) { [0, 2, 4, 5, 7].forEach((i, k) => kit.ins.bell(note(i + 2), t + k * .055, .18, { to: kit.fx, wet: kit.send.lots })); },
    chain(t) { [0, 2, 4, 7].forEach((i, k) => kit.ins.koto(note(i), t + k * .05, .3, { to: kit.fx, wet: kit.send.lots })); },
    ready(t) { sweep(t, .5, 900, 5200, .12); [4, 7, 9].forEach((i, k) => kit.ins.bell(note(i), t + .08 + k * .07, .16, { to: kit.fx, wet: kit.send.lots })); },
    nova(t) { sweep(t, 1.05, 300, 6400, .5, 'bandpass', .7); kit.sample(kit.kit.b, t, .6, 1, { to: kit.fx, wet: kit.send.lots }); [0, 2, 4, 5, 7, 9].forEach((i, k) => kit.ins.koto(note(i), t + .05 + k * .04, .26, { to: kit.fx, wet: kit.send.lots })); },
    hurt(t) { duck(620, .42); kit.sample(kit.kit.b, t, .85, 1.12, { to: kit.fx, wet: kit.send.some }); sweep(t, .3, 2400, 380, .28); chirp(t + .09, 2500, 1500, .07); chirp(t + .2, 2100, 1150, .06); },
    guard(t) { duck(1600, .16); kit.sample(kit.kit.r, t, .5, .72, { to: kit.fx, wet: kit.send.some }); kit.ins.bell(note(2) - 12, t, .3, { to: kit.fx, wet: kit.send.lots }); },
    fall(t) { duck(420, 1.6); kit.sample(kit.kit.b, t, .9, .86, { to: kit.fx, wet: kit.send.lots }); sweep(t, .7, 1900, 240, .3); [7, 5, 4, 2, 0].forEach((i, k) => kit.ins.koto(note(i) - 12, t + .12 + k * .13, .3, { to: kit.fx, wet: kit.send.lots })); },
    join(t) { chirp(t, 1900, 2700, .07); chirp(t + .1, 2300, 3300, .06); [2, 4].forEach((i, k) => kit.ins.koto(note(i), t + k * .07, .24, { to: kit.fx, wet: kit.send.lots })); },
    kill(t) { kit.sample(kit.kit.r, t, .34, 1.25, { to: kit.fx, wet: kit.send.bit }); sweep(t, .2, 1500, 500, .16); },
    shot(t) { sweep(t, .12, 1500, 700, .13, 'bandpass', 3); }, lock(t) { kit.sample(kit.kit.w, t, .3, 1.35, { to: kit.fx }); kit.sample(kit.kit.w, t + .09, .3, 1.35, { to: kit.fx }); },
    warn(t) { kit.sample(kit.kit.w, t, .34, .74, { to: kit.fx, wet: kit.send.bit }); kit.sample(kit.kit.w, t + .13, .26, .74, { to: kit.fx, wet: kit.send.bit }); }, dash(t) { sweep(t, .42, 700, 3200, .26); },
    burst(t) { kit.sample(kit.kit.b, t, .55, 1.3, { to: kit.fx, wet: kit.send.lots }); kit.sample(kit.kit.crash, t, .13, 1.3, { to: kit.fx, wet: kit.send.lots }); }, bolt(t) { kit.sample(kit.kit.crash, t, .24, .8, { to: kit.fx, wet: kit.send.lots }); kit.sample(kit.kit.b, t, .6, .8, { to: kit.fx, wet: kit.send.some }); },
    water(t) { sweep(t, .5, 420, 1500, .42, 'lowpass', .8); }, flame(t) { sweep(t, .4, 900, 260, .32, 'lowpass', .9); }, meteor(t) { sweep(t, .5, 5200, 900, .15); },
    win(t) { duck(OPEN, 0); kit.sample(kit.kit.crash, t, .3, .9, { to: kit.fx, wet: kit.send.lots }); kit.sample(kit.kit.b, t, .7, 1, { to: kit.fx, wet: kit.send.lots }); [0, 2, 4, 5, 7, 9, 10].forEach((i, k) => kit.ins.koto(note(i), t + .06 + k * .075, .32, { to: kit.fx, wet: kit.send.lots })); [0, 2, 4].forEach((i) => kit.ins.flute(note(i + 5), t + .62, 1.1, .07, { to: kit.fx })); },
    record(t) { [0, 4, 5, 7, 9, 12].forEach((i, k) => kit.ins.bell(note(i), t + k * .1, .22, { to: kit.fx, wet: kit.send.lots })); }, mark(t) { kit.sample(kit.kit.r, t, .5, .62, { to: kit.fx, wet: kit.send.some }); kit.ins.koto(note(0), t + .04, .34, { to: kit.fx, wet: kit.send.lots }); kit.ins.koto(note(4), t + .04, .28, { to: kit.fx, wet: kit.send.lots }); },
    pick(t) { [0, 4, 7].forEach((i, k) => kit.ins.koto(note(i), t + k * .045, .3, { to: kit.fx, wet: kit.send.lots })); }, tap(t) { kit.sample(kit.kit.w, t, .24, .9, { to: kit.fx, wet: kit.send.bit }); }, perch() {},
    day(t) { kit.ins.bell(note(7), t, .14, { to: kit.fx, wet: kit.send.some }); }, night(t) { kit.ins.bell(note(2), t, .17, { to: kit.fx, wet: kit.send.some }); }, mirror(t) { kit.ins.bell(note(9), t, .14, { to: kit.fx, wet: kit.send.lots }); kit.ins.bell(note(4), t + .05, .14, { to: kit.fx, wet: kit.send.lots }); }
  };
  const GAP = { gate: .03, graze: .045, star: .03, shot: .09, warn: .08, burst: .05, bolt: .05, flame: .05, kill: .04 };
  return {
    get state() { return ctx?.state ?? null; }, get song() { return id; }, get step() { return step; }, get heat() { return heat; },
    start(kind, n = 1) { mode = kind; stage = n; clock = null; heat = kind === 'title' ? 0 : 1; alone = night = false; song = null; wanted = true; if (kind === 'phase') clock = { beat: 0, bpm: 116 }; if (kind === 'title') play('perch'); else choose(); if (ctx) wake(); },
    stage(n) { stage = n; if (mode !== 'phase') choose(); },
    boss(on, n) { stage = n; if (on) { play('lord', LORD_SHIFT[(n - 1) % 5]); if (live()) { kit.sample(kit.kit.swell, ctx.currentTime, .16, 1, { wet: kit.send.lots }); kit.sample(kit.kit.b, ctx.currentTime, .7, .9, { wet: kit.send.lots }); } } },
    /** 遊びの熱さ。つながりが伸びると楽器がふえ、ひとりになると太鼓が止む。 */
    mood(h, solo = false, dark = false) { heat = h; alone = solo; night = dark; },
    /** 昼と夜は、遊びの拍に曲のほうを合わせる。 */
    follow(beat, bpm) { if (!clock) return; clock.beat = beat; clock.bpm = bpm; if (live() && timer) sync(); },
    stop() { wanted = false; clearTimeout(timer); timer = 0; }, unlock() { if (ensure()) wake(); },
    setMuted(v) { muted = v; if (ctx) kit.master.gain.setTargetAtTime(v ? 0 : LEVEL, ctx.currentTime, .02); },
    hide() { clearTimeout(timer); timer = 0; if (ctx && ctx.state === 'running') ctx.suspend(); },
    sfx(kind, n) { if (kind === 'perch') { heat = 0; play('perch'); return; } if (muted || !live() || !SFX[kind] || !limit(kind, GAP[kind] || .02)) return; SFX[kind](ctx.currentTime + .004, n); }
  };
}
export const music = createSound();
