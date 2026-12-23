// The rules of Circuits, the same ones the game uses: a battery has two terminals, every lamp and motor is a
// load, wires have almost no resistance, and the currents come from solving the whole board at once.

export const N = 1, E = 2, S = 4, W = 8, ALL = 15;
export const DIRS = [N, E, S, W];
export const DX = { 1: 0, 2: 1, 4: 0, 8: -1 }, DY = { 1: 1, 2: 0, 4: -1, 8: 0 };
export const opposite = port => (port === N ? S : port === S ? N : port === E ? W : E);
export const countPorts = p => (p & 1) + (p >> 1 & 1) + (p >> 2 & 1) + (p >> 3 & 1);
export const key = (x, y) => x + y * 64;
export const keyX = k => k & 63, keyY = k => k >> 6;
export const neighbour = (k, port) => k + DX[port] + DY[port] * 64;

/** Pieces: straight N|S, corner N|E, tee N|E|W, bridge all four; a rotation is a clockwise quarter turn. */
export const KINDS = ['straight', 'corner', 'tee', 'bridge'];
const BASE = { straight: N | S, corner: N | E, tee: N | E | W, bridge: ALL };
export function portsOf(kind, rotation) {
  let bits = BASE[kind];
  for (let i = 0; i < (rotation & 3); i++) bits = (bits << 1 & 15) | (bits >> 3 & 1);
  return bits;
}
export function pieceFromMask(mask) {
  for (const kind of KINDS)
    for (let r = 0; r < 4; r++) if (portsOf(kind, r) === mask) return { kind, rotation: r };
  return null;
}

const LIGHT = '─│┌┐└┘├┤┬┴┼', HEAVY = '━┃┏┓┗┛┣┫┳┻╋';
const MASKS = [E | W, N | S, E | S, W | S, N | E, N | W, N | S | E, N | S | W, E | W | S, E | W | N, ALL];
const wireMask = c => {
  let i = LIGHT.indexOf(c);
  if (i < 0) i = HEAVY.indexOf(c);
  return i < 0 ? 0 : MASKS[i];
};
const head = (set, c) => { const i = set.indexOf(c); return i < 0 ? 0 : DIRS[i]; };

/**
 * Reads a board from the game's own text format. Heavy lines are the answer: they become sockets, and their pieces
 * go into the tray. `options`: placed (answer cells already on the board), crane, rows, switches, theme, id, name.
 */
export function parseLevel(rows, options = {}) {
  const width = rows[0].length, height = rows.length;
  const level = {
    width, height, cells: new Map(), slots: new Set(), obstacles: new Set(), answer: new Map(),
    dark: new Set(), brightness: new Map(), arrows: new Map(), goals: new Map(), fuses: new Map(), diodes: new Map(),
    flipped: new Set(), crane: new Map(), rows: options.rows || null, switches: new Map(), ...options,
  };
  level.crane = new Map(Object.entries(options.crane || {}).map(([k, part]) => { const [x, y] = k.split(',').map(Number); return [key(x, y), part]; }));
  level.switches = new Map();
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? ' ' : rows[height - 1 - y][x]);
  for (let y = height - 1; y >= 0; y--)
    for (let x = 0; x < width; x++) {
      const c = at(x, y), k = key(x, y);
      if (c === ' ') continue;
      if (c === '.') { level.slots.add(k); continue; }
      if (c === '#') { level.obstacles.add(k); continue; }
      const wire = wireMask(c);
      if (wire) {
        if (HEAVY.includes(c)) { level.slots.add(k); level.answer.set(k, wire); }
        else level.cells.set(k, { kind: wire === ALL ? 'bridge' : 'wire', ports: wire });
        continue;
      }
      let kind = '';
      if (c === '@' || c === '%') { kind = 'battery'; if (c === '%') level.flipped.add(k); }
      else if ('O*ox'.includes(c)) {
        kind = 'bulb';
        if (c === '*') level.brightness.set(k, 'bright');
        if (c === 'o') level.brightness.set(k, 'dim');
        if (c === 'x') level.dark.add(k);
      } else if (c === '~') kind = 'resistor';
      else if (head('^>v<', c)) { kind = 'diode'; level.diodes.set(k, head('^>v<', c)); }
      else if (head('↑→↓←', c)) { kind = 'motor'; level.arrows.set(k, head('↑→↓←', c)); }
      else if (head('⇑⇒⇓⇐', c)) { kind = 'lift'; level.goals.set(k, 'up'); level.arrows.set(k, head('⇑⇒⇓⇐', c)); }
      else if (head('⇧⇨⇩⇦', c)) { kind = 'lift'; level.goals.set(k, 'down'); level.arrows.set(k, head('⇧⇨⇩⇦', c)); }
      else if (c === '=') { kind = 'lift'; level.goals.set(k, 'hold'); }
      else if (head('⬆➡⬇⬅', c)) { kind = 'barrier'; level.arrows.set(k, head('⬆➡⬇⬅', c)); }
      else if (c >= 'a' && c <= 'f') { kind = 'fuse'; level.fuses.set(k, c.charCodeAt(0) - 96); }
      else if (c >= 'A' && c <= 'Z') { kind = 'switch'; level.switches.set(k, { label: c, ...(options.switchSpecs || {})[c] }); }
      else throw new Error('Unknown symbol ' + c);
      let ports = 0;
      for (const d of DIRS) if (wireMask(at(x + DX[d], y + DY[d])) & opposite(d)) ports |= d;
      level.cells.set(k, { kind, ports });
    }
  // What the player starts with: the answer pieces that are not already on the board.
  level.start = new Map();
  for (const text of options.placed || []) {
    const [x, y] = text.split(',').map(Number), k = key(x, y);
    level.start.set(k, level.answer.get(k));
  }
  level.inventory = { straight: 0, corner: 0, tee: 0, bridge: 0 };
  for (const mask of level.answer.values()) level.inventory[pieceFromMask(mask).kind]++;
  return level;
}

