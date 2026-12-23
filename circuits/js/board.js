// One living board: the slab with its sockets, cables that light up as the current reaches them, the parts, the camera
// and every effect of a move, a TEST and a win. It draws and animates; the page decides what happens when.
import { Mesh, Painter, mix, fade, shade, rgb, alphaOf, WHITE, BLACK } from './gfx.js';
import { theme } from './themes.js';
import { V, P, FA, SLAB, PAD, WIREZ, WIREH, PIT, MAT, ISO, foot, flat, prism, cylinder, disc, pool, strip, softStrip, ring3, pit, depth, shadowX, shadowY, clamp, clamp01, lerp, smooth, repeat, random, noise, spring, smoothDamp } from './iso.js';
import { N, E, S, W, ALL, DIRS, DX, DY, keyX, keyY, neighbour, opposite, countPorts, switchClosed } from './rules.js';
import * as parts from './parts.js';
import { layoutDesk, updateDesk, drawDesk, drawPropsFront, drawAir, drawBackdrop } from './desk.js';

const sin = Math.sin, cos = Math.cos, exp = Math.exp, PI = Math.PI, rad = PI / 180;
const WAVE_SPEED = 3.2, WAVE_GAP = 2.6;
const swell = (age, span) => { if (age < 0 || age >= span) return 0; const s = sin(age / span * PI); return s * s; };
const accentOf = (age, span) => { if (age < 0 || age >= span) return 0; const t = age / span; return (1 - exp(-t * 28)) * (1 - t) * (1 - t); };
const EMBER = rgb(1, .42, .14);

export class Board {
  constructor(canvas, { solid = false, decor = true, calm = false } = {}) {
    this.canvas = canvas; this.solid = solid; this.decor = decor; this.calm = calm;
    this.painter = new Painter(canvas, { opaque: solid }); this.mesh = new Mesh();
    this.now = 100; this.dt = 0; this.width = this.height = 1; this.fit = { x: 0, y: 0, w: 1, h: 1 };
    this.yaw = { x: 45, v: 0 }; this.pitch = { x: ISO, v: 0 }; this.zoom = { x: 1, v: 0 }; this.fx = { x: 0, v: 0 }; this.fy = { x: 0, v: 0 };
    this.rest = { yaw: 45, pitch: ISO, zoom: 1, x: 0, y: 0 }; this.target = { ...this.rest }; this.smoothing = .16; this.damping = .72;
    this.rng = random(77); this.timers = []; this.onLit = this.onLand = this.onRocket = this.onBurst = null;
    this.lens = { focus: .5, band: .2, blur: 0, vignette: solid ? .22 : 0, glitch: 0, split: 0, time: 0, flash: 0 };
    this.lensBlur = 0; this.clearEffects();
  }

  clearEffects() {
    this.result = null; this.row = null; this.trainRow = false; this.powerStart = -100; this.step = .06; this.maxDistance = 1;
    this.powered = new Set(); this.lit = new Set(); this.burnt = new Set(); this.blown = new Set(); this.openEnds = []; this.announced = new Set(); this.litOrder = [];
    this.drops = new Map(); this.spins = new Map(); this.waves = []; this.rings = []; this.arcs = []; this.dust = []; this.sparks = []; this.crests = new Map();
    this.queued = []; this.rockets = []; this.stars = []; this.flashes = []; this.confetti = [];
    this.warm = this.warmTarget = 0; this.roll = 0; this.life = 0; this.beatAccent = 0; this.focusX = this.focusY = 0;
    for (const k of ['chargeStart', 'joltStart', 'impactStart', 'headStart', 'inhaleStart', 'beatStart', 'glanceStart', 'surgeStart', 'levitateStart', 'sheenAt', 'skyStart', 'boomStart', 'boardStart', 'leaveStart', 'shakeStart', 'calledAt', 'glitchStart', 'flashStart', 'refuseStart']) this[k] = -100;
    this.chargeSpan = .5; this.levitateSpan = 1; this.lastBeat = -1e9; this.lastSmoke = 0; this.stroke = null; this.hint = null; this.ghost = null; this.highlight = -1;
    this.glance = { x: 0, y: 0, tx: 0, ty: 0 }; this.sky = 0; this.skyPower = 0; this.shakeAmp = 0; this.shakeSpan = 1; this.joltAmp = 0; this.headAmp = 0; this.impact = 0; this.impactX = 0; this.impactY = -1;
  }

  load(level, session) {
    this.level = level; this.session = session; this.T = theme(level.theme || 'petrol');
    this.clearEffects();
    const cx = (level.width - 1) / 2, cy = (level.height - 1) / 2;
    this.rest = { yaw: 45, pitch: ISO, zoom: 1, x: cx, y: cy, ...(level.view || {}) };
    this.target = { ...this.rest }; this.yaw = { x: this.rest.yaw, v: 0 }; this.pitch = { x: this.rest.pitch, v: 0 }; this.zoom = { x: this.rest.zoom, v: 0 }; this.fx = { x: this.rest.x, v: 0 }; this.fy = { x: this.rest.y, v: 0 };
    this.cells = new Map(); layoutDesk(this); this.rebuild();
  }

  // ------------------------------------------------------------------ what the board shows

  /** Shows a result; animated, the current sweeps out from the battery. `row` is one train row of a level crossing. */
  show(result, { animate = true, step = .06, cap = 1.1, row = null } = {}) {
    this.result = result; this.row = row; this.trainRow = !!(row && row.spec && row.spec.train);
    this.powerStart = animate ? this.now : -100; this.sweep = [step, cap]; this.announced.clear(); this.crests.clear(); this.lastBeat = -1e9;
    this.rebuild();
    if (result && animate && this.powered.size)
      for (const c of this.list) if (c.kind === 'battery') { const up = this.positive(c.k, c.ports); this.electricRing(c.x, c.y, .8); this.spark(c.x + DX[up] * .42, c.y + DY[up] * .42, 10, this.T.live); }
    if (result && !animate) for (const c of this.litOrder) this.announced.add(c.k);
  }
  clearResult() { if (this.result) this.show(null); this.row = null; this.trainRow = false; }

