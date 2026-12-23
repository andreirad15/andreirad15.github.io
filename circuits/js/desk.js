// The desk the board lies on: a pool of lamp light, printed traces with pulses running out along them, a few props per
// chapter that each have a small habit, dust in the air and fireflies that gather round lit bulbs.
import { mix, fade, shade, alphaOf, WHITE, BLACK } from './gfx.js';
import { V, P, FA, MAT, SLAB, PAD, foot, flat, prism, cylinder, disc, pool, strip, stripFade, softStrip, ring3, quad3, tri3, wire3, lamp3, softEllipse, depth, shadowX, shadowY, clamp01, clamp, lerp, smooth, repeat, noise, random } from './iso.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI, rad = PI / 180, MARGIN = 3.4;
const KITS = {
  bench: [0, 1, 2, 3, 4, 5, 6, 0, 3], road: [32, 33, 34, 35, 33, 32, 34, 35, 33], lobby: [48, 49, 50, 51, 48, 49, 50, 51, 13],
  site: [56, 57, 58, 59, 32, 56, 57, 58, 32], rail: [44, 45, 46, 47, 45, 44, 46, 47, 45],
};
const TALL = new Set([13, 32, 34, 35, 44, 46, 47, 50, 56, 59]);

/** Lays out props, traces and fireflies once per level. */
export function layoutDesk(b) {
  const L = b.level, w = L.width, h = L.height, rng = random((L.seed || L.id || 1) * 7919 + 17), kinds = [...(KITS[L.kit] || KITS.bench)];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const x0 = -.5 - PAD, x1 = w - .5 + PAD, y0 = -.5 - PAD, y1 = h - .5 + PAD, props = [], fixed = L.rows ? 1 : 0;
  for (let tries = 0; props.length < 7 && tries < 300; tries++) {
    const side = Math.floor(rng() * 4), kind = kinds[props.length % kinds.length], along = rng(), dist = 1.05 + rng() * (MARGIN - 1.75) + (TALL.has(kind) ? .8 : 0);
    const angle = rng() * 360, size = .85 + rng() * .3;
    if (side === 0 && fixed) continue;             // the railway runs there
    if (L.crane.size && side === 1) continue;      // the crane stands there
    const x = side === 0 || side === 2 ? lerp(x0 - 1, x1 + 1, along) : side === 1 ? x1 + dist : x0 - dist, y = side === 1 || side === 3 ? lerp(y0 - 1, y1 + 1, along) : side === 0 ? y0 - dist : y1 + dist;
    if (props.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < 3.24)) continue;
    props.push({ kind, x, y, angle, size, phase: angle * .0174 + x * .37 });
  }
  const flies = [], traces = [], ambient = random((L.seed || L.id || 1) * 131 + 7);
  for (let i = 0; i < 14; i++) { const x = lerp(-2.5, w + 1.5, ambient()), y = lerp(-2.5, h + 1.5, ambient()), z = .5 + 1.6 * ambient(); flies.push({ x, y, z, hx: x, hy: y, hz: z, phase: ambient() * 6.28 }); }
  for (let i = 0; i < 12; i++) {
    const side = i % 4, along = .1 + .8 * ambient(), a0 = x0 - .35, a1 = x1 + .35, b0 = y0 - .35, b1 = y1 + .35;
    let x = side === 0 || side === 2 ? lerp(a0, a1, along) : side === 1 ? a1 : a0, y = side === 1 || side === 3 ? lerp(b0, b1, along) : side === 0 ? b0 : b1;
    let dx = [0, 1, 0, -1][side], dy = [-1, 0, 1, 0][side];
    const points = [[x, y]], n = 2 + Math.floor(ambient() * 3);
    for (let s = 0; s < n; s++) {
      const step = .5 + ambient() * 1.1, turn = (ambient() < .5 ? 45 : -45) * rad;
      x += dx * step; y += dy * step; points.push([x, y]);
      [dx, dy] = [dx * cos(turn) - dy * sin(turn), dx * sin(turn) + dy * cos(turn)];
    }
    let total = 0;
    const lengths = points.map((p, j) => { const l = j ? Math.hypot(p[0] - points[j - 1][0], p[1] - points[j - 1][1]) : 0; total += l; return l; });
    traces.push({ points, lengths, total, period: 3 + 3 * ambient(), phase: ambient() * 6 });
  }
  b.desk = { props, flies, traces };
}