// ------------------------------------------------------------------ the evaluator

const WIRE = 100000, CURRENT = .005, GLOW = .02, FULL = .75, BURN = 1.45, FUSE_MARGIN = .05;

/** `placements`: Map(cell key → ports). `states`: Map(switch key → closed). `row`: { bulbs, barriers } wanted states. */
export function evaluate(level, placements, states = null, row = null) {
  const cells = new Map(level.cells);
  for (const [k, ports] of placements) cells.set(k, { kind: ports === ALL ? 'bridge' : 'wire', ports, placed: true });

  const owners = [], edges = [], nodes = new Map();
  const node = owner => owners.push(owner) - 1;
  const edge = (a, b, g, load = false) => { const e = { a, b, g, load, on: true }; edges.push(e); return e; };
  const bulbs = new Map(), arrowed = new Map(), fuses = [], diodes = [], batteries = [];
  let totalBulbs = 0;

  for (const [k, cell] of cells) {
    const ports = {};
    for (const d of DIRS) if (cell.ports & d) ports[d] = node(k);
    nodes.set(k, ports);
    const ends = DIRS.filter(d => ports[d] !== undefined).map(d => ports[d]);
    if (cell.kind === 'battery') batteries.push(k);
    else if (cell.kind === 'bulb') { totalBulbs++; if (ends.length === 2) bulbs.set(k, edge(ends[0], ends[1], 1, true)); }
    else if (cell.kind === 'bridge') {
      for (const [p, q] of [[N, S], [E, W]]) {
        if (ports[p] === undefined || ports[q] === undefined) continue;
        const centre = node(k); edge(centre, ports[p], WIRE); edge(centre, ports[q], WIRE);
      }
    } else if (cell.kind === 'diode') {
      const h = level.diodes.get(k), t = opposite(h);
      if (ports[h] !== undefined && ports[t] !== undefined) { const e = edge(ports[t], ports[h], WIRE); e.diode = true; diodes.push(e); }
    } else if (cell.kind === 'fuse') {
      if (ends.length === 2) { const e = edge(ends[0], ends[1], WIRE); e.fuse = true; e.rating = level.fuses.get(k); e.cell = k; fuses.push(e); }
    } else if (cell.kind === 'motor' || cell.kind === 'lift' || cell.kind === 'barrier') {
      const h = level.arrows.get(k);
      if (ends.length === 2) {
        const tail = h && ports[opposite(h)] !== undefined ? ports[opposite(h)] : ends[0];
        const tip = h && ports[h] !== undefined ? ports[h] : ends[1];
        arrowed.set(k, edge(tail, tip, 1, true));
      }
    } else if (cell.kind === 'resistor') { if (ends.length === 2) edge(ends[0], ends[1], 1, true); }
    else if (cell.kind !== 'switch' || switchClosed(level, k, states)) {
      const centre = node(k);
      for (const end of ends) edge(centre, end, WIRE);
    }
  }
  for (const [k, ports] of nodes)
    for (const d of [N, E]) {
      if (ports[d] === undefined) continue;
      const other = nodes.get(neighbour(k, d));
      if (other && other[opposite(d)] !== undefined) edge(ports[d], other[opposite(d)], WIRE);
    }

  const blank = { solved: false, short: false, lit: new Set(), powered: new Set(), burnt: new Set(), blown: new Set(), blocked: new Set(), currents: new Map(), motors: new Map(), lifts: new Map(), flows: new Map(), barriers: new Map(), message: '', totalBulbs };
  const sources = batteries.map(k => {
    const p = nodes.get(k), ends = DIRS.filter(d => p[d] !== undefined).map(d => p[d]);
    return level.flipped.has(k) ? [ends[1], ends[0]] : ends;
  });
  let links = adjacency(owners.length, edges);
  for (const [plus, minus] of sources) {
    const path = wireShort(owners, links, plus, minus);
    if (path) return { ...blank, short: true, powered: path, message: 'Short circuit! Keep the battery terminals apart.' };
  }

  let reach, volts;
  for (let round = 0; round < 48; round++) {
    links = adjacency(owners.length, edges);
    reach = reachable(links, sources);
    volts = voltages(owners.length, links, reach, sources);
    if (!volts) return { ...blank, short: sources.length > 1, message: sources.length > 1 ? 'Short circuit! Two batteries push against each other.' : 'Check the connections and try again.' };
    let changed = false;
    for (const d of diodes) {
      if (!reach[d.a] || !reach[d.b]) continue;
      const forward = volts[d.a] - volts[d.b];
      if (d.on && forward < -1e-9) { d.on = false; changed = true; } else if (!d.on && forward > 1e-9) { d.on = true; changed = true; }
    }
    let worst = null, load = 0;
    for (const f of fuses) {
      if (!f.on || !reach[f.a] || !reach[f.b]) continue;
      const over = Math.abs(volts[f.a] - volts[f.b]) * f.g - f.rating;
      if (over > FUSE_MARGIN && over > load) { worst = f; load = over; }
    }
    if (worst) { worst.on = false; changed = true; }
    if (!changed) break;
  }
  const flowOf = e => (e && reach[e.a] && reach[e.b] ? volts[e.a] - volts[e.b] : 0);

  const lit = new Set(), powered = new Set(), burnt = new Set(), currents = new Map(), blown = new Set(), blocked = new Set();
  for (const [k, e] of bulbs) {
    const push = Math.abs(flowOf(e)); currents.set(k, push);
    if (push > BURN) burnt.add(k); else if (push > GLOW) lit.add(k);
  }
  for (const e of edges) {
    if (!e.on || Math.abs(flowOf(e)) * e.g <= CURRENT) continue;
    powered.add(owners[e.a]); powered.add(owners[e.b]);
  }
  for (const k of bulbs.keys()) if (!lit.has(k)) powered.delete(k);
  for (const d of diodes) if (!d.on && reach[d.a] && reach[d.b] && volts[d.b] - volts[d.a] > .01) blocked.add(owners[d.a]);
  for (const f of fuses) if (!f.on) blown.add(f.cell);

  let missed = burnt.size + blown.size, wantedOn = 0, unwanted = false, tooBright = false, tooDim = false;
  for (const [k, cell] of cells) {
    if (cell.kind !== 'bulb') continue;
    const want = row && row.bulbs.has(k) ? row.bulbs.get(k) : !level.dark.has(k), on = lit.has(k);
    if (want) wantedOn++;
    if (want !== on) { missed++; if (on) unwanted = true; }
    else if (on && level.brightness.has(k)) {
      const bright = currents.get(k) >= FULL;
      if (bright !== (level.brightness.get(k) === 'bright')) { missed++; if (bright) tooBright = true; else tooDim = true; }
    }
  }
  const motors = new Map(), lifts = new Map(), flows = new Map(), barriers = new Map();
  const seen = { reverse: false, weak: false, off: false, liftWrong: false, liftWeak: false, liftOff: false, liftDrift: false, liftLoose: false, up: false, down: false, gateWeak: false, jam: false };
  let who = null;
  for (const [k, cell] of cells) {
    const e = arrowed.get(k), flow = flowOf(e);
    if (cell.kind === 'motor') {
      const state = flow >= FULL ? 'open' : flow > GLOW ? 'weak' : flow < -GLOW ? 'reverse' : 'off';
      motors.set(k, state);
      if (state !== 'open') { missed++; seen[state] = true; }
    } else if (cell.kind === 'lift') {
      const goal = level.goals.get(k);
      let state;
      if (goal === 'hold') state = !e || !reach[e.a] || !reach[e.b] || !wiredBothSides(links, sources, e) ? 'unplugged' : Math.abs(flow) <= GLOW ? 'still' : 'drift';
      else state = flow >= FULL ? 'moving' : flow > GLOW ? 'weak' : flow < -GLOW ? 'wrong' : 'off';
      lifts.set(k, state); flows.set(k, flow);
      if (state === 'moving' || state === 'still') continue;
      missed++;
      if (!who) who = level.crane.has(k) ? (level.crane.get(k) === 'hoist' ? 'The hook' : 'The trolley') : 'A lift';
      seen[{ wrong: 'liftWrong', weak: 'liftWeak', drift: 'liftDrift', unplugged: 'liftLoose', off: 'liftOff' }[state]] = true;
    } else if (cell.kind === 'barrier') {
      const want = row && row.barriers.has(k) ? row.barriers.get(k) : true;
      const state = flow >= FULL ? 'lowered' : flow > GLOW ? 'weak' : flow < -GLOW ? 'jammed' : 'raised';
      barriers.set(k, state);
      if (state === (want ? 'lowered' : 'raised')) continue;
      missed++;
      seen[state === 'jammed' ? 'jam' : state === 'weak' ? 'gateWeak' : want ? 'up' : 'down'] = true;
    }
  }
  const loads = totalBulbs + motors.size + lifts.size + barriers.size;
  const solved = loads > 0 && missed === 0, allLit = lit.size === wantedOn;
  let message;
  if (blown.size) message = 'A fuse blew! Too much current. Put more bulbs in series.';
  else if (burnt.size) message = 'A bulb burned out! Add another load in its line.';
  else if (solved && level.crane.size) message = 'The crane did the job!';
  else if (solved && barriers.size) message = 'The crossing works!';
  else if (seen.jam) message = 'The barrier jams: current runs its motor backwards. Send it along the arrow.';
  else if (seen.up) message = 'The barrier stayed up! It needs a full push along its arrow to come down.';
  else if (seen.down) message = 'The barrier came down with no train coming. Keep its motor unpowered then.';
  else if (seen.gateWeak && !unwanted) message = 'The barrier is too weak to come down. Give its motor a full push.';
  else if (solved && lifts.size) message = lifts.size > 1 ? 'Every lift is where it should be!' : 'The lift is where it should be!';
  else if (solved) message = motors.size ? (motors.size > 1 ? 'Every garage door is open!' : 'The garage door is open!') : 'Every bulb is glowing!';
  else if (seen.reverse) message = 'The motor turns the wrong way, so the door stays shut. Send the current in through its other side.';
  else if (seen.weak && !unwanted) message = 'The motor is too weak to lift the door. Give it the battery’s full push.';
  else if (unwanted) message = 'A bulb that should stay dark is glowing.';
  else if (tooBright) message = 'A bulb is too bright. Make it share the battery with another load.';
  else if (tooDim) message = 'A bulb is too dim. Give it a path of its own.';
  else if (blocked.size && lit.size < wantedOn) message = 'A diode is blocking the current. It only passes along its arrow.';
  else if (seen.off && allLit) message = 'The garage door needs power. Close a loop through its motor.';
  else if (seen.liftWrong) message = who + ' went the wrong way. Send its current along its arrow.';
  else if (seen.liftDrift) message = who + ' should hold still, but current runs through it. Balance its two sides.';
  else if (seen.liftWeak && !unwanted) message = who + (who === 'A lift' ? ' is too weak to climb a floor.' : ' is too weak to move.') + ' Give it the battery’s full push.';
  else if (seen.liftLoose && allLit) message = who + ' must stay wired in while it holds. Balance it, don’t unplug it.';
  else if (seen.liftOff && allLit && (powered.size || !anyLoose(cells))) message = who + ' needs power. Close a loop through it.';
  else if (lit.size) message = lit.size + ' of ' + wantedOn + ' bulbs lit. Check the other branch.';
  else message = 'A connection is missing. Complete the loop.';
  return { solved, short: false, lit, powered, burnt, blown, blocked, currents, motors, lifts, flows, barriers, message, totalBulbs };
}

