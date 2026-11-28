let ctx = null;
let musicGain = null;
let sfxGain = null;
let noiseBuf = null;
let unlocked = false;
let nextAt = 0;
let step = 0;

const SCALES = {
  plains: [0, 2, 4, 7, 9],
  town: [0, 2, 4, 7, 9],
  sakura: [0, 3, 5, 7, 10],
  forest: [0, 2, 5, 7, 9],
  amber: [0, 2, 5, 7, 10],
  frost: [0, 3, 5, 8, 10],
  domain: [0, 3, 5, 7, 10],
};

const ROOT = {
  plains: 220, town: 196, sakura: 247, forest: 174, amber: 185, frost: 155, domain: 146,
};

const TEMPO = {
  plains: 0.52, town: 0.48, sakura: 0.44, forest: 0.56, amber: 0.5, frost: 0.62, domain: 0.38,
};

const MELODY = {
  plains: [0, 2, 4, 2, 7, 4, 2, 0],
  town: [4, 2, 0, 2, 4, 7, 4, 2],
  sakura: [7, 4, 2, 4, 0, 2, 4, 7],
  forest: [0, 0, 4, 2, 0, 7, 4, 2],
  amber: [0, 4, 5, 4, 2, 0, 2, 4],
  frost: [0, 7, 4, 0, 2, 4, 7, 4],
  domain: [0, 1, 0, 3, 0, 4, 2, 0],
};

function freqOf(root, scale, degree) {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const i = ((degree % n) + n) % n;
  return root * 2 ** ((scale[i] + oct * 12) / 12);
}

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ctx) {
    ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.gain.value = 0;
    sfxGain.gain.value = 0.8;
    musicGain.connect(master);
    sfxGain.connect(master);
    nextAt = ctx.currentTime + 0.05;
  }
  if (ctx.state === 'suspended') ctx.resume();
  unlocked = true;
}

function tone(freq, dur, type, gain, to) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(40, freq), t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, gain) {
  if (!ctx) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 700;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxGain);
  src.start(t);
  src.stop(t + dur);
}

const SFX = {
  ui: () => tone(880, 0.05, 'square', 0.04),
  talk: () => tone(520, 0.06, 'sine', 0.04),
  fail: () => tone(220, 0.12, 'square', 0.05, 110),
  dash: () => noise(0.09, 0.07),
  skill: () => { tone(660, 0.09, 'triangle', 0.06); tone(880, 0.12, 'sine', 0.035); },
  burst: () => { tone(330, 0.16, 'sawtooth', 0.04); tone(520, 0.18, 'triangle', 0.04); tone(780, 0.2, 'sine', 0.03); },
  hit: () => { noise(0.04, 0.05); tone(180, 0.04, 'square', 0.03); },
  die: () => tone(420, 0.24, 'sawtooth', 0.05, 80),
  unlock: () => { tone(523, 0.09, 'triangle', 0.05); tone(784, 0.14, 'sine', 0.04); },
  pickup: () => tone(990, 0.07, 'sine', 0.045),
  chest: () => { tone(392, 0.08, 'triangle', 0.045); tone(523, 0.1, 'triangle', 0.04); tone(784, 0.14, 'sine', 0.035); },
  coin: () => { tone(1180, 0.04, 'square', 0.035); tone(1560, 0.06, 'square', 0.025); },
  hurt: () => tone(160, 0.14, 'sawtooth', 0.06, 70),
  react: () => { tone(740, 0.08, 'triangle', 0.05); tone(1110, 0.1, 'sine', 0.035); },
};

function play(name) {
  const fn = SFX[name];
  if (fn) fn();
}

function note(freq, when, dur, type, gain) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g);
  g.connect(musicGain);
  o.start(when);
  o.stop(when + dur + 0.03);
}

function schedule(game) {
  const id = game.mode === 'title' ? 'town' : (game.scene === 'domain' ? 'domain' : (game.music || 'plains'));
  const beat = (TEMPO[id] || 0.5) * (game.combat && game.mode === 'play' ? 0.72 : 1);
  const scale = SCALES[id] || SCALES.plains;
  const root = ROOT[id] || 220;
  const mel = MELODY[id] || MELODY.plains;
  const now = ctx.currentTime;
  if (nextAt < now) nextAt = now + 0.02;
  let guard = 0;
  while (nextAt < now + 0.28 && guard++ < 5) {
    const deg = mel[step % mel.length];
    note(freqOf(root, scale, deg), nextAt, beat * 0.82, 'triangle', 0.08);
    if (step % 4 === 0) note(freqOf(root * 0.5, scale, 0), nextAt, beat * 1.5, 'sine', 0.06);
    if (game.combat && game.mode === 'play' && step % 2 === 0) note(root * 0.5, nextAt, 0.05, 'square', 0.035);
    step += 1;
    nextAt += beat;
  }
}

export function pull(game) {
  const queue = game.sfx.splice(0, 6);
  if (!ctx || !unlocked) return;
  const mute = !!(game.settings && game.settings.mute);
  const vol = game.settings && game.settings.vol != null ? game.settings.vol : 0.7;
  const sv = game.settings && game.settings.sfx != null ? game.settings.sfx : 0.85;
  musicGain.gain.value = mute ? 0 : vol * 0.15;
  sfxGain.gain.value = mute ? 0 : sv;
  if (mute) return;
  for (const name of queue) play(name);
  schedule(game);
}
