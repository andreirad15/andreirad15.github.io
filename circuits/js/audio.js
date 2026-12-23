// The game's own sounds, synthesised the way the game does it: nothing to download. Silent until the visitor plays.
const RATE = 32000, TAU = Math.PI * 2, exp = Math.exp, sin = Math.sin, max = Math.max, min = Math.min;
const env = (t, attack, decay) => t < 0 ? 0 : min(1, t / attack) * exp(-t * decay);
const S = (hz, t) => sin(TAU * hz * t), blip = (hz, t, d) => S(hz, t) * env(t, .003, d);
const soft = (hz, t, d) => (S(hz, t) + .25 * S(2 * hz, t) + .12 * S(3 * hz, t)) * env(t, .006, d) * .75;
const bell = (hz, t, len) => { if (t < 0) return 0; const k = 1 / len; return (S(hz, t) * env(t, .002, 4.2 * k) + .38 * S(2.756 * hz, t) * env(t, .001, 8 * k) + .14 * S(5.404 * hz, t) * env(t, .001, 15 * k) + .2 * S(2 * hz, t) * env(t, .002, 6 * k)) * .72; };
const click = (hz, t, n) => n * env(t, .0005, 180) * .55 + S(hz, t) * env(t, .001, 70) * .4;
const DING = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
let phase = 0, low = 0;
/** name: [seconds, (t, noise, dt) => sample] */
const bank = {
  select: [.12, t => blip(880, t, 34) * .55 + blip(1320, t, 50) * .2],
  place: [.14, (t, n) => click(1650, t, n) + blip(220, t, 40) * .35],
  rotate: [.09, (t, n) => click(2300, t, n) * .8],
  remove: [.18, (t, n, dt) => { phase += dt * (260 + 260 * exp(-t * 14)); return sin(TAU * phase) * env(t, .004, 16) * .5; }],
  nope: [.34, t => soft(330, t, 16) * .5 + soft(247, t - .09, 13) * .55],
  fail: [.6, t => soft(294, t, 9) * .55 + soft(220, t - .13, 7) * .6],
  short: [.5, (t, n) => (((98 * t) % 1) * 2 - 1) * .32 * env(t, .004, 5) + S(196, t) * .2 * env(t, .004, 5) + n * (n > .35 || n < -.35 ? .5 : 0) * env(t, .004, 7)],
  thud: [.36, (t, n, dt) => { phase += dt * (52 + 110 * exp(-28 * t)); return sin(TAU * phase) * exp(-13 * t) * .95 + n * exp(-140 * t) * .6; }],
  whoosh: [.34, (t, n) => { low += (n - low) * min(.9, .04 + t * 1.6); return low * sin(Math.PI * min(1, t / .32)) * .5; }],
  zap: [.3, (t, n) => n * env(t, .001, 24) * .35 + (((61 * t) % 1) * 2 - 1) * env(t, .001, 14) * .3],
  whistle: [.75, (t, n, dt) => { phase += dt * (650 + 1250 * t / .75); return sin(TAU * phase + .5 * S(7, t)) * sin(Math.PI * min(1, t / .75)) * .16; }],
  burst: [.9, (t, n) => { low += (n - low) * max(.02, .5 * exp(-t * 7)); return low * env(t, .001, 5.5) * 1.5 + n * env(t - .08, .02, 9) * (n > .8 ? .5 : .03); }],
  win: [1.7, t => (bell(523.25, t, 1) + bell(659.25, t - .085, 1) + bell(783.99, t - .17, 1) + bell(1046.5, t - .255, 1.3)) * .42 + (S(261.63, t) + S(329.63, t) + S(392, t)) * .07 * env(t, .2, 2.2)],
  lift: [1.6, t => { const rise = sin(Math.PI * min(1, max(0, t / 1.15))); return (S(98, t) + .4 * S(196, t) + .2 * S(294, t)) * rise * .2 + bell(1318.51, t - 1.12, .5) * .45 + bell(1046.5, t - 1.12, .5) * .2; }],
  door: [1.3, (t, n, dt) => { phase += dt * (90 + 60 * min(1, t)); const run = sin(Math.PI * min(1, t / 1.08)); return (((phase % 1) * 2 - 1) * .1 + n * .1 * (S(19, t) > .3 ? 1 : 0)) * run + (S(70, t) * env(t - 1.08, .002, 22) * .7); }],
  crane: [1.9, (t, n, dt) => { phase += dt * (62 + 20 * min(1, t)); const run = sin(Math.PI * min(1, t / 1.8)); return (((phase % 1) * 2 - 1) * .12 + S(248, t) * .06 + n * .03) * run + bell(987.77, t - 1.5, .4) * .28; }],
  train: [1.9, (t, n) => { low += (n - low) * .12; const roll = sin(Math.PI * min(1, t / 1.9)), beat = t % .42; return low * roll * .7 + (blip(120, beat, 30) + blip(105, beat - .1, 30)) * roll * .3 + (S(311, t) + S(370, t) + S(466, t)) * .08 * env(t - .1, .04, 2.4); }],
  bellring: [1.7, t => bell(740, t % .28, .3) * .22 * (t < 1.6 ? 1 : 0)],
  current: [1, t => { const pulse = .72 + .28 * S(8, t); return (S(131, t) + .5 * S(262, t) + .25 * S(393, t) + .14 * S(524, t)) * .3 * pulse; }],
  star: [.7, t => bell(987.77, t, .5) * .5],
};
DING.forEach((hz, i) => { bank['ding' + i] = [.8, t => bell(hz, t, .55) * .5]; });