function anyLoose(cells) {
  for (const [k, cell] of cells)
    for (const d of DIRS) {
      if (!(cell.ports & d)) continue;
      const other = cells.get(neighbour(k, d));
      if (!other || !(other.ports & opposite(d))) return true;
    }
  return false;
}

export function switchClosed(level, k, states) {
  if (states && states.has(k)) return states.get(k);
  const spec = level.switches.get(k);
  return !!(spec && spec.closed);
}

function adjacency(count, edges) {
  const list = Array.from({ length: count }, () => []);
  for (const e of edges) if (e.on) { list[e.a].push(e); list[e.b].push(e); }
  return list;
}
const other = (e, n) => (e.a === n ? e.b : e.a);

function reachable(links, sources, except = null) {
  const seen = new Uint8Array(links.length), queue = [];
  for (const s of sources) for (const t of s) if (!seen[t]) { seen[t] = 1; queue.push(t); }
  for (let i = 0; i < queue.length; i++)
    for (const e of links[queue[i]]) { if (e === except) continue; const o = other(e, queue[i]); if (!seen[o]) { seen[o] = 1; queue.push(o); } }
  return seen;
}
function wiredBothSides(links, sources, load) { const seen = reachable(links, sources, load); return seen[load.a] && seen[load.b]; }

