// Every part that stands on a board: battery, bulb, lift, garage, barrier, crane, train. Ported from the game, so a
// part on this page behaves exactly as it does on a phone.
import { mix, fade, shade, alphaOf, WHITE, BLACK } from './gfx.js';
import { V, P, FA, FB, WIREZ, WIREH, foot, flat, prism, cylinder, disc, pool, strip, softStrip, ring3, quad3, tri3, wire3, lamp3, depth, sideLight, clamp01, clamp, lerp, smooth, repeat, noise } from './iso.js';
import { N, E, S, W, ALL, DIRS, DX, DY, countPorts } from './rules.js';

const sin = Math.sin, cos = Math.cos, exp = Math.exp, PI = Math.PI, rad = PI / 180;
const horizontal = ports => !((ports & (N | S)) && !(ports & (E | W)));

export function battery(b, c) {
  const T = b.T, now = b.now, r = b.result, up = b.positive(c.k, c.ports) || N, ux = DX[up], uy = DY[up], ax = -uy, ay = ux;
  let x = c.x, y = c.y;
  const flowing = r && b.powered.size > 0 && now >= b.powerStart, charging = !r && now - b.chargeStart < b.chargeSpan + .4;
  const shorted = flowing && r.short, since = now - b.powerStart, beat = b.beatAccent;
  const charge = flowing ? 1 : charging ? clamp01((now - b.chargeStart) / b.chargeSpan) : 0;
  let pump = 0;
  if (flowing && since < .8) pump -= .16 * exp(-7 * since) * cos(24 * since);
  if (flowing && !shorted) pump += .05 * beat;
  if (charging) pump += .025 * sin(now * 42) * charge;
  if (shorted) { x += (noise(now * 30, 1) - .5) * .06; y += (noise(2, now * 30) - .5) * .06; }
  const heat = shorted ? clamp01(since * 2) * (.75 + .25 * sin(now * 18)) : 0;
  const z0 = .02, z1 = z0 + .48 * (1 + pump), wide = 1 - pump * .35, energy = shorted ? T.coral : T.live;
  const body = mix(T.coral, 0xff2952ff, .7 * heat), dark = mix(T.coralDark, 0xff0f1f99, heat);
  if (flowing || charge > 0) pool(x, y, .01, .95, fade(energy, .18 + .14 * charge + .2 * beat + .25 * heat), 24);
  const plusFar = depth(x + ux, y + uy) > depth(x - ux, y - uy);
  const cap = positive => {
    const s = positive ? .42 : -.42, px = x + ux * s, py = y + uy * s;
    foot(FA, px, py, ux, uy, .045, .19 * wide, .04, 2); prism(FA, z0 + .05, z1 - .07, dark, dark);
    if (positive) cylinder(px + ux * .02, py + uy * .02, .055, z1 - .07, z1 - .01, mix(T.gold, WHITE, .5 * charge * (.5 + .5 * beat)), T.gold);
  };
  cap(plusFar);
  foot(FA, x, y, ux, uy, .38, .27 * wide, .11, 3); prism(FA, z0, z1, body, body);
  foot(FA, x, y, ux, uy, .32, .21 * wide, .08, 3); flat(FA, z1 + .001, mix(body, WHITE, .1));
  const ink = T.onAccent, zi = z1 + .002, px = x + ux * .16, py = y + uy * .16, mx = x - ux * .16, my = y - uy * .16;
  strip(px - ux * .09, py - uy * .09, zi, px + ux * .09, py + uy * .09, zi, .03, ink);
  strip(px - ax * .09, py - ay * .09, zi, px + ax * .09, py + ay * .09, zi, .03, ink);
  strip(mx - ax * .09, my - ay * .09, zi, mx + ax * .09, my + ay * .09, zi, .03, ink);
  // Energy bar along the lid, filling while it charges and beating with the current.
  const e = .155 * wide, fx = x - ux * .27 - ax * e, fy = y - uy * .27 - ay * e, tx = x + ux * .27 - ax * e, ty = y + uy * .27 - ay * e;
  strip(fx, fy, zi, tx, ty, zi, .03, shade(body, .55));
  if (charge > 0) {
    const qx = lerp(fx, tx, charge), qy = lerp(fy, ty, charge);
    softStrip(fx, fy, qx, qy, z1 + .003, .1, fade(energy, .35 + .25 * beat));
    strip(fx, fy, z1 + .004, qx, qy, z1 + .004, .024, mix(energy, WHITE, .25 + .45 * beat));
  }
  cap(!plusFar);
  if (charge > 0) pool(x + ux * .44, y + uy * .44, z1, .38, fade(energy, .4 * charge + .35 * beat), 16);
}

