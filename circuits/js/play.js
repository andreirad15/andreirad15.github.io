// Playing a board: drawing wires with a finger or a mouse, the tray, TEST with its camera work, winning and failing.
import { Board } from './board.js';
import { Session, KINDS, DIRS, N, E, S, W, DX, DY, ALL, key, keyX, keyY, neighbour, opposite, countPorts, pieceFromMask, portsOf } from './rules.js';
import { build } from './levels.js';
import * as audio from './audio.js';

const { play } = audio;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Plain screens get a finer picture that the browser scales down: smoother wire edges. */
const density = () => Math.max(1.5, window.devicePixelRatio || 1);
const BUZZ = navigator.vibrate ? n => { try { navigator.vibrate(n); } catch {} } : () => {};
const AT = { lifts: 'lift', motors: 'motor', barriers: 'barrier' };

export class Game {
  /** `canvas` is the board. Hooks: say(text, tone), change(), win({perfect, moves}), fail(text), busy(bool), rows(list, index). */
  constructor(canvas, hooks = {}, { solid = false, simple = false, fit = null } = {}) {
    this.canvas = canvas; this.hooks = hooks; this.simple = simple; this.solid = solid; this.fitTo = fit;
    this.board = new Board(canvas, { solid, calm: calm.matches });
    this.armed = null; this.erasing = false; this.busy = this.done = false; this.run = 0; this.tests = 0; this.hints = 0; this.visible = false; this.last = 0; this.touched = performance.now();
    this.pointer = null; this.cursor = -1; this.director = null; this.orbitUntil = 0;
    this.board.onLit = i => audio.ding(i);
    this.board.onLand = (k, placed) => { if (!placed) { if (this.introSounds) play('rotate', { volume: .16, rate: .8 + Math.random() * .4 }); return; } this.land(k); };
    this.board.onRocket = size => play('whistle', { volume: .22 * Math.min(1.2, size), rate: .9 + Math.random() * .3, pan: Math.random() * 1.2 - .6 });
    this.board.onBurst = size => play('burst', { volume: .5 * Math.min(1.3, size), rate: .85 + Math.random() * .4, pan: Math.random() * 1.2 - .6 });
    this.listen();
    this.observer = new IntersectionObserver(e => { this.visible = e[e.length - 1].isIntersecting; this.wake(); }, { rootMargin: '80px' });
    this.observer.observe(canvas);
    new ResizeObserver(() => this.layout()).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    calm.addEventListener('change', () => { this.board.calm = calm.matches; });
  }

  hook(name, ...args) { const f = this.hooks[name]; return f && f(...args); }
  say(text, tone = '') { this.hook('say', text, tone); }