  rebuild() {
    const L = this.level, r = this.result, old = this.cells, cells = this.cells = new Map();
    const add = (k, kind, ports, placed) => {
      const was = old.get(k), c = was && was.kind === kind && was.placed === placed ? was : { k, x: keyX(k), y: keyY(k), kind, placed };
      c.ports = ports; c.d = -1; c.lit = c.powered = false; cells.set(k, c);
    };
    for (const [k, c] of L.cells) add(k, c.kind, c.ports, false);
    if (this.session) for (const [k, ports] of this.session.placed) add(k, ports === ALL ? 'bridge' : 'wire', ports, true);
    this.list = [...cells.values()];
    for (const name of ['powered', 'lit', 'burnt', 'blown']) this[name] = r ? r[name] : new Set();
    // Breadth first from every + terminal: how far the current has to travel to each cell.
    const queue = [];
    for (const c of this.list) if (c.kind === 'battery') c.d = 0;
    for (const c of this.list) {
      if (c.kind !== 'battery') continue;
      const up = this.positive(c.k, c.ports), first = up && cells.get(neighbour(c.k, up));
      if (first && first.d < 0 && first.ports & opposite(up)) { first.d = 1; queue.push(first); }
    }
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      if (c.kind === 'switch' && !this.closed(c.k)) continue;
      for (const d of DIRS) {
        if (!(c.ports & d)) continue;
        const next = cells.get(neighbour(c.k, d));
        if (!next || next.d >= 0 || !(next.ports & opposite(d)) || next.kind === 'battery') continue;
        next.d = c.d + 1; queue.push(next);
      }
    }
    let far = 1, reach = 0;
    for (const c of this.list) { c.powered = this.powered.has(c.k); c.lit = this.lit.has(c.k); if (c.d >= 0) reach = Math.max(reach, c.d); if (c.powered && c.d > far) far = c.d; }
    this.maxDistance = far; this.maxReach = reach;
    const [step, cap] = this.sweep || [.06, 1.1];
    this.step = Math.min(step, cap / Math.max(far, reach));
    for (const c of this.list) c.arrival = (c.d >= 0 ? c.d : far) * this.step;
    this.litOrder = this.list.filter(c => c.lit).sort((a, b) => a.arrival - b.arrival);
    this.openEnds = [];
    if (r) for (const c of queue) {
      if (c.powered && !c.kind.startsWith('wire') || c.kind === 'switch' && !this.closed(c.k)) continue;
      for (const d of DIRS) { if (!(c.ports & d)) continue; const o = cells.get(neighbour(c.k, d)); if (!o || !(o.ports & opposite(d))) this.openEnds.push({ c, d }); }
    }
    this.openEnds.sort((a, b) => b.c.d - a.c.d);
    this.objects = this.list.filter(c => c.kind !== 'wire');
    this.flowing = !!r && this.powered.size > 0;
  }
  positive(k, ports) {
    let first = 0, last = 0;
    for (const d of DIRS) if (ports & d) { if (!first) first = d; last = d; }
    return this.level.flipped.has(k) ? last : first;
  }
  closed(k) { return switchClosed(this.level, k, this.row ? this.row.states : this.session ? this.session.states : null); }
  lever(c) { const want = this.closed(c.k) ? 1 : 0; c.shut = c.shut === undefined ? want : c.shut + (want - c.shut) * (1 - exp(-this.dt * 14)); return c.shut; }
  get sweepTime() { return this.result ? Math.max(this.maxDistance, this.maxReach) * this.step : 0; }
  get allLit() { return this.announced.size >= this.litOrder.length; }

  // ------------------------------------------------------------------ time

  /** Resolves after this much board time (which stops while the board is off screen). */
  wait(seconds) { return new Promise(done => this.timers.push({ at: this.now + seconds, done })); }
  /** Drops every pending wait, so an abandoned sequence never carries on. */
  cancelWaits() { this.timers.length = 0; }

  update(dt) {
    dt = Math.min(dt, .05); this.dt = dt;
    const t = this.now += dt, g = this.target;
    for (let i = this.timers.length - 1; i >= 0; i--) if (t >= this.timers[i].at) this.timers.splice(i, 1)[0].done();
    if (!this.dragging) {
      const omega = 2.2 / Math.max(.05, this.smoothing);
      spring(this.yaw, g.yaw, omega, this.damping, dt); spring(this.pitch, g.pitch, omega * .9, Math.max(.78, this.damping), dt);
      this.pitch.x = clamp(this.pitch.x, 12, 86);
    }
    this.roll += (clamp(-this.yaw.v * .028, -6, 6) - this.roll) * (1 - exp(-dt * 7));
    this.life = clamp(this.life + (this.dragging || this.calm ? -6 : 1.2) * dt, 0, 1);
    smoothDamp(this.zoom, g.zoom, this.smoothing * 1.3, dt); smoothDamp(this.fx, g.x, this.smoothing * 1.3, dt); smoothDamp(this.fy, g.y, this.smoothing * 1.3, dt);
    this.warm += (this.warmTarget - this.warm) * (1 - exp(-dt * 2.5));
    this.updateFeel(t, dt); if (this.decor) updateDesk(this, t, dt); this.updateFireworks(t, dt);
    for (const c of this.litOrder)
      if (!this.announced.has(c.k) && t - this.powerStart >= c.arrival) { this.announced.add(c.k); this.electricRing(c.x, c.y, .55); this.look(c.x, c.y); if (this.onLit) this.onLit(this.announced.size - 1, c); }
    for (const [k, d] of this.drops) if (!d.landed && !d.leave && t >= d.start + d.fall) { d.landed = true; if (this.onLand) this.onLand(k, d.placed); }
  }

  // ------------------------------------------------------------------ moves the page can ask for

  intro() {
    const L = this.level, cx = (L.width - 1) / 2, cy = (L.height - 1) / 2;
    let end = .5;
    this.boardStart = this.now; this.leaveStart = -100; this.drops.clear();
    const drop = (k, x, y) => { const delay = .3 + Math.hypot(x - cx, y - cy) * .075; this.drops.set(k, { start: this.now + delay, height: 3.2, fall: .34, lead: 0, placed: false }); end = Math.max(end, delay + .55); };
    for (const c of this.list) drop(c.k, c.x, c.y);
    for (const k of L.obstacles) drop(k, keyX(k), keyY(k));
    return end;
  }
  outro() {
    const cx = (this.level.width - 1) / 2, cy = (this.level.height - 1) / 2;
    for (const c of this.list) this.drops.set(c.k, { start: this.now + Math.hypot(c.x - cx, c.y - cy) * .035, leave: true });
    this.leaveStart = this.now + .2;
    return .7;
  }
  dropIn(k, height = 1, fall = .14, lead = .07) {
    this.drops.set(k, { start: this.now + lead, height, fall, lead, placed: true });
    if (lead > 0) { this.inhaleStart = this.now; this.inhaleSpan = lead + fall; }
  }
  turnIn(k) { this.spins.set(k, this.now); }
  charge(span) { this.chargeStart = this.now; this.chargeSpan = span; }
  jolt(a) { this.joltStart = this.now; this.joltAmp = a; }
  shake(a, span) { if (this.calm) return; this.shakeAmp = a; this.shakeSpan = span; this.shakeStart = this.now; }
  headShake(a) { if (this.calm) return; this.headStart = this.now; this.headAmp = a; }
  electricRing(x, y, power) { this.rings.push({ x, y, start: this.now, power }); }
  look(x, y) { const g = this.glance; if (this.now - this.glanceStart > 1.1) { this.glanceStart = this.now; g.x = x; g.y = y; } g.tx = x; g.ty = y; }
  callSockets() { this.calledAt = this.now; }
  shock() { this.glitchStart = this.flashStart = this.now; }
  levitate(span) { this.levitateStart = this.now; this.levitateSpan = span; }
  spark(x, y, n, tint) {
    for (let i = 0; i < n; i++) { const a = this.rng() * PI * 2, s = 1.8 + this.rng() * 2; this.sparks.push({ x, y, vx: cos(a) * s, vy: sin(a) * s, z: .5, vz: 1.2 + this.rng() * 1.6, born: this.now, life: .35 + this.rng() * .25, tint }); }
  }
  /** The blow of something landing: a shock front, arcs, dust, and the camera leaning into it. */
  hit(x, y, power) {
    const t = this.now;
    this.impactStart = t; this.impact = power;
    this.view(); P(x, y, 0); const sx = V.x, sy = V.y; P(this.fx.x, this.fy.x, 0);
    const dx = sx - V.x, dy = sy - V.y, l = Math.hypot(dx, dy);
    this.impactX = l > 1 ? dx / l : 0; this.impactY = l > 1 ? dy / l : -1;
    this.waves.push({ x, y, start: t, power }); this.electricRing(x, y, power);
    for (let i = 0; i < 4 + 3 * power; i++) this.arcs.push({ x, y, angle: this.rng() * PI * 2, length: .8 + this.rng() * .9 * power, born: t + i * .012, life: .22 + .1 * this.rng(), seed: this.rng() * 1e5 });
    const total = Math.round(40 * power), puff = total * .35;
    for (let i = 0; i < total; i++) {
      const a = this.rng() * PI * 2, s = (i < puff ? 2.6 : 1.4) * (.5 + this.rng());
      this.dust.push({ x: x + cos(a) * .25, y: y + sin(a) * .25, vx: cos(a) * s, vy: sin(a) * s, z: .05, vz: .4 + this.rng() * .9, born: t + (i < puff ? 0 : this.rng() * .38), life: .6 + this.rng() * .5, size: .025 + this.rng() * .035 });
    }
    if (this.dust.length > 160) this.dust.splice(0, this.dust.length - 160);
  }

  updateFeel(t, dt) {
    if (this.flowing && t > this.powerStart) {
      const travelled = (t - this.powerStart) * WAVE_SPEED, beat = Math.floor(travelled / WAVE_GAP);
      if (beat !== this.lastBeat) { if (this.lastBeat > -1e9 && beat > this.lastBeat && !this.result.short) this.beatStart = t; this.lastBeat = beat; }
      for (const c of this.list) {
        if (!c.powered || c.d < 0 || countPorts(c.ports) < 3 && c.kind !== 'bulb' && c.kind !== 'lift' && c.kind !== 'motor') continue;
        const past = travelled - c.d;
        if (past < 0 || t - this.powerStart < c.arrival) continue;
        const crest = Math.floor(past / WAVE_GAP);
        if (this.crests.get(c.k) === crest) continue;
        this.crests.set(c.k, crest);
        const tint = this.waveColour(crest);
        for (let i = 0; i < 4; i++) { const a = this.rng() * PI * 2, s = 1.6 + this.rng() * 1.6; this.sparks.push({ x: c.x, y: c.y, vx: cos(a) * s, vy: sin(a) * s, z: WIREZ + .05, vz: 1 + this.rng() * 1.4, born: t, life: .32 + this.rng() * .18, tint }); }
      }
      if (this.result.short && t - this.lastSmoke > .11) {
        this.lastSmoke = t;
        for (const c of this.list) if (c.kind === 'battery') this.dust.push({ x: c.x + (this.rng() - .5) * .3, y: c.y + (this.rng() - .5) * .3, vx: (this.rng() - .5) * .3, vy: (this.rng() - .5) * .3, z: .5, vz: 1.6, born: t, life: .9, size: .06 + this.rng() * .05 });
      }
    }
    const age = t - this.impactStart, a = this.accent = accentOf(age, .3) * Math.min(1.5, this.impact) * (this.calm ? 0 : 1), shiver = sin(age * 60) * 3 * a;
    let px = this.impactX * .35, py = this.impactY * .35 - .65; const pl = Math.hypot(px, py) || 1;
    this.offX = px / pl * 12 * a + shiver; this.offY = py / pl * 12 * a - shiver * .6;
    const i01 = clamp01((t - this.inhaleStart) / (this.inhaleSpan || .2));
    this.inhale = t >= this.inhaleStart && i01 < 1 ? sin(i01 * PI) : 0;
    const h = t - this.headStart;
    if (h >= 0 && h < 1.4) { const d = exp(-3.2 * h), f = 2 * PI * 4.2 * h; this.headYaw = this.headAmp * 10 * sin(f) * d; this.headRoll = this.headAmp * 4 * sin(f + .7) * d; this.headPitch = -this.headAmp * 3 * exp(-5 * h); } else this.headYaw = this.headRoll = this.headPitch = 0;
    const s = t - this.shakeStart;
    if (s < this.shakeSpan) { const f = (1 - s / this.shakeSpan) ** 2 * 2 * this.shakeAmp; this.offX += (noise(t * 31, .3) - .5) * f; this.offY += (noise(.7, t * 29) - .5) * f; }
    this.dust = this.dust.filter(m => { const q = t - m.born; if (q > m.life) return false; if (q >= 0) { m.x += m.vx * dt; m.y += m.vy * dt; const f = exp(-dt * 4.5); m.vx *= f; m.vy *= f; m.z = Math.max(0, m.z + m.vz * dt); m.vz -= 2.2 * dt; } return true; });
    this.arcs = this.arcs.filter(q => t - q.born <= q.life); this.waves = this.waves.filter(q => t - q.start < .55); this.rings = this.rings.filter(q => t - q.start < .6);
    if (this.sparks.length > 120) this.sparks.splice(0, this.sparks.length - 120);
    this.sparks = this.sparks.filter(q => { if (t - q.born > q.life) return false; q.x += q.vx * dt; q.y += q.vy * dt; const f = exp(-dt * 3); q.vx *= f; q.vy *= f; q.z = Math.max(WIREZ, q.z + q.vz * dt); q.vz -= 6 * dt; return true; });
    const sweeping = this.result && t - this.powerStart < this.sweepTime + 1.2;
    this.beatAccent = sweeping ? swell(t - this.beatStart, .7) : 0;
    const g = this.glance, look = this.glanceAccent = this.calm ? 0 : swell(t - this.glanceStart, 1.1), q = 1 - exp(-dt * 3.5);
    g.x += (g.tx - g.x) * q; g.y += (g.ty - g.y) * q;
    let gx = (g.x - this.fx.x) * .22, gy = (g.y - this.fy.x) * .22; const gl = Math.hypot(gx, gy);
    if (gl > .9) { gx *= .9 / gl; gy *= .9 / gl; }
    this.focusX = gx * look; this.focusY = gy * look;
  }
  ripple(x, y) {
    let z = 0;
    for (const w of this.waves) { const t = (this.now - w.start) / .55; if (t < 0 || t > 1) continue; const band = 1 - Math.abs(Math.hypot(x - w.x, y - w.y) - lerp(.3, 3 * w.power, 1 - (1 - t) ** 3)) / .7; if (band > 0) z += .07 * w.power * band * (1 - t); }
    return z;
  }
  waveColour(i) { return this.result && this.result.short ? this.T.coral : i & 1 ? this.T.gold : this.T.live; }
  /** A comet of light at a point of the path: sharp head, fading tail. Sets `this.wave` to its number. */
  waveAt(path) {
    this.wave = 0;
    if (!this.result) return 0;
    const travelled = (this.now - this.powerStart) * WAVE_SPEED - path;
    if (travelled < 0) { const a = travelled / .18; return exp(-a * a); }
    this.wave = Math.floor(travelled / WAVE_GAP);
    const behind = travelled - this.wave * WAVE_GAP, ahead = (WAVE_GAP - behind) / .18;
    return Math.max(exp(-behind / .85), exp(-ahead * ahead));
  }
  bulbGlow(c) {
    if (!c.lit) return 0;
    const push = this.result ? this.result.currents.get(c.k) : 1;
    return c.live * (push === undefined || push >= .99 ? 1 : .55) * (.94 + .06 * sin(this.now * 9 + c.x * 2.1)) * (1 + .35 * (c.live >= 1 && c.d >= 0 ? this.waveAt(c.d) : 0));
  }

  // ------------------------------------------------------------------ fireworks and confetti

  fireworks(count, scale, finale) {
    const L = this.level, T = this.T, R = this.rng, palette = [T.gold, T.live, T.coral, T.cream, T.star], cx = (L.width - 1) / 2, cy = (L.height - 1) / 2, radius = Math.max(L.width, L.height) * .5 + .9;
    if (this.calm) count = Math.min(count, 2);
    let clock = 0;
    for (let i = 0; i < count; i++) {
      const together = finale && i >= count - 3;
      if (!together || i === count - 3) clock += i ? .28 + R() * .22 : .1;
      const a = R() * PI * 2, x = cx + cos(a) * radius, y = cy + sin(a) * radius, pull = .1 + R() * .08;
      const kind = finale && i === count - 1 ? 'willow' : together ? ['peony', 'ring', 'crossette'][Math.floor(R() * 3)] : ['peony', 'ring', 'crossette', 'willow', 'glitter'][Math.floor(R() * 5)];
      this.queued.push({ at: this.now + clock + (together ? (i - count + 3) * .04 : 0), x, y, z: MAT, vx: (cx - x) * pull, vy: (cy - y) * pull, vz: 5.2 + R() * 1.4, fuse: .78 + R() * .2, size: scale * (together ? 1.3 : 1) * (.85 + R() * .3), kind, a: palette[Math.floor(R() * 5)], b: palette[Math.floor(R() * 5)] });
    }
  }
  updateFireworks(t, dt) {
    const R = this.rng;
    this.queued = this.queued.filter(r => { if (t < r.at) return true; this.rockets.push(r); if (this.onRocket) this.onRocket(r.size); return false; });
    this.rockets = this.rockets.filter(r => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.vz -= 3 * dt; r.fuse -= dt;
      this.stars.push({ x: r.x, y: r.y, z: r.z, vx: (R() - .5) * .4, vy: (R() - .5) * .4, vz: -.6, born: t, life: .3 + R() * .2, size: .028, drag: 2, fall: 1, col: mix(this.T.gold, WHITE, .5) });
      if (r.fuse > 0) return true;
      this.burst(r, t); return false;
    });
    const born = [];
    this.stars = this.stars.filter(s => {
      if (t - s.born > s.life || s.z < MAT) return false;
      if (s.split && t - s.born > .45) {
        s.split = false;
        for (let i = 0; i < 4; i++) { const a = R() * PI * 2, z = R() * 2 - 1, q = Math.sqrt(1 - z * z) * 2.4 * s.size / .05; born.push({ ...s, vx: s.vx * .35 + cos(a) * q, vy: s.vy * .35 + sin(a) * q, vz: s.vz * .35 + z * 2.4 * s.size / .05, born: t, life: .8, size: s.size * .85, drag: 1.2, fall: 2.2, split: false }); }
      }
      const f = exp(-s.drag * dt); s.vx *= f; s.vy *= f; s.vz = s.vz * f - s.fall * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      return true;
    });
    if (born.length) this.stars.push(...born);
    if (this.stars.length > 640) this.stars.splice(0, this.stars.length - 640);
    this.flashes = this.flashes.filter(f => t - f.start < .35);
    this.confetti = this.confetti.filter(c => { if (t > c.end || c.y < -30) return false; if (t < c.at) return true; c.vy -= 620 * dt; const f = exp(-dt * 1.9); c.vx *= f; c.vy *= f; c.x += (c.vx + sin(t * 3 + c.phase) * 26) * dt; c.y += c.vy * dt; c.turn += c.spin * dt; return true; });
  }
  burst(r, t) {
    const R = this.rng, willow = r.kind === 'willow', ring = r.kind === 'ring';
    if (this.onBurst) this.onBurst(r.size, r.kind === 'glitter' || willow);
    this.sky = r.a; this.skyStart = this.boomStart = t; this.skyPower = Math.min(1.4, r.size);
    this.flashes.push({ x: r.x, y: r.y, z: r.z, start: t, size: r.size, col: mix(r.a, WHITE, .5) });
    const count = Math.round((ring ? 46 : willow ? 80 : r.kind === 'crossette' ? 10 : 70) * clamp(r.size, .7, 1.4));
    let nx = R() - .5, ny = R() - .5, nz = R() * .6 + .4; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const ul = Math.hypot(nz, ny) || 1, uy = nz / ul, uz = -ny / ul, wx = ny * uz - nz * uy, wy = -nx * uz, wz = nx * uy;
    for (let i = 0; i < count; i++) {
      let dx, dy, dz;
      if (ring) { const a = i * PI * 2 / count, c = cos(a), s = sin(a); dx = wx * s; dy = uy * c + wy * s; dz = uz * c + wz * s; }
      else { dz = 2 * R() - 1; const a = R() * PI * 2, q = Math.sqrt(1 - dz * dz); dx = q * cos(a); dy = q * sin(a); }
      const speed = (willow ? 2.8 : ring ? 4.4 : 4.1 * (.75 + .25 * R())) * r.size;
      this.stars.push({ x: r.x, y: r.y, z: r.z, vx: dx * speed, vy: dy * speed, vz: dz * speed, born: t, life: willow ? 2.6 + R() * .5 : 1.35 + R() * .5, size: .066 * r.size, drag: willow ? 1.7 : 1.1, fall: willow ? 1.1 : 2.1, col: willow ? mix(this.T.gold, rgb(1, .8, .4), .5) : i & 1 ? r.b : r.a, glitter: r.kind === 'glitter' || !willow && i & 1, split: r.kind === 'crossette' });
    }
  }
  throwConfetti(n = 110) {
    if (this.calm) return;
    const T = this.T, R = this.rng, cols = [T.gold, T.live, T.coral, T.wire, T.cream], W0 = this.width, H = this.height;
    for (let i = 0; i < n; i++) { const left = i & 1; this.confetti.push({ at: this.now + R() * .25, end: this.now + 4.5, x: left ? -10 : W0 + 10, y: H * (.35 + R() * .3), vx: (left ? 1 : -1) * (160 + R() * W0 * 1.1), vy: 380 + R() * H * .75, w: 5 + R() * 6, h: 8 + R() * 8, turn: R() * 6, spin: (R() - .5) * 14, phase: R() * 6, col: cols[i % 5] }); }
  }

  // ------------------------------------------------------------------ camera

  resize(width, height, dpr) { this.width = width; this.height = height; this.painter.resize(width, height, dpr); }
  get skyHeight() { return this.level.crane.size ? 3 : this.level.goals.size ? 1.75 : this.level.rows ? 1.25 : .95; }

  view() {
    const L = this.level, t = this.now, f = this.fit, a = this.accent || 0, inh = this.inhale || 0, life = this.life;
    V.m = this.mesh; V.cx = (L.width - 1) / 2; V.cy = (L.height - 1) / 2;
    const yaw = (this.yaw.x + (noise(t * .12, 1.3) - .5) * 2.6 * life + (this.headYaw || 0)) * rad, pitch = clamp(this.pitch.x + (noise(t * .1, 7.1) - .5) * 1.8 * life + .6 * a - .5 * inh + (this.headPitch || 0), 8, 89) * rad;
    const roll = (this.roll - .35 * this.impactX * a + (this.headRoll || 0)) * rad;
    V.rc = cos(roll); V.rs = sin(roll); V.cosY = cos(yaw); V.sinY = sin(yaw); V.sinP = sin(pitch); V.cosP = cos(pitch);
    const room = L.crane.size ? 1.4 : 0, ex = V.cx + .5 + PAD + room, ey = V.cy + .5 + PAD;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 4; i++) {
      const dx = i & 1 ? ex : -ex, dy = i & 2 ? ey : -ey, u = dx * V.cosY - dy * V.sinY, v = dx * V.sinY + dy * V.cosY;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v * V.sinP - (SLAB + .1) * V.cosP); y1 = Math.max(y1, v * V.sinP + this.skyHeight * V.cosP);
    }
    const boom = this.calm ? 0 : swell(t - this.boomStart, .5);
    V.k = Math.min(f.w / (x1 - x0), f.h / (y1 - y0)) * this.zoom.x * (1 + (noise(t * .08, 3.7) - .5) * .016 * life) * (1 - .045 * a + .015 * inh + .006 * this.beatAccent + .03 * (this.glanceAccent || 0) + .006 * boom) * (1 - .05 * clamp01(Math.abs(this.yaw.v) / 500));
    V.px = f.x + f.w / 2; V.py = f.y + f.h / 2;
    V.ox = V.px - (x0 + x1) / 2 * V.k + (this.offX || 0); V.oy = V.py - (y0 + y1) / 2 * V.k + (this.offY || 0);
    V.fx = this.fx.x + this.focusX; V.fy = this.fy.x + this.focusY; V.lift = 0;
  }
  /** Where a board point is on the canvas, in page pixels from its top left corner. */
  screen(x, y, z = 0) { this.view(); V.lift = this.boardLift(); P(x, y, z); return { x: V.x, y: this.height - V.y }; }
  /** The board point (at cable height) under a canvas point. */
  grid(sx, sy) {
    this.view();
    const lx = sx - V.px, ly = this.height - sy - V.py, qx = V.px + lx * V.rc + ly * V.rs - V.ox, qy = V.py - lx * V.rs + ly * V.rc - V.oy;
    const u = qx / V.k, v = (qy / V.k - WIREZ * V.cosP) / V.sinP;
    return { x: u * V.cosY + v * V.sinY + V.fx, y: -u * V.sinY + v * V.cosY + V.fy };
  }

  boardLift() {
    let z = 0; const t = this.now - this.boardStart, j = this.now - this.joltStart, l = (this.now - this.levitateStart) / this.levitateSpan;
    if (t < .5) z -= 3 * (1 - clamp01(t / .5)) ** 3;
    if (this.leaveStart > 0 && this.now > this.leaveStart) z -= 3 * clamp01((this.now - this.leaveStart) / .5) ** 2;
    if (l > 0 && l < 1) z += .32 * sin(l * PI);
    if (j >= 0 && j < .7) z -= this.joltAmp * exp(-7 * j) * cos(26 * j);
    return z;
  }
  cellLift(c, board) {
    let z = board; const d = this.drops.get(c.k), now = this.now;
    if (d) {
      const t = now - d.start;
      if (d.leave) { if (t > 0) z += 3.4 * (t / .45) ** 2; }
      else if (t < 0 && d.lead > 0) { const u = 1 + t / d.lead; z += d.height + .14 * (1 - (1 - u) * (1 - u)); }
      else if (t < d.fall) { const u = Math.max(0, t) / d.fall; z += (d.height + (d.lead > 0 ? .14 : 0)) * (1 - u * u); }
      else if (d.placed && t < d.fall + .7) { const e = t - d.fall; z -= .06 * exp(-9 * e) * cos(24 * e); }
      else if (!d.placed && t < d.fall + .22) z += d.height * .05 * sin(PI * (t - d.fall) / .22);
    }
    z += this.ripple(c.x, c.y);
    if (c.powered) { const s = now - this.powerStart - c.arrival; if (s > 0 && s < .34) z += .14 * sin(PI * s / .34); }
    return z;
  }
  visible(k) { const d = this.drops.get(k); return !d || (d.leave ? this.now < d.start + .45 : this.now >= d.start - d.lead); }

  // ------------------------------------------------------------------ drawing

  render() {
    const m = this.mesh, T = this.T, L = this.level, t = this.now, r = this.result;
    m.clear(); this.view();
    const board = this.board = this.boardLift();
    for (const c of this.list) {
      c.vis = this.visible(c.k); c.lift = this.cellLift(c, board);
      c.live = r && c.powered ? clamp01((t - this.powerStart - c.arrival) / .14) : 0;
      c.probe = r && !c.powered && c.d > 0 ? clamp01((t - this.powerStart - c.d * this.step) / .14) : 0;
      const spin = this.spins.get(c.k), u = spin === undefined ? 1 : clamp01((t - spin) / .24);
      c.turn = u < 1 ? PI / 2 * (1 - (1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2)) : 0;
      const idle = c.placed ? mix(T.wire, T.gold, .62) : T.wire;
      c.colour = c.live > 0 ? mix(idle, r.short ? mix(T.coral, WHITE, .2 + .2 * sin(t * 14 - c.d * .6)) : mix(T.live, WHITE, .32 + .12 * sin(t * 5 - c.d * .45)), c.live)
        : c.probe > 0 ? mix(idle, mix(T.live, T.coral, .5), c.probe * .75) : idle;
      c.depth = depth(c.x, c.y);
    }
    this.objects.sort((a, b) => b.depth - a.depth);
    if (this.solid || this.decor) drawBackdrop(this, this.solid);
    if (this.decor) { V.lift = 0; drawDesk(this); }
    this.drawSlab(board); this.drawCables(board); this.drawParts(board); this.drawOver(board);
    this.fadeIn();
    const g = t - this.glitchStart, f = t - this.flashStart, lens = this.lens;
    lens.glitch = g >= 0 && g < .55 && !this.calm ? (1 - g / .55) ** 1.5 : 0; lens.split = lens.glitch; lens.flash = f >= 0 && f < .3 ? .8 * (1 - f / .3) ** 2 : 0; lens.time = t;
    lens.blur += (this.lensBlur - lens.blur) * (1 - exp(-this.dt * 5));
    this.painter.draw(m, lens);
  }
  /** The whole board fades in as it rises and out as it sinks. */
  fadeIn() {
    let a = clamp01((this.now - this.boardStart) / .3);
    if (this.leaveStart > 0 && this.now > this.leaveStart) a = Math.min(a, 1 - clamp01((this.now - this.leaveStart) / .45));
    this.alpha = a;
    const value = a >= 1 ? '' : a.toFixed(3);
    if (!this.solid && this.canvas.style.opacity !== value) this.canvas.style.opacity = value;
  }

  drawSlab(board) {
    const T = this.T, L = this.level, w = L.width, h = L.height, t = this.now, cx = V.cx, cy = V.cy;
    V.lift = board;
    pool(cx + shadowX(.9), cy + shadowY(.9), -SLAB - .02, Math.max(w, h) * .85, fade(BLACK, .5), 48);
    foot(FA, cx, cy, 1, 0, cx + .5 + PAD, cy + .5 + PAD, .55, 6); prism(FA, -SLAB, 0, T.slab, T.slabSide);
    foot(FA, cx, cy, 1, 0, cx + .5 + PAD * .45, cy + .5 + PAD * .45, .38, 6); flat(FA, 0, T.deck);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = x + y * 64;
      if (L.obstacles.has(k)) continue;
      if (L.slots.has(k)) this.socket(x, y, this.cells.has(k)); else if (!this.cells.has(k)) disc(x, y, .001, .045, fade(T.muted, .3));
    }
    const tone = mix(T.cream, T.panel, .35);
    for (const m of this.dust) { const a = t - m.born; if (a < 0) continue; const u = a / m.life; P(m.x, m.y, m.z); V.m.circle(V.x, V.y, m.size * V.k * (1 + u * .8), fade(tone, .55 * clamp01(a / .06) * (1 - u) * (1 - u)), 8); }
    for (const q of this.waves) {
      const u = (t - q.start) / .55, e = 1 - (1 - u) ** 3, f = (1 - u) ** 2;
      if (u < .25) pool(q.x, q.y, .004, 1.1 * q.power, fade(WHITE, .4 * (1 - u / .25)), 24);
      ring3(q.x, q.y, .005, lerp(.3, 3 * q.power, e), .18, fade(T.cream, .55 * f), 40); ring3(q.x, q.y, .005, lerp(.2, 1.9 * q.power, e), .1, fade(T.gold, .35 * f), 32);
    }
    for (const [k, d] of this.drops) { const s = t - d.start - d.fall; if (d.leave || s < 0 || s > .45) continue; const u = s / .45; ring3(keyX(k), keyY(k), .004, lerp(.3, d.placed ? 1 : .75, 1 - (1 - u) * (1 - u)), .1, fade(T.cream, (d.placed ? .55 : .22) * (1 - u))); }
    const sky = (t - this.skyStart) / .7;
    if (sky >= 0 && sky < 1) pool(cx, cy, .003, Math.max(w, h) * .95 + 1.5, fade(this.sky, .24 * this.skyPower * (1 - sky) ** 2), 40);
    for (const c of this.litOrder) {
      const g = this.bulbGlow(c);
      if (g <= .02) continue;
      pool(c.x, c.y, .002, 1.9, fade(T.gold, .34 * g)); pool(c.x, c.y, .002, .8, fade(mix(T.gold, WHITE, .4), .2 * g));
      P(c.x, c.y, .01); const k = V.k, a = fade(mix(T.gold, WHITE, .3), .14 * g), e = fade(a, 0), s = V.m.v(V.x - k * .16, V.y, a); V.m.v(V.x + k * .16, V.y, a); V.m.v(V.x + k * .04, V.y - k * .9, e); V.m.v(V.x - k * .04, V.y - k * .9, e); V.m.t(s, s + 1, s + 2); V.m.t(s, s + 2, s + 3);
    }
    const sheen = (t - this.sheenAt) / 1.4;
    if (sheen > 0 && sheen < 1) {
      const c = lerp(-2, w + h, sheen), ends = [], tryAt = (x, y) => { if (x >= -.501 && x <= w - .499 && y >= -.501 && y <= h - .499) ends.push([x, y]); };
      tryAt(-.5, c + .5); tryAt(w - .5, c - w + .5); tryAt(c + .5, -.5); tryAt(c - h + .5, h - .5);
      if (ends.length > 1) softStrip(ends[0][0], ends[0][1], ends[ends.length - 1][0], ends[ends.length - 1][1], .003, .5, fade(WHITE, .11 * sin(sheen * PI)));
    }
    const wx = shadowX(.07), wy = shadowY(.07);
    for (const c of this.list) { if (!c.vis) continue; const col = fade(BLACK, .26 / (1 + Math.max(0, c.lift - board) * 3)), n = this.halves(c, true); for (let i = 0; i < n; i++) strip(c.x + wx, c.y + wy, .001, c.x + H[i * 2] + wx, c.y + H[i * 2 + 1] + wy, .001, WIREH * 1.2, col); }
    for (const c of this.objects) { if (!c.vis || c.kind === 'bridge') continue; const up = Math.max(0, c.lift - board); pool(c.x + shadowX(.2), c.y + shadowY(.2), .001, .5 * (1 + up * .25), fade(BLACK, .36 / (1 + up * 1.5)), 24); }
    for (const k of L.obstacles) pool(keyX(k) + shadowX(.3), keyY(k) + shadowY(.3), .001, .75, fade(BLACK, .36), 24);
  }

  socket(x, y, filled) {
    const T = this.T, t = this.now, pulse = .5 + .5 * sin(t * 2.6 + x * .7 + y * 1.1), called = t - this.calledAt;
    foot(FA, x, y, 1, 0, .43, .43, .14, 3); flat(FA, 0, filled ? fade(T.gold, .12) : fade(T.wire, .1 + (this.result ? 0 : .12 * pulse)));
    foot(FA, x, y, 1, 0, .39, .39, .11, 3); flat(FA, 0, shade(T.sunken, .62)); pit(FA, filled ? .02 : PIT, filled ? mix(T.panel, T.gold, .1) : T.sunken);
    if (!filled && called >= 0 && called < 1.4) { const a = (1 - called / 1.4) * (.55 + .45 * sin(called * 16)); ring3(x, y, .006, .44 + .05 * called, .07, fade(T.gold, .8 * a), 28); pool(x, y, .004, .6, fade(T.gold, .25 * a), 20); }
  }

  /** Half wires of a cell, as offsets in H; returns how many. */
  halves(c, hop) {
    let n = 0; const bridge = c.ports === ALL, cs = c.turn ? cos(c.turn) : 1, sn = c.turn ? sin(c.turn) : 0;
    for (const d of DIRS) { if (!(c.ports & d) || bridge && !hop && (d === N || d === S)) continue; const x = DX[d] * .5, y = DY[d] * .5; H[n * 2] = x * cs - y * sn; H[n * 2 + 1] = x * sn + y * cs; n++; }
    return n;
  }

  drawCables(board) {
    const T = this.T, t = this.now, r = this.result, list = this.list;
    for (const c of list) { if (!c.vis) continue; V.lift = c.lift; const u = shade(c.colour, .5), n = this.halves(c, false); for (let i = 0; i < n; i++) strip(c.x, c.y, .004, c.x + H[i * 2], c.y + H[i * 2 + 1], .004, WIREH, u); if (c.ports !== ALL) disc(c.x, c.y, .004, WIREH, u); }
    for (const c of list) { if (!c.vis || c.live <= 0) continue; V.lift = c.lift; const halo = fade(r.short ? T.coral : T.live, .3 * c.live), n = this.halves(c, false); for (let i = 0; i < n; i++) softStrip(c.x, c.y, c.x + H[i * 2], c.y + H[i * 2 + 1], WIREZ, WIREH * 3.6, halo); pool(c.x, c.y, WIREZ, WIREH * 3.6, fade(halo, .21 * c.live), 16); }
    for (const c of list) {
      if (!c.vis) continue;
      V.lift = c.lift; const shine = fade(mix(c.colour, WHITE, .38), .55), n = this.halves(c, false);
      for (let i = 0; i < n; i++) strip(c.x, c.y, WIREZ, c.x + H[i * 2], c.y + H[i * 2 + 1], WIREZ, WIREH, c.colour);
      if (c.ports !== ALL) disc(c.x, c.y, WIREZ, WIREH, c.colour);
      for (let i = 0; i < n; i++) strip(c.x, c.y, WIREZ + .001, c.x + H[i * 2], c.y + H[i * 2 + 1], WIREZ + .001, WIREH * .3, shine);
    }
    for (const c of list) { if (!c.vis) continue; V.lift = c.lift; this.beads(c); if (c.kind === 'wire' && countPorts(c.ports) === 3) cylinder(c.x, c.y, .1, WIREZ - .02, WIREZ + .06, T.gold, T.gold); }
    for (const { c, d } of this.openEnds) {
      if (Math.max(c.probe, c.live) < 1 || !c.vis) continue;
      V.lift = c.lift; const f = .55 + .45 * noise(t * 14, c.x * 3.1 + c.y * 1.7), x = c.x + DX[d] * .5, y = c.y + DY[d] * .5;
      pool(x, y, WIREZ + .01, .42, fade(T.coral, .5 * f), 20); disc(x, y, WIREZ + .012, WIREH * (.7 + .5 * f), fade(mix(T.coral, WHITE, .5), .9));
    }
    // Brass studs where a fixed wire waits at an empty socket: this is where a wire can start.
    for (const k of this.level.slots) {
      if (this.cells.has(k)) continue;
      for (const d of DIRS) {
        const o = this.cells.get(neighbour(k, d));
        if (!o || o.placed || !(o.ports & opposite(d)) || !o.vis) continue;
        V.lift = o.lift; const x = keyX(k) + DX[d] * .5, y = keyY(k) + DY[d] * .5, p = .5 + .5 * sin(t * 3.4 + x + y);
        if (!r) pool(x, y, WIREZ, .3 + .08 * p, fade(T.gold, .16 + .2 * p), 18);
        cylinder(x, y, .085, WIREZ - .02, WIREZ + .05, T.gold, T.gold);
      }
    }
    if (r) this.drawWaves();
    V.lift = board; this.drawArcs(); this.drawRings();
    for (const s of this.sparks) { const u = (t - s.born) / s.life, f = (1 - u) ** 2; P(s.x, s.y, s.z); V.m.glow(V.x, V.y, V.k * .09, fade(s.tint, .5 * f), 10); V.m.circle(V.x, V.y, V.k * .022, fade(mix(s.tint, WHITE, .6), f), 8); }
  }
  beads(c) {
    if (c.kind === 'battery' || c.live < 1 || c.d < 0) return;
    const T = this.T;
    for (const d of DIRS) {
      if (!(c.ports & d) || c.ports === ALL && (d === N || d === S)) continue;
      const o = this.cells.get(neighbour(c.k, d)), incoming = o && o.d >= 0 && o.d < c.d, into = repeat(this.now * 2.2 - (incoming ? c.d - .5 : c.d), 1.6);
      if (into > .5) continue;
      const q = incoming ? .5 - into : into, x = c.x + DX[d] * q, y = c.y + DY[d] * q;
      pool(x, y, WIREZ + .002, WIREH * 2.6, fade(T.live, .5), 12); disc(x, y, WIREZ + .003, WIREH * .62, WHITE);
    }
  }
  drawWaves() {
    for (const c of this.list) {
      if (c.live < 1 || c.d < 0 || !c.vis) continue;
      V.lift = c.lift;
      for (const d of DIRS) {
        if (!(c.ports & d) || c.ports === ALL && (d === N || d === S)) continue;
        const o = this.cells.get(neighbour(c.k, d)), power = this.waveAt(o && o.d >= 0 && o.d < c.d ? c.d - .25 : c.d + .25);
        if (power < .04) continue;
        const glow = this.waveColour(this.wave), ex = c.x + DX[d] * .5, ey = c.y + DY[d] * .5;
        softStrip(c.x, c.y, ex, ey, WIREZ + .004, WIREH * (3.5 + 2.5 * power), fade(glow, .45 * power)); strip(c.x, c.y, WIREZ + .005, ex, ey, WIREZ + .005, WIREH * (.5 + .5 * power), fade(mix(glow, WHITE, .55 + .4 * power), .95 * power));
      }
      const mid = this.waveAt(c.d);
      if (mid > .04) pool(c.x, c.y, WIREZ + .004, WIREH * 5.5, fade(this.waveColour(this.wave), .38 * mid), 14);
    }
  }
  bolt(ax, ay, bx, by, half, thin, halo, core) { softStrip(ax, ay, bx, by, WIREZ + .03, half, halo); strip(ax, ay, WIREZ + .031, bx, by, WIREZ + .031, thin, core); }
  drawArcs() {
    const T = this.T, core = mix(T.live, WHITE, .6), strike = Math.floor(this.now / .04);
    for (const a of this.arcs) {
      const age = this.now - a.born;
      if (age < 0) continue;
      const f = 1 - age / a.life, grow = clamp01(age / .05), R = random(a.seed + strike * 31), dx = cos(a.angle), dy = sin(a.angle);
      let px = a.x, py = a.y, fx = px, fy = py;
      for (let i = 1; i <= 7; i++) { const q = a.length * grow * i / 7, s = (R() - .5) * .28 * (i === 7 ? .3 : 1), x = a.x + dx * q - dy * s, y = a.y + dy * q + dx * s; this.bolt(px, py, x, y, .09, .016, fade(T.live, .35 * f), fade(core, .95 * f)); if (i === 3) { fx = x; fy = y; } px = x; py = y; }
      const turn = R() > .5 ? .8 : -.8, l = Math.hypot(1, turn), bx = (dx - dy * turn) / l, by = (dy + dx * turn) / l; px = fx; py = fy;
      for (let i = 1; i <= 3; i++) { const q = a.length * .35 * grow * i / 3, s = (R() - .5) * .16, x = fx + bx * q - by * s, y = fy + by * q + bx * s; this.bolt(px, py, x, y, .06, .011, fade(T.live, .25 * f), fade(core, .8 * f)); px = x; py = y; }
      pool(a.x, a.y, WIREZ + .02, .5, fade(core, .3 * f), 16);
    }
  }
  drawRings() {
    const T = this.T, core = mix(T.live, WHITE, .65), sheath = mix(T.live, T.coral, .45), strike = Math.floor(this.now / .04);
    for (const q of this.rings) {
      const u = (this.now - q.start) / .6, f = (1 - u) ** 1.5, radius = lerp(.5, 3.3 * q.power, 1 - (1 - u) ** 3), R = random(strike * 97 + (q.start * 100 | 0)), spin = R() * .35;
      for (let s = 0; s < 8; s++) {
        const a0 = s * PI / 4 + spin; let px = 0, py = 0;
        for (let i = 0; i <= 6; i++) { const a = a0 + .628 * i / 6, rr = radius + (R() - .5) * .2 * q.power, x = q.x + cos(a) * rr, y = q.y + sin(a) * rr; if (i) this.bolt(px, py, x, y, .11, .018, fade(sheath, .38 * f), fade(core, .95 * f)); px = x; py = y; }
      }
    }
  }

  drawParts(board) {
    const T = this.T, L = this.level, m = V.m;
    for (const k of L.obstacles) if (this.visible(k)) { V.lift = this.cellLift({ k, x: keyX(k), y: keyY(k) }, board); parts.obstacle(this, keyX(k), keyY(k)); }
    for (const c of this.objects) {
      if (!c.vis) continue;
      V.lift = c.lift;
      switch (c.kind) {
        case 'battery': parts.battery(this, c); break; case 'bulb': parts.bulb(this, c); break; case 'lift': parts.lift(this, c); break; case 'motor': parts.garage(this, c); break;
        case 'barrier': parts.barrier(this, c); break; case 'bridge': parts.bridgeHop(this, c); break; case 'switch': parts.switchPart(this, c); break; case 'fuse': parts.fuse(this, c); break; case 'resistor': parts.resistor(this, c); break;
      }
    }
    if (this.decor) { V.lift = 0; drawPropsFront(this); }
    for (const c of this.litOrder) { const g = this.bulbGlow(c); if (g <= .02) continue; V.lift = c.lift; P(c.x, c.y, .66); m.glow(V.x, V.y, V.k * 1.45, fade(T.gold, .26 * g), 40); m.glow(V.x, V.y, V.k * .62, fade(mix(T.gold, WHITE, .45), .38 * g), 32); }
    for (const c of this.objects) if (c.kind === 'bulb' && c.vis) { V.lift = c.lift; parts.bulbBadge(this, c); }
  }

  drawOver(board) {
    const T = this.T, t = this.now, m = V.m, L = this.level;
    if (this.decor) { V.lift = 0; drawAir(this); }
    V.lift = board;
    if (L.crane.size) parts.crane(this);
    if (L.rows) parts.railway(this);
    if (this.highlight >= 0) { const x = keyX(this.highlight), y = keyY(this.highlight), p = .5 + .5 * sin(t * 6); ring3(x, y, .008, .46, .05 + .02 * p, fade(T.gold, .75), 28); }
    if (this.hint) this.drawHint();
    if (this.ghost) {
      const g = this.ghost, x = keyX(g.k), y = keyY(g.k);
      ring3(x, y, .004, .44 + .04 * sin(t * 8), .07, fade(T.gold, .85)); pool(x, y, .003, .7, fade(T.gold, .25), 24);
      parts.floatingPiece(this, x, y, g.ports, .55 + .06 * sin(t * 6), mix(T.gold, WHITE, .25));
    }
    if (this.stroke) this.drawStroke();
    V.lift = 0;
    for (const f of this.flashes) { const u = (t - f.start) / .35; P(f.x, f.y, f.z); m.glow(V.x, V.y, V.k * 3.2 * f.size * (.6 + .4 * u), fade(f.col, .6 * (1 - u) ** 2), 28); m.glow(V.x, V.y, V.k * .9 * f.size, fade(WHITE, .8 * (1 - u)), 16); }
    for (const r of this.rockets) { P(r.x, r.y, r.z); m.glow(V.x, V.y, V.k * .18, fade(T.gold, .5), 10); m.circle(V.x, V.y, V.k * .035, WHITE, 8); }
    let i = 0;
    for (const s of this.stars) {
      i++; const u = (t - s.born) / s.life; let a = (1 - u) ** 1.3;
      if (s.glitter && u > .55 && (Math.floor(t * 28) + i) % 3) a *= .2;
      const c = mix(s.col, EMBER, u * u); P(s.x - s.vx * .05, s.y - s.vy * .05, s.z - s.vz * .05); const tx = V.x, ty = V.y; P(s.x, s.y, s.z);
      m.line(tx, ty, V.x, V.y, V.k * s.size * .8 * (1 - u * .4), fade(mix(c, WHITE, .45 * (1 - u)), a), false); m.glow(V.x, V.y, V.k * s.size * 3.4, fade(c, .38 * a), 8);
    }
    for (const c of this.confetti) {
      if (t < c.at) continue;
      const cs = cos(c.turn), sn = sin(c.turn), w = c.w / 2, h = c.h / 2 * cos(c.turn * 1.7 + c.phase), col = fade(shade(c.col, .75 + .25 * Math.abs(cs)), clamp01((c.end - t) / .6));
      m.quad(c.x - w * cs + h * sn, c.y - w * sn - h * cs, c.x + w * cs + h * sn, c.y + w * sn - h * cs, c.x + w * cs - h * sn, c.y + w * sn + h * cs, c.x - w * cs - h * sn, c.y - w * sn + h * cs, col);
    }
  }
  drawStroke() {
    const T = this.T, path = this.stroke, t = this.now, soft = fade(T.gold, .35), ink = mix(T.gold, WHITE, .25);
    for (let i = 1; i < path.length; i++) {
      const ax = keyX(path[i - 1]), ay = keyY(path[i - 1]), bx = keyX(path[i]), by = keyY(path[i]);
      softStrip(ax, ay, bx, by, WIREZ + .05, WIREH * 3.4, soft); strip(ax, ay, WIREZ + .052, bx, by, WIREZ + .052, WIREH * .9, ink); disc(bx, by, WIREZ + .052, WIREH * .9, ink);
    }
    disc(keyX(path[0]), keyY(path[0]), WIREZ + .054, WIREH * 1.6, ink);
    const e = path[path.length - 1], x = keyX(e), y = keyY(e);
    ring3(x, y, WIREZ + .056, .3 + .03 * sin(t * 9), .06, fade(T.gold, .9), 24); pool(x, y, WIREZ + .05, .55, fade(T.gold, .3), 20);
  }
  /** Shows where to go next: a light over the sockets of a route, or one piece turning into place. */
  drawHint() {
    const T = this.T, h = this.hint, t = this.now - h.start, m = V.m;
    if (h.path) {
      // A finger-sized bead of light runs the route the wire should take, over and over.
      const n = h.path.length - 1, u = repeat(t / (n * .34 + .9), 1) * (n * .34 + .9) / .34, at = Math.min(u, n), fadeOut = u > n ? clamp01(1 - (u - n) / 1.6) : clamp01(t * 4);
      for (let i = 0; i < Math.min(n, Math.ceil(at)); i++) { const a = h.path[i], b = h.path[i + 1], q = clamp01(at - i); softStrip(keyX(a), keyY(a), lerp(keyX(a), keyX(b), q), lerp(keyY(a), keyY(b), q), WIREZ + .05, WIREH * 3.2, fade(T.gold, .5 * fadeOut)); strip(keyX(a), keyY(a), WIREZ + .052, lerp(keyX(a), keyX(b), q), lerp(keyY(a), keyY(b), q), WIREZ + .052, WIREH * .5, fade(mix(T.gold, WHITE, .5), .8 * fadeOut)); }
      const i = Math.min(n - 1, Math.floor(at)), q = clamp01(at - i), x = lerp(keyX(h.path[i]), keyX(h.path[i + 1]), q), y = lerp(keyY(h.path[i]), keyY(h.path[i + 1]), q);
      pool(x, y, WIREZ + .06, .6, fade(T.gold, .55 * fadeOut), 20); disc(x, y, WIREZ + .062, .13, fade(mix(T.gold, WHITE, .6), .95 * fadeOut));
      return;
    }
    const x = keyX(h.k), y = keyY(h.k), pulse = .5 + .5 * sin(t * 5), gold = T.gold, k = V.k;
    P(x, y, 0); const bx = V.x, by = V.y; P(x, y, 3.4); const a = fade(gold, .32 * (.7 + .3 * pulse)), e = fade(gold, 0), s = m.v(bx - k * .42, by, a); m.v(bx + k * .42, by, a); m.v(V.x + k * .1, V.y, e); m.v(V.x - k * .1, V.y, e); m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
    pool(x, y, .005, .95, fade(gold, .3 + .15 * pulse), 24);
    for (let j = 0; j < 2; j++) { const u = repeat(t * .9 + j * .5, 1); ring3(x, y, .006, .3 + .9 * u, .07, fade(gold, .65 * (1 - u)), 28); }
    const cycle = repeat(t / 1.4, 1), turn = cycle < .5 ? PI / 2 * (1 - cycle / .5) ** 2 : 0;
    parts.floatingPiece(this, x, y, h.ports, .62 + .06 * sin(t * 3), mix(gold, WHITE, .4), turn, .9);
  }
}
const H = new Float64Array(8);
void smooth; void alphaOf; void E; void W;