function wireShort(owners, links, plus, minus) {
  const parent = new Int32Array(links.length).fill(-1), queue = [plus];
  parent[plus] = plus;
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (at === minus) {
      const path = new Set([owners[plus]]);
      for (let c = minus; c !== plus; c = parent[c]) path.add(owners[c]);
      return path;
    }
    for (const e of links[at]) {
      const o = other(e, at);
      if (e.load || parent[o] >= 0 || (e.diode && at !== e.a)) continue;
      parent[o] = at; queue.push(o);
    }
  }
  return null;
}

/** Modified nodal analysis: every node's voltage plus one current per battery, solved with Gaussian elimination. */
function voltages(count, links, reach, sources) {
  const part = new Int32Array(count).fill(-1), grounds = new Set();
  let parts = 0;
  for (const s of sources) {
    if (part[s[0]] >= 0 || part[s[1]] >= 0) continue;
    grounds.add(s[1]); part[s[1]] = parts;
    const queue = [s[1]];
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i], next = links[at].map(e => other(e, at));
      for (const o of sources) { if (o[0] === at) next.push(o[1]); if (o[1] === at) next.push(o[0]); }
      for (const n of next) if (part[n] < 0) { part[n] = parts; queue.push(n); }
    }
    parts++;
  }
  const index = new Int32Array(count).fill(-1), unknown = [];
  for (let i = 0; i < count; i++) if (reach[i] && part[i] >= 0 && !grounds.has(i)) { index[i] = unknown.length; unknown.push(i); }
  const n = unknown.length, size = n + sources.length;
  const m = Array.from({ length: size }, () => new Float64Array(size + 1));
  for (const nodeAt of unknown) {
    const r = index[nodeAt];
    for (const e of links[nodeAt]) { const o = other(e, nodeAt); m[r][r] += e.g; if (index[o] >= 0) m[r][index[o]] -= e.g; }
  }
  sources.forEach(([p, q], i) => {
    const line = n + i;
    if (index[p] >= 0) { m[index[p]][line] -= 1; m[line][index[p]] += 1; }
    if (index[q] >= 0) { m[index[q]][line] += 1; m[line][index[q]] -= 1; }
    m[line][size] = 1;
  });
  for (let pivot = 0; pivot < size; pivot++) {
    let best = pivot;
    for (let r = pivot + 1; r < size; r++) if (Math.abs(m[r][pivot]) > Math.abs(m[best][pivot])) best = r;
    if (Math.abs(m[best][pivot]) < 1e-10) return null;
    if (best !== pivot) { const swap = m[pivot]; m[pivot] = m[best]; m[best] = swap; }
    const line = m[pivot], divisor = line[pivot];
    for (let c = pivot; c <= size; c++) line[c] /= divisor;
    for (let r = pivot + 1; r < size; r++) {
      const factor = m[r][pivot];
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = pivot; c <= size; c++) m[r][c] -= factor * line[c];
    }
  }
  for (let r = size - 1; r >= 0; r--) for (let c = r + 1; c < size; c++) m[r][size] -= m[r][c] * m[c][size];
  const volts = new Float64Array(count);
  unknown.forEach((nodeAt, i) => { volts[nodeAt] = m[i][size]; });
  return volts;
}

