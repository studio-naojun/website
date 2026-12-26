/** All sound is synthesised. Pitch follows world length and landings, never the target. */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];
const KOTO = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25, 783.99];
const KEY = 'ametsuta-v3-sound';
const GROW_REF = 80;
export function createSound() {
  let ctx = null, master, sfx, music, noise, grow = null, amb = null, timer = null, step = 0, muted = false, birdOn = false;
  try { muted = localStorage.getItem(KEY) === 'off'; } catch {}
  const s = {supported: true, unlocked: false, lastCue: null, cueCount: 0, growPitchHz: 88, growFilterHz: 480, get muted() { return muted; }, get state() { return ctx?.state ?? null; }, get playing() { return Boolean(timer); }, get ambienceReady() { return Boolean(amb); }, get growReady() { return Boolean(grow); }};
  const live = () => ctx && ctx.state === 'running';
  const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); };
  function tone(f, f2, d, peak, type = 'sine', offset = 0, out = sfx, attack = .008) {
    if (!live()) return; const t = ctx.currentTime + offset, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + d); env(g, t, peak, attack, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .03);
  }
  function air(d, peak, hp) { if (!live()) return; const t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noise; f.type = 'highpass'; f.frequency.value = hp; env(g, t, peak, .01, d); n.connect(f); f.connect(g); g.connect(sfx); n.start(t); n.stop(t + d + .02); }
  const pluck = (f, peak, offset = 0, d = 1.5) => { tone(f, f * .998, d, peak, 'triangle', offset, music, .004); tone(f * 2.003, f * 2, d * .45, peak * .34, 'sine', offset, music, .003); tone(f * 3.01, f * 3, .12, peak * .16, 'sine', offset, music, .002); };
  const chime = (f, peak, offset = 0) => { tone(f, f, 1.1, peak, 'sine', offset); tone(f * 2.76, f * 2.75, .5, peak * .3, 'sine', offset); tone(f * 2, f * 2, .7, peak * .34, 'sine', offset); };
  function bar() { // soft pads under an unhurried koto line
    if (!live() || muted) return; const chords = [[146.83, 220, 293.66], [130.81, 196, 329.63], [164.81, 246.94, 392], [146.83, 220, 329.63]], i = step++ % 4;
    for (const f of chords[i]) tone(f, f, 5.4, .02, 'sine', 0, music, 1.3);
    let k = (step * 5) % 5; for (const at of [0, .6, 1.2, 2.1, 2.4, 3.6]) if (Math.random() < .74) { k = clamp(k + ((Math.random() * 5) | 0) - 2, 0, 7); pluck(KOTO[k], .028 - at * .002, at); }
  }
  function start() {
    if (!live()) return; s.unlocked = true; if (!timer) { bar(); timer = setInterval(bar, 4800); }
    if (!grow) { const o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.createBufferSource(), ng = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = 92; g.gain.value = .0001; n.buffer = noise; n.loop = true; ng.gain.value = .0001; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .8; o.connect(g); g.connect(sfx); n.connect(f); f.connect(ng); ng.connect(sfx); o.start(); n.start(); grow = {o, g, ng, f}; }
    if (!amb) { const mk = (type, fr, q) => { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noise; n.loop = true; n.playbackRate.value = .5 + Math.random() * .1; f.type = type; f.frequency.value = fr; f.Q.value = q; g.gain.value = .0001; n.connect(f); f.connect(g); g.connect(master); n.start(); return {f, g}; }; amb = {rain: mk('bandpass', 2600, .45), wind: mk('lowpass', 380, .7)}; }
  }
  s.unlock = () => {
    if (ctx) { if (ctx.state === 'running') start(); else if (ctx.state !== 'closed') ctx.resume().then(start).catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { s.supported = false; return; }
    try {
      ctx = new AC(); master = ctx.createGain(); sfx = ctx.createGain(); music = ctx.createGain(); master.gain.value = muted ? 0 : .24; sfx.gain.value = .9; music.gain.value = .85; sfx.connect(master); music.connect(master); master.connect(ctx.destination);
      const n = Math.round(ctx.sampleRate * 1.7); noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      if (ctx.state === 'running') start(); else ctx.resume().then(start).catch(() => {});
    } catch { s.supported = false; ctx = null; }
  };
  s.setMuted = v => { muted = Boolean(v); try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : .24, ctx.currentTime, .04); };
  s.suspend = () => { if (live()) ctx.suspend().catch(() => {}); };
  s.resume = () => { if (s.unlocked && ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().then(start).catch(() => {}); };
  s.frame = (growing, length, scene) => {
    if (!live()) return; const t = ctx.currentTime;
    if (grow) { // Fixed world-length mapping: never normalise against the current target.
      const a = growing ? clamp(length / GROW_REF, 0, 1.65) : 0; s.growPitchHz = 88 + 72 * a; s.growFilterHz = 480 + 420 * a;
      grow.g.gain.setTargetAtTime(growing ? .035 + .018 * a : .0001, t, .035); grow.ng.gain.setTargetAtTime(growing ? .018 + .012 * a : .0001, t, .035); grow.o.frequency.setTargetAtTime(s.growPitchHz, t, .05); grow.f.frequency.setTargetAtTime(s.growFilterHz, t, .06);
    }
    if (amb && scene.rain !== undefined) {
      const open = 1 - scene.forest; amb.rain.g.gain.setTargetAtTime(.0001 + .011 * scene.rain * (1 - .7 * scene.rainLull), t, .5); amb.wind.g.gain.setTargetAtTime(.0001 + .05 + .17 * open + .14 * scene.gust, t, .4); amb.wind.f.frequency.setTargetAtTime(300 + 260 * open + 240 * scene.gust, t, .5);
      if (scene.bird > .06 && !birdOn) { birdOn = true; for (let i = 0; i < 3; i++) { const f = 2300 + Math.random() * 900, o = .35 + i * .3; tone(f, f * 1.35, .07, .012, 'sine', o); tone(f * 1.2, f * .9, .09, .009, 'sine', o + .08); } } else if (scene.bird < .02) birdOn = false;
    }
  };
  s.cue = (kind, n = 0) => {
    s.lastCue = kind; s.cueCount++; if (!live()) return;
    if (kind === 'start') { chime(587.33, .06); chime(880, .06, .11); }
    else if (kind === 'release') { air(.075, .03, 950); tone(250, 170, .085, .03, 'triangle'); }
    else if (kind === 'land') { tone(215, 150, .1, .06, 'triangle'); tone(440, 380, .12, .024, 'sine', .015); }
    else if (kind === 'clean') { tone(235, 165, .1, .06, 'triangle'); chime(440, .032, .015); }
    else if (kind === 'edge') { tone(176, 112, .14, .066, 'triangle'); tone(560, 760, .07, .026, 'square', .05); air(.07, .016, 520); }
    else if (kind === 'perfect') { const i = Math.min(n - 1, PENTA.length - 1); tone(235, 165, .1, .05, 'triangle'); chime(PENTA[Math.max(0, i)], .078); if (n > 1) chime(PENTA[Math.max(0, i - 2)], .034, .07); if (n > 3) chime(PENTA[Math.min(PENTA.length - 1, i + 2)], .03, .14); }
    else if (kind === 'dew') { tone(740, 1040, .16, .05, 'sine', .1); tone(1110, 1450, .2, .03, 'sine', .15); }
    else if (kind === 'best') [587.33, 659.25, 880, 1174.66].forEach((f, i) => chime(f, .05, .08 + i * .09));
    else if (kind === 'miss') { tone(520, 210, .34, .05, 'triangle'); air(.16, .018, 450); tone(145, 78, .22, .05, 'triangle', .05); }
    else if (kind === 'record') [293.66, 440, 587.33].forEach((f, i) => chime(f, .034, .25 + i * .55)); // three slow bells, not a fanfare
    else if (kind === 'stamp') { tone(130, 70, .13, .12, 'triangle'); air(.05, .03, 900); }
    else if (kind === 'tap') tone(620, 560, .06, .03, 'sine');
  };
  return s;
}