export function updateDesk(b, t, dt) {
  const lit = b.list.filter(c => c.lit && c.live > 0);
  for (const f of b.desk.flies) {
    let x = f.hx + (noise(t * .09, f.phase) - .5) * 2.4, y = f.hy + (noise(f.phase, t * .08) - .5) * 2.4, z = f.hz + sin(t * .5 + f.phase) * .35;
    if (lit.length) {
      let best = lit[0], d = 1e9;
      for (const c of lit) { const q = (c.x - f.hx) ** 2 + (c.y - f.hy) ** 2; if (q < d) { d = q; best = c; } }
      const a = t * .7 + f.phase, r = .6 + .3 * sin(f.phase * 3);
      x = best.x + cos(a) * r; y = best.y + sin(a) * r; z = .75 + .3 * sin(t * 1.3 + f.phase);
    }
    const q = 1 - Math.exp(-dt * (lit.length ? 1.1 : .5));
    f.x += (x - f.x) * q; f.y += (y - f.y) * q; f.z += (z - f.z) * q;
  }
}

export function drawDesk(b) {
  const T = b.T, L = b.level, w = L.width, h = L.height, now = b.now, cx = V.cx, cy = V.cy, hx = cx + .5 + PAD + MARGIN, hy = cy + .5 + PAD + MARGIN;
  softEllipse(cx, cy, hx * 1.15, hy * 1.15, MAT, T.mat);
  // A grid printed on the mat, fading away from the board.
  const line = fade(mix(T.muted, T.text, .25), .13), rx = cx + .5 + PAD, ry = cy + .5 + PAD;
  for (let x = Math.ceil(-hx + cx) - .5; x <= cx + hx; x += 1) {
    const a = 1 - clamp01((Math.abs(x - cx) - rx) / MARGIN);
    if (a <= .02) continue;
    const c = fade(line, .13 * a), e = fade(line, 0);
    stripFade(x, cy, x, cy - hy + .3, MAT + .001, .012, c, e); stripFade(x, cy, x, cy + hy - .3, MAT + .001, .012, c, e);
  }
  for (let y = Math.ceil(-hy + cy) - .5; y <= cy + hy; y += 1) {
    const a = 1 - clamp01((Math.abs(y - cy) - ry) / MARGIN);
    if (a <= .02) continue;
    const c = fade(line, .13 * a), e = fade(line, 0);
    stripFade(cx, y, cx - hx + .3, y, MAT + .001, .012, c, e); stripFade(cx, y, cx + hx - .3, y, MAT + .001, .012, c, e);
  }
  const lamp = mix(mix(T.glass, T.gold, .3), T.gold, b.warm), flicker = 1 - .07 * clamp01((noise(now * 5, 3.3) - .72) * 6);
  pool(cx, cy, MAT + .002, Math.max(w, h) * .9 + 2.2, fade(lamp, (.1 + .22 * b.warm) * flicker), 48);
  drawTraces(b);
  const since = now - b.surgeStart;
  if (since < 2.4) for (let j = 0; j < 2; j++) { const u = clamp01((since - j * .35) / 1.6); if (u > 0 && u < 1) ring3(cx, cy, MAT + .004, lerp(2, 14, 1 - (1 - u) * (1 - u)), .45, fade(T.gold, .45 * (1 - u)), 64); }
  for (const p of b.desk.props) if (!inFront(b, p)) drawProp(b, p);
}
export function drawPropsFront(b) { for (const p of b.desk.props) if (inFront(b, p)) drawProp(b, p); }
function inFront(b, p) {
  const L = b.level;
  return depth(p.x, p.y) < depth(clamp(p.x, -.5 - PAD, L.width - .5 + PAD), clamp(p.y, -.5 - PAD, L.height - .5 + PAD));
}