// ------------------------------------------------------------------ one player's board

export class Session {
  constructor(level) { this.level = level; this.reset(); }

  reset() {
    this.placed = new Map(this.level.start);
    this.states = new Map();
    for (const [k, spec] of this.level.switches) if (!spec.controlled) this.states.set(k, !!spec.closed);
    this.history = []; this.moves = 0;
  }
  remember() { this.history.push({ placed: new Map(this.placed), states: new Map(this.states), moves: this.moves }); }
  get canUndo() { return this.history.length > 0; }
  undo() {
    const last = this.history.pop();
    if (!last) return false;
    this.placed = last.placed; this.states = last.states; this.moves = last.moves;
    return true;
  }
  remaining(kind) {
    let left = this.level.inventory[kind];
    for (const mask of this.placed.values()) if (pieceFromMask(mask).kind === kind) left--;
    return left;
  }
  get left() { return KINDS.reduce((sum, kind) => sum + this.remaining(kind), 0); }
  isFree(k) { return this.level.slots.has(k) && !this.placed.has(k); }

  /** Applies several cells in one undo step. `masks`: Map(cell → ports, 0 clears it). Returns '' or the reason it cannot. */
  apply(masks) {
    const next = new Map(this.placed);
    for (const [k, mask] of masks) {
      if (!this.level.slots.has(k)) return 'That cell is not free.';
      if (!mask) { next.delete(k); continue; }
      if (!pieceFromMask(mask)) return 'A wire needs two ends.';
      next.set(k, mask);
    }
    const used = { straight: 0, corner: 0, tee: 0, bridge: 0 };
    for (const mask of next.values()) used[pieceFromMask(mask).kind]++;
    for (const kind of KINDS)
      if (used[kind] > this.level.inventory[kind])
        return 'Not enough ' + { straight: 'straights', corner: 'corners', tee: 'T-pieces', bridge: 'bridges' }[kind] + ' in the tray.';
    let same = next.size === this.placed.size;
    if (same) for (const [k, mask] of next) if (this.placed.get(k) !== mask) { same = false; break; }
    if (same) return 'Nothing changed.';
    this.remember(); this.placed = next; this.moves++;
    return '';
  }
  place(k, kind, rotation) {
    if (!this.level.slots.has(k)) return false;
    return this.apply(new Map([[k, portsOf(kind, rotation)]])) === '';
  }
  rotate(k) {
    const mask = this.placed.get(k);
    if (!mask) return false;
    const piece = pieceFromMask(mask);
    let turn = 1, next = portsOf(piece.kind, piece.rotation + 1);
    while (next === mask && turn < 4) next = portsOf(piece.kind, piece.rotation + ++turn);
    return next !== mask && this.apply(new Map([[k, next]])) === '';
  }
  remove(k) { return this.placed.has(k) && this.apply(new Map([[k, 0]])) === ''; }
  toggle(k) {
    if (!this.states.has(k)) return false;
    this.remember(); this.states.set(k, !this.states.get(k)); this.moves++;
    return true;
  }