export function bulb(b, c) {
  const T = b.T, m = V.m, k = V.k, amount = c.lit ? c.live : 0, glow = b.bulbGlow(c);
  cylinder(c.x, c.y, .23, .02, .17, T.goldDark, T.goldDark);
  cylinder(c.x, c.y, .2, .17, .3, T.gold, T.gold);
  cylinder(c.x, c.y, .16, .3, .39, T.goldDark, T.goldDark);
  let pop = 1;
  if (amount > 0) { const since = b.now - b.powerStart - c.arrival; if (since < .42) pop = 1 + .24 * sin(clamp01(since / .42) * PI); }
  P(c.x, c.y, .66);
  const r = .31 * k * pop, x = V.x, y = V.y;
  const off = b.burnt.has(c.k) ? mix(T.muted, BLACK, .45) : mix(T.glass, T.bg, .2), fill = mix(off, mix(T.glass, T.gold, .16), clamp01(glow * 1.4));
  m.circle(x, y, r, shade(fill, .8), 30); m.circle(x - .07 * r, y + .07 * r, r * .88, fill, 30);
  if (glow > 0) m.glow(x, y, r * .95, fade(mix(T.gold, WHITE, .55), .85 * glow), 24);
  m.circle(x - .36 * r, y + .38 * r, r * .19, fade(WHITE, .8), 14);
  const f = mix(T.filamentOff, T.filament, amount), d = r * .23;
  m.ring(x, y, r * .36, r * .1, f, 24); m.line(x - d, y - d, x + d, y + d, r * .09, f); m.line(x - d, y + d, x + d, y - d, r * .09, f);
}

/** What a bulb has to do, when it is not simply "light up". */
export function bulbBadge(b, c) {
  const L = b.level, row = b.row, wantRow = row && row.bulbs.has(c.k), want = wantRow ? row.bulbs.get(c.k) : !L.dark.has(c.k), level = row ? null : L.brightness.get(c.k);
  if (want && !level && !wantRow) return;
  const T = b.T, m = V.m, k = V.k, r = .15 * k;
  P(c.x, c.y, .66);
  const x = V.x + .36 * k, y = V.y + .3 * k;
  m.circle(x, y - 2, r * 1.12, shade(T.bg, .7), 20); m.circle(x, y, r, T.panel, 20);
  if (!want) { m.ring(x, y, r * .52, r * .16, T.muted, 20); m.line(x - .36 * r, y - .36 * r, x + .36 * r, y + .36 * r, r * .16, T.muted); }
  else if (level === 'dim') { m.ring(x, y, r * .5, r * .14, T.gold, 20); m.circle(x, y, r * .2, T.gold, 10); }
  else {
    m.circle(x, y, r * .34, T.star, 14);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; m.line(x + cos(a) * r * .52, y + sin(a) * r * .52, x + cos(a) * r * .74, y + sin(a) * r * .74, r * .12, T.star); }
  }
}

export function resistor(b, c) {
  const T = b.T, h = horizontal(c.ports), ax = h ? 1 : 0, ay = h ? 0 : 1, body = mix(T.cream, T.gold, .3);
  if (c.live > 0) pool(c.x, c.y, WIREZ + .01, .55, fade(T.coral, .3 * c.live), 20);
  foot(FA, c.x, c.y, ax, ay, .37, .16, .16, 4); prism(FA, .02, .33, body, body);
  const at = [-.2, -.09, .02, .21], colours = [T.coral, shade(T.panel, .7), T.coral, T.gold], far = depth(c.x - ax, c.y - ay) > depth(c.x + ax, c.y + ay);
  for (let q = 0; q < 4; q++) { const i = far ? q : 3 - q; foot(FA, c.x + ax * at[i], c.y + ay * at[i], ax, ay, .034, .166, .025, 1); prism(FA, .015, .336, colours[i], colours[i]); }
}

export function switchPart(b, c) {
  const T = b.T, h = horizontal(c.ports), ax = h ? 1 : 0, ay = h ? 0 : 1, spec = b.level.switches.get(c.k), shut = b.lever(c), manual = b.session && b.session.states.has(c.k);
  if (manual) { const pulse = .5 + .5 * sin(b.now * 3.2); ring3(c.x, c.y, .004, .5 + .02 * pulse, .04, fade(T.coral, .3 + .3 * pulse), 28); }
  const metal = mix(T.muted, WHITE, .35), knob = spec && spec.controlled ? T.muted : T.coral;
  foot(FA, c.x, c.y, ax, ay, .4, .2, .09, 3); prism(FA, 0, .12, T.plate, T.plate);
  const hx = c.x - ax * .25, hy = c.y - ay * .25, tx = c.x + ax * .25, ty = c.y + ay * .25, hingeFar = depth(hx, hy) > depth(tx, ty);
  cylinder(hingeFar ? hx : tx, hingeFar ? hy : ty, .06, .11, .21, metal, metal); cylinder(hingeFar ? tx : hx, hingeFar ? ty : hy, .06, .11, .21, metal, metal);
  const angle = lerp(34, 0, shut) * rad, ex = hx + ax * .52 * cos(angle), ey = hy + ay * .52 * cos(angle), ez = .22 + .52 * sin(angle);
  strip(hx, hy, .19, ex, ey, ez - .04, .055, shade(knob, .6)); strip(hx, hy, .23, ex, ey, ez, .055, knob);
  P(ex, ey, ez + .02); V.m.circle(V.x, V.y, V.k * .09, shade(knob, .8), 16); V.m.circle(V.x - .02 * V.k, V.y + .02 * V.k, V.k * .075, knob, 16);
}