function drawTraces(b) {
  const T = b.T, now = b.now, L = b.level, surging = now - b.surgeStart < 2.4, live = b.flowing || surging, reach = Math.max(L.width, L.height) * .5;
  for (const t of b.desk.traces) {
    const f = 1 - clamp01((Math.hypot(t.points[0][0] - V.cx, t.points[0][1] - V.cy) - reach) / 6) * .7, line = fade(mix(T.muted, T.live, .25), .12 * f), last = t.points[t.points.length - 1];
    for (let i = 1; i < t.points.length; i++) strip(t.points[i - 1][0], t.points[i - 1][1], MAT + .002, t.points[i][0], t.points[i][1], MAT + .002, .016, line);
    disc(last[0], last[1], MAT + .003, .055, fade(T.gold, .22 * f)); disc(t.points[0][0], t.points[0][1], MAT + .003, .035, fade(T.gold, .18 * f));
    const u = repeat((now + t.phase) / (surging ? t.period * .22 : live ? t.period * .45 : t.period), 1);
    if (u > .6) continue;
    let travel = u / .6 * t.total;
    for (let i = 1; i < t.points.length; i++) {
      if (travel > t.lengths[i]) { travel -= t.lengths[i]; continue; }
      const q = travel / Math.max(.001, t.lengths[i]), x = lerp(t.points[i - 1][0], t.points[i][0], q), y = lerp(t.points[i - 1][1], t.points[i][1], q), s = (live ? .9 : .45) * f * sin(u / .6 * PI);
      pool(x, y, MAT + .004, .3, fade(T.live, .35 * s), 14); disc(x, y, MAT + .005, .028, fade(mix(T.live, WHITE, .6), .9 * s));
      break;
    }
  }
}

/** Dust and fireflies, in front of everything on the board. */
export function drawAir(b) {
  const T = b.T, now = b.now, m = V.m, k = V.k, L = b.level, lit = b.list.filter(c => c.lit && c.live > 0), rng = random(4321);
  for (let i = 0; i < 34; i++) {
    const bx = rng(), by = rng(), cycle = repeat(rng() + now * .014, 1), phase = rng() * 6.28, z = cycle * 3;
    const x = lerp(-2.6, L.width + 1.6, bx) + sin(now * .2 + phase) * .45, y = lerp(-2.6, L.height + 1.6, by) + cos(now * .17 + phase * 1.3) * .45, f = sin(cycle * PI);
    let warm = 0;
    for (const c of lit) warm = Math.max(warm, b.bulbGlow(c) * clamp01(1 - (Math.hypot(c.x - x, c.y - y) + Math.abs(z - .66) * .6) / 2.4));
    P(x, y, z);
    m.circle(V.x, V.y, k * (.016 + .02 * warm), fade(mix(T.cream, T.gold, warm), lerp(.16, .75, warm) * f), 8);
    if (warm > .05) m.glow(V.x, V.y, k * (.064 + .08 * warm), fade(T.gold, .16 * warm * f), 12);
  }
  for (const f of b.desk.flies) {
    const blink = .55 + .45 * sin(now * 2.1 + f.phase * 3);
    P(f.x, f.y, f.z);
    m.glow(V.x, V.y, k * .16, fade(T.live, .3 * blink), 12); m.circle(V.x, V.y, k * .02, fade(mix(T.live, WHITE, .5), .85 * blink), 8);
  }
}

function hexNut(b, x, y, r, degrees, z0, z1, col) {
  for (let i = 0; i < 6; i++) { const a = (degrees + i * 60) * rad; FA.a[i * 2] = x + cos(a) * r; FA.a[i * 2 + 1] = y + sin(a) * r; }
  FA.n = 6; prism(FA, z0, z1, col, col);
}

