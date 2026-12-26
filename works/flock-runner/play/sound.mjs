// その場で合成する曲と効果音。音源ファイルは使わない。音程・速さは初代 v0.22.0 と同じ。
import { stageTheme } from './logic.mjs';

const LEVEL = 0.09;

export function musicPattern(isBoss, index, stage = 1) {
  const stageLead = [0, 4, 7, 11, 7, 4, 9, 12, 11, 7, 4, 2, 4, 7, 9, 14];
  const bossLead = [0, 7, 12, 11, 9, 8, 7, 5, 4, 3, 4, 7, 10, 9, 7, 5, 0, 12, 7, 11, 6, 10, 5, 9, 4, 8, 3, 7, 2, 6, 1, 5];
  const bossBass = [0, 0, 7, 7, 5, 5, 1, 1, 0, 0, 7, 7, 3, 3, 6, 6];
  const bossStabs = [0, 5, 7, 3, 8, 2, 10, 6];
  const stageOffset = ((stage - 1) % 5) * 2;
  if (!isBoss) {
    return { lead: stageLead[index % stageLead.length] + stageOffset, bass: index % 8 === 0 ? 0 : 7, stab: null, tempoBoost: 0 };
  }
  const phraseLift = Math.floor(index / bossLead.length) % 2 ? 5 : 0;
  return {
    lead: bossLead[index % bossLead.length] + phraseLift,
    bass: bossBass[index % bossBass.length],
    stab: index % 4 === 0 ? bossStabs[Math.floor(index / 4) % bossStabs.length] : null,
    tempoBoost: 32 + (index % 16 >= 12 ? 8 : 0)
  };
}

export const music = (() => {
  let audio = null;
  let master = null;
  let timer = 0;
  let step = 0;
  let activeStage = 1;
  let boss = false;
  let fever = false;
  let playMode = 'flock';
  let muted = false;
  let wanted = false; // 曲を鳴らしたい場面かどうか
  function ensure() {
    if (audio) return true;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    audio = new AudioContextClass();
    master = audio.createGain();
    master.gain.value = muted ? 0 : LEVEL;
    master.connect(audio.destination);
    return true;
  }
  function tone(freq, start, duration, type = 'square', gain = 0.12) {
    if (!audio || !master) return;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(volume);
    volume.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }
  // iOSは指を離した時点で初めて音が許可される。許可が下りてから曲を回し始める。
  function wake() {
    if (!audio) return;
    if (audio.state === 'running') { if (wanted && !timer) tick(); return; }
    const resumed = audio.resume();
    if (resumed && resumed.then) resumed.then(() => { if (wanted && !timer) tick(); }, () => {});
  }
  function tick() {
    if (!audio || audio.state !== 'running') { timer = 0; return; }
    const theme = stageTheme(activeStage);
    const pattern = musicPattern(boss, step, activeStage);
    const phaseNotes = [0, 0, 7, 0, 5, 0, 10, 0];
    const tempo = playMode === 'phase' ? 150 : (theme.tempo + pattern.tempoBoost) * (fever ? 1.1 : 1);
    const beat = 60 / tempo / 2;
    const now = audio.currentTime + 0.035;
    const leadFreq = theme.root * Math.pow(2, (playMode === 'phase' ? phaseNotes[step % phaseNotes.length] : pattern.lead) / 12);
    tone(leadFreq, now, beat * (playMode === 'phase' ? 0.38 : boss ? 0.58 : 0.72), playMode === 'phase' ? 'sine' : boss && step % 4 === 0 ? 'sawtooth' : step % 4 === 0 ? 'triangle' : 'square', playMode === 'phase' ? 0.085 : boss ? 0.125 : 0.1);
    if (playMode === 'phase') {
      if (step % 4 === 0) tone(theme.root / 2, now, beat * 0.45, 'triangle', 0.05);
    } else if (boss) {
      if (step % 2 === 0) {
        const bassFreq = theme.root / 2 * Math.pow(2, pattern.bass / 12);
        tone(bassFreq, now, beat * 0.82, 'sawtooth', 0.068);
      }
      if (pattern.stab !== null) {
        const chordRoot = theme.root * Math.pow(2, pattern.stab / 12);
        tone(chordRoot, now, beat * 0.42, 'square', 0.052);
        tone(chordRoot * Math.pow(2, 4 / 12), now, beat * 0.36, 'triangle', 0.04);
        tone(chordRoot * Math.pow(2, 7 / 12), now, beat * 0.32, 'triangle', 0.035);
      }
      const drumFreq = step % 4 === 0 ? 92 : 1250 + (step % 3) * 180;
      tone(drumFreq, now, step % 4 === 0 ? 0.055 : 0.018, step % 4 === 0 ? 'sine' : 'square', step % 4 === 0 ? 0.075 : 0.018);
    } else if (step % 2 === 0) {
      tone(theme.root / 2 * Math.pow(2, pattern.bass / 12), now, beat * 0.9, 'triangle', 0.075);
    }
    step += 1;
    clearTimeout(timer);
    timer = setTimeout(tick, beat * 1000);
  }
  return {
    start(stage = 1) {
      if (!ensure()) return;
      activeStage = stage;
      wanted = true;
      wake();
    },
    setStage(stage) { activeStage = stage; step = 0; },
    setBoss(value, stage) { boss = value; activeStage = stage; step = 0; },
    setFever(value) { fever = value; },
    setMode(value) { playMode = value; boss = false; step = 0; },
    stop() { wanted = false; clearTimeout(timer); timer = 0; },
    unlock() { wake(); },
    setMuted(value) { muted = value; if (master) master.gain.value = muted ? 0 : LEVEL; },
    hide() { clearTimeout(timer); timer = 0; if (audio && audio.state === 'running') audio.suspend(); },
    sfx(kind) {
      if (muted || !ensure()) return;
      wake();
      const now = audio.currentTime + 0.01;
      if (kind === 'item') { tone(660, now, 0.12, 'triangle', 0.16); tone(880, now + 0.08, 0.18, 'triangle', 0.14); }
      if (kind === 'nova') { tone(220, now, 0.35, 'sawtooth', 0.18); tone(440, now + 0.06, 0.4, 'triangle', 0.16); }
      if (kind === 'star') { tone(880, now, 0.08, 'triangle', 0.12); tone(1320, now + 0.05, 0.12, 'triangle', 0.1); }
      if (kind === 'fever') { tone(440, now, 0.12, 'square', 0.14); tone(660, now + 0.08, 0.16, 'square', 0.13); }
      if (kind === 'phaseLight') tone(760, now, 0.08, 'triangle', 0.1);
      if (kind === 'phaseDark') tone(380, now, 0.08, 'triangle', 0.1);
      if (kind === 'phasePass') tone(920, now, 0.06, 'sine', 0.08);
      if (kind === 'phaseHit') tone(130, now, 0.18, 'sawtooth', 0.13);
    }
  };
})();