export function fuse(b, c) {
  const T = b.T, h = horizontal(c.ports), ax = h ? 1 : 0, ay = h ? 0 : 1, metal = mix(T.muted, WHITE, .45), far = depth(c.x + ax, c.y + ay) > depth(c.x - ax, c.y - ay);
  const cap = s => { foot(FA, c.x + ax * .34 * s, c.y + ay * .34 * s, ax, ay, .055, .155, .05, 2); prism(FA, .015, .305, metal, metal); };
  cap(far ? 1 : -1);
  if (b.blown.has(c.k)) for (const s of [-1, 1]) strip(c.x + ax * .06 * s, c.y + ay * .06 * s, .15, c.x + ax * .28 * s, c.y + ay * .28 * s, .15, .022, shade(T.gold, .6));
  else strip(c.x - ax * .28, c.y - ay * .28, .15, c.x + ax * .28, c.y + ay * .28, .15, .022, mix(T.gold, T.live, c.live));
  foot(FA, c.x, c.y, ax, ay, .3, .14, .14, 4); prism(FA, .02, .29, fade(T.cream, .38), fade(T.cream, .3));
  foot(FA, c.x + ax * .03, c.y + ay * .03, ax, ay, .2, .035, .035, 2); flat(FA, .292, fade(WHITE, .35));
  cap(far ? -1 : 1);
}

/** The north-south wire of a bridge hops over the east-west one. */
export function bridgeHop(b, c) {
  const top = c.colour, under = shade(top, .5);
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < 12; i++) {
      const t0 = i / 12, t1 = (i + 1) / 12, d = pass ? 0 : .07;
      strip(c.x, c.y + t0 - .5, WIREZ + .3 * sin(PI * t0) - d, c.x, c.y + t1 - .5, WIREZ + .3 * sin(PI * t1) - d, WIREH, pass ? top : under);
    }
}

export function obstacle(b, x, y) {
  const T = b.T, top = mix(T.raised, T.muted, .12);
  foot(FA, x, y, 1, 0, .44, .44, .1, 3); prism(FA, 0, .22, top, T.panel);
  foot(FA, x, y, 1, 0, .3, .3, .07, 3); flat(FA, .221, shade(top, .9));
}

/** The round sign that floats over a part and says what it must do. */
function badge(b, x, y, z, size, amount = 1, ring = b.T.gold) {
  P(x, y, z + .03 * sin(b.now * 2.6 + x));
  const m = V.m, r = V.k * size, sx = V.x, sy = V.y;
  m.circle(sx, sy - r * .12, r * 1.08, fade(BLACK, .25 * amount), 24); m.circle(sx, sy, r * 1.08, fade(ring, amount), 24); m.circle(sx, sy, r * .9, fade(b.T.panel, amount), 24);
  return [sx, sy, r];
}
function arrowIcon(sx, sy, r, sign, col) {
  V.m.tri(sx - r * .4, sy + r * .02 * sign, sx + r * .4, sy + r * .02 * sign, sx, sy + r * .5 * sign, col);
  V.m.box(sx, sy - r * .25 * sign, r * .22, r * .5, r * .06, col);
}
function holdIcon(sx, sy, r, col) { V.m.box(sx, sy + r * .2, r * .9, r * .2, r * .06, col); V.m.box(sx, sy - r * .2, r * .9, r * .2, r * .06, col); }