function drawProp(b, p) {
  const T = b.T, L = b.level, now = b.now, fog = clamp01((Math.hypot(p.x - V.cx, p.y - V.cy) - Math.max(L.width, L.height) * .5) / 7) * .55, clear = 1 - fog;
  const F = c => { const f = mix(mix(c, T.gold, .18 * b.warm), T.bg, fog); return f & 0xffffff | c & 0xff000000; };
  const phase = p.phase, z = MAT + b.ripple(p.x, p.y) * 1.4, s = p.size, spin = p.kind === 1 ? sin(now * .7 + phase) * 4 : p.kind === 2 ? sin(now * .35 + phase) * 9 : 0;
  const x = p.x, y = p.y, a = (p.angle + spin) * rad, ax = cos(a), ay = sin(a), nx = -ay, ny = ax, m = V.m, k = V.k, metal = F(mix(T.muted, WHITE, .4)), dark = F(shade(T.panel, .55)), gold = F(T.gold), coral = F(T.coral), cream = F(T.cream);
  // (u along, v across) in the prop's own directions
  const X = (u, v) => x + (ax * u + nx * v) * s, Y = (u, v) => y + (ay * u + ny * v) * s;
  const bar = (u0, v0, z0, u1, v1, z1, half, col) => strip(X(u0, v0), Y(u0, v0), z + z0 * s, X(u1, v1), Y(u1, v1), z + z1 * s, half * s, col);
  const block = (u, v, l, w, r, seg, z0, z1, top, side) => { foot(FA, X(u, v), Y(u, v), ax, ay, l * s, w * s, r * s, seg); prism(FA, z + z0 * s, z + z1 * s, top, side); };
  const post = (u, v, r, z0, z1, top, side = top) => cylinder(X(u, v), Y(u, v), r * s, z + z0 * s, z + z1 * s, top, side);
  const light = (u, v, h, r, col, on) => lamp3(X(u, v), Y(u, v), z + h * s, r * s, F(col), on * clear);
  pool(x + shadowX(.15), y + shadowY(.15), z + .001, .62 * s, fade(BLACK, .32 * clear), 20);
  switch (p.kind) {
    case 0: { // a spare bulb that glows in sympathy
      post(0, 0, .17, 0, .14, F(T.goldDark)); post(0, 0, .14, .14, .25, gold);
      P(x, y, z + .46 * s);
      const r = .23 * s * k, gx = V.x, gy = V.y, glass = F(mix(T.cream, T.bg, .22));
      m.circle(gx, gy, r, shade(glass, .8), 24); m.circle(gx - .07 * r, gy + .07 * r, r * .88, glass, 24); m.circle(gx - .36 * r, gy + .38 * r, r * .18, fade(WHITE, .6 * clear), 10);
      const cycle = repeat(now * .13 + phase, 1), flick = cycle > .93 ? Math.abs(sin(now * 55)) * (1 - (cycle - .93) / .07) : 0, up = Math.max(flick, b.flowing ? .3 + .15 * sin(now * 3 + phase) : 0) * clear;
      if (up > .01) { m.glow(gx, gy, r * 2.6, fade(T.gold, .35 * up), 18); m.ring(gx, gy, r * .32, r * .1, fade(T.filament, up), 18); }
      break;
    }
    case 1: { // a battery cell lying down
      const far = depth(x + ax, y + ay) > depth(x, y), tip = () => block(.47, 0, .05, .1, .05, 2, .06, .24, metal, metal);
      if (far) tip();
      block(0, 0, .42, .17, .17, 4, 0, .3, coral, coral); block(-.2, 0, .06, .176, .06, 2, 0, .306, F(T.coralDark), F(T.coralDark));
      if (!far) tip();
      break;
    }
    case 2: { // a spool with a loose end
      const w = F(T.wire), flange = F(mix(T.panel, T.muted, .35)), q = sin(now * 1.3 + phase), r = sin(now * 1.05 + phase + 1);
      bar(.4, 0, .03, .85, .25 + .07 * q, .03, .035, w); bar(.85, .25 + .07 * q, .03, 1.15, -.05 + .16 * r, .03, .035, w);
      post(0, 0, .42, 0, .07, flange); for (let i = 0; i < 4; i++) post(0, 0, .33, .07 + i * .07, .14 + i * .07, i % 2 ? shade(w, .82) : w); post(0, 0, .42, .35, .42, flange);
      disc(x, y, z + .421 * s, .11 * s, F(shade(T.bg, .7)));
      break;
    }
    case 3: // hex nuts that hop now and then
      for (let i = 0; i < 3; i++) {
        const u = (i - 1) * .32, v = i === 1 ? .2 : -.08, c = repeat(now * .16 + phase + i * .37, 1), hop = c < .05 ? sin(c / .05 * PI) * .14 : 0;
        hexNut(b, X(u, v), Y(u, v), .13 * s, p.angle * .5 + i * 17 + hop * 260, z + hop, z + hop + .08 * s, metal); disc(X(u, v), Y(u, v), z + hop + .081 * s, .055 * s, F(shade(T.bg, .8)));
      }
      break;
    case 4: { // a loose resistor
      bar(-.62, 0, .03, .62, 0, .03, .018, metal);
      const body = F(mix(T.cream, T.gold, .3)), at = [-.16, -.05, .06, .19], cols = [T.coral, shade(T.panel, .7), T.coral, T.gold], far = depth(x - ax, y - ay) > depth(x + ax, y + ay);
      block(0, 0, .3, .12, .12, 4, 0, .22, body, body);
      for (let q = 0; q < 4; q++) { const i = far ? q : 3 - q; block(at[i], 0, .026, .125, .02, 1, 0, .226, F(cols[i]), F(cols[i])); }
      break;
    }
    case 5: { // a multimeter whose bar jumps with the current
      const body = F(mix(T.panel, BLACK, .25)), sway = sin(now * .9 + phase) * .06, reading = b.flowing ? .78 + .12 * sin(now * 7) : .22 + .06 * sin(now * 2 + phase);
      bar(0, -.4, .02, .3 + sway, -.9, .02, .03, coral); bar(.12, -.4, .02, .55 - sway, -.8, .02, .03, F(shade(T.bg, .6)));
      block(0, 0, .45, .32, .09, 3, 0, .17, body, body); foot(FA, X(0, .1), Y(0, .1), ax, ay, .3 * s, .11 * s, .03 * s, 2); flat(FA, z + .171 * s, F(mix(T.live, T.bg, .35)));
      disc(X(0, -.17), Y(0, -.17), z + .171 * s, .08 * s, metal); bar(-.24, .1, .173, -.24 + .48 * reading, .1, .173, .03, F(mix(T.live, WHITE, .5)));
      break;
    }
    case 6: { // an offcut of wire
      const w = F(T.wire), q = .25 + .05 * sin(now * 1.6 + phase);
      bar(-.55, 0, .035, -.1, q, .035, .04, w); bar(-.1, q, .035, .5, 0, .035, .04, w); disc(X(-.55, 0), Y(-.55, 0), z + .037, .055, gold); disc(X(.5, 0), Y(.5, 0), z + .037, .055, gold);
      break;
    }
    case 13: { // a signal lamp
      post(0, 0, .16, 0, .05, dark); post(0, 0, .03, .05, .42, metal);
      light(0, 0, .5, .1, repeat(now * .5 + phase, 1) < .5 ? T.live : T.coral, .6 + .4 * sin(now * 6 + phase));
      break;
    }
    case 32: { // traffic light
      post(0, 0, .12, 0, .04, dark); post(0, 0, .03, .04, .5, metal); block(0, 0, .07, .07, .02, 1, .5, .86, dark, F(shade(T.panel, .4)));
      const t = repeat(now * .25 + phase, 1), on = t < .45 ? 2 : t < .55 ? 1 : 0, side = depth(X(0, -1), Y(0, -1)) < depth(x, y) ? -1 : 1;
      [T.coral, T.gold, T.live].forEach((c, i) => light(0, .075 * side, .58 + i * .1, .035, c, i === on ? 1 : 0));
      break;
    }
    case 33: { // traffic cone
      block(0, 0, .2, .2, .03, 2, 0, .03, F(shade(T.coral, .7)), F(shade(T.coral, .6)));
      for (let i = 0; i < 6; i++) { const c = i === 2 || i === 3 ? cream : coral; post(0, 0, lerp(.14, .03, i / 6), .03 + i * .07, .1 + i * .07, c, shade(c, .85)); }
      break;
    }
    case 34: { // striped barrier with a beacon
      post(-.36, 0, .03, 0, .32, metal); post(.36, 0, .03, 0, .32, metal);
      for (let i = 0; i < 6; i++) bar(-.42 + i * .14, 0, .32, -.28 + i * .14, 0, .32, .05, i % 2 ? cream : coral);
      light(.36, 0, .38, .045, T.gold, repeat(now * 1.2 + phase, 1) < .5 ? 1 : 0);
      break;
    }
    case 35: { // one-way sign
      const w = sin(now * .9 + phase) * .015;
      post(0, 0, .1, 0, .04, dark); post(0, 0, .025, .04, .48, metal);
      quad3(X(w - .26, 0), Y(w - .26, 0), z + .48 * s, X(w + .26, 0), Y(w + .26, 0), z + .48 * s, X(w + .26, 0), Y(w + .26, 0), z + .66 * s, X(w - .26, 0), Y(w - .26, 0), z + .66 * s, F(mix(T.wire, T.panel, .3)));
      wire3(X(w - .18, 0), Y(w - .18, 0), z + .57 * s, X(w + .1, 0), Y(w + .1, 0), z + .57 * s, .045 * s, cream);
      tri3(X(w + .08, 0), Y(w + .08, 0), z + .63 * s, X(w + .2, 0), Y(w + .2, 0), z + .57 * s, X(w + .08, 0), Y(w + .08, 0), z + .51 * s, cream);
      break;
    }
    case 44: { // crossbuck with two lamps flashing in turn
      post(0, 0, .1, 0, .04, dark); post(0, 0, .028, .04, .82, cream, shade(cream, .8));
      for (const d of [-1, 1]) for (const [w, c] of [[.07, coral], [.045, cream]]) wire3(X(-.2, 0), Y(-.2, 0), z + (.72 - d * .08) * s, X(.2, 0), Y(.2, 0), z + (.72 + d * .08) * s, w * s, c);
      const left = repeat(now * 1.4 + phase, 1) < .5;
      bar(-.14, 0, .52, .14, 0, .52, .02, dark); light(-.14, 0, .5, .045, T.coral, left ? 1 : 0); light(.14, 0, .5, .045, T.coral, left ? 0 : 1);
      break;
    }
    case 45: { // a handcar rolling to and fro
      const wood = F(mix(T.gold, BLACK, .45)), u = .4 * sin(now * .6 + phase), pump = sin(now * 4 + phase) * .06;
      for (let i = 0; i < 7; i++) bar(-.54 + i * .18, -.14, .015, -.54 + i * .18, .14, .015, .03, wood);
      for (const v of [-.08, .08]) bar(-.62, v, .035, .62, v, .035, .014, metal);
      block(u, 0, .13, .11, .02, 2, .04, .14, coral, shade(coral, .8)); post(u, 0, .015, .14, .2, metal); bar(u - .08, 0, .2 + pump, u + .08, 0, .2 - pump, .015, metal);
      break;
    }
    case 46: { // semaphore
      post(0, 0, .1, 0, .04, dark); post(0, 0, .028, .04, .78, metal);
      const t = repeat(now * .2 + phase, 1), up = smooth((t - .45) / .1) * (1 - smooth((t - .9) / .1)), q = up * 45 * rad, u = cos(q) * .34, h = .72 + sin(q) * .34;
      bar(0, 0, .72, u, 0, h, .035, coral); bar(u * .7, 0, lerp(.72, h, .7), u * .8, 0, lerp(.72, h, .8), .036, cream); light(-.05, 0, .62, .04, up > .5 ? T.live : T.coral, 1);
      break;
    }
    case 47: { // a barrier arm
      block(0, 0, .09, .09, .02, 1, 0, .26, F(T.raised), dark);
      const t = repeat(now * .18 + phase, 1), up = smooth((t - .4) / .15) * (1 - smooth((t - .85) / .15)), q = up * 70 * rad;
      for (let i = 0; i < 6; i++) bar(cos(q) * i * .12, 0, .24 + sin(q) * i * .12, cos(q) * (i + 1) * .12, 0, .24 + sin(q) * (i + 1) * .12, .03, i % 2 ? cream : coral);
      light(0, 0, .3, .035, T.coral, up < .5 && repeat(now * 2, 1) < .5 ? 1 : 0);
      break;
    }
    case 48: { // arrow board, chevrons chasing one way
      block(0, 0, .36, .2, .03, 2, 0, .08, dark, F(shade(T.panel, .35)));
      const lead = Math.floor(repeat(now * 5 + phase, 4));
      for (let c = 0; c < 3; c++) {
        const on = c === lead ? 1 : c === lead - 1 ? .4 : .12, col = F(mix(shade(T.gold, .3), T.gold, on));
        for (let d = -2; d <= 2; d++) disc(X((c - 1) * .2 - Math.abs(d) * .04, d * .035), Y((c - 1) * .2 - Math.abs(d) * .04, d * .035), z + .081 * s, .016 * s, col);
        if (on > .9) pool(X((c - 1) * .2, 0), Y((c - 1) * .2, 0), z + .082 * s, .2 * s, fade(T.gold, .35 * clear), 12);
      }
      break;
    }
    case 49: { // turnstile, a third of a turn at a time
      post(0, 0, .14, 0, .04, dark); post(0, 0, .05, .04, .36, metal, shade(metal, .8));
      const t = now * .6 + phase, step = Math.floor(t), q = (step + smooth((t - step) / .35)) * 120 * rad;
      for (let i = 0; i < 3; i++) { const e = q + i * 2.094; strip(x, y, z + .33 * s, x + cos(e) * .3 * s, y + sin(e) * .3 * s, z + .3 * s, .022 * s, cream); }
      disc(x, y, z + .361 * s, .05 * s, gold);
      break;
    }
    case 50: { // weather vane
      post(0, 0, .1, 0, .04, dark); post(0, 0, .02, .04, .62, metal);
      const g = noise(now * .25, phase) * 6.28 + sin(now * 2.3 + phase) * .12, gx = cos(g) * s, gy = sin(g) * s, vz = z + .62 * s;
      strip(x - gx * .22, y - gy * .22, vz, x + gx * .22, y + gy * .22, vz, .015 * s, gold);
      tri3(x + gx * .3, y + gy * .3, vz, x + gx * .19 - gy * .06, y + gy * .19 + gx * .06, vz, x + gx * .19 + gy * .06, y + gy * .19 - gx * .06, vz, gold);
      strip(x - gx * .22 + gy * .06, y - gy * .22 - gx * .06, vz, x - gx * .22 - gy * .06, y - gy * .22 + gx * .06, vz, .03 * s, gold);
      break;
    }
    case 51: { // compass
      post(0, 0, .22, 0, .06, gold, shade(gold, .8)); disc(x, y, z + .061 * s, .19 * s, cream);
      for (let i = 0; i < 4; i++) { const e = i * PI / 2, c = cos(e) * s, d = sin(e) * s; strip(x + c * .13, y + d * .13, z + .062 * s, x + c * .17, y + d * .17, z + .062 * s, .01 * s, F(T.muted)); }
      const w = (p.angle + 20 * sin(now * 1.7 + phase) * Math.abs(sin(now * .3))) * rad, c = cos(w) * .15 * s, d = sin(w) * .15 * s;
      strip(x, y, z + .063 * s, x + c, y + d, z + .063 * s, .02 * s, coral); strip(x, y, z + .063 * s, x - c, y - d, z + .063 * s, .02 * s, F(shade(T.muted, .7))); disc(x, y, z + .064 * s, .025 * s, metal);
      break;
    }
    case 56: { // scaffold tower with a flapping tarp
      const f = [[-.32, -.32], [.32, -.32], [.32, .32], [-.32, .32]], wood = F(mix(T.gold, BLACK, .45)), flap = .05 * sin(now * 2.2 + phase);
      for (const [u, v] of f) post(u, v, .025, 0, 1.15, metal, shade(metal, .8));
      for (let l = 1; l <= 3; l++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; wire3(X(...f[i]), Y(...f[i]), z + 1.15 * l / 3 * s, X(...f[j]), Y(...f[j]), z + 1.15 * l / 3 * s, .03 * s, shade(metal, .9)); }
      block(0, 0, .35, .35, .01, 1, .767, .797, wood, shade(wood, .8));
      quad3(X(.32, .32), Y(.32, .32), z + 1.15 * s, X(-.32, .32), Y(-.32, .32), z + 1.15 * s, X(-.32 + flap, .32), Y(-.32 + flap, .32), z + .63 * s, X(.32 + flap, .32), Y(.32 + flap, .32), z + .63 * s, fade(mix(coral, T.bg, .25), .75 * clear));
      break;
    }
    case 57: { // cement mixer
      post(0, -.18, .07, 0, .04, dark); post(0, .18, .07, 0, .04, dark); bar(-.2, 0, .1, .2, 0, .1, .05, shade(metal, .8));
      post(0, 0, .2, .1, .32, coral, shade(coral, .75)); post(.04, 0, .15, .32, .44, coral, shade(coral, .7)); disc(X(.06, 0), Y(.06, 0), z + .441 * s, .08 * s, F(shade(T.bg, .4)));
      for (let i = 0; i < 3; i++) { const e = now * 2.4 + phase + i * 2.09; disc(x + cos(e) * .17 * s, y + sin(e) * .17 * s, z + .321 * s, .03 * s, mix(coral, WHITE, .35)); }
      break;
    }
    case 58: { // sandbags and rebar
      const bag = F(mix(T.cream, T.muted, .45)), rust = F(mix(T.coral, BLACK, .5));
      for (let i = 0; i < 3; i++) block((i - 1) * .2, -.1, .1, .07, .05, 3, 0, .07, mix(bag, WHITE, .1), bag);
      block(0, -.1, .1, .07, .05, 3, .07, .14, mix(bag, WHITE, .12), bag);
      for (let i = 0; i < 5; i++) bar(-.35, .12 + .025 * i, .015, .35, .12 + .025 * i, .015, .008, rust);
      break;
    }
    case 59: { // floodlight mast aimed at the board
      post(0, 0, .1, 0, .04, dark); post(0, 0, .03, .04, 1.3, metal, shade(metal, .8));
      const l = Math.hypot(V.cx - x, V.cy - y) || 1, ux = (V.cx - x) / l * s, uy = (V.cy - y) / l * s, on = .8 + .2 * noise(now * .7, phase);
      foot(FA, x + ux * .06, y + uy * .06, ux / s, uy / s, .09 * s, .13 * s, .02 * s, 1); prism(FA, z + 1.25 * s, z + 1.38 * s, shade(metal, .9), shade(metal, .7));
      lamp3(x + ux * .16, y + uy * .16, z + 1.3 * s, .05 * s, F(T.cream), on); pool(x + ux * .9, y + uy * .9, MAT + .005, 1.1 * s, fade(T.cream, .12 * on * clear), 22);
      break;
    }
  }
}