  layout(glide = false) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.board.resize(w, h, Math.min(this.sharp || 2, density()));
    this.goal = this.fitTo ? this.fitTo(w, h) : { x: w * .05, y: h * .08, w: w * .9, h: h * .84 };
    if (!glide || !this.running) this.board.fit = { ...this.goal };
    // Narrow screens look a little more from above: the sockets get taller and easier to hit.
    if (this.level && !this.level.view) this.board.rest.pitch = 35.26 + clamp((1.35 - this.goal.w / this.goal.h) * 16, 0, 11);
    if (this.level && !this.running) this.frame(16);
  }
  wake() {
    if (this.running || !this.visible || document.hidden || !this.level) return;
    this.running = true; this.last = performance.now();
    const tick = now => {
      if (!this.visible || document.hidden) { this.running = false; return; }
      requestAnimationFrame(tick); this.frame(now - this.last); this.last = now;
    };
    requestAnimationFrame(tick);
  }
  frame(ms) {
    const b = this.board, dt = Math.min(.05, ms / 1000), f = b.fit, g = this.goal, q = 1 - Math.exp(-dt * 5);
    if (g) for (const k in g) f[k] += (g[k] - f[k]) * q;
    b.lens.focus = (f.y + f.h * .48) / b.height; b.lens.band = f.h * .36 / b.height;
    this.pace(ms);
    if (this.director) this.director(dt); else if (!this.pointer || this.pointer.mode !== 'orbit') this.idle(dt);
    b.update(dt); b.render();
    this.hook('frame', b);
  }
  /** A slow device gets fewer pixels rather than fewer frames. */
  pace(ms) {
    if (ms > 200 || this.sharp === 1) return;
    this.slow = (this.slow || 0) * .95 + (ms > 26 ? 1 : 0) * .05;
    if (this.slow > .6) { this.slow = 0; this.sharp = Math.max(1, (this.sharp || Math.min(2, density())) * .75); this.board.resize(this.canvas.clientWidth, this.canvas.clientHeight, this.sharp); }
  }
  /** Left alone, the camera wanders round the board. */
  idle() {
    const b = this.board, now = performance.now(), rest = this.resting || b.rest, alone = (now - Math.max(this.touched, this.orbitUntil)) / 1000 - 4, q = b.calm ? 0 : ease(clamp(alone / 3, 0, 1)), t = now / 1000;
    if (now < this.orbitUntil) return;
    b.smoothing = this.resting ? .9 : .34; b.damping = .9;
    b.target = { ...rest, yaw: rest.yaw + q * 11 * Math.sin(t * .26), pitch: rest.pitch + q * 3.5 * Math.sin(t * .19 + 1), zoom: rest.zoom * (1 + q * .04 * Math.sin(t * .17)) };
    if (q > .5 && b.now - b.sheenAt > 7) b.sheenAt = b.now;
  }

  // ------------------------------------------------------------------ levels

  async open(slug, { intro = true } = {}) {
    const run = ++this.run, b = this.board;
    b.cancelWaits(); audio.current(null); this.director = null;
    if (this.level && intro && this.visible && !b.calm) { this.hook('busy', true); play('whoosh', { volume: .5 }); await b.wait(b.outro()); if (run !== this.run) return; }
    this.level = build(slug); this.session = new Session(this.level);
    this.armed = null; this.erasing = false; this.busy = this.done = false; this.tests = this.hints = 0; this.resting = null; this.pointer = null; this.cursor = -1;
    b.load(this.level, this.session); b.lensBlur = b.lens.blur = 0; this.layout();
    this.hook('level', this.level); this.hook('change'); this.hook('busy', false); this.hook('rows', this.level.rows, -1);
    this.touched = performance.now(); this.wake();
    if (intro && !b.calm) {
      b.yaw.x = b.rest.yaw - 34; b.pitch.x = b.rest.pitch + 14; b.zoom.x = .82; b.smoothing = .5;
      this.introSounds = true; const end = b.intro(); b.render();
      await b.wait(end); this.introSounds = false; if (run !== this.run) return;
      b.sheenAt = b.now; b.callSockets();
    }
    this.hook('ready');
  }
  reset() {
    if (this.busy) return;
    this.session.reset(); this.done = false; this.resting = null; this.board.clearResult(); this.board.warmTarget = 0; this.board.stars = []; this.board.queued = []; this.board.rebuild(); this.board.callSockets();
    play('remove'); this.hook('change'); this.say(this.level.ask); this.touch();
  }
  undo() { if (this.busy || !this.session.undo()) return; this.quiet(); this.board.rebuild(); play('remove'); this.hook('change'); this.touch(); }
  touch() { this.touched = performance.now(); if (this.board.hint) this.board.hint = null; }
  /** Any change to the board switches the current off again. */
  quiet() { if (this.board.result) { this.board.clearResult(); this.board.warmTarget = 0; } }

  // ------------------------------------------------------------------ changes

  change(masks, { drop = true, said } = {}) {
    if (this.busy || this.done) return false;
    const before = new Map(this.session.placed), why = this.session.apply(masks);
    if (why) { if (why !== 'Nothing changed.') this.refuse(why); return false; }
    this.quiet(); this.board.rebuild(); this.touch();
    let i = 0;
    for (const [k, mask] of masks) if (mask && before.get(k) !== mask) { if (drop) this.board.dropIn(k, before.has(k) ? .45 : .75, .1, .03 + i++ * .035); }
    this.hook('change');
    const left = this.session.left;
    this.say(said || (this.simple ? '' : left ? 'Wire laid. Keep going or press Test.' : 'Every wire is down. Press Test.'), left ? '' : 'ready');
    return true;
  }
  land(k) {
    const b = this.board, x = keyX(k), y = keyY(k), full = !this.session.left;
    b.hit(x, y, full ? .8 : .55); b.jolt(.04); b.shake(1.6, .1); b.spark(x, y, 9, b.T.gold); play('thud', { volume: .5, rate: 1.05 + Math.random() * .2 }); play('place', { volume: .6 }); BUZZ(8);
    if (this.simple && full && !this.busy) { const run = this.run; b.wait(.42).then(() => { if (run === this.run) this.test(); }); }
  }
  refuse(why) { play('nope', { volume: .6 }); this.say(why, 'bad'); this.board.shake(5, .25); BUZZ(20); }

  tapCell(k) {
    const s = this.session;
    if (this.erasing) { this.removeAt(k); return; }
    if (s.placed.has(k)) {
      if (this.armed && this.armed !== pieceFromMask(s.placed.get(k)).kind && s.remaining(this.armed) > 0) { this.change(new Map([[k, portsOf(this.armed, s.bestRotation(k, this.armed))]])); return; }
      const mask = s.placed.get(k);
      if (mask !== ALL && s.rotate(k)) { this.quiet(); this.board.rebuild(); this.board.turnIn(k); play('rotate'); BUZZ(5); this.touch(); this.hook('change'); this.say(s.left ? 'Turned. Tap again to keep turning.' : 'Turned. Press Test when it looks right.'); }
      return;
    }
    if (!s.isFree(k)) return;
    const kind = this.armed && s.remaining(this.armed) > 0 ? this.armed : this.bestKind(k);
    if (!kind) { this.refuse('The tray is empty. Lift a wire to move it.'); return; }
    this.change(new Map([[k, portsOf(kind, s.bestRotation(k, kind))]]));
    if (this.armed && !s.remaining(this.armed)) { this.armed = null; this.hook('change'); }
  }
  /** Which tray piece meets the most waiting wire ends in this socket. */
  bestKind(k) {
    const s = this.session; let best = null, top = -99;
    for (const kind of KINDS) {
      if (kind === 'bridge' || s.remaining(kind) <= 0) continue;
      const ports = portsOf(kind, s.bestRotation(k, kind)); let score = 0;
      for (const d of DIRS) { const waits = this.waiting(k, d); score += ports & d ? waits ? 2 : -.2 : waits ? -1.5 : 0; }
      if (score > top) { top = score; best = kind; }
    }
    return best;
  }
  removeAt(k) {
    if (this.busy || !this.session.placed.has(k)) return false;
    this.session.remove(k); this.quiet(); this.board.rebuild(); this.board.spark(keyX(k), keyY(k), 6, this.board.T.coral); play('remove'); BUZZ(6); this.touch(); this.hook('change'); this.say('Back in the tray.');
    return true;
  }
  arm(kind) {
    this.erasing = false; this.armed = this.armed === kind || this.session.remaining(kind) <= 0 ? null : kind;
    play('select'); this.touch(); this.hook('change');
    if (this.armed) { this.board.callSockets(); this.say('Tap a socket to place it, or drag it there.'); }
  }
  erase(on = !this.erasing) { this.erasing = on; this.armed = null; play('select'); this.hook('change'); this.say(on ? 'Swipe over your wires to lift them off.' : this.level.ask); }

  // ------------------------------------------------------------------ drawing a wire

  portsAt(k) { const c = this.level.cells.get(k); return c ? c.ports : this.session.placed.get(k) || 0; }
  /** Does the neighbour of `k` in direction `d` have a wire end facing it? */
  waiting(k, d) { return (this.portsAt(neighbour(k, d)) & opposite(d)) !== 0; }
  /** Can a stroke begin here: a socket, or a fixed wire with an end that faces a socket. */
  canStart(k) {
    if (this.level.slots.has(k)) return true;
    const c = this.level.cells.get(k);
    return !!c && DIRS.some(d => c.ports & d && this.level.slots.has(neighbour(k, d)));
  }
  extend(path, k) {
    // Fast fingers skip cells: walk there one step at a time.
    for (let guard = 0; guard < 24; guard++) {
      const last = path[path.length - 1];
      if (last === k) return;
      const dx = keyX(k) - keyX(last), dy = keyY(k) - keyY(last), first = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? E : W, dy > 0 ? N : S] : [dy > 0 ? N : S, dx > 0 ? E : W];
      let moved = false;
      for (const d of first) {
        if ((d === E || d === W) && !dx || (d === N || d === S) && !dy) continue;
        const next = neighbour(last, d);
        if (path.length > 1 && path[path.length - 2] === next) { path.pop(); moved = true; break; }
        if (!this.level.slots.has(last) && path.length > 1) return; // a fixed wire ends the stroke
        const c = this.level.cells.get(next), open = this.level.slots.has(next) || c && c.ports & opposite(d);
        if (!open || !this.level.slots.has(last) && !(this.portsAt(last) & d)) continue;
        const loop = path.indexOf(next);
        if (loop >= 0 && path.length - loop < 3) continue;
        path.push(next); moved = true; play('rotate', { volume: .35, rate: 1 + path.length * .06 }); BUZZ(4); break;
      }
      if (!moved) return;
    }
  }
  /** Turns the finger's path into pieces. A loose end joins a wire that is already waiting for it. */
  commit(path) {
    const masks = new Map(), slots = this.level.slots, get = k => masks.has(k) ? masks.get(k) : this.session.placed.get(k) || 0, or = (k, d) => { if (slots.has(k)) masks.set(k, get(k) | d); };
    const dir = (a, b) => DIRS.find(d => neighbour(a, d) === b);
    for (let i = 1; i < path.length; i++) { const d = dir(path[i - 1], path[i]); or(path[i - 1], d); or(path[i], opposite(d)); }
    const ends = [[path[0], path[1]], [path[path.length - 1], path[path.length - 2]]];
    for (const [end, inner] of ends) {
      if (!slots.has(end) || countPorts(get(end)) !== 1) continue;
      const from = dir(end, inner), choices = DIRS.filter(d => d !== from && this.waiting(end, d) && !path.includes(neighbour(end, d))), ahead = opposite(from);
      if (choices.length) or(end, choices.includes(ahead) ? ahead : choices[0]);
    }
    for (let again = true; again;) {
      again = false;
      for (const [k, mask] of masks) if (mask && countPorts(mask) < 2) {
        masks.set(k, this.session.placed.get(k) && countPorts(this.session.placed.get(k)) >= 2 ? this.session.placed.get(k) : 0); again = false;
        for (const d of DIRS) { const o = neighbour(k, d); if (mask & d && masks.has(o) && !this.session.placed.has(k)) { const left = masks.get(o) & ~opposite(d); if (left !== masks.get(o)) { masks.set(o, left); again = true; } } }
      }
    }
    for (const [k, mask] of masks) if (mask === (this.session.placed.get(k) || 0)) masks.delete(k);
    for (const [, mask] of masks) if (countPorts(mask) === 4 && !(this.level.inventory.bridge > 0)) { this.refuse('Wires cannot cross here.'); return; }
    if (![...masks.values()].some(Boolean)) { this.say('Start at a gold terminal and draw across the sockets.', 'bad'); play('nope', { volume: .5 }); return; }
    this.change(masks);
  }

  // ------------------------------------------------------------------ fingers and mouse

  at(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cellAt(p, snap = .62) {
    const g = this.board.grid(p.x, p.y), x = Math.round(g.x), y = Math.round(g.y);
    if (x < 0 || y < 0 || x >= this.level.width || y >= this.level.height || Math.hypot(g.x - x, g.y - y) > snap) return -1;
    return key(x, y);
  }
  nearestFree(p, reach = 1.4) {
    const g = this.board.grid(p.x, p.y); let best = -1, near = reach;
    for (const k of this.level.slots) { const d = Math.hypot(g.x - keyX(k), g.y - keyY(k)); if (d < near) { near = d; best = k; } }
    return best;
  }
  listen() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => this.down(e)); c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e)); c.addEventListener('pointercancel', e => this.up(e, true));
    c.addEventListener('contextmenu', e => { if (!this.level) return; const k = this.cellAt(this.at(e)); if (k >= 0 || this.pointer) e.preventDefault(); if (k >= 0) this.removeAt(k); });
    // A touch that starts on the board draws; anywhere else the page scrolls as usual.
    c.addEventListener('touchstart', e => { if (this.level && e.touches.length === 1 && this.grabs(this.cellAt(this.at(e.touches[0])))) e.preventDefault(); }, { passive: false });
    c.addEventListener('keydown', e => this.press(e));
    c.addEventListener('blur', () => { this.cursor = this.board.highlight = -1; });
  }
  grabs(k) { return k >= 0 && !this.busy && !this.done && (this.simple ? this.session.isFree(k) : this.canStart(k)); }
  down(e) {
    if (!this.level || e.button > 0 || this.pointer) return;
    audio.wake(); this.touch();
    const p = this.at(e), k = this.cellAt(p);
    try { this.canvas.setPointerCapture(e.pointerId); } catch {}
    const q = this.pointer = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, k, mode: 'orbit', t: performance.now(), vx: 0, vy: 0, moved: false };
    if (this.grabs(k)) {
      q.mode = this.erasing ? 'erase' : this.simple ? 'tap' : 'draw';
      if (q.mode === 'draw') { q.path = [k]; if (this.session.placed.has(k)) q.hold = setTimeout(() => this.lift(q), 380); }
      if (q.mode === 'erase') this.removeAt(k);
    } else if (this.busy && !this.done) q.mode = 'none';
  }
  lift(q) {
    if (this.pointer !== q || q.moved || q.mode !== 'draw') return;
    q.mode = 'carry'; q.mask = this.session.placed.get(q.k); q.over = q.k; this.board.ghost = { k: q.k, ports: q.mask }; this.board.stroke = null; play('select'); BUZZ(14); this.say('Drop it on another socket. Off the board returns it to the tray.');
  }
  move(e) {
    const p = this.at(e), q = this.pointer;
    if (!q) { if (e.pointerType === 'mouse' && this.level) this.hover(p); return; }
    if (q.id !== e.pointerId) return;
    const dx = p.x - q.x, dy = p.y - q.y, now = performance.now(), ms = Math.max(1, now - q.t);
    q.x = p.x; q.y = p.y; q.t = now;
    if (Math.hypot(p.x - q.x0, p.y - q.y0) > 7) q.moved = true;
    const b = this.board;
    if (q.mode === 'orbit') {
      if (!q.moved) return;
      b.dragging = true; b.yaw.x += dx * .3; b.pitch.x = clamp(b.pitch.x + dy * .12, 22, 74); q.vx = lerp(q.vx, dx * .3 / ms * 1000, .4); q.vy = lerp(q.vy, dy * .12 / ms * 1000, .4); b.yaw.v = q.vx;
    } else if (q.mode === 'draw') {
      const k = this.cellAt(p, .58);
      if (k >= 0 && k !== q.path[q.path.length - 1]) { clearTimeout(q.hold); this.extend(q.path, k); }
      b.stroke = q.path.length > 1 ? q.path : null;
    } else if (q.mode === 'erase') { const k = this.cellAt(p); if (k >= 0) this.removeAt(k); }
    else if (q.mode === 'carry') { const k = this.cellAt(p, .8); q.over = k >= 0 && this.level.slots.has(k) ? k : -1; b.ghost = q.over >= 0 ? { k: q.over, ports: q.mask } : null; }
  }
  up(e, cancelled = false) {
    const q = this.pointer, b = this.board;
    if (!q || q.id !== e.pointerId) return;
    this.pointer = null; clearTimeout(q.hold); b.stroke = null; b.ghost = null;
    if (q.mode === 'orbit') {
      if (!q.moved) { if (!cancelled) this.hook('miss', q.k); return; }
      b.dragging = false; b.smoothing = .5; b.damping = 1; b.yaw.v = clamp(q.vx, -420, 420);
      b.target = { ...b.target, yaw: b.yaw.x + clamp(q.vx, -420, 420) * .3, pitch: clamp(b.pitch.x + clamp(q.vy, -120, 120) * .2, 22, 74) }; this.orbitUntil = performance.now() + 2200;
      const turn = Math.round((b.yaw.x - b.rest.yaw) / 360) * 360; if (turn) { b.yaw.x -= turn; b.target.yaw -= turn; }
      return;
    }
    if (cancelled || this.busy) return;
    if (q.mode === 'tap') { if (this.session.isFree(q.k)) this.tapCell(q.k); }
    else if (q.mode === 'draw') { if (q.path.length > 1) this.commit(q.path); else if (!q.moved || this.cellAt({ x: q.x, y: q.y }) === q.k) this.tapCell(q.k); }
    else if (q.mode === 'carry') {
      if (q.over < 0) this.removeAt(q.k);
      else if (q.over !== q.k) this.change(new Map([[q.k, this.session.placed.get(q.over) || 0], [q.over, q.mask]]), { said: 'Moved.' });
    }
  }
  hover(p) {
    const k = this.cellAt(p), grab = this.grabs(k);
    this.canvas.style.cursor = grab ? this.erasing ? 'not-allowed' : 'pointer' : 'grab';
    this.board.highlight = grab && this.level.slots.has(k) ? k : -1;
  }
  leave() { if (!this.pointer) this.board.highlight = -1; }
  press(e) {
    if (!this.level || this.busy) return;
    const step = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], slots = [...this.level.slots];
    if (step) {
      e.preventDefault();
      if (this.cursor < 0) this.cursor = slots.find(k => !this.session.placed.has(k)) ?? slots[0];
      else {
        const x = keyX(this.cursor), y = keyY(this.cursor); let best = -1, near = 99;
        for (const k of slots) { const dx = keyX(k) - x, dy = keyY(k) - y, along = dx * step[0] + dy * step[1], across = Math.abs(dx * step[1]) + Math.abs(dy * step[0]); if (along > 0 && along + across * 2 < near) { near = along + across * 2; best = k; } }
        if (best >= 0) this.cursor = best;
      }
      this.board.highlight = this.cursor; this.touch(); this.hook('cursor', keyX(this.cursor), this.level.height - 1 - keyY(this.cursor), this.session.placed.has(this.cursor));
    } else if ((e.key === 'Enter' || e.key === ' ') && this.cursor >= 0) { e.preventDefault(); audio.wake(); this.tapCell(this.cursor); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && this.cursor >= 0) { e.preventDefault(); this.removeAt(this.cursor); }
  }
  /** A tray piece dragged over the board: returns the socket it would land in. */
  dragOver(kind, clientX, clientY) {
    const p = this.at({ clientX, clientY }), k = this.nearestFree(p);
    this.board.ghost = k >= 0 ? { k, ports: portsOf(kind, this.session.bestRotation(k, kind)) } : null; this.touched = performance.now();
    return k;
  }
  drop(kind, clientX, clientY) { const k = this.dragOver(kind, clientX, clientY); this.board.ghost = null; if (k >= 0) this.change(new Map([[k, portsOf(kind, this.session.bestRotation(k, kind))]])); return k >= 0; }

  // ------------------------------------------------------------------ hint

  /** Lights the next wire of the answer. */
  hint() {
    if (this.busy || this.done) return;
    const s = this.session, wrong = [...s.placed].find(([k, mask]) => this.level.answer.get(k) !== mask), next = [...this.level.answer].filter(([k]) => !s.placed.has(k));
    this.hints++; play('star', { volume: .5 });
    if (wrong) { const right = this.level.answer.get(wrong[0]); this.board.hint = { k: wrong[0], ports: right || wrong[1], start: this.board.now }; this.say(right ? 'This wire is turned the wrong way.' : 'This wire is in the way. Lift it off.', 'hint'); if (!right) this.board.hint = null, this.board.highlight = wrong[0]; }
    else if (next.length) {
      // Prefer the socket where a wire already waits.
      next.sort((a, b) => DIRS.filter(d => b[1] & d && this.waiting(b[0], d)).length - DIRS.filter(d => a[1] & d && this.waiting(a[0], d)).length);
      this.board.hint = { k: next[0][0], ports: next[0][1], start: this.board.now }; this.say('Put a wire where the light falls.', 'hint');
    } else this.say('Everything is in place. Press Test.', 'ready');
    this.touched = performance.now();
  }
  /** The first-time gesture: a bead of light running from a terminal along an open route. */
  showStroke(path) { if (!this.board.hint) this.board.hint = { path, start: this.board.now }; }

  // ------------------------------------------------------------------ TEST

  async test() {
    if (this.busy || !this.level) return;
    audio.wake();
    const run = ++this.run, b = this.board, L = this.level, live = () => run === this.run, { rows, result } = this.session.test();
    this.busy = true; this.tests++; this.armed = null; this.erasing = false; this.hook('change'); this.hook('busy', true); b.cancelWaits(); b.clearResult(); b.hint = null; b.highlight = -1; b.stroke = null; this.resting = null; this.orbitUntil = 0; b.dragging = false;
    const batteries = b.list.filter(c => c.kind === 'battery'), start = batteries[0], r = b.rest, big = Math.max(L.width, L.height), near = b.calm ? 1 : clamp(1.15 + big * .11, 1.45, 1.8) * (this.simple ? .92 : 1);
    const clock = { t: 0 }; let shown = rows ? rows[0].result : result;
    b.smoothing = .26; b.damping = .95; b.lensBlur = this.solid ? 9 : 0; play('zap', { volume: .7 }); this.say('Sending power…', 'run');
    b.charge(.5); for (const c of batteries) b.electricRing(c.x, c.y, .35);
    // The camera leaves with the current and rides its front.
    this.director = dt => {
      clock.t += dt; const front = this.front(), look = front || start, k = front ? .82 : .7;
      b.target = b.calm ? { ...r } : { yaw: r.yaw + 6 * Math.sin(clock.t * .9), pitch: r.pitch - 7, zoom: near, x: lerp(r.x, look.x, k), y: lerp(r.y, look.y, k) };
      if (b.result) audio.current(clamp((b.now - b.powerStart) / Math.max(.1, b.sweepTime), 0, 1));
    };
    await b.wait(.5); if (!live()) return;
    if (!rows) { b.show(result, { step: .13, cap: 2.4 }); await this.sweepOut(result, live); if (!live()) return; }
    else for (let i = 0; i < rows.length; i++) {
      const row = rows[i]; shown = row.result; this.hook('rows', L.rows, i); this.say((row.spec.train ? 'With a train: ' : 'Track clear: ') + 'sending power…', 'run');
      if (row.spec.train) { play('train', { volume: .7 }); play('bellring', { volume: .3 }); }
      b.show(row.result, { step: .09, cap: 1.5, row }); this.director = this.framing(1.12);
      await b.wait(Math.max(1.9, b.sweepTime + .5)); if (!live()) return;
      if (!row.result.solved) break;
      this.hook('rows', L.rows, i + 1);
    }
    audio.current(null);
    if (result.solved) await this.won(live); else await this.lost(shown, live);
  }
  front() {
    const b = this.board;
    if (!b.result) return null;
    let best = null; const t = b.now - b.powerStart;
    for (const c of b.list) if (c.d >= 0 && c.arrival <= t && (!best || c.d > best.d)) best = c;
    return best;
  }
  /** Frames the battery together with everything it drives. */
  framing(zoom = 1.25) {
    const b = this.board, L = this.level, r = b.rest, cells = b.list.filter(c => !['wire', 'bridge'].includes(c.kind)), x = cells.reduce((s, c) => s + c.x, 0) / cells.length, y = cells.reduce((s, c) => s + c.y, 0) / cells.length;
    let t = 0; void L;
    return dt => { t += dt; b.smoothing = .5; b.damping = 1; b.target = b.calm ? { ...r } : { yaw: r.yaw + 8 * Math.sin(t * .5), pitch: r.pitch - 3, zoom, x: lerp(r.x, x, .5), y: lerp(r.y, y, .5) }; };
  }
  async sweepOut(result, live) {
    const b = this.board, L = this.level;
    if (result.short) { await b.wait(.16); return; }
    await b.wait(b.sweepTime + .1); if (!live()) return;
    audio.current(null);
    const kinds = new Set(b.list.map(c => c.kind)), moving = [...result.lifts.values()].some(s => s === 'moving' || s === 'drift' || s === 'wrong') || [...result.motors.values()].some(s => s === 'open' || s === 'reverse');
    this.director = this.framing(this.simple ? 1.12 : 1.25);
    if (moving) {
      if (L.crane.size) { this.say('The crane gets to work…', 'run'); play('crane'); await b.wait(1.7); }
      else if (kinds.has('lift')) { this.say(result.lifts.size > 1 ? 'The lifts ride to their floors…' : 'The lift hums…', 'run'); play('lift'); await b.wait(1.5); }
      else { this.say('The motor hums and the door rolls up…', 'run'); play('door'); await b.wait(1.35); }
    } else await b.wait(.4);
  }

  async won(live) {
    const b = this.board, r = b.rest, first = this.tests === 1, perfect = first && !this.hints, small = this.simple;
    this.done = true; b.lensBlur = this.solid ? 2.5 : 0; b.warmTarget = 1; b.jolt(.07); b.sheenAt = b.now + .3; b.surgeStart = b.now; play('win'); BUZZ([20, 40, 60]);
    for (const c of b.litOrder) b.electricRing(c.x, c.y, .9); if (!b.litOrder.length) b.electricRing(r.x, r.y, 1);
    b.levitate(small ? 2.2 : 3.6); b.fireworks(small ? 4 : perfect ? 11 : 6, small ? .85 : 1, !small);
    let t = 0; this.director = dt => { t += dt; b.smoothing = small ? .95 : .5; b.damping = 1; b.target = { yaw: r.yaw + (b.calm ? 0 : small ? 22 * ease(Math.min(1, t / 2.6)) : 360 * ease(Math.min(1, t / 7.5))), pitch: r.pitch + (small ? 4 : 6), zoom: r.zoom * (small ? .96 : .92), x: r.x, y: r.y }; };
    const text = b.level.rows ? 'The crossing works!' : b.result.message;
    this.say(text, 'good'); this.hook('win', { perfect, first, moves: this.session.moves, tests: this.tests, text });
    await b.wait(.5); if (!live()) return; if (!small) b.throwConfetti();
    await b.wait(small ? 1.8 : b.calm ? 2 : 7.4); if (!live()) return;
    if (!small && !b.calm) { b.yaw.x -= 360; b.target.yaw -= 360; }
    this.busy = false; this.resting = { ...r, yaw: r.yaw + (b.calm || !small ? 0 : 22), pitch: r.pitch + 4, zoom: r.zoom * .97 }; this.director = null; this.touched = performance.now(); this.hook('busy', false); this.hook('settled');
  }
  async lost(result, live) {
    const b = this.board, r = b.rest, c = this.culprit(result);
    if (result.short) { b.shock(); b.hit(c.x, c.y, 1.6); b.jolt(.12); b.shake(10, .3); b.headShake(1); play('short'); play('thud', { volume: .9, rate: .7 }); BUZZ([60, 40, 30]); }
    this.director = () => { b.smoothing = .3; b.damping = .95; b.target = b.calm ? { ...r } : { yaw: r.yaw - 6, pitch: r.pitch + 4, zoom: result.short ? 1.1 : 1.45, x: lerp(r.x, c.x, .75), y: lerp(r.y, c.y, .75) }; };
    await b.wait(result.short ? .5 : .42); if (!live()) return;
    if (!result.short) { b.headShake(.35); play('fail'); BUZZ(30); }
    this.say(result.message, 'bad'); this.hook('fail', result.message);
    await b.wait(1.5); if (!live()) return;
    this.busy = false; this.director = null; b.lensBlur = 0; this.touched = performance.now(); this.hook('busy', false); this.hook('rows', this.level.rows, -1); this.hook('change');
  }
  /** The part to look at when a test fails. */
  culprit(result) {
    const b = this.board, good = { lifts: ['moving', 'still'], motors: ['open'], barriers: ['lowered', 'raised'] };
    if (result.short) return b.list.find(c => c.kind === 'battery');
    for (const c of b.list) if (c.kind === 'bulb' && b.row && b.row.bulbs && b.row.bulbs.has(c.k) && b.row.bulbs.get(c.k) !== result.lit.has(c.k)) return c;
    for (const name of Object.keys(AT)) for (const [k, state] of result[name] || []) if (!good[name].includes(state) || name === 'barriers' && b.row && b.row.barriers.get(k) !== (state === 'lowered')) return b.cells.get(k);
    return b.list.find(c => c.kind === 'bulb' && !result.lit.has(c.k)) || (b.openEnds[0] && b.openEnds[0].c) || b.list.find(c => c.kind === 'battery');
  }
}
void DX; void DY; void ALL;

// ------------------------------------------------------------------ little drawings for the tray

const THIN = { straight: 'M4 24H44', corner: 'M24 44V32Q24 24 32 24H44', tee: 'M4 24H44M24 24V44', bridge: 'M24 4V44M4 24H14M34 24H44' };
/** The gold wire on a tray tile, as in the game: body, highlight on top, shadow below. */
export function pieceIcon(kind) {
  const d = THIN[kind], hop = kind === 'bridge' ? '<path d="M14 24Q24 10 34 24" class="wire"/>' : '';
  return `<svg viewBox="0 0 48 48" aria-hidden="true" class="piece"><path d="${d}" class="under"/><path d="${d}" class="wire"/>${hop}<path d="${d}" class="shine"/></svg>`;
}
export const KIND_NAMES = { straight: 'Straight', corner: 'Corner', tee: 'T-piece', bridge: 'Bridge' };
export { KINDS, key };