/** A glass shaft with three floors and a brass cabin that rides to the floor its current sends it to. */
export function lift(b, c) {
  if (b.level.crane.has(c.k)) { controlUnit(b, c, b.level.crane.get(c.k)); return; }
  const T = b.T, r = b.result, goal = b.level.goals.get(c.k), arrow = b.level.arrows.get(c.k), state = r ? r.lifts.get(c.k) || 'off' : 'off', flow = r ? r.flows.get(c.k) || 0 : 0;
  const since = r ? b.now - b.powerStart - c.arrival : -1, ride = since < 0 ? 0 : smooth((since - .1) / 1.1);
  const gap = .5, mid = .55, half = .36, top = mid + gap + .5, sign = goal === 'up' ? 1 : goal === 'down' ? -1 : 0;
  let offset = 0, lamp = fade(T.muted, .6);
  if (r && since >= 0) {
    if (state === 'moving') { offset = sign * gap * ride; lamp = mix(T.muted, T.wire, ride); }
    else if (state === 'wrong') { offset = -sign * gap * ride; lamp = T.coral; }
    else if (state === 'weak') { offset = sign * .12 * sin(clamp01(since / 1.6) * PI); lamp = T.gold; }
    else if (state === 'drift') { offset = Math.sign(flow) * gap * .6 * ride; lamp = T.coral; }
    else if (state === 'still') lamp = mix(T.muted, T.wire, clamp01(since * 2));
    else if (state === 'unplugged') lamp = T.coral;
  }
  const cabin = mid + offset, frame = mix(T.panel, T.text, .25), glass = mix(T.glass, T.wire, .2), x = c.x, y = c.y;
  foot(FA, x, y, 1, 0, half + .06, half + .06, .05, 2); prism(FA, 0, .05, shade(frame, .8), shade(frame, .7));
  const cx = [x - half, x + half, x + half, x - half], cy = [y - half, y - half, y + half, y + half];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, l = 2 * half, front = sideLight((cy[j] - cy[i]) / l, -(cx[j] - cx[i]) / l) > 0;
      if (front !== (pass === 1)) continue;
      quad3(cx[i], cy[i], top, cx[j], cy[j], top, cx[j], cy[j], .05, cx[i], cy[i], .05, fade(glass, pass ? .14 : .1));
      for (const z of [mid - gap, mid, mid + gap]) strip(cx[i], cy[i], z, cx[j], cy[j], z, .012, fade(frame, pass ? .8 : .5));
    }
    for (let i = 0; i < 4; i++) if ((depth(cx[i], cy[i]) > depth(x, y)) === (pass === 0)) cylinder(cx[i], cy[i], .03, .05, top, frame, shade(frame, .8));
    if (!pass) {
      const body = mix(T.gold, T.panel, .35);
      foot(FA, x, y, 1, 0, half - .07, half - .07, .04, 2); prism(FA, cabin, cabin + .36, mix(body, WHITE, .1), body);
      cabinWindow(b, x, y, half - .07, cabin, clamp01(ride * 1.4) * (state === 'moving' || state === 'wrong' ? 1 : .3));
      pool(x, y, cabin + .37, .3, fade(lamp, .5 * alphaOf(lamp)), 16);
    }
  }
  foot(FA, x, y, 1, 0, half + .05, half + .05, .05, 2); prism(FA, top, top + .1, shade(frame, .95), shade(frame, .75));
  const z = top + .102;
  if (arrow) {
    const dx = DX[arrow], dy = DY[arrow], sx = -dy, sy = dx, col = state === 'wrong' && r ? T.coral : mix(T.gold, T.live, c.live);
    tri3(x - dx * .16 + sx * .16, y - dy * .16 + sy * .16, z, x + dx * .24, y + dy * .24, z, x - dx * .16 - sx * .16, y - dy * .16 - sy * .16, z, col);
  } else {
    const col = state === 'still' && r ? T.wire : state === 'drift' || state === 'unplugged' ? T.coral : T.gold;
    for (const s of [-.08, .08]) { foot(FB, x, y + s, 1, 0, .2, .035, .03, 1); flat(FB, z, col); }
  }
  pool(x, y, z + .02, .4, fade(lamp, .35 * alphaOf(lamp)), 14);
  if (r && since > 1.2 && (state === 'moving' || state === 'still')) return;
  const [bx, by, br] = badge(b, x, y, top + .55, .26);
  if (goal === 'hold') holdIcon(bx, by, br, T.gold); else arrowIcon(bx, by, br, sign, T.gold);
}
/** The lit window on whichever two sides of the cabin the camera sees. */
function cabinWindow(b, x, y, half, z, on) {
  const T = b.T, col = mix(mix(T.panel, T.gold, .35), mix(T.gold, WHITE, .6), .25 + .75 * on);
  for (const [nx, ny] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    if (sideLight(nx, ny) < 0) continue;
    const ax = -ny, ay = nx, px = x + nx * (half + .002), py = y + ny * (half + .002), w = half * .62;
    quad3(px - ax * w, py - ay * w, z + .28, px + ax * w, py + ay * w, z + .28, px + ax * w, py + ay * w, z + .12, px - ax * w, py - ay * w, z + .12, col);
    strip(px - ax * .008, py - ay * .008, z + .2, px + ax * .008, py + ay * .008, z + .2, .08, shade(T.gold, .5));
  }
}

function car(b, x, y, fx, fy, lights) {
  const T = b.T, tyre = shade(T.bg, .3), ax = -fy, ay = fx, m = V.m;
  if (lights > 0) pool(x + fx * .42, y + fy * .42, .004, .45, fade(T.live, .5 * lights), 18);
  for (const w of [-1, 1]) for (const l of [-1, 1]) cylinder(x + fx * .12 * l + ax * .12 * w, y + fy * .12 * l + ay * .12 * w, .045, 0, .07, shade(tyre, 1.15), tyre);
  foot(FA, x, y, fx, fy, .2, .14, .05, 2); prism(FA, .04, .14, T.coral, T.coral);
  foot(FA, x - fx * .03, y - fy * .03, fx, fy, .11, .12, .04, 2); prism(FA, .14, .23, mix(T.coral, WHITE, .15), mix(T.cream, T.coral, .3));
  const lamp = mix(T.cream, T.live, lights);
  for (const s of [1, -1]) { P(x + fx * .2 + ax * .08 * s, y + fy * .2 + ay * .08 * s, .1); m.circle(V.x, V.y, V.k * .03, lamp, 8); }
}