/** Out-of-focus lights and slanting lamp rays far behind the board; they slide as the camera turns. */
export function drawBackdrop(b, solid) {
  const T = b.T, m = V.m, W = b.width, H = b.height, now = b.now;
  if (solid) {
    m.gradient(0, 0, W, H, T.bgTop, T.bgBottom);
    const x = b.fit.x + b.fit.w / 2, y = b.fit.y + b.fit.h * .52, r = Math.max(W, H) * .55;
    m.glow(x, y, r, T.ambient, 64); m.glow(x, y, r * .5, fade(T.ambient, alphaOf(T.ambient) * .4), 48);
  }
  const rng = random(1234), tints = [T.live, T.gold, T.coral, T.wire];
  for (let i = 0; i < 12; i++) {
    const bx = rng(), by = rng(), d = .3 + .7 * rng(), size = .05 + .12 * rng(), phase = rng() * 6.28, unit = Math.min(W, H * .8);
    const x = (repeat(bx + b.yaw.x * .0028 * d + sin(now * .05 + phase) * .015, 1.4) - .2) * W, y = repeat(by - (b.pitch.x - 35) * .005 * d + cos(now * .04 + phase) * .012, 1) * H * 1.3 - H * .15, r = size * unit, p = .8 + .2 * sin(now * .6 + phase), c = tints[i % 4];
    m.circle(x, y, r, fade(c, .028 * p), 36); m.glow(x, y, r * 1.2, fade(c, .04 * p), 36);
  }
  const ray = mix(T.glass, T.gold, .3);
  for (let i = 0; i < 3; i++) {
    const x = W * (.18 + .3 * i) + sin(now * .13 + i * 1.7) * W * .03, a = fade(ray, .035 * (.7 + .3 * sin(now * .4 + i))), e = fade(ray, 0);
    const s = m.v(x - W * .03, H * 1.1, a); m.v(x + W * .03, H * 1.1, a); m.v(x + W * .24, H * .1, e); m.v(x, H * .1, e);
    m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
  }
}
void softStrip; void SLAB;
