// All sound is made on the fly, so there are no audio files to ship.
let ctx, master, engine, noise;
let on = true;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  ctx = new Ctx();
  master = ctx.createGain();
  master.gain.value = on ? 0.7 : 0;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const gain = ctx.createGain(), filter = ctx.createBiquadFilter(), low = ctx.createOscillator(), high = ctx.createOscillator();
  gain.gain.value = 0; filter.type = 'lowpass'; filter.frequency.value = 400;
  low.type = 'sawtooth'; high.type = 'square';
  const mix = ctx.createGain(); mix.gain.value = 0.35;
  low.connect(filter); high.connect(mix).connect(filter); filter.connect(gain).connect(master);
  const wind = ctx.createBufferSource(), windGain = ctx.createGain(), windFilter = ctx.createBiquadFilter();
  wind.buffer = noise; wind.loop = true; windGain.gain.value = 0; windFilter.type = 'bandpass'; windFilter.frequency.value = 700;
  wind.connect(windFilter).connect(windGain).connect(master);
  low.start(); high.start(); wind.start();
  engine = { gain, filter, low, high, windGain };
}
export function setSound(value) {
  on = value;
  if (master) master.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.02);
}
export function pauseAudio(paused) { if (ctx) paused ? ctx.suspend() : ctx.resume(); }

const GEARS = [0, 11, 20, 31, 44, 60, 200];
export function engineSound(speed, gas, running) {
  if (!engine) return;
  const g = GEARS.findIndex((top, i) => speed < GEARS[i + 1]);
  const revs = (speed - GEARS[g]) / (Math.min(GEARS[g + 1], 78) - GEARS[g]);
  const f = 48 + revs * 62 + g * 9, t = ctx.currentTime;
  engine.low.frequency.setTargetAtTime(f, t, 0.05);
  engine.high.frequency.setTargetAtTime(f * 1.5, t, 0.05);
  engine.filter.frequency.setTargetAtTime(gas ? 380 + revs * 900 : 300, t, 0.08);
  engine.gain.gain.setTargetAtTime(running ? (gas ? 0.13 : 0.07) : 0, t, 0.08);
  engine.windGain.gain.setTargetAtTime(running ? Math.min(speed / 70, 1) ** 2 * 0.1 : 0, t, 0.1);
}
function tone(freq, to, time, type, vol, delay = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + time);
  o.connect(g).connect(master); o.start(t); o.stop(t + time);
}
function burst(freq, time, vol) {
  if (!ctx) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(90, t + time);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + time);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + time);
}
export const sfx = {
  tap: () => tone(520, 380, 0.07, 'triangle', 0.2),
  coin: () => { tone(988, 988, 0.07, 'square', 0.07); tone(1319, 1319, 0.16, 'square', 0.07, 0.06); },
  close: () => burst(2600, 0.35, 0.35),
  crash: () => { burst(3200, 0.9, 0.9); tone(150, 38, 0.6, 'sawtooth', 0.4); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.22, i * 0.09)),
  no: () => tone(180, 120, 0.18, 'square', 0.1),
};