/** A garage: a full push the arrow's way rolls the door up and the car drives out. */
export function garage(b, c) {
  const T = b.T, r = b.result, m = V.m, arrow = b.level.arrows.get(c.k) || N, dx = DX[arrow], dy = DY[arrow], x = c.x, y = c.y;
  let fx = -dy, fy = dx;
  if (sideLight(fx, fy) < 0) { fx = -fx; fy = -fy; }
  const state = r ? r.motors.get(c.k) || 'off' : 'off', since = r && c.powered ? b.now - b.powerStart - c.arrival : -1;
  let open = 0, warn = 0, drive = 0;
  if (since >= 0) {
    if (state === 'open') { open = smooth((since - .1) / 1.1); drive = smooth((since - 1.3) / 1.1); }
    else if (state === 'weak') { const t = clamp01(since / 1.6); open = .17 * sin(t * PI) + .012 * sin(b.now * 40) * (1 - t); }
    else if (state === 'reverse') { open = .012 * Math.abs(sin(b.now * 38)); warn = .5 + .5 * sin(b.now * 12); }
  }
  const half = .43, wallTop = .52, ridge = .82, doorTop = .42, sill = .015, dh = .32;
  const wall = mix(T.panel, T.text, .2), roof = mix(T.coral, T.bg, .32), door = mix(T.muted, WHITE, .45), inside = shade(T.bg, .45);
  if (open > .02) pool(x + fx * .75, y + fy * .75, .004, .7, fade(T.live, .4 * open), 22);
  foot(FA, x, y, dx, dy, half, half, .02, 1); prism(FA, 0, wallTop, wall, wall);
  const ox = x + fx * (half + .004), oy = y + fy * (half + .004), a0x = ox - dx * dh, a0y = oy - dy * dh, a1x = ox + dx * dh, a1y = oy + dy * dh;
  const opening = col => quad3(a0x, a0y, doorTop, a1x, a1y, doorTop, a1x, a1y, sill, a0x, a0y, sill, col);
  opening(inside);
  const at = lerp(half - .21, .98, drive), px = x + fx * at, py = y + fy * at;
  if (open > .02) {
    opening(fade(mix(T.live, T.gold, .4), .35 * open));
    if (at < half) {
      car(b, px, py, fx, fy, open);
      // Lay the walls back over the parked car so it only shows through the opening.
      const w = half + .002, w0x = x + fx * w - dx * half, w0y = y + fy * w - dy * half, w1x = x + fx * w + dx * half, w1y = y + fy * w + dy * half, face = shade(wall, Math.abs(sideLight(fx, fy)));
      quad3(w0x, w0y, wallTop, w1x, w1y, wallTop, w1x, w1y, doorTop, w0x, w0y, doorTop, face);
      quad3(w0x, w0y, doorTop, a0x, a0y, doorTop, a0x, a0y, 0, w0x, w0y, 0, face);
      quad3(a1x, a1y, doorTop, w1x, w1y, doorTop, w1x, w1y, 0, a1x, a1y, 0, face);
      for (const s of [1, -1]) {
        const light = sideLight(dx * s, dy * s);
        if (light < 0) continue;
        const sx = x + dx * s * w, sy = y + dy * s * w;
        quad3(sx - fx * half, sy - fy * half, wallTop, sx + fx * half, sy + fy * half, wallTop, sx + fx * half, sy + fy * half, 0, sx - fx * half, sy - fy * half, 0, shade(wall, light));
      }
    }
  }
  const bottom = sill + open * (doorTop - sill - .03);
  for (let i = 0; i < 5; i++) {
    const z0 = lerp(bottom, doorTop, i / 5), z1 = lerp(bottom, doorTop, (i + 1) / 5);
    quad3(a0x, a0y, z1, a1x, a1y, z1, a1x, a1y, z0, a0x, a0y, z0, i % 2 ? shade(door, .88) : door);
  }
  strip(a0x, a0y, doorTop + .025, a1x, a1y, doorTop + .025, .025, shade(wall, .78));
  // Gable roof: the far slope, the near one, then the end wall that shows.
  const e0x = x - dx * (half + .04), e0y = y - dy * (half + .04), e1x = x + dx * (half + .04), e1y = y + dy * (half + .04), eave = wallTop - .02;
  let sx = -dy, sy = dx;
  if (depth(x + sx, y + sy) > depth(x - sx, y - sy)) { sx = -sx; sy = -sy; }
  for (const s of [-1, 1]) {
    const qx = sx * s * (half + .07), qy = sy * s * (half + .07), light = Math.abs(sideLight(sx * s, sy * s));
    quad3(e0x + qx, e0y + qy, eave, e1x + qx, e1y + qy, eave, e1x, e1y, ridge, e0x, e0y, ridge, shade(roof, clamp(light + .1, .5, 1.1)));
  }
  const es = depth(x + dx, y + dy) < depth(x - dx, y - dy) ? 1 : -1, gx = x + dx * es * half, gy = y + dy * es * half;
  tri3(gx + sx * half, gy + sy * half, wallTop, gx - sx * half, gy - sy * half, wallTop, gx, gy, ridge - .02, shade(wall, .92));
  const col = state === 'reverse' && r ? T.coral : mix(T.gold, T.live, c.live), z = ridge + .01;
  tri3(x - dx * .14 - dy * .15, y - dy * .14 + dx * .15, z, x + dx * .22, y + dy * .22, z, x - dx * .14 + dy * .15, y - dy * .14 - dx * .15, z, col);
  if (warn > 0) {
    pool(x, y, ridge + .05, .5, fade(T.coral, .45 * warn), 18);
    P(x - dx * .28, y - dy * .28, ridge + .02); m.circle(V.x, V.y, V.k * .055, mix(shade(T.coral, .6), T.coral, warn), 12);
  }
  if (open > .02 && at >= half) car(b, px, py, fx, fy, 1);
  const goal = 1 - clamp01(open * 1.6);
  if (goal <= 0) return;
  const ring = state === 'reverse' && r ? T.coral : T.gold, [bx, by, br] = badge(b, x, y, ridge + .5, .3, goal, ring), dcy = by - br * .2;
  m.box(bx, dcy, br * .9, br * .78, br * .06, fade(shade(T.bg, .6), goal));
  m.box(bx, dcy + br * .28, br * .8, br * .13, br * .03, fade(door, goal)); m.box(bx, dcy + br * .12, br * .8, br * .13, br * .03, fade(shade(door, .88), goal));
  const uy = dcy - br * .1;
  m.tri(bx - br * .26, uy - br * .02, bx + br * .26, uy - br * .02, bx, uy + br * .26, fade(ring, goal)); m.box(bx, uy - br * .2, br * .14, br * .36, br * .04, fade(ring, goal));
}