let context = null, master = null, enabled = true, loop = null;
const buffers = {};
try { enabled = localStorage.getItem('circuits-sound') !== 'off'; } catch {}

function buffer(name) {
  if (buffers[name]) return buffers[name];
  const [seconds, f] = bank[name], n = Math.floor(seconds * RATE), b = context.createBuffer(1, n, RATE), d = b.getChannelData(0), looped = name === 'current';
  let seed = 12345; phase = low = 0;
  for (let i = 0; i < n; i++) { seed = seed * 1664525 + 1013904223 >>> 0; const v = f(i / RATE, seed / 2147483648 - 1, 1 / RATE); d[i] = max(-1, min(1, v)) * (looped ? 1 : min(1, (n - i) / 300)); }
  return buffers[name] = b;
}
/** Must be called from a tap or key press the first time; browsers keep pages silent before that. */
export function wake() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || !enabled) return;
  if (!context) {
    context = new Audio(); master = context.createGain(); master.gain.value = .55;
    const squash = context.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; master.connect(squash); squash.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
}
export function play(name, { volume = 1, rate = 1, pan = 0 } = {}) {
  if (!enabled || !context || context.state !== 'running' || document.hidden) return;
  const source = context.createBufferSource(), gain = context.createGain();
  source.buffer = buffer(name); source.playbackRate.value = rate; gain.gain.value = volume; source.connect(gain);
  if (pan && context.createStereoPanner) { const p = context.createStereoPanner(); p.pan.value = pan; gain.connect(p); p.connect(master); } else gain.connect(master);
  source.start();
  return source;
}
export const ding = i => play('ding' + max(0, min(9, i)), { volume: .8 });
/** The hum of the current while it runs through the circuit; progress 0..1, null stops it. */
export function current(progress) {
  if (progress === null || !enabled || !context) { if (loop) { const { source, gain } = loop; loop = null; gain.gain.setTargetAtTime(0, context.currentTime, .06); source.stop(context.currentTime + .4); } return; }
  if (!loop) { const source = context.createBufferSource(), gain = context.createGain(); source.buffer = buffer('current'); source.loop = true; gain.gain.value = 0; source.connect(gain); gain.connect(master); source.start(); loop = { source, gain }; }
  loop.source.playbackRate.setTargetAtTime(1 + progress, context.currentTime, .05); loop.gain.gain.setTargetAtTime(.2 + .12 * progress, context.currentTime, .05);
}
export const isOn = () => enabled;
export function setOn(on) {
  if (!on) current(null);
  enabled = on;
  try { localStorage.setItem('circuits-sound', on ? 'on' : 'off'); } catch {}
  if (on) { wake(); play('select'); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) current(null); });