  /** The rotation of a tray piece that meets the most waiting wire ends around a socket. */
  bestRotation(k, kind) {
    let best = 0, score = -1;
    for (let r = 0; r < 4; r++) {
      const ports = portsOf(kind, r);
      let s = 0;
      for (const d of DIRS) {
        const nk = neighbour(k, d), cell = this.level.cells.get(nk), mask = cell ? cell.ports : this.placed.get(nk) || 0;
        const meets = (mask & opposite(d)) !== 0;
        if (ports & d) s += meets ? 2 : this.level.slots.has(nk) && !this.placed.has(nk) ? .5 : -1;
        else if (meets) s -= 1;
      }
      if (s > score + 1e-6) { score = s; best = r; }
    }
    return best;
  }

  /** One result, or one per train row of a level crossing (the first that fails explains itself). */
  test() {
    if (!this.level.rows) return { rows: null, result: evaluate(this.level, this.placed, this.states) };
    const rows = this.level.rows.map(spec => {
      const states = new Map(this.states), bulbs = new Map(), barriers = new Map();
      for (const [k, sw] of this.level.switches) if (spec.closed && sw.label in spec.closed) states.set(k, spec.closed[sw.label]);
      for (const [cell, on] of Object.entries(spec.bulbs || {})) { const [x, y] = cell.split(',').map(Number); bulbs.set(key(x, y), on); }
      for (const [cell, on] of Object.entries(spec.barriers || {})) { const [x, y] = cell.split(',').map(Number); barriers.set(key(x, y), on); }
      return { spec, states, bulbs, barriers, result: evaluate(this.level, this.placed, states, { bulbs, barriers }) };
    });
    return { rows, result: rows.find(r => !r.result.solved)?.result || rows[rows.length - 1].result };
  }
}