// ------------------------------------------------------------------ level crossing

export function railway(b) {
  const T = b.T, L = b.level, y = -1.15, x0 = -2.5, x1 = L.width + 1.5, sleeper = shade(mix(T.panel, T.gold, .15), .7), rail = mix(T.muted, WHITE, .3);
  for (let x = x0; x <= x1; x += .32) strip(x, y - .22, 0, x, y + .22, 0, .05, sleeper);
  strip(x0, y - .14, .03, x1, y - .14, .03, .025, rail); strip(x0, y + .14, .03, x1, y + .14, .03, .025, rail);
  if (!b.trainRow) return;
  const run = clamp01((b.now - b.powerStart) / 1.9), head = lerp(x0 - 1, x1 + 3.2, run), carriage = mix(T.panel, T.text, .3), window = mix(T.gold, T.cream, .5);
  for (let i = 0; i < 3; i++) {
    const x = head - i * 1.05;
    if (x < x0 - .6 || x > x1 + .6) continue;
    const body = i ? carriage : T.coral;
    foot(FA, x, y, 1, 0, .48, .2, .06, 2); prism(FA, .06, .42, mix(body, WHITE, .12), body);
    const face = sideLight(0, -1) > 0 ? -.202 : .202;
    for (let w = -1; w <= 1; w++) quad3(x + w * .28 - .08, y + face, .34, x + w * .28 + .08, y + face, .34, x + w * .28 + .08, y + face, .2, x + w * .28 - .08, y + face, .2, fade(window, .95));
    if (!i) { pool(x + .9, y, .01, .7, fade(T.live, .4), 18); lamp3(x + .49, y, .2, .05, T.live, 1); }
  }
}

export function barrier(b, c) {
  const T = b.T, r = b.result, arrow = b.level.arrows.get(c.k) || N, dx = DX[arrow], dy = DY[arrow], sx = -dy, sy = dx;
  let rx = sx, ry = sy;
  if (sideLight(rx, ry) < 0) { rx = -rx; ry = -ry; }
  const state = r ? r.barriers.get(c.k) || 'raised' : 'raised', since = r ? b.now - b.powerStart - c.arrival : -1;
  let target = 1, wobble = 0;
  if (since >= 0) {
    if (state === 'lowered') target = 0;
    else if (state === 'weak') wobble = -.25 * sin(clamp01(since / 1.4) * PI);
    else if (state === 'jammed') wobble = -.04 * Math.abs(sin(b.now * 30));
  }
  const step = b.dt * 1.5, arm = c.arm === undefined ? 1 : c.arm;
  c.arm = arm < target ? Math.min(target, arm + step) : Math.max(target, arm - step);
  const up = clamp01(smooth(c.arm) + wobble), white = mix(T.cream, WHITE, .3), housing = mix(T.panel, T.muted, .3), px = c.x - rx * .26, py = c.y - ry * .26;
  foot(FA, c.x, c.y, dx, dy, .36, .3, .05, 2); prism(FA, 0, .05, shade(T.panel, .8), shade(T.panel, .7));
  foot(FA, px, py, dx, dy, .14, .12, .03, 2); prism(FA, .05, .2, housing, shade(housing, .85));
  const ax = c.x + rx * .12, ay = c.y + ry * .12, col = state === 'jammed' && r ? T.coral : mix(T.gold, T.live, c.live);
  tri3(ax - dx * .12 + sx * .1, ay - dy * .12 + sy * .1, .052, ax + dx * .16, ay + dy * .16, .052, ax - dx * .12 - sx * .1, ay - dy * .12 - sy * .1, .052, col);
  for (let i = 0; i < 4; i++) { const s = i % 2 ? T.coral : white; cylinder(px, py, .045, .2 + i * .09, .29 + i * .09, s, shade(s, .8)); }
  const z = .56, flashing = r && state === 'lowered' && since > .2, blink = repeat(b.now * 1.8, 1) < .5 ? 1 : 0;
  for (const i of [-1, 1]) {
    const lx = px + dx * .13 * i, ly = py + dy * .13 * i, on = flashing ? (i < 0 ? blink : 1 - blink) : 0;
    if (on) pool(lx, ly, z - .08, .5, fade(T.coral, .4), 16);
    lamp3(lx, ly, z - .08, .05, T.coral, on);
  }
  const angle = lerp(0, 82, up) * rad, tx = px + rx * .95 * cos(angle), ty = py + ry * .95 * cos(angle), tz = z + .95 * sin(angle);
  for (let i = 0; i < 6; i++) {
    const a = i / 6, e = (i + 1) / 6;
    strip(lerp(px, tx, a), lerp(py, ty, a), lerp(z, tz, a), lerp(px, tx, e), lerp(py, ty, e), lerp(z, tz, e), .035, i % 2 ? white : T.coral);
  }
  cylinder(px, py, .06, z - .04, z + .04, housing, shade(housing, .8));
}

// ------------------------------------------------------------------ the crane

export const CRANE_TOP = 2.45;
const JIB = 2.2;
function craneRide(b, k) {
  const c = b.cells.get(k), state = b.result ? b.result.lifts.get(k) || 'off' : 'off';
  if (!b.result || !c) return [0, 'off'];
  const since = b.now - b.powerStart - c.arrival;
  return [since < 0 ? 0 : smooth((since - .1) / 1.4), state];
}
export function crane(b) {
  const T = b.T, L = b.level, m = V.m, k = V.k, paint = T.coral, dark = shade(paint, .62), concrete = mix(T.panel, T.muted, .35);
  const tx = L.width + .45, ty = L.height - 1.5, inX = tx - .95, outX = -.25;
  let hook = 1.15, along = .5;
  for (const [cell, part] of L.crane) {
    const [ride, state] = craneRide(b, cell), goal = L.goals.get(cell), sign = goal === 'up' ? 1 : goal === 'down' ? -1 : 0;
    const move = state === 'moving' ? sign * ride : state === 'wrong' ? -sign * ride : state === 'weak' ? sign * .12 * sin(ride * PI) : state === 'drift' ? .4 * ride : 0;
    if (part === 'hoist') hook += move * (move > 0 ? .6 : .8); else along = clamp01(.5 + .5 * move);
  }
  const lx = lerp(inX, outX, along), ly = ty;
  foot(FA, tx, ty, 1, 0, .42, .42, .04, 1); prism(FA, 0, .12, concrete, shade(concrete, .85));
  foot(FA, tx, ty, 1, 0, .2, .2, .02, 1); prism(FA, .12, CRANE_TOP, paint, paint);
  lattice(tx, ty, .2, .12, CRANE_TOP, dark);
  const bx = tx + 1.15, px = outX - .35;
  strip(tx, ty, JIB, bx, ty, JIB, .07, dark);
  foot(FA, bx - .12, ty, 1, 0, .2, .22, .03, 1); prism(FA, JIB - .3, JIB + .02, mix(concrete, WHITE, .1), concrete);
  truss(tx, ty, px, ty, JIB, .18, paint, dark);
  wire3(tx, ty, CRANE_TOP, tx, ty, CRANE_TOP + .5, .06, paint);
  wire3(tx, ty, CRANE_TOP + .5, px, ty, JIB + .18, .012, fade(dark, .9)); wire3(tx, ty, CRANE_TOP + .5, bx, ty, JIB + .05, .012, fade(dark, .9));
  foot(FA, tx - .05, ty - .32, 1, 0, .17, .14, .03, 2); prism(FA, JIB - .34, JIB - .04, mix(paint, WHITE, .15), mix(T.glass, paint, .2));
  foot(FA, lx, ly, 1, 0, .13, .12, .03, 1); prism(FA, JIB - .1, JIB + .02, shade(paint, .85), dark);
  const cable = fade(mix(T.muted, BLACK, .3), .95), swing = .012 * sin(b.now * 1.3);
  wire3(lx, ly + .03, JIB - .1, lx + swing, ly + .03, hook + .12, .012, cable); wire3(lx, ly - .03, JIB - .1, lx + swing, ly - .03, hook + .12, .012, cable);
  foot(FA, lx + swing, ly, 1, 0, .07, .07, .02, 1); prism(FA, hook, hook + .12, T.gold, shade(T.gold, .75));
  const steel = mix(T.gold, T.panel, .55);
  foot(FA, lx + swing, ly, 0, 1, .55, .07, .01, 1); prism(FA, hook - .2, hook - .1, mix(steel, WHITE, .12), steel);
  wire3(lx + swing, ly, hook, lx + swing, ly + .45, hook - .1, .01, cable); wire3(lx + swing, ly, hook, lx + swing, ly - .45, hook - .1, .01, cable);
  pool(lx, ly, .01, .55, fade(BLACK, .22 * clamp01(1.4 - hook * .45)), 18);
  const beacon = L.beacon !== undefined && b.lit.has(L.beacon), blink = beacon ? (repeat(b.now * 1.6, 1) < .5 ? 1 : .25) : 0;
  if (blink) pool(tx, ty, CRANE_TOP + .56, .9, fade(T.gold, .45 * blink), 22);
  lamp3(tx, ty, CRANE_TOP + .56, .08, mix(shade(T.gold, .5), T.gold, blink), blink);
  void m; void k;
}
function lattice(x, y, half, z0, z1, col) {
  const cx = [x - half, x + half, x + half, x - half], cy = [y - half, y - half, y + half, y + half];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, nx = (cy[j] - cy[i]) / (2 * half), ny = -(cx[j] - cx[i]) / (2 * half);
    if (sideLight(nx, ny) < 0) continue;
    let flip = false;
    for (let z = z0; z < z1 - .05; z += .22, flip = !flip) {
      const a = flip ? i : j, e = flip ? j : i;
      wire3(cx[a] + nx * .004, cy[a] + ny * .004, z, cx[e] + nx * .004, cy[e] + ny * .004, Math.min(z1, z + .22), .012, col);
    }
  }
}
function truss(ax, ay, bx, by, z, d, chord, web) {
  strip(ax, ay, z + d, bx, by, z + d * .6, .045, chord); strip(ax, ay, z, bx, by, z, .055, chord);
  const bays = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / .32));
  for (let i = 0; i < bays; i++) {
    const t0 = i / bays, t1 = (i + 1) / bays, x0 = lerp(ax, bx, t0), y0 = lerp(ay, by, t0), x1 = lerp(ax, bx, t1), y1 = lerp(ay, by, t1);
    if (i % 2) wire3(x0, y0, z + d * lerp(1, .6, t0), x1, y1, z, .012, web); else wire3(x0, y0, z, x1, y1, z + d * lerp(1, .6, t1), .012, web);
  }
}
function controlUnit(b, c, part) {
  const T = b.T, m = V.m, r = b.result, paint = T.coral, goal = b.level.goals.get(c.k), arrow = b.level.arrows.get(c.k), dx = arrow ? DX[arrow] : 0, dy = arrow ? DY[arrow] : 1, sx = -dy, sy = dx, x = c.x, y = c.y;
  const [ride, state] = craneRide(b, c.k), done = r && ride > .9 && (state === 'moving' || state === 'still'), bad = r && (state === 'wrong' || state === 'drift' || state === 'unplugged');
  foot(FA, x, y, dx, dy, .4, .3, .05, 2); prism(FA, 0, .05, shade(T.panel, .8), shade(T.panel, .7));
  foot(FA, x - sx * .06, y - sy * .06, dx, dy, .28, .17, .04, 2); prism(FA, .05, .32, paint, paint);
  const spin = state === 'moving' ? b.now * 6 : state === 'wrong' ? -b.now * 6 : 0;
  if (part === 'hoist') {
    const px = x + sx * .2, py = y + sy * .2;
    cylinder(px, py, .12, .05, .3, shade(T.muted, .9), shade(T.muted, .7));
    for (let i = 0; i < 3; i++) { const a = spin + i * 2.1; disc(px + cos(a) * .07, py + sin(a) * .07, .302, .022, shade(T.muted, .45)); }
  } else {
    strip(x + sx * .2 - dx * .36, y + sy * .2 - dy * .36, .08, x + sx * .2 + dx * .36, y + sy * .2 + dy * .36, .08, .03, shade(T.muted, .8));
    const q = .25 * sin(spin * .2);
    cylinder(x + sx * .2 + dx * q, y + sy * .2 + dy * q, .07, .08, .2, shade(T.muted, .95), shade(T.muted, .7));
  }
  lamp3(x - sx * .06 + dx * .2, y - sy * .06 + dy * .2, .36, .045, done ? T.wire : bad ? T.coral : shade(T.muted, .6), done || bad ? 1 : 0);
  if (arrow) {
    const col = state === 'wrong' && r ? mix(paint, WHITE, .5) : mix(T.gold, T.live, c.live), ox = x - sx * .06, oy = y - sy * .06;
    tri3(ox - dx * .12 + sx * .1, oy - dy * .12 + sy * .1, .322, ox + dx * .16, oy + dy * .16, .322, ox - dx * .12 - sx * .1, oy - dy * .12 - sy * .1, .322, col);
  }
  if (done) return;
  const [bx, by, br] = badge(b, x, y, .95, .24), ink = T.gold;
  if (goal === 'hold') { holdIcon(bx, by, br, ink); return; }
  const sign = goal === 'up' ? 1 : -1;
  if (part === 'hoist') {
    m.ring(bx - br * .2, by - br * .2, br * .2, br * .09, ink, 18); m.box(bx - br * .02, by + br * .15, br * .09, br * .5, br * .04, ink);
    m.tri(bx + br * .18, by + br * .02 * sign, bx + br * .58, by + br * .02 * sign, bx + br * .38, by + br * .42 * sign, ink);
  } else {
    m.box(bx, by + br * .32, br * 1.2, br * .1, br * .04, ink);
    m.tri(bx - br * .45 * sign, by - br * .05, bx + br * .1 * sign, by + br * .2, bx + br * .1 * sign, by - br * .3, ink); m.box(bx + br * .32 * sign, by - br * .05, br * .45, br * .16, br * .05, ink);
  }
}

/** A piece in the air: the carried one, or the ghost of the right one. */
export function floatingPiece(b, x, y, ports, z, col, turn = 0, alpha = 1) {
  const c = cos(turn), s = sin(turn), under = fade(shade(col, .55), alpha), top = fade(col, alpha);
  for (let pass = 0; pass < 2; pass++) {
    const h = pass ? z : z - .05, tint = pass ? top : under;
    for (const d of DIRS) if (ports & d) { const dx = DX[d] * .5, dy = DY[d] * .5; strip(x, y, h, x + dx * c - dy * s, y + dx * s + dy * c, h, WIREH * 1.12, tint); }
    disc(x, y, h, WIREH * 1.12, tint);
  }
  if (countPorts(ports) === 3) cylinder(x, y, .11, z - .02, z + .06, b.T.gold, b.T.gold);
}
export { ALL };
